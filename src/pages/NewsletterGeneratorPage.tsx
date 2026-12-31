import { useState } from 'react';
import { ALL_INDUSTRIES, type Innovation, type Newsletter } from '../types/ieas.ts';
import { apiJson } from '../lib/api.ts';
import type { NavPage } from '../components/Sidebar.tsx';

interface NewsletterGeneratorPageProps {
  innovations: Innovation[];
  onCreated: (nl: Newsletter) => void;
  onNavigate: (page: NavPage) => void;
}

export function NewsletterGeneratorPage({
  innovations,
  onCreated,
  onNavigate,
}: NewsletterGeneratorPageProps) {
  const availableIndustries = Array.from(new Set(innovations.map((i) => i.industry)));
  const [selectedIndustries, setSelectedIndustries] = useState<string[]>(availableIndustries.length > 0 ? availableIndustries : ALL_INDUSTRIES.slice(0, 6));
  const [dateRangeDays, setDateRangeDays] = useState(14);
  const [maxInnovations, setMaxInnovations] = useState(6);
  const [minScore, setMinScore] = useState(65);
  const [title, setTitle] = useState('Cross-Industry Innovation Briefing');
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<Newsletter | null>(null);
  const [previewTab, setPreviewTab] = useState<'html' | 'text' | 'edit'>('html');
  const [editSubject, setEditSubject] = useState('');
  const [editHtml, setEditHtml] = useState('');
  const [editText, setEditText] = useState('');

  const toggleIndustry = (ind: string) => {
    setSelectedIndustries((prev) =>
      prev.includes(ind) ? prev.filter((x) => x !== ind) : [...prev, ind]
    );
  };

  const handleGenerate = async (saveAsDraft: boolean) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await apiJson<{ newsletter: Newsletter }>('/api/newsletters/generate', {
        method: 'POST',
        body: JSON.stringify({
          industries: selectedIndustries,
          date_range_days: dateRangeDays,
          max_innovations: maxInnovations,
          min_trend_score: minScore,
          title,
          subject,
          save_as_draft: saveAsDraft,
        }),
      });
      setDraft(res.newsletter);
      setEditSubject(res.newsletter.subject);
      setEditHtml(res.newsletter.html_content);
      setEditText(res.newsletter.plain_text_content);
      setNotice(
        saveAsDraft
          ? 'Saved as DRAFT. Submit for approval whenever you are ready.'
          : 'Newsletter generated and placed in PENDING_APPROVAL. Open Approval Center to review and send.'
      );
      onCreated(res.newsletter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!draft) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await apiJson<{ newsletter: Newsletter }>(`/api/newsletters/${draft.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          subject: editSubject,
          html_content: editHtml,
          plain_text_content: editText,
          submit_for_approval: true,
        }),
      });
      setDraft(res.newsletter);
      setPreviewTab('html');
      setNotice('Edits saved. Content hash updated and previous approval (if any) invalidated.');
      onCreated(res.newsletter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save edits');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Newsletter Generator</h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure edition filters, generate HTML and plain-text digests, and preview the exact message before submitting it to the Approval Center.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('approval')}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Open Approval Center
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-800">{error}</div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-3 text-sm text-emerald-800">{notice}</div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Edition Configuration</h2>

          <div className="space-y-1.5">
            <label htmlFor="nl-title" className="block text-xs font-medium text-slate-700">Newsletter title</label>
            <input
              id="nl-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="nl-subject" className="block text-xs font-medium text-slate-700">Email subject (optional)</label>
            <input
              id="nl-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Auto-generated from top headline"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md placeholder:text-slate-400"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="nl-days" className="block text-xs font-medium text-slate-700">Days back</label>
              <input
                id="nl-days"
                type="number"
                min={1}
                max={90}
                value={dateRangeDays}
                onChange={(e) => setDateRangeDays(Number(e.target.value) || 7)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="nl-max" className="block text-xs font-medium text-slate-700">Max items</label>
              <input
                id="nl-max"
                type="number"
                min={1}
                max={20}
                value={maxInnovations}
                onChange={(e) => setMaxInnovations(Number(e.target.value) || 6)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="nl-score" className="block text-xs font-medium text-slate-700">Min score</label>
              <input
                id="nl-score"
                type="number"
                min={0}
                max={95}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">Industries ({selectedIndustries.length})</span>
              <button
                type="button"
                onClick={() => setSelectedIndustries(availableIndustries)}
                className="text-xs text-blue-700 hover:underline cursor-pointer"
              >
                Select available
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100">
              {availableIndustries.map((ind) => {
                const checked = selectedIndustries.includes(ind);
                return (
                  <label key={ind} className="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIndustry(ind)}
                      className="rounded border-slate-300"
                    />
                    <span className="truncate">{ind}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex flex-col gap-2">
            <button
              type="button"
              disabled={busy || selectedIndustries.length === 0}
              onClick={() => handleGenerate(false)}
              className="w-full px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Generating...' : 'Generate for Approval'}
            </button>
            <button
              type="button"
              disabled={busy || selectedIndustries.length === 0}
              onClick={() => handleGenerate(true)}
              className="w-full px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              Save as Draft
            </button>
          </div>
        </section>

        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                {draft ? draft.subject : 'Live Email Preview'}
              </h2>
              {draft && (
                <div className="text-xs text-slate-500 mt-0.5 font-mono">
                  Status: {draft.approval_status} · Hash: {draft.content_hash.slice(0, 12)}
                </div>
              )}
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(['html', 'text', 'edit'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPreviewTab(tab)}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    previewTab === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'html' ? 'HTML' : tab === 'text' ? 'Plain Text' : 'Edit'}
                </button>
              ))}
            </div>
          </div>

          {!draft ? (
            <div className="p-16 text-center text-sm text-slate-500">
              Configure your edition on the left and click Generate for Approval to preview the responsive HTML email and plain-text fallback.
            </div>
          ) : previewTab === 'html' ? (
            <iframe
              title="Newsletter HTML Preview"
              sandbox=""
              srcDoc={draft.html_content}
              className="w-full h-[560px] bg-slate-100 border-0"
            />
          ) : previewTab === 'text' ? (
            <pre className="p-5 text-xs font-mono text-slate-800 whitespace-pre-wrap h-[560px] overflow-y-auto bg-slate-50">
              {draft.plain_text_content}
            </pre>
          ) : (
            <div className="p-5 space-y-4">
              <div>
                <label htmlFor="edit-subj" className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                <input
                  id="edit-subj"
                  type="text"
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="edit-html" className="block text-xs font-medium text-slate-700 mb-1">HTML Content</label>
                <textarea
                  id="edit-html"
                  value={editHtml}
                  onChange={(e) => setEditHtml(e.target.value)}
                  rows={14}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">Saving edits automatically recalculates the SHA-256 approval hash.</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveEdits}
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
                >
                  Save Edits
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
