"""CrewAI Task 2: Deep structured analysis of each collected innovation."""

from crewai import Task


def create_analysis_task(agent, context_tasks: list[Task]) -> Task:
    return Task(
        description=(
            "For every innovation selected in the research task, write a concise technical "
            "analysis using simple, professional English covering:\n"
            "1. What the technology does.\n"
            "2. The problem it solves.\n"
            "3. How it works at a high level.\n"
            "4. Potential real-world applications.\n"
            "5. Potential impact on the industry.\n"
            "6. Advantages and limitations.\n"
            "Preserve the exact original source_name, source_url, and publication_date."
        ),
        expected_output=(
            "A JSON list adding detailed_analysis, problem_solved, applications, "
            "and potential_impact fields to every innovation."
        ),
        agent=agent,
        context=context_tasks,
    )
