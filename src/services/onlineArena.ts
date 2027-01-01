import { Chess } from 'chess.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { LineGame } from '../models/lineGame';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export const MATCHES_COLLECTION = 'arena_matches';
export const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type MatchStatus = 'waiting' | 'playing' | 'finished';
export type MatchEndReason =
  | ''
  | 'checkmate'
  | 'draw'
  | 'stalemate'
  | 'four'
  | 'three'
  | 'resign';

export interface OnlineMatch {
  code: string;
  game: 0 | 1 | 2;
  status: MatchStatus;
  hostUid: string;
  hostName: string;
  guestUid: string;
  guestName: string;
  turn: 1 | 2;
  board: string;
  lastMove: string;
  moveCount: number;
  winner: -1 | 0 | 1 | 2;
  endReason: MatchEndReason;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_REGEX.test(code);
}

export function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return out;
}

export function sanitizeDisplayName(raw: string): string {
  const clean = raw.trim().slice(0, 24);
  return clean || 'Student';
}

export function initialBoardString(game: 0 | 1 | 2): string {
  if (game === 0) return new Chess().fen();
  if (game === 1) return '0'.repeat(42);
  return '0'.repeat(9);
}

export function serializeLineGame(lineGame: LineGame): string {
  return lineGame.cells.join('');
}

export function deserializeLineGame(
  game: 1 | 2,
  board: string,
  turn: 1 | 2,
  winner: -1 | 0 | 1 | 2 = -1,
): LineGame {
  const isConnect4 = game === 1;
  const expected = isConnect4 ? 42 : 9;
  const lg = new LineGame(isConnect4);
  for (let i = 0; i < expected; i++) {
    const ch = board[i];
    lg.cells[i] = ch === '1' ? 1 : ch === '2' ? 2 : 0;
  }
  lg.player = turn;
  lg.result = winner === -1 ? null : winner;
  return lg;
}

export function parseOnlineMatch(raw: Record<string, unknown>): OnlineMatch | null {
  if (
    typeof raw.code !== 'string' ||
    !isValidRoomCode(raw.code) ||
    (raw.game !== 0 && raw.game !== 1 && raw.game !== 2) ||
    (raw.status !== 'waiting' && raw.status !== 'playing' && raw.status !== 'finished') ||
    typeof raw.hostUid !== 'string' ||
    typeof raw.hostName !== 'string' ||
    typeof raw.guestUid !== 'string' ||
    typeof raw.guestName !== 'string' ||
    (raw.turn !== 1 && raw.turn !== 2) ||
    typeof raw.board !== 'string' ||
    typeof raw.lastMove !== 'string' ||
    typeof raw.moveCount !== 'number' ||
    (raw.winner !== -1 && raw.winner !== 0 && raw.winner !== 1 && raw.winner !== 2) ||
    typeof raw.endReason !== 'string'
  ) {
    return null;
  }

  return {
    code: raw.code,
    game: raw.game,
    status: raw.status,
    hostUid: raw.hostUid,
    hostName: raw.hostName,
    guestUid: raw.guestUid,
    guestName: raw.guestName,
    turn: raw.turn,
    board: raw.board,
    lastMove: raw.lastMove,
    moveCount: raw.moveCount,
    winner: raw.winner,
    endReason: raw.endReason as MatchEndReason,
    createdAt: (raw.createdAt as Timestamp | null | undefined) ?? null,
    updatedAt: (raw.updatedAt as Timestamp | null | undefined) ?? null,
  };
}

