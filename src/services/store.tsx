import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { StudyTracker } from './studyTracker';
import { Repository } from '../data/repository';
import {
  Catalog,
  resourceFromDriveEntry,
  type DriveIndex,
  type Resource,
} from '../models/catalog';

const DARK_KEY = 'dark';
const PLAYER_KEY = 'player';
const RECENT_KEY = 'recent';
const SAVED_KEY = 'saved';

function readBool(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function readString(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function readStringList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export interface StoreValue {
  data: Catalog;
  tracker: StudyTracker;
  updateTracker: (write: () => boolean) => boolean;
  driveIndex: DriveIndex;
  allResources: Map<string, Resource>;
  dark: boolean;
  player: string;
  recent: Resource | null;
  saved: string[];
  marked: (r: Resource) => boolean;
  setDark: (value: boolean) => boolean;
  setPlayer: (id: string) => boolean;
  recordRecent: (r: Resource) => boolean;
  toggleBookmark: (r: Resource) => boolean;
  sync: () => Promise<void>;
  toast: string | null;
  showMessage: (msg: string) => void;
  clearMessage: () => void;
  openResource: (r: Resource) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({
  initialCatalog,
  initialDriveIndex,
  repository,
  onOpenResource,
  children,
}: {
  initialCatalog: Catalog;
  initialDriveIndex: DriveIndex;
  repository: Repository;
  onOpenResource: (r: Resource) => void;
  children: ReactNode;
}) {
  const [data, setData] = useState<Catalog>(initialCatalog);
  const [dark, setDarkState] = useState<boolean>(() => readBool(DARK_KEY));
  const [player, setPlayerState] = useState<string>(() => readString(PLAYER_KEY));
  const [recentUrl, setRecentUrl] = useState<string>(() => readString(RECENT_KEY));
  const [saved, setSaved] = useState<string[]>(() => readStringList(SAVED_KEY));
  const tracker = useMemo(() => new StudyTracker({
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  }), []);
  const [trackerRevision, setTrackerRevision] = useState(0);
  useEffect(() => {
    const notify = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith('iiuc.study_tracker.v1.')) {
        setTrackerRevision((n) => n + 1);
      }
    };
    window.addEventListener('storage', notify);
    return () => window.removeEventListener('storage', notify);
  }, []);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const allResources = useMemo(() => {
    const map = new Map<string, Resource>(data.all);
    for (const entries of Object.values(initialDriveIndex)) {
      for (const entry of entries) {
        try {
          const r = resourceFromDriveEntry(entry);
          if (!map.has(r.url)) {
            map.set(r.url, r);
          }
        } catch {
          // Ignore malformed index entries
        }
      }
    }
    return map;
  }, [data, initialDriveIndex]);

  const showMessage = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const updateTracker = useCallback((write: () => boolean) => {
    if (!write()) {
      showMessage('Could not save study progress on this device.');
      return false;
    }
    setTrackerRevision((n) => n + 1);
    return true;
  }, [showMessage]);

  const clearMessage = useCallback(() => {
    setToast(null);
  }, []);

  const setDark = useCallback(
    (value: boolean) => {
      try {
        localStorage.setItem(DARK_KEY, String(value));
        setDarkState(value);
        return true;
      } catch {
        showMessage('Could not save on this device.');
        return false;
      }
    },
    [showMessage],
  );

  const setPlayer = useCallback(
    (id: string) => {
      try {
        localStorage.setItem(PLAYER_KEY, id);
        setPlayerState(id);
        return true;
      } catch {
        showMessage('Could not save on this device.');
        return false;
      }
    },
    [showMessage],
  );

  const recordRecent = useCallback(
    (r: Resource) => {
      if (r.app) return true;
      try {
        localStorage.setItem(RECENT_KEY, r.url);
        setRecentUrl(r.url);
        return true;
      } catch {
        showMessage('Could not save on this device.');
        return false;
      }
    },
    [showMessage],
  );

  const toggleBookmark = useCallback(
    (r: Resource) => {
      try {
        setSaved((prev) => {
          const next = prev.filter((item) => item !== r.url);
          if (next.length === prev.length) {
            next.unshift(r.url);
          }
          localStorage.setItem(SAVED_KEY, JSON.stringify(next));
          return next;
        });
        return true;
      } catch {
        showMessage('Could not save on this device.');
        return false;
      }
    },
    [showMessage],
  );

  const marked = useCallback((r: Resource) => saved.includes(r.url), [saved]);

  const recent = useMemo(() => {
    if (!recentUrl) return null;
    try {
      const normalized = new URL(recentUrl).toString();
      return allResources.get(normalized) ?? allResources.get(recentUrl) ?? null;
    } catch {
      return null;
    }
  }, [allResources, recentUrl]);

  const sync = useCallback(async () => {
    const next = await repository.refresh();
    setData(next);
  }, [repository]);

  const value = useMemo<StoreValue>(
    () => ({
      data,
      tracker,
      updateTracker,
      driveIndex: initialDriveIndex,
      allResources,
      dark,
      player,
      recent,
      saved,
      marked,
      setDark,
      setPlayer,
      recordRecent,
      toggleBookmark,
      sync,
      toast,
      showMessage,
      clearMessage,
      openResource: onOpenResource,
    }),
    [
      data,
      tracker,
      trackerRevision,
      updateTracker,
      initialDriveIndex,
      allResources,
      dark,
      player,
      recent,
      saved,
      marked,
      setDark,
      setPlayer,
      recordRecent,
      toggleBookmark,
      sync,
      toast,
      showMessage,
      clearMessage,
      onOpenResource,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
