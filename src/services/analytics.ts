import {
  collection,
  deleteDoc,
  doc,
  getAggregateFromServer,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  sum,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isAdminUser, OperationType } from './firebase';
import { MATCHES_COLLECTION, parseOnlineMatch, type OnlineMatch } from './onlineArena';

export const ANALYTICS_COLLECTION = 'analytics_users';
export const VISITORS_COLLECTION = 'site_visitors';
const HEARTBEAT_KEY = 'iiuc_analytics_last_ping';
const VISITOR_ID_KEY = 'iiuc_visitor_id';
const VISITOR_REGISTERED_KEY = 'iiuc_visitor_registered';
const VISITOR_LAST_PING_KEY = 'iiuc_visitor_last_ping';
const HEARTBEAT_INTERVAL_MS = 30 * 60 * 1000; // Max 1 write per 30 minutes per browser
const VISITOR_ID_REGEX = /^v_[a-zA-Z0-9]{20,32}$/;
const VISITOR_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export type AnalyticsTab = 'home' | 'lessons' | 'apps' | 'arena';
export type DeviceKind = 'mobile' | 'desktop';

export interface AnalyticsUserRecord {
  uid: string;
  displayName: string;
  activeTerm: number;
  sessions: number;
  completedTopics: number;
  bookmarksCount: number;
  device: DeviceKind;
  lastTab: AnalyticsTab;
  createdAt?: Timestamp | null;
  lastSeenAt?: Timestamp | null;
}

export interface SiteVisitorRecord {
  id: string;
  device: DeviceKind;
  activeTerm: number;
  lastTab: AnalyticsTab;
  visits: number;
  dayKey: string;
  firstSeenAt?: Timestamp | null;
  lastSeenAt?: Timestamp | null;
}

export interface AdminDashboardStats {
  // Anonymous visitor stats (no sign-in required)
  totalVisitors: number;
  totalVisits: number;
  visitorsToday: number;
  visitorsLast24h: number;
  visitorsLast7d: number;
  visitorMobile: number;
  visitorDesktop: number;
  visitorTabs: Record<AnalyticsTab, number>;
  visitorTerms: Record<number, number>;
  recentVisitors: SiteVisitorRecord[];
  sampledVisitorsCount: number;
  // Signed-in student stats
  totalUsers: number;
  activeToday: number;
  activeThisWeek: number;
  totalMatches: number;
  waitingMatches: number;
  playingMatches: number;
  finishedMatches: number;
  matchesByGame: [number, number, number];
  usersByTerm: Record<number, number>;
  mobileUsers: number;
  desktopUsers: number;
  totalTopicsCheckedSample: number;
  recentUsers: AnalyticsUserRecord[];
  recentMatches: OnlineMatch[];
  sampledUsersCount: number;
  sampledMatchesCount: number;
}

function detectDevice(): DeviceKind {
  if (typeof window === 'undefined') return 'desktop';
  const mobileMatch = window.matchMedia?.('(max-width: 768px)').matches;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return mobileMatch || uaMobile ? 'mobile' : 'desktop';
}

function todayDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateVisitorId(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = 'v_';
  for (let i = 0; i < bytes.length; i++) {
    out += VISITOR_CHARS[bytes[i] % VISITOR_CHARS.length];
  }
  return out;
}

function getOrCreateVisitorId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY) ?? '';
    if (VISITOR_ID_REGEX.test(existing)) return existing;
    const fresh = generateVisitorId();
    localStorage.setItem(VISITOR_ID_KEY, fresh);
    localStorage.removeItem(VISITOR_REGISTERED_KEY);
    return fresh;
  } catch {
    return null;
  }
}

