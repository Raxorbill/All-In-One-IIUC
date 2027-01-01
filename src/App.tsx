import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Gamepad2, Home, LayoutGrid } from 'lucide-react';
import { Repository } from './data/repository';
import type { Catalog, DriveIndex, Resource } from './models/catalog';
import { StoreProvider, useStore } from './services/store';
import { subscribeAuth } from './services/firebase';
import {
  recordAnonymousVisit,
  recordUserHeartbeat,
  type AnalyticsTab,
} from './services/analytics';
import type { Route, TabIndex } from './types/navigation';
import { Heading, Toast } from './components/Common';
import {
  AppsScreen,
  BookmarksScreen,
  HomeScreen,
  SettingsScreen,
} from './screens/HomeScreen';
import {
  CourseScreen,
  FinderScreen,
  LessonsScreen,
  TermScreen,
} from './screens/LessonsScreen';
import { CourseTrackerScreen, StudyTrackerScreen } from './screens/StudyTrackerScreen';
import { ArenaScreen, MatchScreen } from './screens/ArenaScreen';
import { AdminScreen } from './screens/AdminScreen';
import { OnlineMatchScreen } from './screens/OnlineMatchScreen';
import { normalizeRoomCode } from './services/onlineArena';
import { CachedViewerLayer, FolderScreen } from './screens/DriveScreen';

const MAX_CACHED_PREVIEWS = 3;

function LoadingSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[820px] px-[18px] pt-3 pb-8">
      {[64, 160, 86, 86].map((h, i) => (
        <div
          key={i}
          className={`animate-shimmer mt-3.5 w-full rounded-[18px] ${
            h === 64 ? 'h-16' : h === 160 ? 'h-40' : 'h-[86px]'
          }`}
        />
      ))}
    </div>
  );
}

function IntroSplash({
  exiting,
  onSkip,
}: {
  exiting: boolean;
  onSkip: () => void;
}) {
  return (
    <div
      role="presentation"
      onClick={onSkip}
      className={`fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-[var(--bg)] p-6 transition-all duration-500 ease-out ${
        exiting ? 'pointer-events-none scale-[1.04] opacity-0' : 'scale-100 opacity-100'
      }`}
    >
      {/* Ambient keynote stage glow */}
      <div className="intro-backdrop-glow animate-intro-glow pointer-events-none absolute inset-0" />

      {/* Center origin ignition point & expanding pulse ring */}
      <div className="pointer-events-none absolute inset-0">
        <span className="animate-intro-ring absolute left-1/2 top-1/2 h-14 w-14 rounded-full border border-[var(--primary)]/60" />
        <span className="animate-intro-point absolute left-1/2 top-1/2 h-3.5 w-3.5 rounded-full bg-[var(--primary)] shadow-[0_0_24px_rgba(16,185,129,0.75)]" />
      </div>

      {/* Main stacked presentation content */}
      <div className="relative z-10 flex w-full max-w-[420px] flex-col items-center text-center">
        {/* Crest rises cleanly from center divider */}
        <div className="mb-4 overflow-hidden px-4 pt-2">
          <img
            src="/favicon.png"
            alt="All-In-One IIUC logo"
            className="animate-intro-crest mx-auto h-[104px] w-[104px] rounded-[24px] drop-shadow-[0_12px_28px_rgba(0,55,22,0.22)]"
          />
        </div>

        {/* Title spreads outward from one center point + specular sheen */}
        <div className="relative inline-block overflow-hidden px-2 py-0.5">
          <Heading className="animate-intro-title whitespace-nowrap text-[clamp(26px,7vw,36px)] font-extrabold text-[var(--ink)]">
            All-In-One IIUC
          </Heading>
          <span
            aria-hidden="true"
            className="animate-intro-sheen pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/75 to-transparent dark:via-[#59e5b1]/35"
          />
        </div>

        {/* Center-out spreading hairline divider */}
        <div className="mt-3 flex w-full max-w-[240px] justify-center">
          <div className="animate-intro-line h-[2px] w-full rounded-full bg-gradient-to-r from-transparent via-[var(--primary)] to-transparent" />
        </div>

        {/* Tracked keynote subtitle */}
        <p className="animate-intro-subtitle mt-3.5 whitespace-nowrap text-[11px] font-bold uppercase text-[var(--primary)]">
          CSE Student Companion
        </p>

        {/* Minimal progress bar */}
        <div className="mt-8 h-[2px] w-28 overflow-hidden rounded-full bg-[var(--outline)]">
          <div className="animate-intro-progress h-full w-full rounded-full bg-[var(--primary)]" />
        </div>
      </div>
    </div>
  );
}

