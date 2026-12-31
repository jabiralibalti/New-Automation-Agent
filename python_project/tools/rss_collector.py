"""
Official RSS feed collector with safe timeouts, HTML stripping,
and graceful handling for unavailable feeds.
"""

import logging
import re
from datetime import datetime, timezone
from time import struct_time

import feedparser
import requests

from config.settings import REQUEST_TIMEOUT_SECONDS, USER_AGENT
from database.db import IEASDatabase, utc_now_iso
from tools.deduplication import deduplicate_articles, normalize_url
from tools.source_registry import get_active_sources

logger = logging.getLogger(__name__)


def _strip_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw or "")
    return re.sub(r"\s+", " ", text).strip()


def _parse_date(entry) -> str:
    struct: struct_time | None = entry.get("published_parsed") or entry.get("updated_parsed")
    if struct:
        return datetime(*struct[:6], tzinfo=timezone.utc).strftime("%Y-%m-%d")
    return utc_now_iso()[:10]


def collect_from_rss(db: IEASDatabase, max_per_source: int = 8) -> tuple[list[dict], list[str]]:
    """
    Collect articles from all active RSS sources in SQLite.
    Returns (deduplicated_articles, error_messages).
    """
    sources = get_active_sources(db)
    raw_articles: list[dict] = []
    errors: list[str] = []

    with db.connect() as conn:
        existing_urls = {
            row["normalized_url"]
            for row in conn.execute("SELECT normalized_url FROM innovations").fetchall()
        }

    headers = {"User-Agent": USER_AGENT}

    for src in sources:
        rss_url = src["rss_url"]
        name = src["source_name"]
        try:
            resp = requests.get(rss_url, headers=headers, timeout=REQUEST_TIMEOUT_SECONDS)
            resp.raise_for_status()
            parsed = feedparser.parse(resp.content)

            for entry in parsed.entries[:max_per_source]:
                title = _strip_html(entry.get("title", ""))
                link = (entry.get("link") or "").strip()
                if not title or not link.startswith(("http://", "https://")):
                    continue
                summary = _strip_html(entry.get("summary") or entry.get("description") or "")
                raw_articles.append(
                    {
                        "title": title,
                        "industry": src["industry"],
                        "description": summary[:450] or f"Reported by {name}.",
                        "source_name": name,
                        "source_url": link,
                        "normalized_url": normalize_url(link),
                        "publication_date": _parse_date(entry),
                        "collection_date": utc_now_iso(),
                    }
                )

            with db.connect() as conn:
                conn.execute(
                    "UPDATE research_sources SET last_checked = ? WHERE id = ?",
                    (utc_now_iso(), src["id"]),
                )
        except Exception as exc:
            msg = f"{name} unavailable ({exc})"
            logger.warning(msg)
            errors.append(msg)

    unique = deduplicate_articles(raw_articles, existing_urls=existing_urls)
    return unique, errors
