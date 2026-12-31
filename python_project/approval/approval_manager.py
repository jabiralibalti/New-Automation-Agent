"""
Mandatory Human Approval Workflow Manager.
SECURITY INVARIANT: No newsletter can EVER be sent without explicit
administrator approval linked to the exact SHA-256 content hash
and a final confirmation flag.
"""

from database.db import IEASDatabase, utc_now_iso
from email_service.sender import send_approved_newsletter


class ApprovalManager:
    def __init__(self, db: IEASDatabase):
        self.db = db

    def approve_and_send(
        self,
        newsletter_id: int,
        admin_username: str,
        expected_content_hash: str,
        final_confirmation: bool,
        simulate: bool = False,
    ) -> dict[str, int]:
        """
        Verify exact hash match, prevent duplicate sends, record administrator
        approval, and dispatch emails to active consenting subscribers.
        """
        if not final_confirmation:
            raise PermissionError("Explicit final confirmation is required before sending.")

        nl = self.db.get_newsletter(newsletter_id)
        if not nl:
            raise ValueError(f"Newsletter #{newsletter_id} not found.")

        if nl["approval_status"] in {"SENT", "SENDING"}:
            raise RuntimeError("Duplicate send prevented: newsletter already sent or in progress.")

        if nl["approval_status"] not in {"PENDING_APPROVAL", "APPROVED"}:
            raise PermissionError(
                f"Cannot send newsletter with status '{nl['approval_status']}'. "
                "Submit it for approval first."
            )

        if nl["content_hash"] != expected_content_hash:
            raise PermissionError(
                "Approval invalidated: newsletter content was modified after preview. "
                "Please review the updated draft and approve again."
            )

        now = utc_now_iso()
        with self.db.connect() as conn:
            conn.execute(
                """
                UPDATE newsletters
                SET approval_status = 'APPROVED',
                    approved_by = ?,
                    approved_at = ?,
                    approved_hash = content_hash
                WHERE id = ?
                """,
                (admin_username, now, newsletter_id),
            )

        return send_approved_newsletter(self.db, newsletter_id, simulate=simulate)

    def reject(self, newsletter_id: int) -> None:
        nl = self.db.get_newsletter(newsletter_id)
        if not nl:
            raise ValueError(f"Newsletter #{newsletter_id} not found.")
        if nl["approval_status"] == "SENT":
            raise RuntimeError("Cannot reject a newsletter that has already been sent.")
        with self.db.connect() as conn:
            conn.execute(
                """
                UPDATE newsletters
                SET approval_status = 'REJECTED',
                    approved_by = NULL,
                    approved_at = NULL,
                    approved_hash = NULL
                WHERE id = ?
                """,
                (newsletter_id,),
            )