export async function createOnlineMatch(
  game: 0 | 1 | 2,
  playerName: string,
): Promise<OnlineMatch> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google first.');

  const hostName = sanitizeDisplayName(playerName);
  const board = initialBoardString(game);

  for (let attempt = 0; attempt < 4; attempt++) {
    const code = generateRoomCode();
    const path = `${MATCHES_COLLECTION}/${code}`;
    const ref = doc(db, MATCHES_COLLECTION, code);
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) continue;

      await setDoc(ref, {
        code,
        game,
        status: 'waiting',
        hostUid: user.uid,
        hostName,
        guestUid: '',
        guestName: '',
        turn: 1,
        board,
        lastMove: '',
        moveCount: 0,
        winner: -1,
        endReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        code,
        game,
        status: 'waiting',
        hostUid: user.uid,
        hostName,
        guestUid: '',
        guestName: '',
        turn: 1,
        board,
        lastMove: '',
        moveCount: 0,
        winner: -1,
        endReason: '',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  throw new Error('Could not create a unique room code. Please try again.');
}

export async function joinOnlineMatch(
  rawCode: string,
  playerName: string,
): Promise<OnlineMatch> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google first.');

  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    throw new Error('Enter a valid 6-character room code.');
  }

  const path = `${MATCHES_COLLECTION}/${code}`;
  const ref = doc(db, MATCHES_COLLECTION, code);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    throw new Error(`Room ${code} was not found.`);
  }

  const match = parseOnlineMatch(snap.data() as Record<string, unknown>);
  if (!match) {
    throw new Error('Room data is invalid.');
  }

  // Re-entering a room the user already belongs to
  if (match.hostUid === user.uid || match.guestUid === user.uid) {
    return match;
  }

  if (match.status !== 'waiting') {
    throw new Error('This room is already full or finished.');
  }

  const guestName = sanitizeDisplayName(playerName);
  try {
    await updateDoc(ref, {
      guestUid: user.uid,
      guestName,
      status: 'playing',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    ...match,
    guestUid: user.uid,
    guestName,
    status: 'playing',
  };
}

export async function listWaitingMatches(): Promise<OnlineMatch[]> {
  if (!auth.currentUser) return [];
  const path = MATCHES_COLLECTION;
  try {
    const q = query(
      collection(db, MATCHES_COLLECTION),
      where('status', '==', 'waiting'),
      limit(10),
    );
    const snap = await getDocs(q);
    const rooms: OnlineMatch[] = [];
    for (const d of snap.docs) {
      const parsed = parseOnlineMatch(d.data() as Record<string, unknown>);
      if (parsed) rooms.push(parsed);
    }
    rooms.sort((a, b) => {
      const ta = a.createdAt?.toMillis() ?? 0;
      const tb = b.createdAt?.toMillis() ?? 0;
      return tb - ta;
    });
    return rooms;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeOnlineMatch(
  roomCode: string,
  onUpdate: (match: OnlineMatch | null) => void,
  onError: (err: Error) => void,
): () => void {
  const path = `${MATCHES_COLLECTION}/${roomCode}`;
  const ref = doc(db, MATCHES_COLLECTION, roomCode);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(parseOnlineMatch(snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function submitOnlineMove(params: {
  roomCode: string;
  board: string;
  lastMove: string;
  nextTurn: 1 | 2;
  nextMoveCount: number;
  winner: -1 | 0 | 1 | 2;
  endReason: MatchEndReason;
}): Promise<void> {
  const path = `${MATCHES_COLLECTION}/${params.roomCode}`;
  const ref = doc(db, MATCHES_COLLECTION, params.roomCode);
  const finished = params.winner !== -1;
  try {
    await updateDoc(ref, {
      board: params.board.slice(0, 120),
      lastMove: params.lastMove.slice(0, 12),
      turn: params.nextTurn,
      moveCount: params.nextMoveCount,
      status: finished ? 'finished' : 'playing',
      winner: params.winner,
      endReason: params.endReason,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resignOnlineMatch(match: OnlineMatch): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || match.status !== 'playing') return;
  const winner: 1 | 2 = match.hostUid === uid ? 2 : 1;
  const path = `${MATCHES_COLLECTION}/${match.code}`;
  const ref = doc(db, MATCHES_COLLECTION, match.code);
  try {
    await updateDoc(ref, {
      status: 'finished',
      winner,
      endReason: 'resign',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelWaitingMatch(roomCode: string): Promise<void> {
  const path = `${MATCHES_COLLECTION}/${roomCode}`;
  const ref = doc(db, MATCHES_COLLECTION, roomCode);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildInviteUrl(roomCode: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode);
  return url.toString();
}
