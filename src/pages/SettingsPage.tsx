import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import {
  ALL_INDUSTRIES,
  type AutomationSettings,
  type ResearchSource,
} from '../types/ieas.ts';
import { apiJson, formatDateTime } from '../lib/api.ts';
import { GoogleSignInButton } from '../components/GoogleSignInButton.tsx';

interface SettingsPageProps {
  settings: AutomationSettings;
  sources: ResearchSource[];
  smtpConfigured: boolean;
  gmailEmail: string | null;
  signingIn: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onRefresh: () => void;
}

export function SettingsPage({
  settings,
  sources,
  smtpConfigured,
  gmailEmail,
  signingIn,
  onGoogleSignIn,
  onGoogleSignOut,
  onRefresh,
}: SettingsPageProps) {
  const [form, setForm] = useState<AutomationSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleIndustry = (ind: string) => {
    setForm((prev) => ({
      ...prev,
      enabled_industries: prev.enabled_industries.includes(ind)
        ? prev.enabled_industries.filter((x) => x !== ind)
        : [...prev.enabled_industries, ind],
    }));
  };

  const handleSave = async () => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await apiJson('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setNotice('Automation settings saved. Scheduled research remains draft-only and never sends emails automatically.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSource = async (source: ResearchSource) => {
    setError(null);
    await apiJson(`/api/sources/${source.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !source.is_active }),
    });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Automation Settings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure research frequency, AI provider defaults (local Ollama), trend thresholds, the 20 industries, and verified public RSS platforms.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {error && <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-800">{error}</div>}
      {notice && <div className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Pipeline &amp; Schedule</h2>

          <label className="flex items-start justify-between gap-4 text-sm cursor-pointer">
            <span>
              <span className="font-medium text-slate-900 block">Demo Mode (sample records &amp; simulated emails)</span>
              <span className="text-xs text-slate-500">Disable to pull live public RSS feeds and use Gmail SMTP when configured.</span>
            </span>
            <input
              type="checkbox"
              checked={form.demo_mode}
              onChange={(e) => setForm({ ...form, demo_mode: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
          </label>

          <label className="flex items-start justify-between gap-4 text-sm cursor-pointer pt-3 border-t border-slate-100">
            <span>
              <span className="font-medium text-slate-900 block">Automated scheduled research</span>
              <span className="text-xs text-slate-500">Draft-only — never sends emails to subscribers without approval.</span>
            </span>
            <input
              type="checkbox"
              checked={form.auto_research_enabled}
              onChange={(e) => setForm({ ...form, auto_research_enabled: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
          </label>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div>
              <label htmlFor="freq" className="block text-xs font-medium text-slate-700 mb-1">Research frequency</label>
              <select
                id="freq"
                value={form.research_frequency}
                onChange={(e) => setForm({ ...form, research_frequency: e.target.value as AutomationSettings['research_frequency'] })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="daily">Daily</option>
                <option value="twice_daily">Twice daily</option>
                <option value="weekly">Weekly</option>
                <option value="manual">Manual only</option>
              </select>
            </div>
            <div>
              <label htmlFor="days" className="block text-xs font-medium text-slate-700 mb-1">Date range (days)</label>
              <input
                id="days"
                type="number"
                min={1}
                max={90}
                value={form.date_range_days}
                onChange={(e) => setForm({ ...form, date_range_days: Number(e.target.value) || 7 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="minscore" className="block text-xs font-medium text-slate-700 mb-1">Min trend score</label>
              <input
                id="minscore"
                type="number"
                min={0}
                max={95}
                value={form.min_trend_score}
                onChange={(e) => setForm({ ...form, min_trend_score: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="maxnl" className="block text-xs font-medium text-slate-700 mb-1">Max items / newsletter</label>
              <input
                id="maxnl"
                type="number"
                min={1}
                max={20}
                value={form.max_innovations_per_newsletter}
                onChange={(e) => setForm({ ...form, max_innovations_per_newsletter: Number(e.target.value) || 8 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 grid grid-cols-2 gap-2">
            <div>
              <span className="text-slate-500 block">Last successful run</span>
              <span className="font-mono text-slate-900">{formatDateTime(settings.last_successful_run)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Next scheduled run</span>
              <span className="font-mono text-slate-900">{formatDateTime(settings.next_scheduled_run)}</span>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">AI Provider &amp; Email Transport</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label htmlFor="aiprovider" className="block text-xs font-medium text-slate-700 mb-1">Default AI provider (Python export)</label>
              <select
                id="aiprovider"
                value={form.ai_provider}
                onChange={(e) => setForm({ ...form, ai_provider: e.target.value as 'ollama' | 'gemini_optional' })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="ollama">Ollama (Local, Free, Default)</option>
                <option value="gemini_optional">Gemini API (Optional future integration)</option>
              </select>
            </div>
            <div>
              <label htmlFor="ollamamodel" className="block text-xs font-medium text-slate-700 mb-1">Ollama model</label>
              <input
                id="ollamamodel"
                type="text"
                value={form.ollama_model}
                onChange={(e) => setForm({ ...form, ollama_model: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="ollamaurl" className="block text-xs font-medium text-slate-700 mb-1">Ollama base URL</label>
              <input
                id="ollamaurl"
                type="text"
                value={form.ollama_base_url}
                onChange={(e) => setForm({ ...form, ollama_base_url: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-2.5">
            <div className="font-medium text-slate-900">Gmail Sending Connection</div>
            {gmailEmail ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-emerald-700 font-medium">
                  Connected as <span className="font-mono">{gmailEmail}</span>
                </span>
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p>Sign in with Google to send approved newsletters directly from your Gmail inbox.</p>
                <GoogleSignInButton onClick={onGoogleSignIn} disabled={signingIn} label={signingIn ? 'Connecting...' : 'Sign in with Google'} />
              </div>
            )}
            <p className="text-slate-500 pt-1">
              {smtpConfigured
                ? 'Optional server SMTP credentials are also configured as fallback.'
                : 'For the downloaded local Python CrewAI project, configure SMTP_USERNAME and SMTP_PASSWORD (16-char Google App Password) in .env.'}
            </p>
          </div>
        </section>
      </div>

      {/* 20 Industries Toggle Grid */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Industries Covered ({form.enabled_industries.length} of {ALL_INDUSTRIES.length})
          </h2>
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setForm({ ...form, enabled_industries: [...ALL_INDUSTRIES] })}
              className="text-blue-700 hover:underline cursor-pointer"
            >
              Enable all
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, enabled_industries: [] })}
              className="text-slate-600 hover:underline cursor-pointer"
            >
              Clear all
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {ALL_INDUSTRIES.map((ind) => (
            <label
              key={ind}
              className="flex items-center gap-2.5 px-3 py-2 border border-slate-200 rounded-md text-xs text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={form.enabled_industries.includes(ind)}
                onChange={() => toggleIndustry(ind)}
                className="rounded border-slate-300"
              />
              <span className="truncate">{ind}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Research Sources Registry */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Research Source Registry</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Platforms without official RSS feeds are explicitly marked as web-only and skipped automatically.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Platform</th>
                <th className="py-3 px-3">Primary Industry</th>
                <th className="py-3 px-3">Feed URL / Availability</th>
                <th className="py-3 px-3">Last Status</th>
                <th className="py-3 px-5 text-right">Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {sources.map((src) => (
                <tr key={src.id} className="hover:bg-slate-50">
                  <td className="py-3 px-5 whitespace-nowrap">
                    <a
                      href={src.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-slate-900 hover:text-blue-700"
                    >
                      {src.source_name}
                      <ExternalLink className="h-3 w-3 text-slate-400" />
                    </a>
                    <div className="text-slate-500">{src.category}</div>
                  </td>
                  <td className="py-3 px-3 text-slate-600">{src.industry}</td>
                  <td className="py-3 px-3 font-mono text-slate-600 max-w-xs truncate">
                    {src.rss_url || 'No official RSS feed'}
                  </td>
                  <td className="py-3 px-3 text-slate-600 max-w-xs truncate">{src.last_status || 'Ready'}</td>
                  <td className="py-3 px-5 text-right">
                    <input
                      type="checkbox"
                      checked={src.is_active}
                      disabled={src.feed_type === 'web_only'}
                      onChange={() => handleToggleSource(src)}
                      aria-label={`Toggle ${src.source_name}`}
                      className="h-4 w-4 rounded border-slate-300 disabled:opacity-40 cursor-pointer"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
