import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  Eye,
  Gamepad2,
  Globe,
  Loader2,
  LogOut,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import {
  deleteMatchAsAdmin,
  fetchAdminDashboardStats,
  type AdminDashboardStats,
} from '../services/analytics';
import {
  ADMIN_EMAIL,
  describeAuthError,
  isAdminUser,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
} from '../services/firebase';
import { useStore } from '../services/store';
import {
  EmptyState,
  Feed,
  Heading,
  Panel,
  SectionHeader,
  SubPageHeader,
} from '../components/Common';

const GAME_NAMES = ['Chess', 'Connect 4', 'Tic-Tac-Toe'] as const;
const SHORT_TERMS = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'] as const;
const TAB_LABELS = [
  ['home', 'Home'],
  ['lessons', 'Lessons'],
  ['apps', 'Apps'],
  ['arena', 'Arena'],
] as const;

function formatRelative(ms: number | undefined): string {
  if (!ms) return '—';
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function AdminScreen({ onBack }: { onBack: () => void }) {
  const { data, driveIndex, showMessage } = useStore();
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deletingCode, setDeletingCode] = useState('');

  useEffect(() => {
    const unsub = subscribeAuth((u) => {
      setAuthUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const authorized = isAdminUser(authUser);

  const loadStats = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    setError('');
    try {
      const next = await fetchAdminDashboardStats();
      setStats(next);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.includes('index')
            ? 'Firestore index is building. Please refresh in a moment.'
            : 'Could not load statistics. Try refreshing.'
          : 'Could not load statistics.',
      );
    } finally {
      setLoading(false);
    }
  }, [authorized]);

  useEffect(() => {
    if (authReady && authorized) {
      void loadStats();
    }
  }, [authReady, authorized, loadStats]);

  const catalogStats = useMemo(() => {
    let topics = 0;
    let notes = 0;
    let sheets = 0;
    let videos = 0;
    for (const c of data.courses) {
      topics += c.topics.length;
      notes += c.notes.length;
      sheets += c.sheets.length;
      videos += c.videos.length;
    }
    return {
      terms: data.terms.length,
      courses: data.courses.length,
      topics,
      notes,
      sheets,
      videos,
      folders: Object.keys(driveIndex).length,
    };
  }, [data, driveIndex]);

  const handleSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDeleteMatch = async (code: string) => {
    if (deletingCode) return;
    setDeletingCode(code);
    try {
      await deleteMatchAsAdmin(code);
      showMessage(`Removed room ${code}`);
      await loadStats();
    } catch {
      showMessage('Could not delete room.');
    } finally {
      setDeletingCode('');
    }
  };

  const maxTermCount = useMemo(() => {
    if (!stats) return 1;
    return Math.max(1, ...Object.values(stats.visitorTerms));
  }, [stats]);

  const maxTabCount = useMemo(() => {
    if (!stats) return 1;
    return Math.max(1, ...Object.values(stats.visitorTabs));
  }, [stats]);

  const maxGameCount = useMemo(() => {
    if (!stats) return 1;
    return Math.max(1, ...stats.matchesByGame);
  }, [stats]);

  return (
    <div>
      <SubPageHeader
        onBack={onBack}
        titleNode={
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-heading flex items-center gap-2 truncate text-[19px] font-extrabold text-[var(--ink)]">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--primary)]" />
              <span>Admin Panel</span>
            </h1>
            {authorized && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadStats()}
                aria-label="Refresh statistics"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--primary)] transition hover:bg-[var(--primary-container)] disabled:opacity-45"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        }
      />

      <Feed>
        {!authReady ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
          </div>
        ) : !authUser ? (
          <div className="mx-auto max-w-[420px] py-8">
            <Panel>
              <div className="flex flex-col items-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-container)] text-[var(--primary)]">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <Heading className="mt-3 text-[20px]">Owner sign-in required</Heading>
                <p className="mt-1.5 text-[13px] text-[var(--ink-muted)]">
                  Sign in with your verified admin Google account to view live usage statistics.
                </p>
                {error && <p className="mt-3 text-[12.5px] font-semibold text-red-500">{error}</p>}
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignIn()}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-6 py-2.5 text-[14px] font-bold text-white transition hover:opacity-90 disabled:opacity-60 dark:text-[#003716]"
                >
                  {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Sign in with Google</span>
                </button>
              </div>
            </Panel>
          </div>
        ) : !authorized ? (
          <div className="mx-auto max-w-[420px] py-6">
            <EmptyState
              title="Access restricted"
              hint={`Signed in as ${authUser.email || 'another account'}. This panel is restricted to the site owner.`}
              icon={<ShieldCheck className="h-5 w-5" />}
            />
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="mx-auto flex items-center gap-2 rounded-full border border-[var(--outline)] bg-[var(--surface)] px-5 py-2.5 text-[13px] font-semibold text-[var(--ink)] transition hover:border-[var(--primary)]/50"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out &amp; switch account</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--ink-muted)]">
              <span className="truncate">
                Owner: <strong className="text-[var(--ink)]">{ADMIN_EMAIL}</strong>
              </span>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--primary)] hover:underline"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>

            {error && (
              <div className="rounded-[14px] border border-red-400/40 bg-red-500/10 px-4 py-3 text-[13px] font-medium text-red-600 dark:text-red-400">
                {error}
              </div>
            )}

            {loading && !stats ? (
              <div className="flex flex-col items-center justify-center py-16 text-[var(--ink-muted)]">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
                <p className="mt-2.5 text-sm">Loading live statistics…</p>
              </div>
            ) : (
              stats && (
                <>
                  {/* Hero KPI grid — ALL visitors (no sign-in needed) */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <StatTile
                      icon={<Globe className="h-4 w-4" />}
                      label="Total visitors"
                      value={stats.totalVisitors}
                      sub="Unique browsers"
                    />
                    <StatTile
                      icon={<Eye className="h-4 w-4" />}
                      label="Total visits"
                      value={stats.totalVisits}
                      sub={`${stats.visitorsToday} today (UTC)`}
                    />
                    <StatTile
                      icon={<Activity className="h-4 w-4" />}
                      label="Active (24h)"
                      value={stats.visitorsLast24h}
                      sub={`${stats.visitorsLast7d} in 7 days`}
                    />
                    <StatTile
                      icon={<Users className="h-4 w-4" />}
                      label="Signed-in users"
                      value={stats.totalUsers}
                      sub={`${stats.activeToday} active (24h)`}
                    />
                  </div>

                  {/* Secondary overview row */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <StatTile
                      icon={<Gamepad2 className="h-4 w-4" />}
                      label="Online matches"
                      value={stats.totalMatches}
                      sub={`${stats.playingMatches} live • ${stats.waitingMatches} open`}
                    />
                    <StatTile
                      icon={<Smartphone className="h-4 w-4" />}
                      label="Mobile visitors"
                      value={stats.visitorMobile}
                      sub={
                        stats.totalVisitors > 0
                          ? `${Math.round((stats.visitorMobile / stats.totalVisitors) * 100)}% of all`
                          : undefined
                      }
                    />
                    <StatTile
                      icon={<Monitor className="h-4 w-4" />}
                      label="Desktop visitors"
                      value={stats.visitorDesktop}
                      sub={
                        stats.totalVisitors > 0
                          ? `${Math.round((stats.visitorDesktop / stats.totalVisitors) * 100)}% of all`
                          : undefined
                      }
                    />
                  </div>

                  {/* Devices & Match Status */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Panel>
                      <div className="mb-3 text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        Games breakdown (latest {stats.sampledMatchesCount})
                      </div>
                      <div className="space-y-2.5">
                        {GAME_NAMES.map((label, idx) => {
                          const count = stats.matchesByGame[idx];
                          const pct = Math.round((count / maxGameCount) * 100);
                          return (
                            <div key={label}>
                              <div className="mb-1 flex justify-between text-[13px] font-semibold">
                                <span>{label}</span>
                                <span className="tabular-nums text-[var(--primary)]">{count}</span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-[var(--outline)]">
                                <div
                                  className="h-full rounded-full bg-[var(--primary)] transition-[width]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--outline)] pt-2.5 text-[11.5px] font-semibold text-[var(--ink-muted)]">
                        <span>Waiting: {stats.waitingMatches}</span>
                        <span>•</span>
                        <span>Playing: {stats.playingMatches}</span>
                        <span>•</span>
                        <span>Finished: {stats.finishedMatches}</span>
                      </div>
                    </Panel>

                    <Panel>
                      <div className="mb-3 text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        Popular tabs (latest {stats.sampledVisitorsCount} visitors)
                      </div>
                      <div className="space-y-2.5">
                        {TAB_LABELS.map(([key, label]) => {
                          const count = stats.visitorTabs[key] ?? 0;
                          const pct = Math.round((count / maxTabCount) * 100);
                          return (
                            <div key={key}>
                              <div className="mb-1 flex justify-between text-[13px] font-semibold">
                                <span>{label}</span>
                                <span className="tabular-nums text-[var(--primary)]">{count}</span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-[var(--outline)]">
                                <div
                                  className="h-full rounded-full bg-[var(--primary)] transition-[width]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-3 flex items-center justify-between rounded-[12px] bg-[var(--primary-container)]/60 px-3 py-2 text-[12.5px]">
                        <span className="font-medium text-[var(--ink)]">
                          Topics checked (signed-in sample)
                        </span>
                        <span className="font-heading font-extrabold tabular-nums text-[var(--primary)]">
                          {stats.totalTopicsCheckedSample}
                        </span>
                      </div>
                    </Panel>
                  </div>

                  {/* Visitors by semester */}
                  <Panel>
                    <div className="mb-3 text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Visitors by semester (latest {stats.sampledVisitorsCount})
                    </div>
                    <div className="grid grid-cols-8 items-end gap-1.5 pt-2">
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
                        const count = stats.visitorTerms[sem] ?? 0;
                        const heightPct = count > 0 ? Math.max(12, Math.round((count / maxTermCount) * 100)) : 4;
                        return (
                          <div key={sem} className="flex flex-col items-center gap-1">
                            <span className="text-[11px] font-bold tabular-nums text-[var(--ink)]">
                              {count}
                            </span>
                            <div className="flex h-20 w-full items-end rounded-lg bg-[var(--bg)] p-1">
                              <div
                                className={`w-full rounded-md transition-[height] ${
                                  count > 0 ? 'bg-[var(--primary)]' : 'bg-[var(--outline)]'
                                }`}
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                              {SHORT_TERMS[sem]}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </Panel>

                  {/* Catalog Overview */}
                  <Panel>
                    <div className="mb-2.5 text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      App library snapshot
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                      {[
                        ['Semesters', catalogStats.terms],
                        ['Courses', catalogStats.courses],
                        ['Topics', catalogStats.topics],
                        ['Notes', catalogStats.notes],
                        ['Sheets', catalogStats.sheets],
                        ['Folders', catalogStats.folders],
                      ].map(([label, val]) => (
                        <div key={String(label)} className="rounded-[12px] bg-[var(--bg)] px-2 py-2">
                          <div className="font-heading text-[16px] font-extrabold tabular-nums text-[var(--ink)]">
                            {val}
                          </div>
                          <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                            {label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </Panel>

                  {/* Recent Anonymous Visitors */}
                  <SectionHeader title={`Recent visitors (${stats.recentVisitors.length})`} />
                  {stats.recentVisitors.length === 0 ? (
                    <p className="rounded-[14px] border border-dashed border-[var(--outline)] px-4 py-4 text-center text-[13px] text-[var(--ink-muted)]">
                      No visits recorded yet. Anonymous visits appear automatically as students open
                      the site (no sign-in needed).
                    </p>
                  ) : (
                    <Panel paddingClass="p-0">
                      {stats.recentVisitors.map((v, idx) => (
                        <div
                          key={v.id}
                          className={`flex items-center justify-between gap-3 px-4 py-3 ${
                            idx > 0 ? 'border-t border-[var(--outline)]' : ''
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[14px] font-bold text-[var(--ink)]">
                              Visitor #{v.id.slice(-4).toUpperCase()}
                            </div>
                            <div className="text-[12px] capitalize text-[var(--ink-muted)]">
                              {SHORT_TERMS[v.activeTerm] ?? `${v.activeTerm}th`} sem • {v.visits}{' '}
                              {v.visits === 1 ? 'visit' : 'visits'} • {v.lastTab}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="text-[12px] font-semibold text-[var(--primary)]">
                              {formatRelative(v.lastSeenAt?.toMillis())}
                            </div>
                            <div className="text-[11px] capitalize text-[var(--ink-muted)]">
                              {v.device}
                            </div>
                          </div>
                        </div>
                      ))}
                    </Panel>
                  )}

                  {/* Recent Signed-in Students */}
                  <SectionHeader title={`Recent signed-in students (${stats.recentUsers.length})`} />
                  {stats.recentUsers.length === 0 ? (
                    <p className="rounded-[14px] border border-dashed border-[var(--outline)] px-4 py-4 text-center text-[13px] text-[var(--ink-muted)]">
                      No student activity recorded yet. Metrics appear after students sign in with Google.
                    </p>
                  ) : (
                    <Panel paddingClass="p-0">
                      {stats.recentUsers.map((u, idx) => (
                        <div
                          key={u.uid}
                          className={`flex items-center justify-between gap-3 px-4 py-3 ${
                            idx > 0 ? 'border-t border-[var(--outline)]' : ''
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[14px] font-bold text-[var(--ink)]">
                              {u.displayName}
                            </div>
                            <div className="text-[12px] text-[var(--ink-muted)]">
                              {SHORT_TERMS[u.activeTerm] ?? `${u.activeTerm}th`} sem • {u.sessions}{' '}
                              {u.sessions === 1 ? 'session' : 'sessions'} • {u.completedTopics} topics
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="text-[12px] font-semibold text-[var(--primary)]">
                              {formatRelative(u.lastSeenAt?.toMillis())}
                            </div>
                            <div className="text-[11px] capitalize text-[var(--ink-muted)]">
                              {u.device}
                            </div>
                          </div>
                        </div>
                      ))}
                    </Panel>
                  )}

                  {/* Recent Online Matches with delete moderation */}
                  <SectionHeader title={`Recent online matches (${stats.recentMatches.length})`} />
                  {stats.recentMatches.length === 0 ? (
                    <p className="rounded-[14px] border border-dashed border-[var(--outline)] px-4 py-4 text-center text-[13px] text-[var(--ink-muted)]">
                      No online matches yet.
                    </p>
                  ) : (
                    <Panel paddingClass="p-0">
                      {stats.recentMatches.map((m, idx) => (
                        <div
                          key={m.code}
                          className={`flex items-center justify-between gap-2 px-4 py-3 ${
                            idx > 0 ? 'border-t border-[var(--outline)]' : ''
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[14px] font-bold text-[var(--ink)]">
                                {GAME_NAMES[m.game]} • {m.code}
                              </span>
                              <span className="shrink-0 rounded-full bg-[var(--primary-container)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--primary)]">
                                {m.status}
                              </span>
                            </div>
                            <div className="truncate text-[12px] text-[var(--ink-muted)]">
                              {m.hostName} vs {m.guestName || 'waiting…'} • {m.moveCount} moves •{' '}
                              {formatRelative(m.updatedAt?.toMillis())}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={deletingCode === m.code}
                            onClick={() => void handleDeleteMatch(m.code)}
                            aria-label={`Delete room ${m.code}`}
                            title="Delete room"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] transition hover:bg-red-500/10 hover:text-red-500 disabled:opacity-40"
                          >
                            {deletingCode === m.code ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      ))}
                    </Panel>
                  )}

                  <p className="pt-1 text-center text-[11.5px] leading-relaxed text-[var(--ink-muted)]">
                    Total visitors and visits count every browser automatically (no sign-in needed,
                    no emails or IPs stored). Visits update at most once every 30 minutes per
                    browser.
                  </p>
                </>
              )
            )}
          </div>
        )}
      </Feed>
    </div>
  );
}

function StatTile({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  sub?: string;
}) {
  return (
    <Panel paddingClass="p-3.5">
      <div className="flex items-center gap-1.5 text-[var(--primary)]">
        {icon}
        <span className="truncate text-[11.5px] font-bold text-[var(--ink-muted)]">{label}</span>
      </div>
      <div className="font-heading mt-1.5 text-[24px] font-extrabold leading-none tabular-nums text-[var(--ink)]">
        {value}
      </div>
      {sub && <div className="mt-1 truncate text-[10.5px] font-medium text-[var(--ink-muted)]">{sub}</div>}
    </Panel>
  );
}
