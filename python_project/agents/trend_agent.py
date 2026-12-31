"""CrewAI Agent 4: Emerging Technology Intelligence Analyst."""

from crewai import Agent
from config.settings import get_llm


def create_trend_agent() -> Agent:
    return Agent(
        role="Emerging Technology Intelligence Analyst",
        goal=(
            "Score each verified innovation from 0 to 100 based on recency, significance, "
            "potential industry impact, source credibility, practical applications, and "
            "documented evidence of interest. Explain each score concisely."
        ),
        backstory=(
            "You specialize in objective technology forecasting. You refuse to call a "
            "development 'globally trending' without concrete supporting evidence."
        ),
        llm=get_llm(),
        allow_delegation=False,
        verbose=True,
    )
