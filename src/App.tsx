import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Gamepad2, Home, LayoutGrid } from 'lucide-react';
import { Repository } from './data/repository';
import type { Catalog, DriveIndex, Resource } from './models/catalog';
import { StoreProvider } from './services/store';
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

function IntroSplash() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6">
      <div className="animate-intro flex flex-col items-center text-center">
        <img src="/assets/crest.png" alt="IIUC crest" className="h-[112px] w-auto" />
        <Heading className="mt-5 text-[26px] text-[var(--ink)]">All-In-One IIUC</Heading>
        <p className="mt-1 text-[14px] text-[var(--ink-muted)]">CSE Student Companion</p>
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
  selectTab,
  cachedViewerIds,
  loadedViewerIds,
  onViewerLoaded,
}: {
  tab: TabIndex;
  stack: Route[];
  push: (route: Route) => void;
  pop: () => void;
  selectTab: (next: TabIndex) => void;
  cachedViewerIds: string[];
  loadedViewerIds: Set<string>;
  onViewerLoaded: (fileId: string) => void;
}) {
  const activeRoute = stack.length > 0 ? stack[stack.length - 1] : null;
  const activeViewer =
    activeRoute?.name === 'viewer'
      ? { resource: activeRoute.resource, fileId: activeRoute.fileId }
      : null;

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
              {activeRoute.name === 'settings' && <SettingsScreen onBack={pop} />}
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
              {activeRoute.name === 'studyTracker' && <StudyTrackerScreen onBack={pop} onNavigate={push} />}
              {activeRoute.name === 'courseTracker' && <CourseTrackerScreen course={activeRoute.course} onBack={pop} />}
              {activeRoute.name === 'folder' && (
                <FolderScreen
                  folderId={activeRoute.folderId}
                  title={activeRoute.title}
                  url={activeRoute.url}
                  onBack={pop}
                />
              )}
              {activeRoute.name === 'match' && (
                <MatchScreen
                  game={activeRoute.game}
                  playerName={activeRoute.playerName}
                  onBack={pop}
                />
              )}
            </div>
          ) : (
            <div key={`tab-${tab}`} className="animate-view">
              {tab === 0 && <HomeScreen onSelectTab={selectTab} onNavigate={push} />}
              {tab === 1 && <LessonsScreen onNavigate={push} />}
              {tab === 2 && <AppsScreen />}
              {tab === 3 && <ArenaScreen onNavigate={push} />}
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
  const [introDone, setIntroDone] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [driveIndex, setDriveIndex] = useState<DriveIndex>({});
  const [error, setError] = useState(false);

  const [tab, setTab] = useState<TabIndex>(0);
  const [stack, setStack] = useState<Route[]>([]);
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
    const timer = window.setTimeout(() => setIntroDone(true), 250);
    return () => window.clearTimeout(timer);
  }, [loadCatalog]);

  if (!introDone && !catalog) {
    return <IntroSplash />;
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6">
        <button
          type="button"
          onClick={loadCatalog}
          className="rounded-full bg-[var(--primary)] px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90"
        >
          Could not load. Retry
        </button>
      </div>
    );
  }

  if (!catalog) {
    return <LoadingSkeleton />;
  }

  return (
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
        selectTab={selectTab}
        cachedViewerIds={cachedViewerIds}
        loadedViewerIds={loadedViewerIds}
        onViewerLoaded={handleViewerLoaded}
      />
    </StoreProvider>
  );
}
