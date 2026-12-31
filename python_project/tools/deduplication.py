"""
URL normalization and title similarity utilities for duplicate prevention.
"""

import re
from difflib import SequenceMatcher
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

TRACKING_PARAMS = {
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "ref",
    "fbclid",
    "gclid",
}


def normalize_url(raw_url: str) -> str:
    """Return a canonical lowercase URL with tracking parameters removed."""
    try:
        parsed = urlparse(raw_url.strip())
        clean_query = [
            (k, v)
            for k, v in parse_qsl(parsed.query, keep_blank_values=False)
            if k.lower() not in TRACKING_PARAMS
        ]
        netloc = parsed.netloc.lower()
        if netloc.startswith("www."):
            netloc = netloc[4:]
        path = parsed.path.rstrip("/") or "/"
        return urlunparse((parsed.scheme.lower() or "https", netloc, path, "", urlencode(clean_query), ""))
    except Exception:
        return raw_url.strip().lower()


def clean_title(title: str) -> str:
    return re.sub(r"[^a-z0-9\s]", "", title.lower()).strip()


def is_similar_title(title_a: str, title_b: str, threshold: float = 0.80) -> bool:
    """Return True if two innovation titles are likely duplicates."""
    a, b = clean_title(title_a), clean_title(title_b)
    if not a or not b:
        return False
    return SequenceMatcher(None, a, b).ratio() >= threshold


def deduplicate_articles(articles: list[dict], existing_urls: set[str] | None = None) -> list[dict]:
    """Filter duplicate entries using canonical URL and title similarity."""
    seen_urls = set(existing_urls or set())
    seen_titles: list[str] = []
    unique: list[dict] = []

    for article in articles:
        url = normalize_url(article.get("source_url", ""))
        title = article.get("title", "")
        if not url or url in seen_urls:
            continue
        if any(is_similar_title(title, prev) for prev in seen_titles):
            continue
        seen_urls.add(url)
        seen_titles.append(title)
        unique.append(article)

    return unique
