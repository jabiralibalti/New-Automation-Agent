import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { EmailLog, Newsletter } from '../types/ieas.ts';
import { apiJson, formatDateTime, statusTextColor } from '../lib/api.ts';
import { GoogleSignInButton } from '../components/GoogleSignInButton.tsx';
import { isEmbeddedIframe } from '../lib/firebaseAuth.ts';

interface ApprovalCenterPageProps {
  newsletters: Newsletter[];
  emailLogs: EmailLog[];
  activeSubscriberCount: number;
  smtpConfigured: boolean;
  demoMode: boolean;
  gmailEmail: string | null;
  gmailToken: string | null;
  signingIn: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onAuthExpired: () => void;
  onRefresh: () => void;
}

export function ApprovalCenterPage({
  newsletters,
  emailLogs,
  activeSubscriberCount,
  smtpConfigured,
  demoMode,
  gmailEmail,
  gmailToken,
  signingIn,
  onGoogleSignIn,
  onGoogleSignOut,
  onAuthExpired,
  onRefresh,
}: ApprovalCenterPageProps) {
  const [selectedId, setSelectedId] = useState<number | null>(
    newsletters.find((n) => n.approval_status === 'PENDING_APPROVAL')?.id ?? newsletters[0]?.id ?? null
  );
  const [previewMode, setPreviewMode] = useState<'html' | 'text' | 'edit'>('html');
  const [editSubject, setEditSubject] = useState('');
  const [editHtml, setEditHtml] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<Newsletter | null>(null);
  const [finalChecked, setFinalChecked] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeNl =
    newsletters.find((n) => n.id === selectedId) ??
    newsletters.find((n) => n.approval_status === 'PENDING_APPROVAL') ??
    newsletters[0] ??
    null;

  const pendingList = newsletters.filter(
    (n) => n.approval_status === 'PENDING_APPROVAL' || n.approval_status === 'APPROVED' || n.approval_status === 'DRAFT'
  );
  const archiveList = newsletters.filter(
    (n) => n.approval_status === 'SENT' || n.approval_status === 'REJECTED' || n.approval_status === 'FAILED'
  );

  const openEdit = (nl: Newsletter) => {
    setEditSubject(nl.subject);
    setEditHtml(nl.html_content);
    setPreviewMode('edit');
  };

  const handleSaveEdit = async () => {
    if (!activeNl) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await apiJson(`/api/newsletters/${activeNl.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          subject: editSubject,
          html_content: editHtml,
          submit_for_approval: true,
        }),
      });
      setPreviewMode('html');
      setNotice('Newsletter updated. Any previous approval was invalidated and a new SHA-256 content hash was generated.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save edits');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (nl: Newsletter) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await apiJson(`/api/newsletters/${nl.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Rejected during administrator review.' }),
      });
      setNotice(`Newsletter #${nl.id} marked REJECTED. It will never be sent.`);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reject failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDraft = async (nl: Newsletter) => {
    setError(null);
    setNotice(null);
    await apiJson(`/api/newsletters/${nl.id}/submit`, { method: 'POST' });
    setNotice(`Draft #${nl.id} moved to PENDING_APPROVAL.`);
    onRefresh();
  };

  const handleTestEmail = async (nl: Newsletter) => {
    setError(null);
    setNotice(null);
    const target = adminEmail.trim() || gmailEmail || '';
    if (!target) {
      setError('Enter an administrator email address (or sign in with Google) for the test preview.');
      return;
    }
    setBusy(true);
    try {
      const headers: Record<string, string> = {};
      if (gmailToken) headers.Authorization = `Bearer ${gmailToken}`;
      const res = await apiJson<{ status: string; message: string }>(`/api/newsletters/${nl.id}/test-email`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ admin_email: target, sender_email: gmailEmail }),
      });
      setNotice(res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Test send failed';
      if (/expired|401|permission/i.test(msg)) onAuthExpired();
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySmtp = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await apiJson<{ ok: boolean; message: string }>('/api/smtp/verify', { method: 'POST' });
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SMTP verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmApproveAndSend = async () => {
    if (!confirmTarget || !finalChecked) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const headers: Record<string, string> = {};
      if (gmailToken) headers.Authorization = `Bearer ${gmailToken}`;
      const res = await apiJson<{
        mode: string;
        delivery_summary: { total: number; sent: number; simulated: number; failed: number };
      }>(`/api/newsletters/${confirmTarget.id}/approve-and-send`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          confirmed: true,
          expected_hash: confirmTarget.content_hash,
          approved_by: gmailEmail || 'Administrator',
          sender_email: gmailEmail,
          simulate: demoMode,
        }),
      });
      setNotice(
        res.mode === 'GMAIL_API'
          ? `Sent via Gmail (${gmailEmail || 'your account'}): ${res.delivery_summary.sent} delivered, ${res.delivery_summary.failed} failed.`
          : res.mode === 'LIVE_SMTP'
            ? `Live SMTP delivery complete: ${res.delivery_summary.sent} sent, ${res.delivery_summary.failed} failed.`
            : `Demo simulation complete: ${res.delivery_summary.simulated} simulated (no real emails sent).`
      );
      setConfirmTarget(null);
      setFinalChecked(false);
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Approval dispatch failed';
      if (/expired|401|permission/i.test(msg)) onAuthExpired();
      setError(msg);
      setConfirmTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const liveReady = Boolean(gmailToken || smtpConfigured);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Email Approval Center</h1>
          <p className="mt-1 text-sm text-slate-600">
            Mandatory human gatekeeper. No automated job, agent, or draft may email subscribers without explicit administrator approval and final confirmation tied to the exact content hash.
          </p>
        </div>
        {smtpConfigured && (
          <button
            type="button"
            disabled={busy}
            onClick={handleVerifySmtp}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Verify Gmail SMTP
          </button>
        )}
      </div>

      {/* Gmail Connection Card */}
      {gmailEmail && gmailToken ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-emerald-900">
            <span className="font-semibold">Gmail connected:</span>{' '}
            <span className="font-mono">{gmailEmail}</span>
            <span className="text-xs text-emerald-800 block mt-0.5">
              Ready to send approved newsletters and test previews directly from your Gmail inbox.
            </span>
          </div>
          <button
            type="button"
            onClick={onGoogleSignOut}
            className="px-3 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Disconnect Gmail
          </button>
        </div>
      ) : !smtpConfigured && !demoMode ? (
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">Connect your Gmail account to send live emails</div>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              Sign in with Google to authorize sending approved newsletters and test previews directly from your Gmail account—no manual App Password needed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <GoogleSignInButton onClick={onGoogleSignIn} disabled={signingIn} label={signingIn ? 'Connecting...' : 'Sign in with Google'} />
            {isEmbeddedIframe() && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 h-10 inline-flex items-center text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
              >
                Open in New Tab
              </a>
            )}
          </div>
        </div>
      ) : null}

      {error && <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-800">{error}</div>}
      {notice && <div className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Queue sidebar */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
            Review Queue ({pendingList.length})
          </div>
          {pendingList.length === 0 ? (
            <div className="px-4 py-6 text-xs text-slate-500">No drafts awaiting review.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pendingList.map((nl) => (
                <li key={nl.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(nl.id);
                      setPreviewMode('html');
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      activeNl?.id === nl.id ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className={`text-xs font-medium ${statusTextColor(nl.approval_status)}`}>
                      {nl.approval_status} · #{nl.id}
                    </div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900 line-clamp-2">{nl.subject}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {nl.innovation_ids.length} items · {activeSubscriberCount} recipients
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="px-4 py-3 border-t border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50">
            Archive ({archiveList.length})
          </div>
          <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {archiveList.map((nl) => (
              <li key={nl.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(nl.id);
                    setPreviewMode('html');
                  }}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    activeNl?.id === nl.id ? 'bg-slate-100' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className={`text-xs font-medium ${statusTextColor(nl.approval_status)}`}>
                    {nl.approval_status} · #{nl.id}
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-slate-800 line-clamp-1">{nl.subject}</div>
                  <div className="mt-0.5 text-xs text-slate-500">{formatDateTime(nl.sent_at || nl.created_at)}</div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Active Newsletter Review Panel */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {!activeNl ? (
            <div className="p-12 text-center text-sm text-slate-500">Select a newsletter from the left queue to review.</div>
          ) : (
            <>
              <div className="p-5 border-b border-slate-200 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className={`text-xs font-semibold ${statusTextColor(activeNl.approval_status)}`}>
                      {activeNl.approval_status} · Edition #{activeNl.id}
                    </div>
                    <h2 className="mt-1 text-lg font-bold text-slate-900">{activeNl.subject}</h2>
                    <div className="mt-1 text-xs text-slate-500">
                      Created {formatDateTime(activeNl.created_at)} · {activeNl.innovation_ids.length} innovations ·{' '}
                      {activeNl.industries_covered.length} industries ·{' '}
                      <span className="font-mono">Hash {activeNl.content_hash.slice(0, 12)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('html')}
                      className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                        previewMode === 'html' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      HTML
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('text')}
                      className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                        previewMode === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Plain Text
                    </button>
                    {activeNl.approval_status !== 'SENT' && (
                      <button
                        type="button"
                        onClick={() => openEdit(activeNl)}
                        className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                          previewMode === 'edit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        Edit Email
                      </button>
                    )}
                  </div>
                </div>

                {/* Action bar */}
                {activeNl.approval_status === 'PENDING_APPROVAL' || activeNl.approval_status === 'APPROVED' ? (
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="email"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        placeholder="admin@email.com (test only)"
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-md w-48"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTestEmail(activeNl)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        Send Test
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReject(activeNl)}
                        className="px-4 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 cursor-pointer whitespace-nowrap"
                      >
                        Reject Newsletter
                      </button>
                      <button
                        type="button"
                        disabled={busy || activeSubscriberCount === 0}
                        onClick={() => {
                          setConfirmTarget(activeNl);
                          setFinalChecked(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        {demoMode ? 'Simulate Send (Demo)' : 'Approve and Send'}
                      </button>
                    </div>
                  </div>
                ) : activeNl.approval_status === 'DRAFT' ? (
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-slate-600">Submit this draft to move it into the Approval Queue.</span>
                    <button
                      type="button"
                      onClick={() => handleSubmitDraft(activeNl)}
                      className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
                    >
                      Submit for Approval
                    </button>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
                    {activeNl.approval_status === 'SENT'
                      ? `Approved by ${activeNl.approved_by || 'Administrator'} at ${formatDateTime(activeNl.approved_at)} · Sent ${formatDateTime(activeNl.sent_at)} (${activeNl.delivery_summary?.sent ?? 0} live, ${activeNl.delivery_summary?.simulated ?? 0} simulated, ${activeNl.delivery_summary?.failed ?? 0} failed). Locked against duplicate sends.`
                      : `Rejected reason: ${activeNl.rejected_reason || 'N/A'}`}
                  </div>
                )}
              </div>

              {previewMode === 'html' ? (
                <iframe
                  title="Approval HTML Preview"
                  sandbox=""
                  srcDoc={activeNl.html_content}
                  className="w-full h-[460px] bg-slate-100 border-0"
                />
              ) : previewMode === 'text' ? (
                <pre className="p-5 text-xs font-mono text-slate-800 whitespace-pre-wrap h-[460px] overflow-y-auto bg-slate-50">
                  {activeNl.plain_text_content}
                </pre>
              ) : (
                <div className="p-5 space-y-3">
                  <input
                    type="text"
                    value={editSubject}
                    onChange={(e) => setEditSubject(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                  <textarea
                    rows={12}
                    value={editHtml}
                    onChange={(e) => setEditHtml(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-amber-700">Editing invalidates any previous approval.</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveEdit}
                      className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
                    >
                      Save &amp; Re-Submit
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Delivery Logs Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Email Delivery Log</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Edition</th>
                <th className="py-2.5 px-3">Recipient</th>
                <th className="py-2.5 px-3">Delivery Status</th>
                <th className="py-2.5 px-5 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {emailLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">No deliveries logged yet.</td>
                </tr>
              ) : (
                emailLogs.slice(0, 20).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-5 font-mono text-slate-700">#{log.newsletter_id}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{log.recipient_email}</td>
                    <td className={`py-2.5 px-3 font-medium ${statusTextColor(log.delivery_status)}`}>
                      {log.delivery_status}
                      {log.error_message ? ` (${log.error_message})` : ''}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono text-slate-500 tabular-nums">
                      {formatDateTime(log.sent_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Final Confirmation Modal */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => !busy && setConfirmTarget(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-send-title"
            className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id="confirm-send-title" className="text-lg font-bold text-slate-900">
                Confirm Newsletter Distribution
              </h2>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                aria-label="Close confirmation dialog"
                className="p-1 text-slate-400 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="text-sm text-slate-700 space-y-2">
              <p>
                <strong>Subject:</strong> {confirmTarget.subject}
              </p>
              <p>
                <strong>Recipients:</strong>{' '}
                <span className="font-mono tabular-nums">{activeSubscriberCount}</span> active consenting subscribers
              </p>
              <p>
                <strong>Delivery Mode:</strong>{' '}
                {demoMode
                  ? 'Demo Simulation (no real external emails will be sent)'
                  : gmailToken
                    ? `Live Gmail (${gmailEmail || 'connected account'})`
                    : smtpConfigured
                      ? 'Live Gmail SMTP'
                      : 'Not connected — click Sign in with Google first'}
              </p>
              {!demoMode && !liveReady && (
                <p className="text-xs text-red-700">
                  Please connect your Gmail account before confirming send.
                </p>
              )}
              <p className="text-xs font-mono text-slate-500">
                Locked SHA-256 hash: {confirmTarget.content_hash}
              </p>
            </div>
            <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer pt-2 border-t border-slate-100">
              <input
                type="checkbox"
                checked={finalChecked}
                onChange={(e) => setFinalChecked(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              I have reviewed the exact newsletter content and explicitly authorize sending it to the consenting recipients listed above.
            </label>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!finalChecked || busy}
                onClick={handleConfirmApproveAndSend}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Sending...' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
