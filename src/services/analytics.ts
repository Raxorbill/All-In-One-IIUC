import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isAdminUser, OperationType } from './firebase';
import { MATCHES_COLLECTION, parseOnlineMatch, type OnlineMatch } from './onlineArena';

export const ANALYTICS_COLLECTION = 'analytics_users';
const HEARTBEAT_KEY = 'iiuc_analytics_last_ping';
const HEARTBEAT_INTERVAL_MS = 30 * 60 * 1000; // Max 1 write per 30 minutes per signed-in user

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

export interface AdminDashboardStats {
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
  const path = `${ANALYTICS_COLLECTION}/${uid}`;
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

  const usersCol = collection(db, ANALYTICS_COLLECTION);
  const matchesCol = collection(db, MATCHES_COLLECTION);

  let totalUsers = 0;
  let totalMatches = 0;
  let waitingMatches = 0;
  let playingMatches = 0;
  let finishedMatches = 0;
  let recentUsers: AnalyticsUserRecord[] = [];
  let recentMatches: OnlineMatch[] = [];

  try {
    const [
      usersCountSnap,
      matchesCountSnap,
      waitingCountSnap,
      playingCountSnap,
      finishedCountSnap,
      recentUsersSnap,
      recentMatchesSnap,
    ] = await Promise.all([
      getCountFromServer(usersCol),
      getCountFromServer(matchesCol),
      getCountFromServer(query(matchesCol, where('status', '==', 'waiting'))),
      getCountFromServer(query(matchesCol, where('status', '==', 'playing'))),
      getCountFromServer(query(matchesCol, where('status', '==', 'finished'))),
      getDocs(query(usersCol, orderBy('lastSeenAt', 'desc'), limit(50))),
      getDocs(query(matchesCol, orderBy('updatedAt', 'desc'), limit(50))),
    ]);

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
    handleFirestoreError(error, OperationType.LIST, ANALYTICS_COLLECTION);
  }

  const now = Date.now();
  const oneDayAgo = now - 24 * 60 * 60 * 1000;
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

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
