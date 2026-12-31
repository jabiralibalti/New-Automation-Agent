"""
Main orchestrator for the Innovation Email Automation System (IEAS).
Runs RSS collection -> CrewAI 6-agent pipeline (via local Ollama) -> SQLite
-> saves newsletter with mandatory status PENDING_APPROVAL.

This script NEVER approves or sends subscriber emails.
"""

import json
import logging
import re
from typing import Any

from crewai import Crew, Process

from agents.analyst_agent import create_analyst_agent
from agents.newsletter_agent import create_newsletter_agent
from agents.quality_agent import create_quality_agent
from agents.research_agent import create_research_agent
from agents.trend_agent import create_trend_agent
from agents.verification_agent import create_verification_agent
from config.settings import ALL_INDUSTRIES, DEMO_MODE, LOG_LEVEL
from database.db import IEASDatabase, utc_now_iso
from email_service.templates import render_html_newsletter, render_plain_text_newsletter
from tasks.analysis_task import create_analysis_task
from tasks.newsletter_task import create_newsletter_task, create_quality_review_task
from tasks.ranking_task import create_ranking_task
from tasks.research_task import create_research_task
from tasks.verification_task import create_verification_task
from tools.rss_collector import collect_from_rss
from tools.source_registry import seed_research_sources

logging.basicConfig(level=LOG_LEVEL, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)


def _extract_json_block(raw_text: str, fallback: Any) -> Any:
    """Safely parse JSON returned by a local LLM (strips markdown fences)."""
    cleaned = raw_text.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
    if fence:
        cleaned = fence.group(1).strip()
    try:
        return json.loads(cleaned)
    except Exception:
        return fallback


def load_demo_samples() -> list[dict]:
    today = utc_now_iso()[:10]
    return [
        {
            "title": "Solid-State Ceramic Grid Buffer for Renewable Microgrids",
            "industry": "Renewable Energy",
            "description": "Demo sample: Non-flammable solid-state storage architecture targeting community solar stabilization.",
            "detailed_analysis": "Uses ceramic-polymer electrolytes to reduce thermal runaway risk during rapid grid cycling.",
            "problem_solved": "Thermal safety and degradation challenges in conventional microgrid battery banks.",
            "applications": "Hospital backup, rural solar microgrids, industrial peak shaving.",
            "potential_impact": "Extends service life and lowers fire-suppression infrastructure costs.",
            "source_name": "International Energy Agency",
            "source_url": "https://www.iea.org/",
            "publication_date": today,
            "collection_date": utc_now_iso(),
            "verification_status": "Verified Research",
            "trend_score": 90,
            "importance_level": "Critical",
        },
        {
            "title": "Edge Quantized Vision Nodes for Precision Drip Irrigation",
            "industry": "Agriculture and AgriTech",
            "description": "Demo sample: Solar-powered sensors classify crop moisture stress locally without cellular broadband.",
            "detailed_analysis": "Runs compressed inference directly on microcontrollers and triggers LoRaWAN valves.",
            "problem_solved": "Water loss from fixed irrigation schedules in rural areas with weak connectivity.",
            "applications": "Orchards, greenhouses, and drought-prone row crops.",
            "potential_impact": "Reduces irrigation waste and monthly telemetry costs.",
            "source_name": "FAO",
            "source_url": "https://www.fao.org/",
            "publication_date": today,
            "collection_date": utc_now_iso(),
            "verification_status": "Prototype Reported",
            "trend_score": 84,
            "importance_level": "High",
        },
    ]


def run_ieas_pipeline(use_crewai: bool = True, force_demo: bool | None = None) -> int | None:
    """
    Execute the complete research-to-draft pipeline and save one newsletter
    with approval_status = 'PENDING_APPROVAL'.
    """
    db = IEASDatabase()
    seed_research_sources(db)
    settings = db.get_settings()
    demo_mode = DEMO_MODE if force_demo is None else force_demo
    enabled_industries = settings.get("enabled_industries", ALL_INDUSTRIES)
    max_per_source = int(settings.get("max_articles_per_source", 8))
    max_items = int(settings.get("max_innovations_per_newsletter", 8))

    if demo_mode:
        logger.info("Running in DEMO_MODE using sample records.")
        articles = load_demo_samples()
        errors = []
    else:
        articles, errors = collect_from_rss(db, max_per_source=max_per_source)
        logger.info("Collected %d unique RSS articles (%d source errors).", len(articles), len(errors))

    if not articles:
        logger.warning("No new articles collected. Skipping draft generation.")
        return None

    pub_date = utc_now_iso()[:10]
    processed_items = articles
    nl_meta = {
        "title": f"IEAS Cross-Industry Innovation Briefing ({pub_date})",
        "subject": f"IEAS Innovation Brief: {articles[0]['title'][:52]}",
        "executive_summary": (
            f"Summary of {min(len(articles), max_items)} collected innovations across enabled industries. "
            "Human administrator approval is mandatory before sending."
        ),
    }

    if use_crewai and not demo_mode:
        logger.info("Launching 6-agent CrewAI pipeline via Ollama...")
        researcher = create_research_agent()
        analyst = create_analyst_agent()
        verifier = create_verification_agent()
        trend_agent = create_trend_agent()
        writer = create_newsletter_agent()
        qa_agent = create_quality_agent()

        t_research = create_research_task(researcher, articles[:12], enabled_industries)
        t_analysis = create_analysis_task(analyst, [t_research])
        t_verify = create_verification_task(verifier, [t_analysis])
        t_rank = create_ranking_task(trend_agent, [t_verify], max_innovations=max_items)
        t_write = create_newsletter_task(writer, [t_rank], pub_date)
        t_qa = create_quality_review_task(qa_agent, [t_write, t_rank])

        crew = Crew(
            agents=[researcher, analyst, verifier, trend_agent, writer, qa_agent],
            tasks=[t_research, t_analysis, t_verify, t_rank, t_write, t_qa],
            process=Process.sequential,
            verbose=True,
        )
        crew.kickoff()

        parsed_ranked = _extract_json_block(str(t_rank.output), fallback=articles[:max_items])
        if isinstance(parsed_ranked, list) and parsed_ranked:
            processed_items = parsed_ranked

        parsed_meta = _extract_json_block(str(t_qa.output), fallback=nl_meta)
        if isinstance(parsed_meta, dict):
            nl_meta.update({k: v for k, v in parsed_meta.items() if k in nl_meta and v})

    # Persist innovations into SQLite (duplicate URLs safely ignored)
    for item in processed_items:
        if isinstance(item, dict) and item.get("title") and item.get("source_url"):
            db.insert_innovation(item)

    selected = db.get_innovations(limit=max_items)
    html_body = render_html_newsletter(
        nl_meta["title"],
        nl_meta["subject"],
        nl_meta["executive_summary"],
        selected,
        pub_date,
    )
    text_body = render_plain_text_newsletter(
        nl_meta["title"],
        nl_meta["executive_summary"],
        selected,
        pub_date,
    )

    # Mandatory human approval gate: always saved as PENDING_APPROVAL
    newsletter_id = db.save_newsletter(
        title=nl_meta["title"],
        subject=nl_meta["subject"],
        html_content=html_body,
        plain_text_content=text_body,
        status="PENDING_APPROVAL",
    )
    db.update_setting("last_successful_run", utc_now_iso())
    logger.info("Newsletter #%d saved as PENDING_APPROVAL. Administrator must review before sending.", newsletter_id)
    return newsletter_id


if __name__ == "__main__":
    run_ieas_pipeline(use_crewai=not DEMO_MODE)
