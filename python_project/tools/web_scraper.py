"""
Permitted public webpage extractor that checks robots.txt before fetching.
Never bypasses authentication, CAPTCHAs, or paywalls.
"""

from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup

from config.settings import REQUEST_TIMEOUT_SECONDS, USER_AGENT


def is_allowed_by_robots(url: str, user_agent: str = USER_AGENT) -> bool:
    """Check site robots.txt policy prior to fetching a public page."""
    try:
        parsed = urlparse(url)
        robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
        rp = RobotFileParser()
        rp.set_url(robots_url)
        rp.read()
        return rp.can_fetch(user_agent, url)
    except Exception:
        # Fail closed when robots.txt cannot be verified
        return False


def fetch_public_excerpt(url: str, max_chars: int = 800) -> str:
    """Extract clean summary text from a permitted public webpage."""
    if not url.startswith(("http://", "https://")):
        return ""
    if not is_allowed_by_robots(url):
        return ""

    resp = requests.get(
        url,
        headers={"User-Agent": USER_AGENT},
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header"]):
        tag.decompose()
    paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all("p")]
    combined = " ".join(p for p in paragraphs if len(p) > 40)
    return combined[:max_chars]
