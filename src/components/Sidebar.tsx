import {
  LayoutDashboard,
  SearchCheck,
  BarChart3,
  FileText,
  Users,
  ShieldCheck,
  SlidersHorizontal,
  FolderCode,
  X,
} from 'lucide-react';

export type NavPage =
  | 'dashboard'
  | 'research'
  | 'intelligence'
  | 'generator'
  | 'subscribers'
  | 'approval'
  | 'settings'
  | 'python';

interface SidebarProps {
  activePage: NavPage;
  pendingCount: number;
  demoMode: boolean;
  gmailEmail: string | null;
  mobileOpen: boolean;
  onSelect: (page: NavPage) => void;
  onSignOut: () => void;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'research', label: 'Research Center', icon: SearchCheck },
  { id: 'intelligence', label: 'Industry Intelligence', icon: BarChart3 },
  { id: 'generator', label: 'Newsletter Generator', icon: FileText },
  { id: 'subscribers', label: 'Subscribers', icon: Users },
  { id: 'approval', label: 'Approval Center', icon: ShieldCheck },
  { id: 'settings', label: 'Automation Settings', icon: SlidersHorizontal },
  { id: 'python', label: 'Python Project', icon: FolderCode },
];

export function Sidebar({
  activePage,
  pendingCount,
  demoMode,
  gmailEmail,
  mobileOpen,
  onSelect,
  onSignOut,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200">
        <button
          type="button"
          onClick={() => {
            onSelect('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="24" height="24" rx="5" fill="#0F172A" />
            <path d="M6 12h4l2-5 2 10 2-5h2" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="font-display text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
            IEAS Admin
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'approval' && pendingCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-amber-300' : 'text-amber-700 font-semibold'
                  }`}
                >
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-5 py-4 text-xs text-slate-500 space-y-1.5">
        {gmailEmail ? (
          <>
            <div className="font-medium text-emerald-700 truncate" title={gmailEmail}>
              Gmail connected
            </div>
            <div className="font-mono text-[11px] text-slate-700 truncate">{gmailEmail}</div>
            <button
              type="button"
              onClick={onSignOut}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 underline cursor-pointer"
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <div className="font-medium text-slate-700">
              {demoMode ? 'Demo Mode active' : 'Gmail not connected'}
            </div>
            <p className="leading-relaxed">
              Approval required before any subscriber email is sent.
            </p>
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 w-64 max-w-[82vw] z-50">
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