function parseAnalyticsUser(raw: Record<string, unknown>): AnalyticsUserRecord | null {
  if (
    typeof raw.uid !== 'string' ||
    typeof raw.displayName !== 'string' ||
    typeof raw.activeTerm !== 'number' ||
    typeof raw.sessions !== 'number' ||
    typeof raw.completedTopics !== 'number' ||
    typeof raw.bookmarksCount !== 'number' ||
    (raw.device !== 'mobile' && raw.device !== 'desktop') ||
    (raw.lastTab !== 'home' &&
      raw.lastTab !== 'lessons' &&
      raw.lastTab !== 'apps' &&
      raw.lastTab !== 'arena')
  ) {
    return null;
  }

  return {
    uid: raw.uid,
    displayName: raw.displayName,
    activeTerm: raw.activeTerm,
    sessions: raw.sessions,
    completedTopics: raw.completedTopics,
    bookmarksCount: raw.bookmarksCount,
    device: raw.device,
    lastTab: raw.lastTab,
    createdAt: (raw.createdAt as Timestamp | null | undefined) ?? null,
    lastSeenAt: (raw.lastSeenAt as Timestamp | null | undefined) ?? null,
  };
}

function parseSiteVisitor(id: string, raw: Record<string, unknown>): SiteVisitorRecord | null {
  if (
    (raw.device !== 'mobile' && raw.device !== 'desktop') ||
    typeof raw.activeTerm !== 'number' ||
    (raw.lastTab !== 'home' &&
      raw.lastTab !== 'lessons' &&
      raw.lastTab !== 'apps' &&
      raw.lastTab !== 'arena') ||
    typeof raw.visits !== 'number' ||
    typeof raw.dayKey !== 'string'
  ) {
    return null;
  }

  return {
    id,
    device: raw.device,
    activeTerm: raw.activeTerm,
    lastTab: raw.lastTab,
    visits: raw.visits,
    dayKey: raw.dayKey,
    firstSeenAt: (raw.firstSeenAt as Timestamp | null | undefined) ?? null,
    lastSeenAt: (raw.lastSeenAt as Timestamp | null | undefined) ?? null,
  };
}

/**
 * Records an anonymous, zero-PII site visit even when the student never signs in.
 * Rate-limited to at most once every 30 minutes per browser via localStorage.
 */
export async function recordAnonymousVisit(params: {
  activeTerm: number;
  lastTab: AnalyticsTab;
}): Promise<void> {
  const visitorId = getOrCreateVisitorId();
  if (!visitorId) return;

  let alreadyRegistered = false;
  try {
    const lastPing = Number(localStorage.getItem(VISITOR_LAST_PING_KEY) ?? '0');
    if (Number.isFinite(lastPing) && Date.now() - lastPing < HEARTBEAT_INTERVAL_MS) {
      return;
    }
    alreadyRegistered = localStorage.getItem(VISITOR_REGISTERED_KEY) === '1';
  } catch {
    return;
  }

  const ref = doc(db, VISITORS_COLLECTION, visitorId);
  const device = detectDevice();
  const activeTerm = Math.min(8, Math.max(1, Math.trunc(params.activeTerm || 1)));
  const dayKey = todayDayKey();

  const createPayload = {
    device,
    activeTerm,
    lastTab: params.lastTab,
    visits: 1,
    dayKey,
    firstSeenAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
  };

  const updatePayload = {
    device,
    activeTerm,
    lastTab: params.lastTab,
    visits: increment(1),
    dayKey,
    lastSeenAt: serverTimestamp(),
  };

  try {
    if (!alreadyRegistered) {
      try {
        await setDoc(ref, createPayload);
      } catch {
        // Document may already exist if localStorage flag was cleared
        await updateDoc(ref, updatePayload);
      }
    } else {
      try {
        await updateDoc(ref, updatePayload);
      } catch {
        // Document may have been removed by admin cleanup
        await setDoc(ref, createPayload);
      }
    }

    try {
      localStorage.setItem(VISITOR_REGISTERED_KEY, '1');
      localStorage.setItem(VISITOR_LAST_PING_KEY, String(Date.now()));
    } catch {
      // Ignore storage write errors
    }
  } catch (error) {
    // Visitor tracking must never interrupt students using the site
    console.warn('Visit ping skipped:', error instanceof Error ? error.message : String(error));
  }
}

/**
 * Records a lightweight, non-PII usage heartbeat for signed-in verified users.
 * Strictly rate-limited to at most once every 30 minutes per browser.
 */
