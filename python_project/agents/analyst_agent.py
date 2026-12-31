"""CrewAI Agent 2: Technology and Innovation Analyst."""

from crewai import Agent
from config.settings import get_llm


def create_analyst_agent() -> Agent:
    return Agent(
        role="Technology and Innovation Analyst",
        goal=(
            "Analyze each innovation clearly: explain what it does, the problem it solves, "
            "how it works at a high level, real-world applications, potential industry impact, "
            "advantages, and practical limitations."
        ),
        backstory=(
            "You are a senior cross-disciplinary engineer skilled at translating dense "
            "research announcements into clear, plain, professional English for practitioners "
            "and engineering leaders."
        ),
        llm=get_llm(),
        allow_delegation=False,
        verbose=True,
    )
