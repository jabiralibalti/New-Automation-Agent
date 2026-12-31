"""
SQLite database layer for Innovation Email Automation System (IEAS).
Handles schema creation, transaction safety, duplicate prevention,
and approval-hash integrity checks.
"""

import hashlib
import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from config.settings import ALL_INDUSTRIES, DATABASE_PATH, DEMO_MODE
from tools.deduplication import normalize_url


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def compute_content_hash(subject: str, html_content: str, plain_text_content: str) -> str:
    """Create a deterministic SHA-256 hash tying admin approval to exact content."""
    payload = f"{subject}\n---\n{html_content}\n---\n{plain_text_content}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


class IEASDatabase:
    def __init__(self, db_path: str = DATABASE_PATH):
        self.db_path = db_path
        Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self.init_db()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path, timeout=20.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def init_db(self) -> None:
        """Create all required tables if they do not exist yet."""
        with self.connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS innovations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    industry TEXT NOT NULL,
                    description TEXT NOT NULL,
                    detailed_analysis TEXT DEFAULT '',
                    problem_solved TEXT DEFAULT '',
                    applications TEXT DEFAULT '',
                    potential_impact TEXT DEFAULT '',
                    source_name TEXT NOT NULL,
                    source_url TEXT NOT NULL,
                    normalized_url TEXT NOT NULL UNIQUE,
                    publication_date TEXT NOT NULL,
                    collection_date TEXT NOT NULL,
                    verification_status TEXT DEFAULT 'Needs Review',
                    trend_score INTEGER DEFAULT 50 CHECK(trend_score >= 0 AND trend_score <= 100),
                    importance_level TEXT DEFAULT 'Moderate'
                );

                CREATE TABLE IF NOT EXISTS subscribers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    subscription_status TEXT NOT NULL DEFAULT 'active'
                        CHECK(subscription_status IN ('active', 'inactive', 'unsubscribed')),
                    consent_timestamp TEXT NOT NULL,
                    subscription_date TEXT NOT NULL,
                    preferred_industries TEXT DEFAULT '[]'
                );

                CREATE TABLE IF NOT EXISTS newsletters (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    subject TEXT NOT NULL,
                    html_content TEXT NOT NULL,
                    plain_text_content TEXT NOT NULL,
                    content_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    approval_status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL'
                        CHECK(approval_status IN ('PENDING_APPROVAL', 'APPROVED', 'SENDING', 'SENT', 'REJECTED', 'FAILED', 'DRAFT')),
                    approved_by TEXT,
                    approved_at TEXT,
                    approved_hash TEXT,
                    sent_at TEXT
                );

                CREATE TABLE IF NOT EXISTS email_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    newsletter_id INTEGER NOT NULL,
                    subscriber_id INTEGER NOT NULL,
                    recipient_email TEXT NOT NULL,
                    delivery_status TEXT NOT NULL,
                    error_message TEXT,
                    sent_at TEXT NOT NULL,
                    FOREIGN KEY (newsletter_id) REFERENCES newsletters(id) ON DELETE CASCADE,
                    FOREIGN KEY (subscriber_id) REFERENCES subscribers(id) ON DELETE CASCADE,
                    UNIQUE(newsletter_id, subscriber_id)
                );

                CREATE TABLE IF NOT EXISTS research_sources (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    source_name TEXT NOT NULL UNIQUE,
                    source_url TEXT NOT NULL,
                    rss_url TEXT,
                    industry TEXT NOT NULL,
                    is_active INTEGER NOT NULL DEFAULT 1,
                    last_checked TEXT
                );

                CREATE TABLE IF NOT EXISTS automation_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                """
            )
            self._seed_default_settings(conn)

    def _seed_default_settings(self, conn: sqlite3.Connection) -> None:
        defaults = {
            "auto_research_enabled": True,
            "research_frequency": "daily",
            "date_range_days": 7,
            "enabled_industries": ALL_INDUSTRIES,
            "max_innovations_per_newsletter": 8,
            "min_trend_score": 60,
            "max_articles_per_source": 10,
            "demo_mode": DEMO_MODE,
            "last_successful_run": "",
            "next_scheduled_run": "",
        }
        now = utc_now_iso()
        for k, v in defaults.items():
            conn.execute(
                "INSERT OR IGNORE INTO automation_settings (key, value, updated_at) VALUES (?, ?, ?)",
                (k, json.dumps(v), now),
            )

    # ── Settings helpers ────────────────────────────────────────
    def get_settings(self) -> dict[str, Any]:
        with self.connect() as conn:
            rows = conn.execute("SELECT key, value FROM automation_settings").fetchall()
            return {r["key"]: json.loads(r["value"]) for r in rows}

    def update_setting(self, key: str, value: Any) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO automation_settings (key, value, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at
                """,
                (key, json.dumps(value), utc_now_iso()),
            )

    # ── Innovations CRUD ────────────────────────────────────────
    def insert_innovation(self, data: dict[str, Any]) -> int | None:
        """Insert innovation if normalized URL is not already stored."""
        norm_url = normalize_url(data["source_url"])
        with self.connect() as conn:
            cursor = conn.execute(
                """
                INSERT OR IGNORE INTO innovations (
                    title, industry, description, detailed_analysis, problem_solved,
                    applications, potential_impact, source_name, source_url, normalized_url,
                    publication_date, collection_date, verification_status, trend_score, importance_level
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    data["title"].strip(),
                    data.get("industry", "Other Emerging Industries"),
                    data.get("description", "").strip(),
                    data.get("detailed_analysis", "").strip(),
                    data.get("problem_solved", "").strip(),
                    data.get("applications", "").strip(),
                    data.get("potential_impact", "").strip(),
                    data["source_name"].strip(),
                    data["source_url"].strip(),
                    norm_url,
                    data.get("publication_date", utc_now_iso()[:10]),
                    data.get("collection_date", utc_now_iso()),
                    data.get("verification_status", "Needs Review"),
                    max(0, min(100, int(data.get("trend_score", 50)))),
                    data.get("importance_level", "Moderate"),
                ),
            )
            return cursor.lastrowid if cursor.rowcount > 0 else None

    def get_innovations(self, limit: int = 200) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM innovations ORDER BY trend_score DESC, publication_date DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    # ── Subscribers CRUD ────────────────────────────────────────
    def add_subscriber(
        self,
        name: str,
        email: str,
        preferred_industries: list[str] | None = None,
        consent_confirmed: bool = False,
    ) -> int:
        if not consent_confirmed:
            raise ValueError("Explicit consent is required before adding a subscriber.")
        now = utc_now_iso()
        with self.connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO subscribers (
                    name, email, subscription_status, consent_timestamp,
                    subscription_date, preferred_industries
                ) VALUES (?, ?, 'active', ?, ?, ?)
                """,
                (
                    name.strip(),
                    email.strip().lower(),
                    now,
                    now[:10],
                    json.dumps(preferred_industries or []),
                ),
            )
            return int(cursor.lastrowid)

    def get_active_subscribers(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM subscribers
                WHERE subscription_status = 'active' AND consent_timestamp != ''
                ORDER BY subscription_date DESC
                """
            ).fetchall()
            return [dict(r) for r in rows]

    def get_all_subscribers(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM subscribers ORDER BY id DESC").fetchall()
            return [dict(r) for r in rows]

    def update_subscriber_status(self, subscriber_id: int, status: str) -> None:
        if status not in {"active", "inactive", "unsubscribed"}:
            raise ValueError(f"Invalid status: {status}")
        with self.connect() as conn:
            conn.execute(
                "UPDATE subscribers SET subscription_status = ? WHERE id = ?",
                (status, subscriber_id),
            )

    def unsubscribe_by_email(self, email: str) -> bool:
        with self.connect() as conn:
            cursor = conn.execute(
                "UPDATE subscribers SET subscription_status = 'unsubscribed' WHERE LOWER(email) = LOWER(?)",
                (email.strip(),),
            )
            return cursor.rowcount > 0

    # ── Newsletters CRUD ────────────────────────────────────────
    def save_newsletter(
        self,
        title: str,
        subject: str,
        html_content: str,
        plain_text_content: str,
        status: str = "PENDING_APPROVAL",
    ) -> int:
        content_hash = compute_content_hash(subject, html_content, plain_text_content)
        with self.connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO newsletters (
                    title, subject, html_content, plain_text_content,
                    content_hash, created_at, approval_status
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (title, subject, html_content, plain_text_content, content_hash, utc_now_iso(), status),
            )
            return int(cursor.lastrowid)

    def get_newsletters(self, status: str | None = None) -> list[dict[str, Any]]:
        with self.connect() as conn:
            if status:
                rows = conn.execute(
                    "SELECT * FROM newsletters WHERE approval_status = ? ORDER BY id DESC",
                    (status,),
                ).fetchall()
            else:
                rows = conn.execute("SELECT * FROM newsletters ORDER BY id DESC").fetchall()
            return [dict(r) for r in rows]

    def get_newsletter(self, newsletter_id: int) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM newsletters WHERE id = ?", (newsletter_id,)).fetchone()
            return dict(row) if row else None

    def update_newsletter_content(
        self,
        newsletter_id: int,
        subject: str,
        html_content: str,
        plain_text_content: str,
    ) -> None:
        """Editing content ALWAYS invalidates previous approval and forces re-review."""
        new_hash = compute_content_hash(subject, html_content, plain_text_content)
        with self.connect() as conn:
            conn.execute(
                """
                UPDATE newsletters
                SET subject = ?,
                    html_content = ?,
                    plain_text_content = ?,
                    content_hash = ?,
                    approval_status = CASE WHEN approval_status = 'APPROVED' THEN 'PENDING_APPROVAL' ELSE approval_status END,
                    approved_by = NULL,
                    approved_at = NULL,
                    approved_hash = NULL
                WHERE id = ? AND approval_status != 'SENT'
                """,
                (subject, html_content, plain_text_content, new_hash, newsletter_id),
            )

    def log_email_delivery(
        self,
        newsletter_id: int,
        subscriber_id: int,
        recipient_email: str,
        status: str,
        error_message: str | None = None,
    ) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO email_logs (
                    newsletter_id, subscriber_id, recipient_email,
                    delivery_status, error_message, sent_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (newsletter_id, subscriber_id, recipient_email, status, error_message, utc_now_iso()),
            )

    def already_delivered(self, newsletter_id: int, subscriber_id: int) -> bool:
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT 1 FROM email_logs
                WHERE newsletter_id = ? AND subscriber_id = ?
                  AND delivery_status IN ('SENT', 'SIMULATED')
                """,
                (newsletter_id, subscriber_id),
            ).fetchone()
            return row is not None
