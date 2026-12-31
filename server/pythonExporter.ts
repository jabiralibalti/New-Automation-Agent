import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import type { PythonFileNode } from '../src/types/ieas.ts';

const PYTHON_ROOT = path.resolve(process.cwd(), 'python_project');

const FILE_DESCRIPTIONS: Record<string, string> = {
  'app.py': '7-page Streamlit Admin Dashboard with Plotly charts, newsletter preview, and mandatory approval center.',
  'main.py': 'CLI runner for executing the 6-agent CrewAI pipeline and saving drafts for approval.',
  'requirements.txt': 'Compatible open-source Python dependencies (CrewAI, LiteLLM, Ollama, Streamlit, Plotly, Feedparser).',
  'README.md': 'Complete beginner-friendly Windows setup guide covering Python, Ollama, CrewAI, Gmail SMTP, and Task Scheduler.',
  '.env.example': 'Environment variable template for Ollama, Gmail SMTP App Password, and optional Gemini fallback.',
  '.gitignore': 'Excludes .env, SQLite data files, logs, and virtual environments from GitHub.',
  'config/settings.py': 'Central configuration, 20 industries list, Ollama/LiteLLM settings, and safe defaults.',
  'database/models.py': 'Dataclasses for Innovations, Subscribers, Newsletters, Email Logs, Research Sources, and Settings.',
  'database/db.py': 'SQLite schema initialization, transactions, duplicate prevention, approval hashing, and idempotency helpers.',
  'tools/source_registry.py': 'Registry of 18 configured research platforms with verified public RSS URLs and feed metadata.',
  'tools/rss_collector.py': 'Safe RSS feed collector using feedparser with timeouts and graceful source error handling.',
  'tools/web_scraper.py': 'robots.txt-respecting BeautifulSoup extractor for permitted public webpages only.',
  'tools/deduplication.py': 'Normalized URL and title similarity deduplication utilities.',
  'agents/research_agent.py': 'CrewAI Agent 1: Multi-Industry Innovation Researcher.',
  'agents/analyst_agent.py': 'CrewAI Agent 2: Technology and Innovation Analyst.',
  'agents/verification_agent.py': 'CrewAI Agent 3: Research Verification Specialist.',
  'agents/trend_agent.py': 'CrewAI Agent 4: Emerging Technology Intelligence Analyst (0-100 scoring).',
  'agents/newsletter_agent.py': 'CrewAI Agent 5: Professional Newsletter Writer.',
  'agents/quality_agent.py': 'CrewAI Agent 6: Newsletter Quality Assurance Specialist.',
  'tasks/research_task.py': 'CrewAI Task 1: Collect and organize recent innovations from configured sources.',
  'tasks/analysis_task.py': 'CrewAI Task 2: Analyze problem solved, mechanics, applications, pros/cons.',
  'tasks/verification_task.py': 'CrewAI Task 3: Verify source credibility, dates, and maturity classifications.',
  'tasks/ranking_task.py': 'CrewAI Task 4: Score and rank innovations from 0 to 100 with rationale.',
  'tasks/newsletter_task.py': 'CrewAI Task 5: Generate HTML & plain-text newsletter and run QA checklist.',
  'email_service/templates.py': 'Professional responsive HTML and plain-text newsletter templates with unsubscribe link.',
  'email_service/sender.py': 'Gmail SMTP sender with privacy-preserving individual delivery, demo simulation, and retry handling.',
  'approval/approval_manager.py': 'Mandatory human approval workflow enforcing content hashing, status transitions, and final confirmation.',
  'automation/scheduler.py': 'Standalone scheduled research worker (Windows Task Scheduler compatible) — never sends subscriber emails.',
  'tests/test_ieas.py': 'Automated pytest/unittest suite covering DB init, deduplication, approval lock, and duplicate-send prevention.',
  'data/.gitkeep': 'Keeps the local SQLite database directory tracked in Git.',
};

function walkDir(dir: string, baseDir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(full, baseDir, out);
    } else {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      out.push(rel);
    }
  }
  return out;
}

export function listPythonProjectFiles(): PythonFileNode[] {
  const files = walkDir(PYTHON_ROOT, PYTHON_ROOT).sort();
  return files.map((relPath) => {
    const full = path.join(PYTHON_ROOT, relPath);
    const stat = fs.statSync(full);
    const parts = relPath.split('/');
    const name = parts[parts.length - 1];
    const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : '/';
    return {
      path: relPath,
      folder,
      name,
      size: stat.size,
      description: FILE_DESCRIPTIONS[relPath] || 'Python package module for IEAS.',
    };
  });
}

export function readPythonProjectFile(relPath: string): { path: string; content: string; description: string } | null {
  const normalized = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/\\/g, '/');
  const full = path.resolve(PYTHON_ROOT, normalized);
  if (!full.startsWith(PYTHON_ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    return null;
  }
  return {
    path: normalized,
    content: fs.readFileSync(full, 'utf-8'),
    description: FILE_DESCRIPTIONS[normalized] || 'Python package module for IEAS.',
  };
}

export async function buildPythonProjectZip(): Promise<Buffer> {
  const zip = new JSZip();
  const rootFolder = zip.folder('Innovation-Email-Automation-System');
  if (!rootFolder) throw new Error('Unable to initialize zip archive');

  const files = walkDir(PYTHON_ROOT, PYTHON_ROOT).sort();
  for (const relPath of files) {
    const full = path.join(PYTHON_ROOT, relPath);
    rootFolder.file(relPath, fs.readFileSync(full));
  }
  return await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
