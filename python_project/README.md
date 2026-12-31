# Innovation Email Automation System (IEAS)

A free-first, local-first multi-agent AI project that discovers emerging innovations across 20 industries, verifies original sources, scores trends, generates professional HTML & plain-text newsletters, and **always requires explicit administrator approval before sending any email**.

## Architecture

1. **Research Sources (`tools/`)**: Collects recent articles from verified public RSS feeds (`feedparser`) and respects `robots.txt` for permitted webpages (`BeautifulSoup`).
2. **Database (`database/`)**: Local **SQLite** database (`data/ieas.db`) with normalized URL duplicate prevention, consent timestamps, and delivery logs.
3. **6-Agent CrewAI Pipeline (`agents/`, `tasks/`)**: Orchestrated sequentially with **CrewAI** connected to local **Ollama** via **LiteLLM** (zero paid API keys required).
   - Industry Research Agent
   - Innovation Analyst Agent
   - Fact Verification Agent
   - Trend Intelligence Agent (0–100 score)
   - Newsletter Writer Agent
   - Quality Control Agent
4. **Mandatory Approval Gate (`approval/approval_manager.py`)**: Every generated newsletter is saved with status `PENDING_APPROVAL` and a SHA-256 content hash. Editing a draft resets approval. No scheduled job or agent can ever send subscriber emails.
5. **Email Service (`email_service/`)**: Gmail SMTP individual delivery using a Gmail App Password stored only in `.env`, plus safe **Demo Simulation Mode**.
6. **Dashboard (`app.py`)**: 7-page **Streamlit** + **Plotly** admin dashboard.

---

## Step-by-Step Windows Setup (Beginner Friendly)

### 1. Install Python (3.11 or 3.12)
Download Python from https://www.python.org/downloads/windows/. During installation, check **"Add Python to PATH"**.

### 2. Install Ollama (Free Local AI)
1. Download Ollama for Windows from https://ollama.com/download.
2. Install it and open PowerShell or Command Prompt.
3. Pull a lightweight local model:
   ```powershell
   ollama pull llama3.2
   ```
4. Verify it responds:
   ```powershell
   ollama list
   ```

### 3. Create Virtual Environment & Install Dependencies
Inside the `Innovation-Email-Automation-System` folder:
```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

### 4. Configure Environment Variables (`.env`)
Copy `.env.example` to `.env`:
```powershell
copy .env.example .env
```
Edit `.env` in Notepad:
- Keep `AI_PROVIDER=ollama` and `OLLAMA_MODEL=llama3.2`.
- Keep `DEMO_MODE=true` while testing so no real emails are sent.
- Change `ADMIN_PASSWORD` to a strong password.

### 5. Optional: Configure Gmail SMTP App Password
Only when you are ready to send real emails:
1. Enable **2-Step Verification** on your Google Account.
2. Go to **Google Account → Security → App passwords**.
3. Generate a 16-character App Password for "Mail".
4. Paste it into `.env`:
   ```env
   SMTP_USERNAME=your_address@gmail.com
   SMTP_PASSWORD=your_16_char_app_password
   ADMIN_EMAIL=your_address@gmail.com
   DEMO_MODE=false
   ```

### 6. Run the Tests
```powershell
pytest -v
```

### 7. Launch the Streamlit Admin Dashboard
```powershell
streamlit run app.py
```
Sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD` from `.env`.

### 8. Run the Research Pipeline Manually
```powershell
python main.py
```
This collects innovations, runs CrewAI agents locally via Ollama, and saves a newsletter draft with status `PENDING_APPROVAL`. It **never** sends emails automatically.

### 9. Schedule Daily Research with Windows Task Scheduler
1. Open **Task Scheduler** → **Create Basic Task**.
2. Name it `IEAS Daily Research`, choose **Daily** (e.g., 08:00 AM).
3. Action: **Start a program**
   - Program/script: `C:\path\to\Innovation-Email-Automation-System\.venv\Scripts\python.exe`
   - Add arguments: `automation\scheduler.py`
   - Start in: `C:\path\to\Innovation-Email-Automation-System`
4. Your computer must be powered on and connected to the internet at the scheduled time.
5. Note: GitHub Actions cannot reach a locally running Ollama instance on your PC; cloud scheduling would require separately hosted model inference.

---

## Troubleshooting

- **Ollama connection error**: Ensure the Ollama desktop app is running (`http://localhost:11434`).
- **RSS feed timeout**: Some sites occasionally rate-limit or drop feeds; IEAS skips unavailable sources gracefully and logs a warning.
- **Gmail SMTP authentication failed**: Confirm you are using a 16-character **App Password**, not your regular Gmail password.
- **Newsletter blocked from sending**: Confirm you reviewed the exact draft in the **Email Approval Center**, checked the final confirmation box, and did not edit the draft afterward without re-reviewing.
