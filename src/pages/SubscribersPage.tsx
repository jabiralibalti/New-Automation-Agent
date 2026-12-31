import { useState, type FormEvent } from 'react';
import { Search, Trash2, Upload } from 'lucide-react';
import { ALL_INDUSTRIES, type Subscriber } from '../types/ieas.ts';
import { apiJson, formatShortDate, statusTextColor } from '../lib/api.ts';

interface SubscribersPageProps {
  subscribers: Subscriber[];
  onRefresh: () => void;
}

export function SubscribersPage({ subscribers, onRefresh }: SubscribersPageProps) {
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [preferred, setPreferred] = useState<string[]>([]);
  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState('name,email,preferred_industries\nHannah Abbott,hannah@example.org,Renewable Energy;Biotechnology');
  const [csvConsent, setCsvConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = subscribers.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiJson('/api/subscribers', {
        method: 'POST',
        body: JSON.stringify({ name, email, consent, preferred_industries: preferred }),
      });
      setName('');
      setEmail('');
      setConsent(false);
      setPreferred([]);
      setNotice('Subscriber added with recorded consent timestamp.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add subscriber');
    }
  };

  const handleImportCsv = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiJson<{ added: number; skipped: number; errors: string[] }>('/api/subscribers/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText, consent_confirmed: csvConsent }),
      });
      setNotice(`CSV import finished: ${res.added} added, ${res.skipped} skipped.`);
      setShowCsv(false);
      setCsvConsent(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed');
    }
  };

  const handleStatus = async (sub: Subscriber, status: Subscriber['subscription_status']) => {
    setError(null);
    await apiJson(`/api/subscribers/${sub.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ subscription_status: status }),
    });
    onRefresh();
  };

  const handleDelete = async (sub: Subscriber) => {
    setError(null);
    await apiJson(`/api/subscribers/${sub.id}`, { method: 'DELETE' });
    onRefresh();
  };

  const activeCount = subscribers.filter((s) => s.subscription_status === 'active').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Subscriber Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            <span className="font-mono tabular-nums text-slate-900">{activeCount}</span> active consenting subscribers out of{' '}
            <span className="font-mono tabular-nums text-slate-900">{subscribers.length}</span> total records. Only explicitly consenting active subscribers can receive newsletters.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCsv((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="h-4 w-4" />
          Import CSV
        </button>
      </div>

      {error && <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-800">{error}</div>}
      {notice && <div className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      {showCsv && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Bulk CSV Import</h2>
          <p className="text-xs text-slate-500">Format: name,email,preferred_industries (semicolon-separated industry names)</p>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
          />
          <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={csvConsent}
              onChange={(e) => setCsvConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
            I confirm that every contact listed above explicitly opted in to receive IEAS newsletters.
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleImportCsv}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
            >
              Import Contacts
            </button>
            <button
              type="button"
              onClick={() => setShowCsv(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {/* Manual add subscriber form */}
      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Add Subscriber Manually</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
          <input
            type="email"
            required
            placeholder="email@domain.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
          <select
            value=""
            onChange={(e) => {
              const val = e.target.value;
              if (val && !preferred.includes(val)) setPreferred((p) => [...p, val]);
            }}
            aria-label="Add preferred industry"
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-700"
          >
            <option value="">Add preferred industry...</option>
            {ALL_INDUSTRIES.map((ind) => (
              <option key={ind} value={ind}>{ind}</option>
            ))}
          </select>
        </div>
        {preferred.length > 0 && (
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Selected preferences:</span>
            {preferred.map((ind) => (
              <button
                key={ind}
                type="button"
                onClick={() => setPreferred((p) => p.filter((x) => x !== ind))}
                className="text-blue-700 hover:underline cursor-pointer"
              >
                {ind} ×
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="rounded border-slate-300"
            />
            Explicit consent recorded from this subscriber (mandatory)
          </label>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add Subscriber
          </button>
        </div>
      </form>

      {/* Subscriber table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subscribers..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Subscriber</th>
                <th className="py-3 px-3">Preferred Industries</th>
                <th className="py-3 px-3">Subscribed</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-4 text-center text-slate-500">
                    {subscribers.length === 0
                      ? 'No subscribers yet. All demo emails have been removed—add your real email address above with consent.'
                      : 'No subscribers match your search.'}
                  </td>
                </tr>
              ) : (
              filtered.map((sub) => (
                <tr key={sub.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{sub.name}</div>
                    <div className="text-xs font-mono text-slate-500">{sub.email}</div>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600 max-w-xs truncate">
                    {sub.preferred_industries.length > 0 ? sub.preferred_industries.join(', ') : 'All industries'}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {formatShortDate(sub.subscription_date)}
                  </td>
                  <td className={`py-3 px-3 text-xs font-medium whitespace-nowrap ${statusTextColor(sub.subscription_status)}`}>
                    {sub.subscription_status}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                    {sub.subscription_status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => handleStatus(sub, 'inactive')}
                        className="text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                      >
                        Deactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleStatus(sub, 'active')}
                        className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                      >
                        Activate
                      </button>
                    )}
                    {sub.subscription_status !== 'unsubscribed' && (
                      <button
                        type="button"
                        onClick={() => handleStatus(sub, 'unsubscribed')}
                        className="text-xs font-medium text-amber-700 hover:text-amber-800 cursor-pointer"
                      >
                        Unsubscribe
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(sub)}
                      aria-label={`Remove ${sub.email}`}
                      className="inline-flex align-middle p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
