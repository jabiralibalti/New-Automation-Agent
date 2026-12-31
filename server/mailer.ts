import nodemailer from 'nodemailer';
import {
  type EmailLog,
  type IEASDatabase,
  type Newsletter,
  type Subscriber,
} from '../src/types/ieas.ts';
import { saveDb } from './db.ts';

function getSmtpPass(): string {
  return (process.env.SMTP_PASSWORD || '').replace(/\s+/g, '');
}

function getSmtpUser(): string {
  return (process.env.SMTP_USERNAME || '').trim();
}

export function isSmtpConfigured(): boolean {
  const user = getSmtpUser();
  const pass = getSmtpPass();
  return Boolean(user && pass && !user.includes('your_gmail'));
}

function createTransporter() {
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || '587');
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user: getSmtpUser(),
      pass: getSmtpPass(),
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
}

export async function verifySmtpConnection(): Promise<{ ok: boolean; message: string }> {
  if (!isSmtpConfigured()) {
    return {
      ok: false,
      message:
        'SMTP_USERNAME and SMTP_PASSWORD are not set in Secrets. You can sign in with Google in the Approval Center to send directly via Gmail instead.',
    };
  }
  try {
    const transporter = createTransporter();
    await transporter.verify();
    return {
      ok: true,
      message: `Connected successfully to ${(process.env.SMTP_HOST || 'smtp.gmail.com').trim()} as ${getSmtpUser()}.`,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'SMTP connection failed';
    return {
      ok: false,
      message: `Gmail SMTP authentication failed: ${detail}`,
    };
  }
}

function personalizeUnsubscribe(content: string, subscriberEmail: string): string {
  const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
  const token = Buffer.from(subscriberEmail.toLowerCase()).toString('base64url');
  const unsubUrl = appUrl ? `${appUrl}/?unsubscribe=${token}` : `#unsubscribe-${token}`;
  return content.replaceAll('{{UNSUBSCRIBE_URL}}', unsubUrl);
}

function sanitizeHeader(val: string): string {
  return val.replace(/[\r\n]+/g, ' ').trim();
}

function encodeMimeSubject(subject: string): string {
  const clean = sanitizeHeader(subject);
  return `=?UTF-8?B?${Buffer.from(clean, 'utf-8').toString('base64')}?=`;
}

function wrapBase64(b64: string): string {
  return b64.match(/.{1,76}/g)?.join('\r\n') ?? b64;
}

function buildRawMimeMessage(
  to: string,
  subject: string,
  textBody: string,
  htmlBody: string,
  unsubUrl: string,
  fromEmail?: string
): string {
  const boundary = `ieas_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const headers = [
    `To: ${sanitizeHeader(to)}`,
    ...(fromEmail ? [`From: "Innovation Email Automation System" <${sanitizeHeader(fromEmail)}>`] : []),
    `Subject: ${encodeMimeSubject(subject)}`,
    `MIME-Version: 1.0`,
    `List-Unsubscribe: <${sanitizeHeader(unsubUrl)}>`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];

  const textPart = [
    `--${boundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapBase64(Buffer.from(textBody, 'utf-8').toString('base64')),
  ].join('\r\n');

  const htmlPart = [
    `--${boundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapBase64(Buffer.from(htmlBody, 'utf-8').toString('base64')),
    `--${boundary}--`,
  ].join('\r\n');

  const mime = `${headers.join('\r\n')}\r\n\r\n${textPart}\r\n${htmlPart}\r\n`;
  return Buffer.from(mime, 'utf-8').toString('base64url');
}

export class GmailAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'GmailAuthError';
    this.status = status;
  }
}

async function sendViaGmailApi(
  accessToken: string,
  to: string,
  subject: string,
  textBody: string,
  htmlBody: string,
  fromEmail?: string
): Promise<void> {
  const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
  const token = Buffer.from(to.toLowerCase()).toString('base64url');
  const unsubUrl = appUrl ? `${appUrl}/?unsubscribe=${token}` : `#unsubscribe-${token}`;

  const raw = buildRawMimeMessage(to, subject, textBody, htmlBody, unsubUrl, fromEmail);
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: { message?: string } };
    const message = body?.error?.message || `Gmail API error (${res.status})`;
    if (res.status === 401 || res.status === 403) {
      throw new GmailAuthError(
        `Gmail permission expired or rejected (${res.status}): ${message}. Please sign in with Google again.`,
        res.status
      );
    }
    throw new Error(message);
  }
}

export interface DispatchOptions {
  simulateOnly: boolean;
  gmailAccessToken?: string | null;
  gmailSenderEmail?: string | null;
}

