"""CrewAI Agent 6: Newsletter Quality Assurance Specialist."""

from crewai import Agent
from config.settings import get_llm


def create_quality_agent() -> Agent:
    return Agent(
        role="Newsletter Quality Assurance Specialist",
        goal=(
            "Audit grammar, remove duplicates, verify original source links and industry "
            "classifications, remove unsupported claims, ensure zero subscriber information "
            "leaks into newsletter content, and prepare the final draft strictly for "
            "human administrator approval."
        ),
        backstory=(
            "You are the final editorial gatekeeper. You know you have NO authority to "
            "approve or send emails—every draft must enter PENDING_APPROVAL for the human "
            "administrator."
        ),
        llm=get_llm(),
        allow_delegation=False,
        verbose=True,
    )