export async function recordUserHeartbeat(params: {
  displayName: string;
  activeTerm: number;
  completedTopics: number;
  bookmarksCount: number;
  lastTab: AnalyticsTab;
  force?: boolean;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  try {
    const lastPing = Number(localStorage.getItem(HEARTBEAT_KEY) ?? '0');
    if (!params.force && Number.isFinite(lastPing) && Date.now() - lastPing < HEARTBEAT_INTERVAL_MS) {
      return;
    }
  } catch {
    // Continue if storage is blocked
  }

  const uid = user.uid;
  const ref = doc(db, ANALYTICS_COLLECTION, uid);
  const displayName = (params.displayName.trim() || user.displayName || 'Student').slice(0, 24);
  const activeTerm = Math.min(8, Math.max(1, Math.trunc(params.activeTerm || 1)));
  const completedTopics = Math.min(5000, Math.max(0, Math.trunc(params.completedTopics || 0)));
  const bookmarksCount = Math.min(5000, Math.max(0, Math.trunc(params.bookmarksCount || 0)));
  const device = detectDevice();

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid,
        displayName,
        activeTerm,
        sessions: 1,
        completedTopics,
        bookmarksCount,
        device,
        lastTab: params.lastTab,
        createdAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        activeTerm,
        sessions: increment(1),
        completedTopics,
        bookmarksCount,
        device,
        lastTab: params.lastTab,
        lastSeenAt: serverTimestamp(),
      });
    }
    try {
      localStorage.setItem(HEARTBEAT_KEY, String(Date.now()));
    } catch {
      // Ignore storage write error
    }
  } catch (error) {
    // Heartbeats should never break the user experience
    console.warn('Heartbeat skipped:', error instanceof Error ? error.message : String(error));
  }
}

