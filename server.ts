import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  ALL_INDUSTRIES,
  type DashboardSummary,
  type Newsletter,
  type Subscriber,
} from './src/types/ieas.ts';
import {
  computeContentHash,
  loadDb,
  renderNewsletterHtml,
  renderNewsletterPlainText,
  saveDb,
} from './server/db.ts';
import { runResearchPipeline } from './server/pipeline.ts';
import {
  dispatchApprovedNewsletter,
  GmailAuthError,
  isSmtpConfigured,
  sendAdminTestEmail,
  verifySmtpConnection,
} from './server/mailer.ts';
import {
  buildPythonProjectZip,
  listPythonProjectFiles,
  readPythonProjectFile,
} from './server/pythonExporter.ts';

const PORT = Number(process.env.PORT || '3000');

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // ── Dashboard summary ───────────────────────────────────────────
  app.get('/api/dashboard', (_req, res) => {
    const db = loadDb();
    const today = new Date().toISOString().slice(0, 10);
    const collectedToday = db.innovations.filter((i) => i.collection_date.startsWith(today)).length;
    const verified = db.innovations.filter(
      (i) => i.verification_status === 'Verified Research' || i.verification_status === 'Commercially Available'
    ).length;
    const pendingQueue = db.newsletters.filter((n) => n.approval_status === 'PENDING_APPROVAL');
    const activeSubs = db.subscribers.filter((s) => s.subscription_status === 'active').length;
    const totalSent = db.email_logs.filter((l) => l.delivery_status === 'SENT' || l.delivery_status === 'SIMULATED').length;
    const avgScore =
      db.innovations.length > 0
        ? Math.round(db.innovations.reduce((sum, i) => sum + i.trend_score, 0) / db.innovations.length)
        : 0;
    const industriesCovered = new Set(db.innovations.map((i) => i.industry)).size;

    const summary: DashboardSummary = {
      total_innovations: db.innovations.length,
      collected_today: collectedToday,
      industries_covered: industriesCovered,
      verified_innovations: verified,
      pending_newsletters: pendingQueue.length,
      active_subscribers: activeSubs,
      total_emails_sent: totalSent,
      avg_trend_score: avgScore,
      smtp_configured: isSmtpConfigured(),
      recent_runs: db.research_runs.slice(0, 6),
      recent_innovations: db.innovations.slice(0, 6),
      pending_queue: pendingQueue,
    };
    res.json(summary);
  });

  // ── Innovations & Research Pipeline ─────────────────────────────
  app.get('/api/innovations', (req, res) => {
    const db = loadDb();
    let list = [...db.innovations];
    const search = String(req.query.search || '').trim().toLowerCase();
    const industry = String(req.query.industry || '').trim();
    const verification = String(req.query.verification || '').trim();
    const minScore = Number(req.query.minScore || '0');
    const sortBy = String(req.query.sortBy || 'score_desc');

    if (search) {
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(search) ||
          i.description.toLowerCase().includes(search) ||
          i.source_name.toLowerCase().includes(search)
      );
    }
    if (industry && industry !== 'All') {
      list = list.filter((i) => i.industry === industry);
    }
    if (verification && verification !== 'All') {
      list = list.filter((i) => i.verification_status === verification);
    }
    if (!Number.isNaN(minScore) && minScore > 0) {
      list = list.filter((i) => i.trend_score >= minScore);
    }

    if (sortBy === 'date_desc') {
      list.sort((a, b) => b.publication_date.localeCompare(a.publication_date));
    } else if (sortBy === 'title_asc') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      list.sort((a, b) => b.trend_score - a.trend_score);
    }

    res.json({ innovations: list, total: list.length });
  });

  app.post('/api/research/run', async (req, res) => {
    const db = loadDb();
    const mode = req.body?.mode === 'live_rss' || req.body?.mode === 'demo_seed' ? req.body.mode : undefined;
    const maxPerSource = Number(req.body?.maxPerSource) || undefined;
    const selectedSourceIds = Array.isArray(req.body?.selectedSourceIds)
      ? req.body.selectedSourceIds.map(Number).filter(Boolean)
      : undefined;

    try {
      const result = await runResearchPipeline(db, { mode, maxPerSource, selectedSourceIds });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Research pipeline error' });
    }
  });

  app.get('/api/research/runs', (_req, res) => {
    const db = loadDb();
    res.json({ runs: db.research_runs });
  });

  // ── Industry Intelligence Analytics ─────────────────────────────
  app.get('/api/intelligence', (_req, res) => {
    const db = loadDb();
    const industryMap = new Map<string, { count: number; totalScore: number; verified: number }>();
    const sourceMap = new Map<string, number>();
    const verificationMap = new Map<string, number>();
    const dailyMap = new Map<string, number>();

    for (const item of db.innovations) {
      const ind = industryMap.get(item.industry) ?? { count: 0, totalScore: 0, verified: 0 };
      ind.count += 1;
      ind.totalScore += item.trend_score;
      if (item.verification_status === 'Verified Research' || item.verification_status === 'Commercially Available') {
        ind.verified += 1;
      }
      industryMap.set(item.industry, ind);

      sourceMap.set(item.source_name, (sourceMap.get(item.source_name) ?? 0) + 1);
      verificationMap.set(item.verification_status, (verificationMap.get(item.verification_status) ?? 0) + 1);
      dailyMap.set(item.publication_date, (dailyMap.get(item.publication_date) ?? 0) + 1);
    }

    const byIndustry = Array.from(industryMap.entries())
      .map(([industry, stats]) => ({
        industry,
        shortName: industry.length > 22 ? `${industry.slice(0, 20)}...` : industry,
        count: stats.count,
        avgScore: Math.round(stats.totalScore / stats.count),
        verified: stats.verified,
      }))
      .sort((a, b) => b.count - a.count || b.avgScore - a.avgScore);

    const bySource = Array.from(sourceMap.entries())
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count);

    const byVerification = Array.from(verificationMap.entries()).map(([status, count]) => ({ status, count }));

    const timeline = Array.from(dailyMap.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const topInnovations = [...db.innovations].sort((a, b) => b.trend_score - a.trend_score).slice(0, 8);

    res.json({ byIndustry, bySource, byVerification, timeline, topInnovations });
  });

  // ── Research Sources Registry ───────────────────────────────────
  app.get('/api/sources', (_req, res) => {
    const db = loadDb();
    res.json({ sources: db.research_sources });
  });

  app.patch('/api/sources/:id', (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const source = db.research_sources.find((s) => s.id === id);
    if (!source) return res.status(404).json({ error: 'Source not found' });

    if (typeof req.body?.is_active === 'boolean') {
      source.is_active = req.body.is_active;
    }
    if (typeof req.body?.rss_url === 'string') {
      const trimmed = req.body.rss_url.trim();
      source.rss_url = trimmed || null;
      source.feed_type = trimmed ? 'rss' : 'web_only';
    }
    saveDb(db);
    res.json({ source });
  });

  // ── Subscribers Management ──────────────────────────────────────
  app.get('/api/subscribers', (req, res) => {
    const db = loadDb();
    const search = String(req.query.search || '').trim().toLowerCase();
    let list = [...db.subscribers];
    if (search) {
      list = list.filter(
        (s) => s.name.toLowerCase().includes(search) || s.email.toLowerCase().includes(search)
      );
    }
    res.json({ subscribers: list, active_count: db.subscribers.filter((s) => s.subscription_status === 'active').length });
  });

  app.post('/api/subscribers', (req, res) => {
    const db = loadDb();
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const consented = req.body?.consent === true;
    const preferred = Array.isArray(req.body?.preferred_industries)
      ? req.body.preferred_industries.filter((i: unknown) => typeof i === 'string' && ALL_INDUSTRIES.includes(i))
      : [];

    if (!name) return res.status(400).json({ error: 'Subscriber name is required.' });
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email address is required.' });
    if (!consented) return res.status(400).json({ error: 'Explicit subscriber consent is mandatory.' });

    const duplicate = db.subscribers.some((s) => s.email.toLowerCase() === email);
    if (duplicate) return res.status(409).json({ error: 'A subscriber with this email already exists.' });

    db.counters.subscriber += 1;
    const now = new Date().toISOString();
    const subscriber: Subscriber = {
      id: db.counters.subscriber,
      name,
      email,
      subscription_status: 'active',
      consent_timestamp: now,
      subscription_date: now.slice(0, 10),
      preferred_industries: preferred,
    };
    db.subscribers.unshift(subscriber);
    saveDb(db);
    res.status(201).json({ subscriber });
  });

  app.post('/api/subscribers/import-csv', (req, res) => {
    const db = loadDb();
    const csvText = String(req.body?.csv || '');
    const defaultConsentConfirmed = req.body?.consent_confirmed === true;
    if (!defaultConsentConfirmed) {
      return res.status(400).json({ error: 'Please confirm that imported contacts have given explicit subscription consent.' });
    }
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      return res.status(400).json({ error: 'CSV content is empty.' });
    }

    const existingEmails = new Set(db.subscribers.map((s) => s.email.toLowerCase()));
    let added = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (i === 0 && line.toLowerCase().includes('email') && line.toLowerCase().includes('name')) {
        continue;
      }
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const name = cols[0] || '';
      const email = (cols[1] || '').toLowerCase();
      const industries = cols[2]
        ? cols[2]
            .split(';')
            .map((x) => x.trim())
            .filter((x) => ALL_INDUSTRIES.includes(x))
        : [];

      if (!name || !isValidEmail(email)) {
        errors.push(`Row ${i + 1}: invalid name or email`);
        skipped += 1;
        continue;
      }
      if (existingEmails.has(email)) {
        skipped += 1;
        continue;
      }
      db.counters.subscriber += 1;
      const now = new Date().toISOString();
      db.subscribers.unshift({
        id: db.counters.subscriber,
        name,
        email,
        subscription_status: 'active',
        consent_timestamp: now,
        subscription_date: now.slice(0, 10),
        preferred_industries: industries,
      });
      existingEmails.add(email);
      added += 1;
    }

    saveDb(db);
    res.json({ added, skipped, errors });
  });

  app.patch('/api/subscribers/:id', (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const sub = db.subscribers.find((s) => s.id === id);
    if (!sub) return res.status(404).json({ error: 'Subscriber not found' });

    const nextStatus = req.body?.subscription_status;
    if (nextStatus === 'active' || nextStatus === 'inactive' || nextStatus === 'unsubscribed') {
      sub.subscription_status = nextStatus;
    }
    if (Array.isArray(req.body?.preferred_industries)) {
      sub.preferred_industries = req.body.preferred_industries.filter((i: unknown) => typeof i === 'string' && ALL_INDUSTRIES.includes(i));
    }
    saveDb(db);
    res.json({ subscriber: sub });
  });

  app.post('/api/subscribers/unsubscribe', (req, res) => {
    const db = loadDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const sub = db.subscribers.find((s) => s.email.toLowerCase() === email);
    if (!sub) return res.status(404).json({ error: 'Subscriber email not found.' });
    sub.subscription_status = 'unsubscribed';
    saveDb(db);
    res.json({ subscriber: sub });
  });

  app.delete('/api/subscribers/:id', (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const idx = db.subscribers.findIndex((s) => s.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Subscriber not found' });
    db.subscribers.splice(idx, 1);
    saveDb(db);
    res.json({ deleted: true });
  });

  // ── Newsletters & Mandatory Approval Workflow ───────────────────
  app.get('/api/newsletters', (_req, res) => {
    const db = loadDb();
    res.json({
      newsletters: db.newsletters,
      email_logs: db.email_logs.slice(0, 100),
      active_subscriber_count: db.subscribers.filter((s) => s.subscription_status === 'active').length,
      smtp_configured: isSmtpConfigured(),
    });
  });

  app.post('/api/newsletters/generate', (req, res) => {
    const db = loadDb();
    const selectedIndustries: string[] =
      Array.isArray(req.body?.industries) && req.body.industries.length > 0
        ? req.body.industries
        : db.settings.enabled_industries;
    const maxCount = Math.min(20, Math.max(1, Number(req.body?.max_innovations) || db.settings.max_innovations_per_newsletter));
    const minScore = Number(req.body?.min_trend_score ?? db.settings.min_trend_score);
    const dateRangeDays = Math.max(1, Number(req.body?.date_range_days) || db.settings.date_range_days);
    const submitForApproval = req.body?.save_as_draft ? false : true;

    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() - dateRangeDays);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    let candidates = db.innovations
      .filter((i) => selectedIndustries.includes(i.industry))
      .filter((i) => i.trend_score >= minScore)
      .filter((i) => i.publication_date >= cutoffStr)
      .sort((a, b) => b.trend_score - a.trend_score);

    // Fallback to relaxed date range if strict cutoff produced 0 results
    if (candidates.length === 0) {
      candidates = db.innovations
        .filter((i) => selectedIndustries.includes(i.industry))
        .sort((a, b) => b.trend_score - a.trend_score);
    }

    const picked = candidates.slice(0, maxCount);
    if (picked.length === 0) {
      return res.status(400).json({ error: 'No collected innovations match the selected industries.' });
    }

    const pubDate = new Date().toISOString().slice(0, 10);
    const industriesCovered = Array.from(new Set(picked.map((i) => i.industry)));
    const customTitle = String(req.body?.title || '').trim() || `Cross-Industry Innovation Brief (${pubDate})`;
    const topHeadline = picked[0].title.length > 52 ? `${picked[0].title.slice(0, 49)}...` : picked[0].title;
    const subject = String(req.body?.subject || '').trim() || `IEAS Brief: ${topHeadline} (+${Math.max(0, picked.length - 1)} more)`;
    const executiveSummary = `Curated ${picked.length} high-priority developments across ${industriesCovered.length} industries (average trend score ${Math.round(picked.reduce((s, i) => s + i.trend_score, 0) / picked.length)}/100). Each entry passed source URL validation, deduplication, and quality control review. Human administrator approval is strictly required before distribution.`;

    const htmlContent = renderNewsletterHtml(customTitle, subject, executiveSummary, picked, pubDate);
    const plainContent = renderNewsletterPlainText(customTitle, executiveSummary, picked, pubDate);

    db.counters.newsletter += 1;
    const newsletter: Newsletter = {
      id: db.counters.newsletter,
      title: customTitle,
      subject,
      html_content: htmlContent,
      plain_text_content: plainContent,
      content_hash: computeContentHash(subject, htmlContent, plainContent),
      innovation_ids: picked.map((i) => i.id),
      industries_covered: industriesCovered,
      created_at: new Date().toISOString(),
      approval_status: submitForApproval ? 'PENDING_APPROVAL' : 'DRAFT',
      approved_by: null,
      approved_at: null,
      approved_hash: null,
      sent_at: null,
      rejected_reason: null,
    };

    db.newsletters.unshift(newsletter);
    saveDb(db);
    res.status(201).json({ newsletter });
  });

  app.patch('/api/newsletters/:id', (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const nl = db.newsletters.find((n) => n.id === id);
    if (!nl) return res.status(404).json({ error: 'Newsletter not found' });
    if (nl.approval_status === 'SENT' || nl.approval_status === 'SENDING') {
      return res.status(400).json({ error: 'Sent newsletters are locked and cannot be edited.' });
    }

    const nextSubject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : nl.subject;
    const nextTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : nl.title;
    const nextHtml = typeof req.body?.html_content === 'string' ? req.body.html_content : nl.html_content;
    const nextPlain = typeof req.body?.plain_text_content === 'string' ? req.body.plain_text_content : nl.plain_text_content;

    nl.subject = nextSubject || nl.subject;
    nl.title = nextTitle || nl.title;
    nl.html_content = nextHtml;
    nl.plain_text_content = nextPlain;
    nl.content_hash = computeContentHash(nl.subject, nl.html_content, nl.plain_text_content);

    // Security invariant: ANY edit invalidates previous approval and forces re-review
    nl.approved_by = null;
    nl.approved_at = null;
    nl.approved_hash = null;
    if (req.body?.submit_for_approval === true || nl.approval_status === 'APPROVED') {
      nl.approval_status = 'PENDING_APPROVAL';
    }

    saveDb(db);
    res.json({ newsletter: nl });
  });

  app.post('/api/newsletters/:id/reject', (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const nl = db.newsletters.find((n) => n.id === id);
    if (!nl) return res.status(404).json({ error: 'Newsletter not found' });
    if (nl.approval_status === 'SENT') {
      return res.status(400).json({ error: 'Cannot reject a newsletter that has already been sent.' });
    }

    nl.approval_status = 'REJECTED';
    nl.approved_by = null;
    nl.approved_at = null;
    nl.approved_hash = null;
    nl.rejected_reason = String(req.body?.reason || 'Rejected by administrator during review.').trim();
    saveDb(db);
    res.json({ newsletter: nl });
  });

  app.post('/api/newsletters/:id/submit', (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const nl = db.newsletters.find((n) => n.id === id);
    if (!nl) return res.status(404).json({ error: 'Newsletter not found' });
    if (nl.approval_status === 'SENT') {
      return res.status(400).json({ error: 'Newsletter has already been sent.' });
    }
    nl.approval_status = 'PENDING_APPROVAL';
    nl.rejected_reason = null;
    saveDb(db);
    res.json({ newsletter: nl });
  });

  app.post('/api/smtp/verify', async (_req, res) => {
    const result = await verifySmtpConnection();
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/newsletters/:id/test-email', async (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const nl = db.newsletters.find((n) => n.id === id);
    if (!nl) return res.status(404).json({ error: 'Newsletter not found' });

    const adminEmail = String(req.body?.admin_email || req.body?.sender_email || process.env.ADMIN_EMAIL || '').trim();
    if (!isValidEmail(adminEmail)) {
      return res.status(400).json({ error: 'Provide a valid administrator email address for the test send.' });
    }

    const gmailAccessToken = extractBearerToken(req.headers.authorization);
    const gmailSenderEmail = typeof req.body?.sender_email === 'string' ? req.body.sender_email.trim() : null;

    try {
      const result = await sendAdminTestEmail(nl, adminEmail, {
        allowSimulation: db.settings.demo_mode,
        gmailAccessToken,
        gmailSenderEmail,
      });
      res.json(result);
    } catch (err) {
      const status = err instanceof GmailAuthError ? err.status : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Test email failed' });
    }
  });

  // Strict human-approved distribution endpoint
  app.post('/api/newsletters/:id/approve-and-send', async (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const nl = db.newsletters.find((n) => n.id === id);
    if (!nl) return res.status(404).json({ error: 'Newsletter not found.' });

    if (nl.approval_status === 'SENT' || nl.approval_status === 'SENDING') {
      return res.status(409).json({ error: 'Duplicate send prevented: this newsletter is already sent or sending.' });
    }
    if (nl.approval_status !== 'PENDING_APPROVAL' && nl.approval_status !== 'APPROVED') {
      return res.status(400).json({ error: `Newsletter status "${nl.approval_status}" cannot be sent without pending approval.` });
    }
    if (req.body?.confirmed !== true) {
      return res.status(400).json({ error: 'Explicit final confirmation is required before sending.' });
    }
    const expectedHash = String(req.body?.expected_hash || '');
    if (!expectedHash || expectedHash !== nl.content_hash) {
      return res.status(409).json({
        error: 'Approval invalidated: newsletter content changed after preview. Refresh and review again before sending.',
      });
    }

    const recipients = db.subscribers.filter(
      (s) => s.subscription_status === 'active' && Boolean(s.consent_timestamp)
    );
    if (recipients.length === 0) {
      return res.status(400).json({ error: 'No active consenting subscribers found. Add a real email in Subscribers first.' });
    }

    const gmailAccessToken = extractBearerToken(req.headers.authorization);
    const gmailSenderEmail = typeof req.body?.sender_email === 'string' ? req.body.sender_email.trim() : null;
    const simulateOnly = db.settings.demo_mode === true || req.body?.simulate === true;

    if (!simulateOnly && !gmailAccessToken && !isSmtpConfigured()) {
      return res.status(401).json({
        error:
          'Connect your Gmail account by clicking "Sign in with Google" in the Approval Center before sending live emails. No emails were sent and this draft remains PENDING_APPROVAL.',
      });
    }

    const approver = String(req.body?.approved_by || gmailSenderEmail || 'Administrator').trim() || 'Administrator';
    const prevStatus = nl.approval_status;

    nl.approval_status = 'SENDING';
    nl.approved_by = approver;
    nl.approved_at = new Date().toISOString();
    nl.approved_hash = nl.content_hash;
    saveDb(db);

    try {
      const summary = await dispatchApprovedNewsletter(db, nl, recipients, {
        simulateOnly,
        gmailAccessToken,
        gmailSenderEmail,
      });
      res.json({
        newsletter: nl,
        delivery_summary: summary,
        mode: summary.mode,
      });
    } catch (err) {
      nl.approval_status = prevStatus;
      nl.approved_by = null;
      nl.approved_at = null;
      nl.approved_hash = null;
      saveDb(db);
      const status = err instanceof GmailAuthError ? err.status : 400;
      res.status(status).json({
        error: `${err instanceof Error ? err.message : 'Email sending error'}. Draft kept safely in PENDING_APPROVAL.`,
      });
    }
  });

  // ── Automation Settings ─────────────────────────────────────────
  app.get('/api/settings', (_req, res) => {
    const db = loadDb();
    res.json({
      settings: db.settings,
      all_industries: ALL_INDUSTRIES,
      smtp_configured: isSmtpConfigured(),
      admin_email_configured: Boolean(process.env.ADMIN_EMAIL),
    });
  });

  app.put('/api/settings', (req, res) => {
    const db = loadDb();
    const s = db.settings;
    const b = req.body ?? {};
    if (typeof b.auto_research_enabled === 'boolean') s.auto_research_enabled = b.auto_research_enabled;
    if (['daily', 'weekly', 'twice_daily', 'manual'].includes(b.research_frequency)) {
      s.research_frequency = b.research_frequency;
      const next = new Date();
      if (b.research_frequency === 'twice_daily') next.setUTCHours(next.getUTCHours() + 12);
      else if (b.research_frequency === 'weekly') next.setUTCDate(next.getUTCDate() + 7);
      else if (b.research_frequency === 'daily') next.setUTCDate(next.getUTCDate() + 1);
      s.next_scheduled_run = b.research_frequency === 'manual' ? null : next.toISOString();
    }
    if (typeof b.date_range_days === 'number') s.date_range_days = Math.min(90, Math.max(1, Math.round(b.date_range_days)));
    if (Array.isArray(b.enabled_industries)) {
      s.enabled_industries = b.enabled_industries.filter((i: unknown) => typeof i === 'string' && ALL_INDUSTRIES.includes(i));
    }
    if (typeof b.max_innovations_per_newsletter === 'number') {
      s.max_innovations_per_newsletter = Math.min(20, Math.max(1, Math.round(b.max_innovations_per_newsletter)));
    }
    if (typeof b.min_trend_score === 'number') {
      s.min_trend_score = Math.min(95, Math.max(0, Math.round(b.min_trend_score)));
    }
    if (typeof b.max_articles_per_source === 'number') {
      s.max_articles_per_source = Math.min(25, Math.max(1, Math.round(b.max_articles_per_source)));
    }
    if (typeof b.demo_mode === 'boolean') s.demo_mode = b.demo_mode;
    if (b.ai_provider === 'ollama' || b.ai_provider === 'gemini_optional') s.ai_provider = b.ai_provider;
    if (typeof b.ollama_model === 'string' && b.ollama_model.trim()) s.ollama_model = b.ollama_model.trim();
    if (typeof b.ollama_base_url === 'string' && b.ollama_base_url.trim()) s.ollama_base_url = b.ollama_base_url.trim();

    saveDb(db);
    res.json({ settings: s });
  });

  // ── Python CrewAI Project Explorer & ZIP Download ───────────────
  app.get('/api/python-project/files', (_req, res) => {
    res.json({ files: listPythonProjectFiles() });
  });

  app.get('/api/python-project/file', (req, res) => {
    const filePath = String(req.query.path || '');
    const file = readPythonProjectFile(filePath);
    if (!file) return res.status(404).json({ error: 'File not found' });
    res.json(file);
  });

  app.get('/api/python-project/download', async (_req, res) => {
    try {
      const zipBuffer = await buildPythonProjectZip();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="Innovation-Email-Automation-System.zip"');
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to build archive' });
    }
  });

  // ── Frontend Mounting (Dev Vite Middleware / Prod Dist) ─────────
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IEAS Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start IEAS server:', err);
  process.exit(1);
});
