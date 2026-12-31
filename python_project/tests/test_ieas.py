"""
Automated test suite for Innovation Email Automation System (IEAS).
Run with:
    pytest -v
"""

import tempfile
from pathlib import Path

import pytest

from approval.approval_manager import ApprovalManager
from database.db import IEASDatabase
from email_service.templates import render_html_newsletter, render_plain_text_newsletter
from tools.deduplication import deduplicate_articles, normalize_url


def make_temp_db() -> IEASDatabase:
    tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp.close()
    return IEASDatabase(db_path=tmp.name)


def test_database_initializes_cleanly():
    db = make_temp_db()
    assert db.get_settings()["auto_research_enabled"] is True
    Path(db.db_path).unlink(missing_ok=True)


def test_url_normalization_and_deduplication():
    url1 = "https://www.Example.com/article/?utm_source=twitter&id=7"
    url2 = "https://example.com/article?id=7"
    assert normalize_url(url1) == normalize_url(url2)

    items = [
        {"title": "Solid-State Battery Breakthrough", "source_url": url1},
        {"title": "Solid-State Battery Breakthrough!", "source_url": url2},
        {"title": "New Optical Interconnect Chip", "source_url": "https://example.org/chip"},
    ]
    unique = deduplicate_articles(items)
    assert len(unique) == 2


def test_mandatory_approval_and_duplicate_send_prevention():
    db = make_temp_db()
    mgr = ApprovalManager(db)

    sub_id = db.add_subscriber("Alice Example", "alice@example.org", consent_confirmed=True)
    assert sub_id > 0

    innovations = [
        {
            "title": "Test Innovation",
            "industry": "Renewable Energy",
            "description": "Sample test description.",
            "potential_impact": "Higher efficiency.",
            "applications": "Microgrids.",
            "source_name": "IEA",
            "source_url": "https://www.iea.org/",
            "publication_date": "2026-01-01",
            "trend_score": 88,
            "verification_status": "Verified Research",
        }
    ]
    html = render_html_newsletter("Test", "Subject", "Summary", innovations, "2026-01-01")
    text = render_plain_text_newsletter("Test", "Summary", innovations, "2026-01-01")
    nl_id = db.save_newsletter("Test", "Subject", html, text, status="PENDING_APPROVAL")
    nl = db.get_newsletter(nl_id)

    # Without final confirmation -> blocked
    with pytest.raises(PermissionError):
        mgr.approve_and_send(nl_id, "admin", nl["content_hash"], final_confirmation=False, simulate=True)

    # With stale hash -> blocked
    with pytest.raises(PermissionError):
        mgr.approve_and_send(nl_id, "admin", "bad-hash", final_confirmation=True, simulate=True)

    # With exact hash + confirmation -> simulated send succeeds
    result = mgr.approve_and_send(nl_id, "admin", nl["content_hash"], final_confirmation=True, simulate=True)
    assert result["simulated"] == 1

    # Second send attempt -> blocked to prevent duplicates
    with pytest.raises(RuntimeError):
        mgr.approve_and_send(nl_id, "admin", nl["content_hash"], final_confirmation=True, simulate=True)

    Path(db.db_path).unlink(missing_ok=True)


def test_edit_invalidates_previous_approval():
    db = make_temp_db()
    nl_id = db.save_newsletter("Title", "Subj 1", "<p>v1</p>", "v1", status="PENDING_APPROVAL")
    with db.connect() as conn:
        conn.execute(
            "UPDATE newsletters SET approval_status='APPROVED', approved_by='admin', approved_hash=content_hash WHERE id=?",
            (nl_id,),
        )
    db.update_newsletter_content(nl_id, "Subj 2", "<p>v2</p>", "v2")
    updated = db.get_newsletter(nl_id)
    assert updated["approval_status"] == "PENDING_APPROVAL"
    assert updated["approved_hash"] is None
    Path(db.db_path).unlink(missing_ok=True)


def test_unsubscribe_blocks_future_delivery():
    db = make_temp_db()
    db.add_subscriber("Bob Example", "bob@example.org", consent_confirmed=True)
    assert len(db.get_active_subscribers()) == 1
    assert db.unsubscribe_by_email("bob@example.org") is True
    assert len(db.get_active_subscribers()) == 0
    Path(db.db_path).unlink(missing_ok=True)
