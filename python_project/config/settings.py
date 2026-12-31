"""
Central configuration for the Innovation Email Automation System (IEAS).
All secrets are loaded strictly from environment variables (.env).
"""

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

# Supported research industries (administrator can toggle each one)
ALL_INDUSTRIES = [
    "Electrical Engineering",
    "Mechanical Engineering",
    "Civil Engineering",
    "Software Engineering",
    "Artificial Intelligence and Machine Learning",
    "Agriculture and AgriTech",
    "Robotics and Automation",
    "Renewable Energy",
    "Healthcare Technology",
    "Biotechnology",
    "Aerospace and Aviation",
    "Automotive Technology",
    "Construction Technology",
    "Environmental Technology",
    "Manufacturing and Industrial Automation",
    "Telecommunications",
    "Cybersecurity",
    "Internet of Things (IoT)",
    "Semiconductor Technology",
    "Other Emerging Industries",
]

# AI Provider (Default: Ollama running locally for free)
AI_PROVIDER = os.getenv("AI_PROVIDER", "ollama").strip().lower()
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip()
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2").strip()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()

# Gmail SMTP settings (never hardcoded, never displayed in UI or logs)
SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "").strip()
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "").replace(" ", "").strip()
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "").strip()

# Dashboard admin credentials
ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin").strip()
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "change_me").strip()

# Paths & modes
DATABASE_PATH = str(BASE_DIR / os.getenv("DATABASE_PATH", "data/ieas.db"))
DEMO_MODE = os.getenv("DEMO_MODE", "true").strip().lower() in {"1", "true", "yes"}
APP_BASE_URL = os.getenv("APP_BASE_URL", "http://localhost:8501").strip().rstrip("/")
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").strip().upper()

# HTTP safety defaults
REQUEST_TIMEOUT_SECONDS = 12
USER_AGENT = "IEAS-Research-Bot/1.0 (+educational-local-tool)"


def get_llm():
    """
    Build a CrewAI LLM instance pointing to local Ollama via LiteLLM by default.
    Falls back to Gemini ONLY if the user explicitly configures AI_PROVIDER=gemini
    and supplies GEMINI_API_KEY.
    """
    from crewai import LLM

    if AI_PROVIDER == "gemini" and GEMINI_API_KEY:
        return LLM(
            model="gemini/gemini-2.5-flash",
            api_key=GEMINI_API_KEY,
            temperature=0.2,
        )

    # Default free local model through Ollama + LiteLLM
    model_name = OLLAMA_MODEL if OLLAMA_MODEL.startswith("ollama/") else f"ollama/{OLLAMA_MODEL}"
    return LLM(
        model=model_name,
        base_url=OLLAMA_BASE_URL,
        temperature=0.2,
    )
