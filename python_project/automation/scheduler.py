"""
Standalone scheduled research worker (compatible with Windows Task Scheduler).
CRITICAL RULE: This script collects innovations and saves newsletter drafts
with status PENDING_APPROVAL. It NEVER sends emails to subscribers.
"""

import logging
import schedule
import time

from config.settings import LOG_LEVEL
from main import run_ieas_pipeline

logging.basicConfig(level=LOG_LEVEL, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)


def scheduled_job() -> None:
    logger.info("Starting scheduled IEAS research run (draft-only, NO emails will be sent).")
    try:
        newsletter_id = run_ieas_pipeline(use_crewai=True)
        logger.info(
            "Scheduled run complete. Newsletter #%s saved as PENDING_APPROVAL. "
            "Open the Streamlit Approval Center to review and send.",
            newsletter_id,
        )
    except Exception as exc:
        logger.exception("Scheduled research run failed: %s", exc)


if __name__ == "__main__":
    # Option A: Invoke once from Windows Task Scheduler:
    #   python automation/scheduler.py
    # Option B: Pass --loop to keep a local foreground schedule running daily at 08:00.
    import sys

    if "--loop" in sys.argv:
        schedule.every().day.at("08:00").do(scheduled_job)
        logger.info("IEAS local scheduler loop active (daily 08:00). Press Ctrl+C to stop.")
        while True:
            schedule.run_pending()
            time.sleep(30)
    else:
        scheduled_job()