export async function fetchAdminDashboardStats(): Promise<AdminDashboardStats> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Admin access required.');
  }

  const visitorsCol = collection(db, VISITORS_COLLECTION);
  const usersCol = collection(db, ANALYTICS_COLLECTION);
  const matchesCol = collection(db, MATCHES_COLLECTION);

  const now = Date.now();
  const oneDayAgo = now - 24 * 60 * 60 * 1000;
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
  const todayKey = todayDayKey();

  let totalVisitors = 0;
  let totalVisits = 0;
  let visitorsToday = 0;
  let visitorsLast24h = 0;
  let visitorsLast7d = 0;
  let visitorMobile = 0;
  let visitorDesktop = 0;
  let recentVisitors: SiteVisitorRecord[] = [];

  let totalUsers = 0;
  let totalMatches = 0;
  let waitingMatches = 0;
  let playingMatches = 0;
  let finishedMatches = 0;
  let recentUsers: AnalyticsUserRecord[] = [];
  let recentMatches: OnlineMatch[] = [];

  try {
    const [
      visitorsCountSnap,
      totalVisitsAggSnap,
      visitorsTodaySnap,
      visitors24hSnap,
      visitors7dSnap,
      visitorMobileSnap,
      visitorDesktopSnap,
      recentVisitorsSnap,
      usersCountSnap,
      matchesCountSnap,
      waitingCountSnap,
      playingCountSnap,
      finishedCountSnap,
      recentUsersSnap,
      recentMatchesSnap,
    ] = await Promise.all([
      getCountFromServer(visitorsCol),
      getAggregateFromServer(visitorsCol, { totalVisits: sum('visits') }),
      getCountFromServer(query(visitorsCol, where('dayKey', '==', todayKey))),
      getCountFromServer(
        query(visitorsCol, where('lastSeenAt', '>=', Timestamp.fromMillis(oneDayAgo))),
      ),
      getCountFromServer(
        query(visitorsCol, where('lastSeenAt', '>=', Timestamp.fromMillis(sevenDaysAgo))),
      ),
      getCountFromServer(query(visitorsCol, where('device', '==', 'mobile'))),
      getCountFromServer(query(visitorsCol, where('device', '==', 'desktop'))),
      getDocs(query(visitorsCol, orderBy('lastSeenAt', 'desc'), limit(100))),
      getCountFromServer(usersCol),
      getCountFromServer(matchesCol),
      getCountFromServer(query(matchesCol, where('status', '==', 'waiting'))),
      getCountFromServer(query(matchesCol, where('status', '==', 'playing'))),
      getCountFromServer(query(matchesCol, where('status', '==', 'finished'))),
      getDocs(query(usersCol, orderBy('lastSeenAt', 'desc'), limit(50))),
      getDocs(query(matchesCol, orderBy('updatedAt', 'desc'), limit(50))),
    ]);

    totalVisitors = visitorsCountSnap.data().count;
    totalVisits = totalVisitsAggSnap.data().totalVisits ?? 0;
    visitorsToday = visitorsTodaySnap.data().count;
    visitorsLast24h = visitors24hSnap.data().count;
    visitorsLast7d = visitors7dSnap.data().count;
    visitorMobile = visitorMobileSnap.data().count;
    visitorDesktop = visitorDesktopSnap.data().count;

    recentVisitors = recentVisitorsSnap.docs
      .map((d) => parseSiteVisitor(d.id, d.data() as Record<string, unknown>))
      .filter((x): x is SiteVisitorRecord => x !== null);

    totalUsers = usersCountSnap.data().count;
    totalMatches = matchesCountSnap.data().count;
    waitingMatches = waitingCountSnap.data().count;
    playingMatches = playingCountSnap.data().count;
    finishedMatches = finishedCountSnap.data().count;

    recentUsers = recentUsersSnap.docs
      .map((d) => parseAnalyticsUser(d.data() as Record<string, unknown>))
      .filter((x): x is AnalyticsUserRecord => x !== null);

    recentMatches = recentMatchesSnap.docs
      .map((d) => parseOnlineMatch(d.data() as Record<string, unknown>))
      .filter((x): x is OnlineMatch => x !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, VISITORS_COLLECTION);
  }

  const visitorTabs: Record<AnalyticsTab, number> = { home: 0, lessons: 0, apps: 0, arena: 0 };
  const visitorTerms: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 };
  for (const v of recentVisitors) {
    visitorTabs[v.lastTab] = (visitorTabs[v.lastTab] ?? 0) + 1;
    if (v.activeTerm >= 1 && v.activeTerm <= 8) {
      visitorTerms[v.activeTerm] = (visitorTerms[v.activeTerm] ?? 0) + 1;
    }
  }

  let activeToday = 0;
  let activeThisWeek = 0;
  let mobileUsers = 0;
  let desktopUsers = 0;
  let totalTopicsCheckedSample = 0;
  const usersByTerm: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 };

  for (const u of recentUsers) {
    const ms = u.lastSeenAt?.toMillis() ?? 0;
    if (ms >= oneDayAgo) activeToday++;
    if (ms >= sevenDaysAgo) activeThisWeek++;
    if (u.device === 'mobile') mobileUsers++;
    else desktopUsers++;
    if (u.activeTerm >= 1 && u.activeTerm <= 8) {
      usersByTerm[u.activeTerm] = (usersByTerm[u.activeTerm] ?? 0) + 1;
    }
    totalTopicsCheckedSample += u.completedTopics;
  }

  const matchesByGame: [number, number, number] = [0, 0, 0];
  for (const m of recentMatches) {
    if (m.game === 0 || m.game === 1 || m.game === 2) {
      matchesByGame[m.game]++;
    }
  }

  return {
    totalVisitors,
    totalVisits,
    visitorsToday,
    visitorsLast24h,
    visitorsLast7d,
    visitorMobile,
    visitorDesktop,
    visitorTabs,
    visitorTerms,
    recentVisitors: recentVisitors.slice(0, 20),
    sampledVisitorsCount: recentVisitors.length,
    totalUsers,
    activeToday,
    activeThisWeek,
    totalMatches,
    waitingMatches,
    playingMatches,
    finishedMatches,
    matchesByGame,
    usersByTerm,
    mobileUsers,
    desktopUsers,
    totalTopicsCheckedSample,
    recentUsers: recentUsers.slice(0, 25),
    recentMatches: recentMatches.slice(0, 25),
    sampledUsersCount: recentUsers.length,
    sampledMatchesCount: recentMatches.length,
  };
}

export async function deleteMatchAsAdmin(roomCode: string): Promise<void> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Admin access required.');
  }
  const path = `${MATCHES_COLLECTION}/${roomCode}`;
  try {
    await deleteDoc(doc(db, MATCHES_COLLECTION, roomCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