const NAV_ITEMS: ReadonlyArray<{ label: string; tab: TabIndex }> = [
  { label: 'Home', tab: 0 },
  { label: 'Lessons', tab: 1 },
  { label: 'Apps', tab: 2 },
  { label: 'Arena', tab: 3 },
];

function Shell({
  tab,
  stack,
  push,
  pop,
  replaceTop,
  selectTab,
  cachedViewerIds,
  loadedViewerIds,
  onViewerLoaded,
  pendingRoomCode,
  onConsumeRoomCode,
}: {
  tab: TabIndex;
  stack: Route[];
  push: (route: Route) => void;
  pop: () => void;
  replaceTop: (route: Route) => void;
  selectTab: (next: TabIndex) => void;
  cachedViewerIds: string[];
  loadedViewerIds: Set<string>;
  onViewerLoaded: (fileId: string) => void;
  pendingRoomCode: string;
  onConsumeRoomCode: () => void;
}) {
  const { data, tracker, player, saved } = useStore();
  const activeRoute = stack.length > 0 ? stack[stack.length - 1] : null;
  const activeViewer =
    activeRoute?.name === 'viewer'
      ? { resource: activeRoute.resource, fileId: activeRoute.fileId }
      : null;

  useEffect(() => {
    const tabMap: AnalyticsTab[] = ['home', 'lessons', 'apps', 'arena'];
    const currentTab = tabMap[tab] ?? 'home';

    // Track anonymous site visitors (no sign-in required), skipping direct Admin Panel loads
    if (activeRoute?.name !== 'admin') {
      void recordAnonymousVisit({
        activeTerm: tracker.activeTerm,
        lastTab: currentTab,
      });
    }

    const sendHeartbeat = () => {
      const completedTopics = data.courses.reduce(
        (sum, course) => sum + tracker.progress(course).done,
        0,
      );
      void recordUserHeartbeat({
        displayName: player,
        activeTerm: tracker.activeTerm,
        completedTopics,
        bookmarksCount: saved.length,
        lastTab: currentTab,
      });
    };

    const unsub = subscribeAuth((user) => {
      if (user?.emailVerified) sendHeartbeat();
    });
    return unsub;
  }, [data, tracker, player, saved.length, tab, activeRoute?.name]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <CachedViewerLayer
        active={activeViewer}
        cachedIds={cachedViewerIds}
        loadedSet={loadedViewerIds}
        onLoaded={onViewerLoaded}
        onBack={pop}
      />

      {!activeViewer && (
        <main className={`mx-auto w-full max-w-[820px] ${activeRoute ? '' : 'pb-[84px]'}`}>
          {activeRoute ? (
            <div key={`${activeRoute.name}-${stack.length}`} className="animate-view">
              {activeRoute.name === 'settings' && (
                <SettingsScreen
                  onBack={pop}
                  onOpenAdmin={() => push({ name: 'admin' })}
                />
              )}
              {activeRoute.name === 'admin' && <AdminScreen onBack={pop} />}
              {activeRoute.name === 'bookmarks' && <BookmarksScreen onBack={pop} />}
              {activeRoute.name === 'finder' && (
                <FinderScreen onBack={pop} onNavigate={push} />
              )}
              {activeRoute.name === 'term' && (
                <TermScreen term={activeRoute.term} onBack={pop} onNavigate={push} />
              )}
              {activeRoute.name === 'course' && (
                <CourseScreen course={activeRoute.course} onBack={pop} onNavigate={push} />
              )}
              {activeRoute.name === 'studyTracker' && (
                <StudyTrackerScreen onBack={pop} onNavigate={push} />
              )}
              {activeRoute.name === 'courseTracker' && (
                <CourseTrackerScreen
                  course={activeRoute.course}
                  onBack={pop}
                  onNavigate={push}
                />
              )}
              {activeRoute.name === 'folder' && (
                <FolderScreen
                  folderId={activeRoute.folderId}
                  title={activeRoute.title}
                  url={activeRoute.url}
                  onBack={pop}
                />
              )}
              {activeRoute.name === 'onlineMatch' && (
                <OnlineMatchScreen
                  roomCode={activeRoute.roomCode}
                  onBack={pop}
                  onSwitchRoom={(nextCode) => replaceTop({ name: 'onlineMatch', roomCode: nextCode })}
                />
              )}
              {activeRoute.name === 'match' && (
                <MatchScreen
                  game={activeRoute.game}
                  playerName={activeRoute.playerName}
                  mode={activeRoute.mode}
                  difficulty={activeRoute.difficulty}
                  onBack={pop}
                />
              )}
            </div>
          ) : (
            <div key={`tab-${tab}`} className="animate-view">
              {tab === 0 && <HomeScreen onSelectTab={selectTab} onNavigate={push} />}
              {tab === 1 && <LessonsScreen onNavigate={push} />}
              {tab === 2 && <AppsScreen />}
              {tab === 3 && (
                <ArenaScreen
                  onNavigate={push}
                  initialRoomCode={pendingRoomCode}
                  onConsumeRoomCode={onConsumeRoomCode}
                />
              )}
            </div>
          )}
        </main>
      )}

      {!activeRoute && (
        <nav
          aria-label="Primary navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--outline)] bg-[var(--surface)]"
        >
          <div className="mx-auto flex h-[72px] max-w-[820px] items-center justify-around px-2">
            {NAV_ITEMS.map(({ label, tab: itemTab }) => {
              const selected = tab === itemTab;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => selectTab(itemTab)}
                  aria-current={selected ? 'page' : undefined}
                  className="flex min-w-[64px] flex-col items-center justify-center gap-1 py-1"
                >
                  <span
                    className={`flex h-8 w-16 items-center justify-center rounded-full transition-colors ${
                      selected
                        ? 'bg-[var(--primary-container)] text-[var(--primary)]'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {itemTab === 0 && (
                      <Home className="h-[22px] w-[22px]" strokeWidth={selected ? 2.4 : 1.9} />
                    )}
                    {itemTab === 1 && (
                      <BookOpen className="h-[22px] w-[22px]" strokeWidth={selected ? 2.4 : 1.9} />
                    )}
                    {itemTab === 2 && (
                      <LayoutGrid className="h-[22px] w-[22px]" strokeWidth={selected ? 2.4 : 1.9} />
                    )}
                    {itemTab === 3 && (
                      <Gamepad2 className="h-[22px] w-[22px]" strokeWidth={selected ? 2.4 : 1.9} />
                    )}
                  </span>
                  <span className="text-[12px] font-semibold text-[var(--ink)]">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <Toast />
    </div>
  );
}

export default function App() {
  const repository = useMemo(() => new Repository(), []);
  const [introReady, setIntroReady] = useState(false);
  const [introHidden, setIntroHidden] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [driveIndex, setDriveIndex] = useState<DriveIndex>({});
  const [error, setError] = useState(false);

  const [pendingRoomCode, setPendingRoomCode] = useState(() => {
    try {
      const code = normalizeRoomCode(new URLSearchParams(window.location.search).get('room') ?? '');
      return code.length === 6 ? code : '';
    } catch {
      return '';
    }
  });
  const [tab, setTab] = useState<TabIndex>(() => (pendingRoomCode ? 3 : 0));
  const [stack, setStack] = useState<Route[]>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const adminParam = params.get('admin');
      if (adminParam === '1' || adminParam === 'true') {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('admin');
        window.history.replaceState({}, '', cleanUrl.toString());
        return [{ name: 'admin' }];
      }
    } catch {
      // Ignore URL errors
    }
    return [];
  });
  const [cachedViewerIds, setCachedViewerIds] = useState<string[]>([]);
  const [loadedViewerIds, setLoadedViewerIds] = useState<Set<string>>(() => new Set());

  const push = useCallback((route: Route) => {
    setStack((prev) => [...prev, route]);
    if (route.name === 'viewer') {
      setCachedViewerIds((prev) => {
        const next = [route.fileId, ...prev.filter((id) => id !== route.fileId)];
        const trimmed = next.slice(0, MAX_CACHED_PREVIEWS);
        if (trimmed.length < next.length) {
          const keep = new Set(trimmed);
          setLoadedViewerIds((loaded) => {
            const cleaned = new Set<string>();
            for (const id of loaded) {
              if (keep.has(id)) cleaned.add(id);
            }
            return cleaned;
          });
        }
        return trimmed;
      });
    }
    window.scrollTo({ top: 0 });
  }, []);

  const pop = useCallback(() => {
    setStack((prev) => prev.slice(0, -1));
    window.scrollTo({ top: 0 });
  }, []);

  const replaceTop = useCallback((route: Route) => {
    setStack((prev) => (prev.length > 0 ? [...prev.slice(0, -1), route] : [route]));
    window.scrollTo({ top: 0 });
  }, []);

  const consumeRoomCode = useCallback(() => {
    setPendingRoomCode('');
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore history errors
    }
  }, []);

  const selectTab = useCallback((next: TabIndex) => {
    setStack([]);
    setTab(next);
    window.scrollTo({ top: 0 });
  }, []);

  const handleViewerLoaded = useCallback((fileId: string) => {
    setLoadedViewerIds((prev) => {
      if (prev.has(fileId)) return prev;
      const next = new Set(prev);
      next.add(fileId);
      return next;
    });
  }, []);

  const handleOpenResource = useCallback(
    (resource: Resource) => {
      if (resource.driveFileId) {
        push({ name: 'viewer', resource, fileId: resource.driveFileId });
        return;
      }
      if (resource.driveFolderId) {
        push({
          name: 'folder',
          folderId: resource.driveFolderId,
          title: resource.title,
          url: resource.url,
        });
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = resource.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    },
    [push],
  );

  const loadCatalog = useCallback(() => {
    setError(false);
    setCatalog(null);
    Promise.all([repository.load(), repository.loadDriveIndex()])
      .then(([loadedCatalog, loadedIndex]) => {
        setCatalog(loadedCatalog);
        setDriveIndex(loadedIndex);
      })
      .catch(() => setError(true));
  }, [repository]);

  useEffect(() => {
    loadCatalog();
    const timer = window.setTimeout(() => setIntroReady(true), 1780);
    return () => window.clearTimeout(timer);
  }, [loadCatalog]);

  const shouldExitIntro = introReady && (Boolean(catalog) || error);

  useEffect(() => {
    if (!shouldExitIntro || introHidden) return;
    const timer = window.setTimeout(() => setIntroHidden(true), 510);
    return () => window.clearTimeout(timer);
  }, [shouldExitIntro, introHidden]);

  const skipIntro = useCallback(() => {
    setIntroReady(true);
    if (catalog || error) {
      setIntroHidden(true);
    }
  }, [catalog, error]);

  return (
    <>
      {error ? (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6">
          <button
            type="button"
            onClick={loadCatalog}
            className="rounded-full bg-[var(--primary)] px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90"
          >
            Could not load. Retry
          </button>
        </div>
      ) : !catalog ? (
        <LoadingSkeleton />
      ) : (
        <StoreProvider
          initialCatalog={catalog}
          initialDriveIndex={driveIndex}
          repository={repository}
          onOpenResource={handleOpenResource}
        >
          <Shell
            tab={tab}
            stack={stack}
            push={push}
            pop={pop}
            replaceTop={replaceTop}
            selectTab={selectTab}
            cachedViewerIds={cachedViewerIds}
            loadedViewerIds={loadedViewerIds}
            onViewerLoaded={handleViewerLoaded}
            pendingRoomCode={pendingRoomCode}
            onConsumeRoomCode={consumeRoomCode}
          />
        </StoreProvider>
      )}

      {!introHidden && <IntroSplash exiting={shouldExitIntro} onSkip={skipIntro} />}
    </>
  );
}
