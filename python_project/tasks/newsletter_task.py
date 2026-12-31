"""CrewAI Task 5: Draft and QA the newsletter strictly for human approval."""

from crewai import Task


def create_newsletter_task(writer_agent, context_tasks: list[Task], publication_date: str) -> Task:
    return Task(
        description=(
            f"Write an executive summary (3-4 sentences) and a concise, compelling email subject line "
            f"for the IEAS Innovation Briefing dated {publication_date}.\n"
            "Rules:\n"
            "- Reference ONLY the verified ranked innovations provided.\n"
            "- Never invent facts, dates, or URLs.\n"
            "- Never include subscriber emails or personal data.\n"
            "- Return JSON with keys: title, subject, executive_summary."
        ),
        expected_output="A JSON object with keys: title, subject, executive_summary.",
        agent=writer_agent,
        context=context_tasks,
    )


def create_quality_review_task(quality_agent, context_tasks: list[Task]) -> Task:
    return Task(
        description=(
            "Inspect the drafted newsletter JSON and ranked innovations list:\n"
            "1. Check spelling, clarity, and professional tone.\n"
            "2. Confirm zero duplicate stories and zero unsupported claims.\n"
            "3. Confirm zero subscriber email addresses appear in the text.\n"
            "4. Return the cleaned final JSON object with keys: title, subject, executive_summary, qa_notes."
        ),
        expected_output="A validated JSON object ready to be saved with status PENDING_APPROVAL.",
        agent=quality_agent,
        context=context_tasks,
    )
