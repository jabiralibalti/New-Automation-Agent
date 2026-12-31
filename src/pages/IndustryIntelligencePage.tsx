import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts';
import { ExternalLink } from 'lucide-react';
import type { Innovation } from '../types/ieas.ts';
import { apiJson, statusTextColor } from '../lib/api.ts';

interface IntelligenceResponse {
  byIndustry: Array<{ industry: string; shortName: string; count: number; avgScore: number; verified: number }>;
  bySource: Array<{ source: string; count: number }>;
  byVerification: Array<{ status: string; count: number }>;
  timeline: Array<{ date: string; count: number }>;
  topInnovations: Innovation[];
}

export function IndustryIntelligencePage({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<IntelligenceResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiJson<IntelligenceResponse>('/api/intelligence')
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (loading && !data) {
    return <div className="h-96 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (!data || data.byIndustry.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-600">
        No analytics data yet. Run research to populate industry statistics.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Industry Intelligence</h1>
        <p className="mt-1 text-sm text-slate-600">
          Compare innovation activity, average trend scores, source mix, and publication timelines across tracked sectors.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Innovations by Industry</h2>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byIndustry.slice(0, 10)} layout="vertical" margin={{ left: 10, right: 20, top: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis type="category" dataKey="shortName" width={150} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderColor: '#cbd5e1', borderRadius: 6 }} />
                <Bar dataKey="count" name="Innovations" fill="#1d4ed8" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Average Trend Score by Industry</h2>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byIndustry.slice(0, 10)} layout="vertical" margin={{ left: 10, right: 20, top: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis type="category" dataKey="shortName" width={150} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderColor: '#cbd5e1', borderRadius: 6 }} />
                <Bar dataKey="avgScore" name="Avg Trend Score" fill="#0f4c81" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Publication Timeline</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.timeline} margin={{ left: 0, right: 16, top: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderColor: '#cbd5e1', borderRadius: 6 }} />
                <Line type="monotone" dataKey="count" name="Articles" stroke="#0f172a" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Entries by Source Platform</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.bySource.slice(0, 8)} margin={{ left: 0, right: 12, top: 8, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="source" tick={{ fontSize: 10, fill: '#475569' }} interval={0} angle={-18} textAnchor="end" height={48} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderColor: '#cbd5e1', borderRadius: 6 }} />
                <Bar dataKey="count" name="Items" fill="#334155" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Top Ranked Emerging Technologies */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Top Ranked Innovations</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {data.topInnovations.map((item, idx) => (
            <div key={item.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-slate-500">
                  {idx + 1}. {item.industry} · {item.source_name} ·{' '}
                  <span className={statusTextColor(item.verification_status)}>{item.verification_status}</span>
                </div>
                <div className="mt-0.5 text-sm font-medium text-slate-900 truncate">{item.title}</div>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  Source
                  <ExternalLink className="h-3 w-3" />
                </a>
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums w-14 text-right">
                  {item.trend_score}/100
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
