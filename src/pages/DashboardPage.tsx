import { ArrowRight, ExternalLink } from 'lucide-react';
import type { DashboardSummary } from '../types/ieas.ts';
import type { NavPage } from '../components/Sidebar.tsx';
import { formatDateTime, formatShortDate, statusTextColor } from '../lib/api.ts';

interface DashboardPageProps {
  data: DashboardSummary | null;
  loading: boolean;
  onNavigate: (page: NavPage) => void;
  onRunResearch: () => void;
  runningResearch: boolean;
}

export function DashboardPage({
  data,
  loading,
  onNavigate,
  onRunResearch,
  runningResearch,
}: DashboardPageProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 bg-white border border-slate-200 rounded-lg" />
        <div className="h-64 bg-white border border-slate-200 rounded-lg" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
        <p className="text-sm text-slate-600">Unable to load dashboard metrics.</p>
      </div>
    );
  }

  const metrics = [
    { label: 'Innovations collected', value: data.total_innovations, note: `${data.collected_today} added today` },
    { label: 'Industries covered', value: data.industries_covered, note: 'Of 20 configured sectors' },
    { label: 'Verified entries', value: data.verified_innovations, note: `Avg trend score ${data.avg_trend_score}/100` },
    { label: 'Pending approval', value: data.pending_newsletters, note: 'Awaiting admin review' },
    { label: 'Active subscribers', value: data.active_subscribers, note: 'Explicit opt-in consent' },
    { label: 'Emails logged', value: data.total_emails_sent, note: data.smtp_configured ? 'SMTP configured' : 'Simulation mode' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Innovation Email Automation System
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Monitor multi-industry discovery runs, inspect verification results, and review every newsletter draft before any subscriber email is dispatched.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('python')}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Python Project
          </button>
          <button
            type="button"
            onClick={onRunResearch}
            disabled={runningResearch}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {runningResearch ? 'Collecting...' : 'Run Research'}
          </button>
        </div>
      </div>

      {/* Metrics grid (single hairline container, no nested cards) */}
      <section className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-y md:divide-y-0 divide-slate-200">
        {metrics.map((m, idx) => (
          <div
            key={m.label}
            className={`p-5 ${idx > 0 ? 'md:border-l md:border-slate-200' : ''}`}
          >
            <div className="text-xs font-medium text-slate-500">{m.label}</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {m.value}
            </div>
            <div className="mt-1 text-xs text-slate-500">{m.note}</div>
          </div>
        ))}
      </section>

      {/* Pending approval prompt when queue is non-empty */}
      {data.pending_queue.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">
              {data.pending_queue.length} newsletter draft{data.pending_queue.length > 1 ? 's' : ''} awaiting administrator approval
            </div>
            <p className="text-sm text-slate-700">
              Latest: {data.pending_queue[0].subject} · Created {formatDateTime(data.pending_queue[0].created_at)}. Nothing will be sent without explicit confirmation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('approval')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Draft
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      )}

      {/* Two-column workspace split: Recent Innovations + Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Recent Innovations</h2>
            <button
              type="button"
              onClick={() => onNavigate('research')}
              className="text-sm font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Research Center
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Innovation</th>
                  <th className="py-3 px-3">Source</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-5 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.recent_innovations.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-5 max-w-md">
                      <div className="font-medium text-slate-900 line-clamp-1">{item.title}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {item.industry} · {formatShortDate(item.publication_date)}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                      >
                        {item.source_name}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                    <td className={`py-3 px-3 text-xs font-medium whitespace-nowrap ${statusTextColor(item.verification_status)}`}>
                      {item.verification_status}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.trend_score}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Recent Research Runs</h2>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-sm font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Settings
            </button>
          </div>
          <ul className="divide-y divide-slate-100">
            {data.recent_runs.map((run) => (
              <li key={run.id} className="px-5 py-3.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-900">
                    {run.mode === 'live_rss' ? 'Live RSS collection' : 'Demo dataset run'}
                  </span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    +{run.innovations_added} added
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {formatDateTime(run.completed_at)} · {run.sources_checked} sources · {run.duplicates_skipped} duplicates skipped
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