export async function dispatchApprovedNewsletter(
  db: IEASDatabase,
  newsletter: Newsletter,
  recipients: Subscriber[],
  options: DispatchOptions
): Promise<{ total: number; sent: number; simulated: number; failed: number; mode: 'GMAIL_API' | 'LIVE_SMTP' | 'SIMULATED'; logs: EmailLog[] }> {
  const useGmailApi = !options.simulateOnly && Boolean(options.gmailAccessToken);
  const useSmtp = !options.simulateOnly && !useGmailApi && isSmtpConfigured();

  if (!options.simulateOnly && !useGmailApi && !useSmtp) {
    throw new Error(
      'No live Gmail transport connected. Click "Sign in with Google" to send directly from your Gmail account (or configure SMTP Secrets).'
    );
  }

  const transporter = useSmtp ? createTransporter() : null;
  const fromAddress = options.gmailSenderEmail || getSmtpUser() || 'ieas-demo@localhost';

  if (transporter) {
    await transporter.verify();
  }

  let sent = 0;
  let simulated = 0;
  let failed = 0;
  const logs: EmailLog[] = [];

  for (const subscriber of recipients) {
    if (subscriber.subscription_status !== 'active' || !subscriber.consent_timestamp) {
      continue;
    }

    const alreadyDelivered = db.email_logs.some(
      (log) =>
        log.newsletter_id === newsletter.id &&
        log.subscriber_id === subscriber.id &&
        (log.delivery_status === 'SENT' || log.delivery_status === 'SIMULATED')
    );
    if (alreadyDelivered) {
      continue;
    }

    const htmlBody = personalizeUnsubscribe(newsletter.html_content, subscriber.email);
    const textBody = personalizeUnsubscribe(newsletter.plain_text_content, subscriber.email);
    const nowIso = new Date().toISOString();

    db.counters.email_log += 1;

    if (options.simulateOnly) {
      const log: EmailLog = {
        id: db.counters.email_log,
        newsletter_id: newsletter.id,
        subscriber_id: subscriber.id,
        recipient_email: subscriber.email,
        delivery_status: 'SIMULATED',
        error_message: null,
        sent_at: nowIso,
      };
      db.email_logs.unshift(log);
      logs.push(log);
      simulated += 1;
      continue;
    }

    try {
      if (useGmailApi && options.gmailAccessToken) {
        await sendViaGmailApi(
          options.gmailAccessToken,
          subscriber.email,
          newsletter.subject,
          textBody,
          htmlBody,
          options.gmailSenderEmail || undefined
        );
      } else if (transporter) {
        await transporter.sendMail({
          from: `"Innovation Email Automation System" <${fromAddress}>`,
          to: subscriber.email,
          subject: newsletter.subject,
          text: textBody,
          html: htmlBody,
        });
      }

      const log: EmailLog = {
        id: db.counters.email_log,
        newsletter_id: newsletter.id,
        subscriber_id: subscriber.id,
        recipient_email: subscriber.email,
        delivery_status: 'SENT',
        error_message: null,
        sent_at: nowIso,
      };
      db.email_logs.unshift(log);
      logs.push(log);
      sent += 1;
    } catch (err) {
      // Abort immediately on 401/403 so we don't mark the newsletter SENT when the token expired
      if (err instanceof GmailAuthError && sent === 0) {
        throw err;
      }
      const errorMsg = err instanceof Error ? err.message : 'Email delivery error';
      const log: EmailLog = {
        id: db.counters.email_log,
        newsletter_id: newsletter.id,
        subscriber_id: subscriber.id,
        recipient_email: subscriber.email,
        delivery_status: 'FAILED',
        error_message: errorMsg.slice(0, 200),
        sent_at: nowIso,
      };
      db.email_logs.unshift(log);
      logs.push(log);
      failed += 1;
    }
  }

  const summary = { total: sent + simulated + failed, sent, simulated, failed };
  newsletter.delivery_summary = summary;
  newsletter.sent_at = new Date().toISOString();
  newsletter.approval_status = failed > 0 && sent === 0 && simulated === 0 ? 'FAILED' : 'SENT';
  saveDb(db);

  const mode = options.simulateOnly ? 'SIMULATED' : useGmailApi ? 'GMAIL_API' : 'LIVE_SMTP';
  return { ...summary, mode, logs };
}

export async function sendAdminTestEmail(
  newsletter: Newsletter,
  adminEmail: string,
  options: { allowSimulation: boolean; gmailAccessToken?: string | null; gmailSenderEmail?: string | null }
): Promise<{ status: 'SENT' | 'SIMULATED'; message: string }> {
  const htmlBody = personalizeUnsubscribe(newsletter.html_content, adminEmail);
  const textBody = personalizeUnsubscribe(newsletter.plain_text_content, adminEmail);

  if (options.gmailAccessToken) {
    await sendViaGmailApi(
      options.gmailAccessToken,
      adminEmail,
      `[ADMIN TEST] ${newsletter.subject}`,
      textBody,
      htmlBody,
      options.gmailSenderEmail || undefined
    );
    return {
      status: 'SENT',
      message: `Live test email sent via Gmail to ${adminEmail}. Check your inbox!`,
    };
  }

  if (isSmtpConfigured()) {
    const transporter = createTransporter();
    await transporter.verify();
    await transporter.sendMail({
      from: `"IEAS Test Preview" <${getSmtpUser()}>`,
      to: adminEmail,
      subject: `[ADMIN TEST] ${newsletter.subject}`,
      text: textBody,
      html: htmlBody,
    });
    return {
      status: 'SENT',
      message: `Live test email sent via SMTP to ${adminEmail}.`,
    };
  }

  if (options.allowSimulation) {
    return {
      status: 'SIMULATED',
      message: `Demo Mode active. Simulated test delivery to ${adminEmail} only.`,
    };
  }

  throw new Error('Sign in with Google first to send a live test email directly from your Gmail account.');
}
