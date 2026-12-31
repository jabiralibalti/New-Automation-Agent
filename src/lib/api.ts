export async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const { headers, ...rest } = options ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(headers as Record<string, string> | undefined),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string })?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function statusTextColor(status: string): string {
  switch (status) {
    case 'Verified Research':
    case 'Commercially Available':
    case 'SENT':
    case 'active':
      return 'text-emerald-700';
    case 'PENDING_APPROVAL':
    case 'Prototype Reported':
    case 'Needs Review':
    case 'APPROVED':
    case 'SIMULATED':
      return 'text-amber-700';
    case 'REJECTED':
    case 'FAILED':
    case 'unsubscribed':
      return 'text-red-700';
    default:
      return 'text-slate-600';
  }
}
