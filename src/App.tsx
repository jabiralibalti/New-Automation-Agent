import { useCallback, useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { Sidebar, type NavPage } from './components/Sidebar.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ResearchCenterPage } from './pages/ResearchCenterPage.tsx';
import { IndustryIntelligencePage } from './pages/IndustryIntelligencePage.tsx';
import { NewsletterGeneratorPage } from './pages/NewsletterGeneratorPage.tsx';
import { SubscribersPage } from './pages/SubscribersPage.tsx';
import { ApprovalCenterPage } from './pages/ApprovalCenterPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { PythonProjectPage } from './pages/PythonProjectPage.tsx';
import { apiJson } from './lib/api.ts';
import {
  clearCachedToken,
  googleSignIn,
  googleSignInRedirect,
  initAuth,
  isEmbeddedIframe,
  logout,
} from './lib/firebaseAuth.ts';
import type {
  AutomationSettings,
  DashboardSummary,
  EmailLog,
  Innovation,
  Newsletter,
  ResearchRunLog,
  ResearchSource,
  Subscriber,
} from './types/ieas.ts';

const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: 'Dashboard',
  research: 'Research Center',
  intelligence: 'Industry Intelligence',
  generator: 'Newsletter Generator',
  subscribers: 'Subscribers',
  approval: 'Approval Center',
  settings: 'Automation Settings',
  python: 'Python Project',
};

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [innovations, setInnovations] = useState<Innovation[]>([]);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [sources, setSources] = useState<ResearchSource[]>([]);
  const [settings, setSettings] = useState<AutomationSettings | null>(null);
  const [smtpConfigured, setSmtpConfigured] = useState(false);

  const [loading, setLoading] = useState(true);
  const [runningResearch, setRunningResearch] = useState(false);
  const [lastRunResult, setLastRunResult] = useState<{
    run: ResearchRunLog;
    sourceErrors: Array<{ source: string; error: string }>;
  } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string; popupBlocked?: boolean } | null>(null);
  const [gmailEmail, setGmailEmail] = useState<string | null>(null);
  const [gmailToken, setGmailToken] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGmailEmail(user.email);
        setGmailToken(token);
      },
      () => {
        setGmailEmail(null);
        setGmailToken(null);
      }
    );
    return unsubscribe;
  }, []);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setToast(null);
    try {
      const res = await googleSignIn();
      setGmailEmail(res.user.email);
      setGmailToken(res.accessToken);
      setToast({
        type: 'ok',
        text: `Gmail connected as ${res.user.email || 'your account'}. You can now send approved newsletters and test emails.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const blocked = msg.includes('popup-blocked') || msg.includes('popup-closed-by-user');
      setToast({
        type: 'err',
        popupBlocked: blocked || isEmbeddedIframe(),
        text: msg.includes('popup-blocked')
          ? isEmbeddedIframe()
            ? 'Your browser blocked the Google sign-in popup inside the preview pane. Open this app in a full browser tab and click Sign in with Google there.'
            : 'Your browser blocked the Google sign-in popup. Allow pop-ups for this site or use Redirect Sign-In below.'
          : msg
            ? `Google sign-in failed: ${msg}`
            : 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.',
      });
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleRedirect = async () => {
    try {
      await googleSignInRedirect();
    } catch (err) {
      setToast({
        type: 'err',
        popupBlocked: true,
        text: err instanceof Error ? err.message : 'Unable to start redirect sign-in.',
      });
    }
  };

  const handleGoogleSignOut = async () => {
    await logout();
    setGmailEmail(null);
    setGmailToken(null);
    setToast({ type: 'ok', text: 'Disconnected Gmail account.' });
  };

  const handleAuthExpired = () => {
    clearCachedToken();
    setGmailToken(null);
    setGmailEmail(null);
  };

  const loadAll = useCallback(async () => {
    try {
      const [dashRes, innRes, subRes, nlRes, srcRes, setRes] = await Promise.all([
        apiJson<DashboardSummary>('/api/dashboard'),
        apiJson<{ innovations: Innovation[] }>('/api/innovations?sortBy=score_desc'),
        apiJson<{ subscribers: Subscriber[] }>('/api/subscribers'),
        apiJson<{ newsletters: Newsletter[]; email_logs: EmailLog[]; smtp_configured: boolean }>('/api/newsletters'),
        apiJson<{ sources: ResearchSource[] }>('/api/sources'),
        apiJson<{ settings: AutomationSettings; smtp_configured: boolean }>('/api/settings'),
      ]);
      setDashboard(dashRes);
      setInnovations(innRes.innovations);
      setSubscribers(subRes.subscribers);
      setNewsletters(nlRes.newsletters);
      setEmailLogs(nlRes.email_logs);
      setSources(srcRes.sources);
      setSettings(setRes.settings);
      setSmtpConfigured(setRes.smtp_configured);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Unable to reach API server.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Handle unsubscribe query param safely inside the app
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('unsubscribe');
    if (token) {
      try {
        const decoded = atob(token.replace(/-/g, '+').replace(/_/g, '/'));
        if (decoded.includes('@')) {
          apiJson('/api/subscribers/unsubscribe', {
            method: 'POST',
            body: JSON.stringify({ email: decoded }),
          })
            .then(() => {
              setToast({ type: 'ok', text: `Unsubscribed ${decoded} from future newsletters.` });
              void loadAll();
            })
            .catch(() => {});
        }
      } catch {
        // Ignore malformed token
      }
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [loadAll]);

  const handleRunResearch = async (mode?: 'live_rss' | 'demo_seed') => {
    setRunningResearch(true);
    setToast(null);
    try {
      const res = await apiJson<{
        run: ResearchRunLog;
        added: Innovation[];
        sourceErrors: Array<{ source: string; error: string }>;
      }>('/api/research/run', {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      setLastRunResult({ run: res.run, sourceErrors: res.sourceErrors });
      setToast({ type: 'ok', text: res.run.notes });
      await loadAll();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Research run failed' });
    } finally {
      setRunningResearch(false);
    }
  };

  const pendingCount = newsletters.filter((n) => n.approval_status === 'PENDING_APPROVAL').length;
  const activeSubscriberCount = subscribers.filter((s) => s.subscription_status === 'active').length;

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      <Sidebar
        activePage={activePage}
        pendingCount={pendingCount}
        demoMode={settings?.demo_mode ?? false}
        gmailEmail={gmailEmail}
        mobileOpen={mobileOpen}
        onSelect={setActivePage}
        onSignOut={() => void handleGoogleSignOut()}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Clean single-row Top Bar with breadcrumb & single action */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap shrink-0">IEAS</span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{PAGE_TITLES[activePage]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activePage === 'python' ? (
              <a
                href="/api/python-project/download"
                download="Innovation-Email-Automation-System.zip"
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Download ZIP
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setActivePage('approval')}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {pendingCount > 0 ? `Review Approvals (${pendingCount})` : 'Approval Center'}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-4">
          {toast && (
            <div
              className={`px-4 py-3 rounded-md border text-sm flex flex-wrap items-center justify-between gap-3 ${
                toast.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span>{toast.text}</span>
              <div className="flex items-center gap-3 shrink-0">
                {toast.popupBlocked && (
                  <>
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap"
                    >
                      Open in New Tab
                    </a>
                    {!isEmbeddedIframe() && (
                      <button
                        type="button"
                        onClick={() => void handleGoogleRedirect()}
                        className="px-3 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        Use Redirect Sign-In
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="text-xs font-medium underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardPage
              data={dashboard}
              loading={loading}
              onNavigate={setActivePage}
              onRunResearch={() => void handleRunResearch()}
              runningResearch={runningResearch}
            />
          )}

          {activePage === 'research' && (
            <ResearchCenterPage
              innovations={innovations}
              demoMode={settings?.demo_mode ?? true}
              runningResearch={runningResearch}
              lastRunResult={lastRunResult}
              onRunResearch={(mode) => void handleRunResearch(mode)}
            />
          )}

          {activePage === 'intelligence' && <IndustryIntelligencePage refreshKey={refreshKey} />}

          {activePage === 'generator' && (
            <NewsletterGeneratorPage
              innovations={innovations}
              onCreated={() => void loadAll()}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'subscribers' && (
            <SubscribersPage subscribers={subscribers} onRefresh={() => void loadAll()} />
          )}

          {activePage === 'approval' && (
            <ApprovalCenterPage
              newsletters={newsletters}
              emailLogs={emailLogs}
              activeSubscriberCount={activeSubscriberCount}
              smtpConfigured={smtpConfigured}
              demoMode={settings?.demo_mode ?? false}
              gmailEmail={gmailEmail}
              gmailToken={gmailToken}
              signingIn={signingIn}
              onGoogleSignIn={() => void handleGoogleSignIn()}
              onGoogleSignOut={() => void handleGoogleSignOut()}
              onAuthExpired={handleAuthExpired}
              onRefresh={() => void loadAll()}
            />
          )}

          {activePage === 'settings' && settings && (
            <SettingsPage
              settings={settings}
              sources={sources}
              smtpConfigured={smtpConfigured}
              gmailEmail={gmailEmail}
              signingIn={signingIn}
              onGoogleSignIn={() => void handleGoogleSignIn()}
              onGoogleSignOut={() => void handleGoogleSignOut()}
              onRefresh={() => void loadAll()}
            />
          )}

          {activePage === 'python' && <PythonProjectPage />}
        </main>
      </div>
    </div>
  );
}
