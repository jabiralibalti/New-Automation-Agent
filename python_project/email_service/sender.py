"""
Gmail SMTP delivery service with privacy-preserving individual sending,
demo simulation mode, retry protection, and admin-only test sending.
"""

import base64
import logging
import smtplib
import time
from email.message import EmailMessage

from config.settings import (
    APP_BASE_URL,
    DEMO_MODE,
    SMTP_HOST,
    SMTP_PASSWORD,
    SMTP_PORT,
    SMTP_USERNAME,
)
from database.db import IEASDatabase

logger = logging.getLogger(__name__)


def _unsubscribe_link(email: str) -> str:
    token = base64.urlsafe_b64encode(email.strip().lower().encode("utf-8")).decode("ascii")
    return f"{APP_BASE_URL}/?unsubscribe={token}"


def _build_message(recipient: str, subject: str, html_body: str, text_body: str) -> EmailMessage:
    unsub = _unsubscribe_link(recipient)
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Innovation Email Automation System <{SMTP_USERNAME or 'ieas-demo@localhost'}>"
    msg["To"] = recipient
    msg["List-Unsubscribe"] = f"<{unsub}>"
    msg.set_content(text_body.replace("{{UNSUBSCRIBE_URL}}", unsub))
    msg.add_alternative(html_body.replace("{{UNSUBSCRIBE_URL}}", unsub), subtype="html")
    return msg


def is_smtp_configured() -> bool:
    return bool(SMTP_USERNAME and SMTP_PASSWORD and "your_gmail" not in SMTP_USERNAME)


def send_test_email_to_admin(subject: str, html_body: str, text_body: str, admin_email: str) -> str:
    """Send a single preview email strictly to the administrator address."""
    if not admin_email or "@" not in admin_email:
        raise ValueError("A valid administrator email address is required.")
    if DEMO_MODE or not is_smtp_configured():
        return f"SIMULATED: Test email preview verified for {admin_email} (configure Gmail SMTP in .env for live send)."
    msg = _build_message(admin_email, f"[ADMIN TEST] {subject}", html_body, text_body)
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=20) as server:
        server.starttls()
        server.login(SMTP_USERNAME, SMTP_PASSWORD)
        server.send_message(msg)
    return f"SENT: Test email delivered to administrator ({admin_email})."


def send_approved_newsletter(
    db: IEASDatabase,
    newsletter_id: int,
    simulate: bool = False,
) -> dict[str, int]:
    """
    INTERNAL DISPATCH FUNCTION — must only be called by ApprovalManager
    after explicit administrator approval and final confirmation!
    """
    nl = db.get_newsletter(newsletter_id)
    if not nl:
        raise ValueError(f"Newsletter #{newsletter_id} not found.")
    if nl["approval_status"] != "APPROVED":
        raise PermissionError(
            f"BLOCKED: Newsletter #{newsletter_id} status is '{nl['approval_status']}'. "
            "Newsletters must be explicitly APPROVED by an administrator before sending."
        )
    if nl["approved_hash"] != nl["content_hash"]:
        raise PermissionError(
            "BLOCKED: Newsletter content changed after approval. Re-approval is required."
        )

    recipients = db.get_active_subscribers()
    use_simulation = simulate or DEMO_MODE or not is_smtp_configured()
    counts = {"sent": 0, "simulated": 0, "failed": 0, "skipped_duplicate": 0}

    with db.connect() as conn:
        conn.execute(
            "UPDATE newsletters SET approval_status = 'SENDING' WHERE id = ?",
            (newsletter_id,),
        )

    smtp_conn = None
    try:
        if not use_simulation:
            smtp_conn = smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=25)
            smtp_conn.starttls()
            smtp_conn.login(SMTP_USERNAME, SMTP_PASSWORD)

        for sub in recipients:
            if db.already_delivered(newsletter_id, sub["id"]):
                counts["skipped_duplicate"] += 1
                continue

            if use_simulation:
                db.log_email_delivery(newsletter_id, sub["id"], sub["email"], "SIMULATED")
                counts["simulated"] += 1
                continue

            msg = _build_message(sub["email"], nl["subject"], nl["html_content"], nl["plain_text_content"])
            delivered = False
            last_error = ""
            for attempt in range(2):
                try:
                    smtp_conn.send_message(msg)
                    delivered = True
                    break
                except Exception as exc:
                    last_error = str(exc)
                    time.sleep(1.5 * (attempt + 1))

            if delivered:
                db.log_email_delivery(newsletter_id, sub["id"], sub["email"], "SENT")
                counts["sent"] += 1
                time.sleep(0.5)  # Gentle pacing for Gmail SMTP limits
            else:
                logger.error("Failed delivery to subscriber #%s: %s", sub["id"], last_error)
                db.log_email_delivery(newsletter_id, sub["id"], sub["email"], "FAILED", last_error)
                counts["failed"] += 1

        final_status = "FAILED" if (counts["failed"] > 0 and counts["sent"] == 0 and counts["simulated"] == 0) else "SENT"
        with db.connect() as conn:
            conn.execute(
                "UPDATE newsletters SET approval_status = ?, sent_at = datetime('now') WHERE id = ?",
                (final_status, newsletter_id),
            )
    finally:
        if smtp_conn:
            try:
                smtp_conn.quit()
            except Exception:
                pass

    return counts
