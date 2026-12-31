"""
Configurable registry of official, publicly accessible innovation research platforms.
Platforms without verified official RSS feeds are explicitly marked with rss_url=None.
"""

from database.db import IEASDatabase

DEFAULT_SOURCES = [
    # General Technology & Research
    {"source_name": "ScienceDaily", "source_url": "https://www.sciencedaily.com/", "rss_url": "https://www.sciencedaily.com/rss/all.xml", "industry": "Other Emerging Industries", "is_active": 1},
    {"source_name": "Phys.org", "source_url": "https://phys.org/", "rss_url": "https://phys.org/rss-feed/", "industry": "Electrical Engineering", "is_active": 1},
    {"source_name": "MIT Technology Review", "source_url": "https://www.technologyreview.com/", "rss_url": "https://www.technologyreview.com/feed/", "industry": "Artificial Intelligence and Machine Learning", "is_active": 1},
    {"source_name": "Hacker News", "source_url": "https://news.ycombinator.com/", "rss_url": "https://hnrss.org/frontpage", "industry": "Software Engineering", "is_active": 1},
    {"source_name": "Google Trends", "source_url": "https://trends.google.com/trends/", "rss_url": "https://trends.google.com/trending/rss?geo=US", "industry": "Other Emerging Industries", "is_active": 0},
    # Software & AI
    {"source_name": "arXiv (CS.AI)", "source_url": "https://arxiv.org/", "rss_url": "https://rss.arxiv.org/rss/cs.AI", "industry": "Artificial Intelligence and Machine Learning", "is_active": 1},
    {"source_name": "Hugging Face Blog", "source_url": "https://huggingface.co/", "rss_url": "https://huggingface.co/blog/feed.xml", "industry": "Artificial Intelligence and Machine Learning", "is_active": 1},
    {"source_name": "GitHub Trending", "source_url": "https://github.com/trending", "rss_url": None, "industry": "Software Engineering", "is_active": 0},
    {"source_name": "Papers with Code", "source_url": "https://paperswithcode.com/", "rss_url": None, "industry": "Artificial Intelligence and Machine Learning", "is_active": 0},
    # Electrical & Electronics
    {"source_name": "IEEE Spectrum", "source_url": "https://spectrum.ieee.org/", "rss_url": "https://spectrum.ieee.org/feeds/feed.rss", "industry": "Electrical Engineering", "is_active": 1},
    {"source_name": "IEEE", "source_url": "https://www.ieee.org/", "rss_url": None, "industry": "Semiconductor Technology", "is_active": 0},
    # Agriculture
    {"source_name": "FAO", "source_url": "https://www.fao.org/", "rss_url": "https://www.fao.org/feeds/fao-newsroom-rss/en/", "industry": "Agriculture and AgriTech", "is_active": 1},
    {"source_name": "CGIAR", "source_url": "https://www.cgiar.org/", "rss_url": None, "industry": "Agriculture and AgriTech", "is_active": 0},
    # Aerospace & Space
    {"source_name": "NASA", "source_url": "https://www.nasa.gov/", "rss_url": "https://www.nasa.gov/news-release/feed/", "industry": "Aerospace and Aviation", "is_active": 1},
    {"source_name": "ESA", "source_url": "https://www.esa.int/", "rss_url": "https://www.esa.int/rssfeed/Our_Activities/Space_News", "industry": "Aerospace and Aviation", "is_active": 1},
    # Engineering & Energy
    {"source_name": "International Energy Agency", "source_url": "https://www.iea.org/", "rss_url": "https://www.iea.org/rss/news.xml", "industry": "Renewable Energy", "is_active": 1},
    {"source_name": "ASME", "source_url": "https://www.asme.org/", "rss_url": None, "industry": "Mechanical Engineering", "is_active": 0},
    {"source_name": "Engineering News-Record", "source_url": "https://www.enr.com/", "rss_url": None, "industry": "Civil Engineering", "is_active": 0},
]


def seed_research_sources(db: IEASDatabase) -> None:
    """Populate the research_sources SQLite table if entries are missing."""
    with db.connect() as conn:
        for src in DEFAULT_SOURCES:
            conn.execute(
                """
                INSERT OR IGNORE INTO research_sources (source_name, source_url, rss_url, industry, is_active)
                VALUES (?, ?, ?, ?, ?)
                """,
                (src["source_name"], src["source_url"], src["rss_url"], src["industry"], src["is_active"]),
            )


def get_active_sources(db: IEASDatabase) -> list[dict]:
    with db.connect() as conn:
        rows = conn.execute(
            "SELECT * FROM research_sources WHERE is_active = 1 AND rss_url IS NOT NULL"
        ).fetchall()
        return [dict(r) for r in rows]


def get_all_sources(db: IEASDatabase) -> list[dict]:
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM research_sources ORDER BY source_name ASC").fetchall()
        return [dict(r) for r in rows]


def set_source_active(db: IEASDatabase, source_id: int, active: bool) -> None:
    with db.connect() as conn:
        conn.execute(
            "UPDATE research_sources SET is_active = ? WHERE id = ?",
            (1 if active else 0, source_id),
        )
