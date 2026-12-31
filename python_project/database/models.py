"""
Data models (dataclasses) used across database, agents, and UI modules.
"""

from dataclasses import dataclass, field
from typing import Optional


@dataclass
class Innovation:
    title: str
    industry: str
    description: str
    source_name: str
    source_url: str
    publication_date: str
    collection_date: str
    detailed_analysis: str = ""
    problem_solved: str = ""
    applications: str = ""
    potential_impact: str = ""
    verification_status: str = "Needs Review"
    trend_score: int = 50
    importance_level: str = "Moderate"
    id: Optional[int] = None


@dataclass
class Subscriber:
    name: str
    email: str
    subscription_status: str = "active"
    consent_timestamp: str = ""
    subscription_date: str = ""
    preferred_industries: list[str] = field(default_factory=list)
    id: Optional[int] = None


@dataclass
class Newsletter:
    title: str
    subject: str
    html_content: str
    plain_text_content: str
    created_at: str
    approval_status: str = "PENDING_APPROVAL"
    content_hash: str = ""
    approved_by: Optional[str] = None
    approved_at: Optional[str] = None
    approved_hash: Optional[str] = None
    sent_at: Optional[str] = None
    id: Optional[int] = None
