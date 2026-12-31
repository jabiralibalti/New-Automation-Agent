"""CrewAI Task 4: Score and rank innovations from 0 to 100."""

from crewai import Task


def create_ranking_task(agent, context_tasks: list[Task], max_innovations: int = 8) -> Task:
    return Task(
        description=(
            "Evaluate each verified innovation using:\n"
            "- Recency (0-20)\n"
            "- Source credibility (0-20)\n"
            "- Innovation significance (0-20)\n"
            "- Potential industry impact (0-20)\n"
            "- Practical applications and documented evidence (0-20)\n\n"
            f"Assign an integer trend_score (0-100), importance_level ('Critical', 'High', "
            f"'Moderate', or 'Emerging'), sort descending, and select up to {max_innovations} top items."
        ),
        expected_output=(
            "A ranked JSON list containing trend_score (0-100), importance_level, and a brief "
            "rationale alongside each innovation's verified fields."
        ),
        agent=agent,
        context=context_tasks,
    )
