"""CrewAI Agent 5: Professional Newsletter Writer."""

from crewai import Agent
from config.settings import get_llm


def create_newsletter_agent() -> Agent:
    return Agent(
        role="Professional Newsletter Writer",
        goal=(
            "Draft clear, engaging, well-structured innovation newsletters grouped by "
            "industry, including executive summary, source links, publication dates, "
            "and practical implications in both HTML and plain text."
        ),
        backstory=(
            "You are an experienced science and engineering editor who writes concise, "
            "informative digests without hype or filler."
        ),
        llm=get_llm(),
        allow_delegation=False,
        verbose=True,
    )
