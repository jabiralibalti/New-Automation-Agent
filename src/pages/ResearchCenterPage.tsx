import { useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { ALL_INDUSTRIES, type Innovation, type ResearchRunLog } from '../types/ieas.ts';
import { formatShortDate, statusTextColor } from '../lib/api.ts';

interface ResearchCenterPageProps {
  innovations: Innovation[];
  demoMode: boolean;
  runningResearch: boolean;
  lastRunResult: { run: ResearchRunLog; sourceErrors: Array<{ source: string; error: string }> } | null;
  onRunResearch: (mode: 'live_rss' | 'demo_seed') => void;
}

const PIPELINE_STAGES = [
  '1. Industry Research',
  '2. Innovation Analyst',
  '3. Fact Verification',
  '4. Trend Intelligence',
  '5. Newsletter Writer',
  '6. Quality Control',
];

export function ResearchCenterPage({
  innovations,
  demoMode,
  runningResearch,
  lastRunResult,
  onRunResearch,
}: ResearchCenterPageProps) {
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('All');
  const [verification, setVerification] = useState('All');
  const [sortBy, setSortBy] = useState<'score_desc' | 'date_desc' | 'title_asc'>('score_desc');
  const [selected, setSelected] = useState<Innovation | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = innovations.filter((item) => {
      if (q && !item.title.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q) && !item.source_name.toLowerCase().includes(q)) {
        return false;
      }
      if (industry !== 'All' && item.industry !== industry) return false;
      if (verification !== 'All' && item.verification_status !== verification) return false;
      return true;
    });

    if (sortBy === 'date_desc') return [...list].sort((a, b) => b.publication_date.localeCompare(a.publication_date));
    if (sortBy === 'title_asc') return [...list].sort((a, b) => a.title.localeCompare(b.title));
    return [...list].sort((a, b) => b.trend_score - a.trend_score);
  }, [innovations, search, industry, verification, sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Research Center</h1>
          <p className="mt-1 text-sm text-slate-600">
            Collect fresh innovations from verified public RSS feeds or refresh demo samples, deduplicate entries, and inspect structured agent analysis.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onRunResearch('demo_seed')}
            disabled={runningResearch}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Run Demo Sample
          </button>
          <button
            type="button"
            onClick={() => onRunResearch('live_rss')}
            disabled={runningResearch}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {runningResearch ? 'Collecting RSS...' : 'Collect Live RSS'}
          </button>
        </div>
      </div>

      {/* 6-Stage CrewAI Pipeline overview */}
      <section className="bg-white border border-slate-200 rounded-lg px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Six-Stage Research Pipeline</h2>
          <span className="text-xs text-slate-500">
            Default mode: {demoMode ? 'Demo sample records' : 'Live public RSS feeds'} · Human approval always required before sending
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          {PIPELINE_STAGES.map((stage) => (
            <div
              key={stage}
              className={`px-3 py-2 rounded border ${
                runningResearch
                  ? 'border-blue-300 bg-blue-50 text-blue-800 font-medium'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {stage}
            </div>
          ))}
        </div>
        {lastRunResult && (
          <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
            <div>{lastRunResult.run.notes}</div>
            {lastRunResult.sourceErrors.length > 0 && (
              <div className="text-amber-700">
                Unreachable feeds: {lastRunResult.sourceErrors.map((e) => e.source).join(', ')}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Filters & table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, summary, or source..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900 placeholder:text-slate-400"
            />
          </div>
          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            aria-label="Filter by industry"
            className="md:col-span-3 px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900"
          >
            <option value="All">All industries</option>
            {ALL_INDUSTRIES.map((ind) => (
              <option key={ind} value={ind}>{ind}</option>
            ))}
          </select>
          <select
            value={verification}
            onChange={(e) => setVerification(e.target.value)}
            aria-label="Filter by verification status"
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900"
          >
            <option value="All">All statuses</option>
            <option value="Verified Research">Verified Research</option>
            <option value="Commercially Available">Commercially Available</option>
            <option value="Prototype Reported">Prototype Reported</option>
            <option value="Published Announcement">Published Announcement</option>
            <option value="Needs Review">Needs Review</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'score_desc' | 'date_desc' | 'title_asc')}
            aria-label="Sort innovations"
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900"
          >
            <option value="score_desc">Highest score</option>
            <option value="date_desc">Newest date</option>
            <option value="title_asc">Title A–Z</option>
          </select>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
          Showing <span className="font-mono tabular-nums text-slate-800">{filtered.length}</span> of{' '}
          <span className="font-mono tabular-nums text-slate-800">{innovations.length}</span> records · Click any row to inspect full analysis
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Title &amp; Industry</th>
                <th className="py-3 px-3">Source</th>
                <th className="py-3 px-3">Published</th>
                <th className="py-3 px-3">Verification</th>
                <th className="py-3 px-4 text-right">Trend Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-4 text-center text-slate-500">
                    No innovations match your current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelected(item)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 max-w-lg">
                      <div className="font-medium text-slate-900">{item.title}</div>
                      <div className="mt-0.5 text-xs text-slate-500">{item.industry}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                      >
                        {item.source_name}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatShortDate(item.publication_date)}
                    </td>
                    <td className={`py-3 px-3 text-xs font-medium whitespace-nowrap ${statusTextColor(item.verification_status)}`}>
                      {item.verification_status}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.trend_score}/100
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Slide-over detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setSelected(null)} aria-hidden="true" />
          <div className="relative z-10 w-full max-w-xl bg-white h-full overflow-y-auto border-l border-slate-200 p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs text-slate-500">
                  {selected.industry} · {formatShortDate(selected.publication_date)} · Score {selected.trend_score}/100
                </div>
                <h2 className="mt-1 text-lg font-bold text-slate-900 leading-snug">{selected.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close detail drawer"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-1">Summary</h3>
                <p>{selected.description}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-1">Detailed Analysis</h3>
                <p>{selected.detailed_analysis}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">Problem Solved</h3>
                  <p>{selected.problem_solved}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">How It Works</h3>
                  <p>{selected.how_it_works}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">Applications</h3>
                  <p>{selected.applications}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">Potential Impact</h3>
                  <p>{selected.potential_impact}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">Advantages</h3>
                  <p>{selected.advantages}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">Limitations</h3>
                  <p>{selected.limitations}</p>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">Verification Assessment</h3>
                  <p className={`font-medium ${statusTextColor(selected.verification_status)}`}>
                    {selected.verification_status}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{selected.verification_notes}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">Trend Score Rationale</h3>
                  <p className="text-xs text-slate-600 font-mono">{selected.trend_rationale}</p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">Source: {selected.source_name}</span>
              <a
                href={selected.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
              >
                Open Original Source
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
