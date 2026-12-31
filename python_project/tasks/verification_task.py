"""CrewAI Task 3: Fact verification and maturity classification."""

from crewai import Task


def create_verification_task(agent, context_tasks: list[Task]) -> Task:
    return Task(
        description=(
            "Verify every innovation record produced in the analysis stage:\n"
            "- Confirm original source_url is present and matches an http/https URL.\n"
            "- Confirm publication_date is present and never invented.\n"
            "- Classify maturity strictly as one of: 'Verified Research', "
            "'Published Announcement', 'Prototype Reported', 'Commercially Available', or 'Needs Review'.\n"
            "- Remove any invented statistics or unsupported claims."
        ),
        expected_output=(
            "A JSON list preserving all verified records with an updated verification_status field."
        ),
        agent=agent,
        context=context_tasks,
    )
