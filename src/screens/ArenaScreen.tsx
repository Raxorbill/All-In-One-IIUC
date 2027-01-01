import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  Bot,
  Circle,
  Gamepad2,
  Loader2,
  LogOut,
  Pencil,
  Play,
  RefreshCw,
  RotateCw,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { LineGame } from '../models/lineGame';
import {
  CHESS_ELO_LABEL,
  chooseChessMove,
  chooseConnect4Move,
  chooseTicTacToeMove,
  DIFFICULTY_LABEL,
} from '../services/gameAi';
import { signInWithGoogle, signOutUser, subscribeAuth } from '../services/firebase';
import {
  createOnlineMatch,
  joinOnlineMatch,
  listWaitingMatches,
  normalizeRoomCode,
  type OnlineMatch,
} from '../services/onlineArena';
import { useStore } from '../services/store';
import type { Difficulty, GameMode, Route } from '../types/navigation';
import {
  Badge,
  Feed,
  Heading,
  Modal,
  Panel,
  SectionHeader,
  SubPageHeader,
} from '../components/Common';

const GAMES = ['Chess', 'Connect 4', 'Tic-Tac-Toe'] as const;
const GAME_SUBTITLES = [
  'Checkmate the king',
  'Drop four in a row',
  'Line up three marks',
] as const;

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];
const MODE_KEY = 'iiuc_arena_mode';
const DIFFICULTY_KEY = 'iiuc_arena_difficulty';

function readStoredMode(): GameMode {
  try {
    const val = localStorage.getItem(MODE_KEY);
    if (val === 'online' || val === 'ai' || val === 'local') return val;
    return 'online';
  } catch {
    return 'online';
  }
}

function readStoredDifficulty(): Difficulty {
  try {
    const val = localStorage.getItem(DIFFICULTY_KEY);
    if (val === 'easy' || val === 'medium' || val === 'hard') return val;
  } catch {
    // Ignore storage errors
  }
  return 'medium';
}

function saveArenaPrefs(mode: GameMode, difficulty: Difficulty) {
  try {
    localStorage.setItem(MODE_KEY, mode);
    localStorage.setItem(DIFFICULTY_KEY, difficulty);
  } catch {
    // Ignore storage errors
  }
}

function aiOpponentLabel(game: 0 | 1 | 2, difficulty: Difficulty): string {
  return game === 0
    ? `AI (${CHESS_ELO_LABEL[difficulty]})`
    : `AI (${DIFFICULTY_LABEL[difficulty]})`;
}

function difficultyChipLabel(game: 0 | 1 | 2, difficulty: Difficulty): string {
  return game === 0 ? CHESS_ELO_LABEL[difficulty] : DIFFICULTY_LABEL[difficulty];
}

const PIECE_GLYPH: Record<PieceSymbol, string> = {
  p: '♟',
  n: '♞',
  b: '♝',
  r: '♜',
  q: '♛',
  k: '♚',
};

const PIECE_NAME: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

function squareAt(index: number): Square {
  const file = 'abcdefgh'[index % 8];
  const rank = 8 - Math.floor(index / 8);
  return `${file}${rank}` as Square;
}

function findLandedIndex(prev: LineGame, next: LineGame): number | null {
  for (let i = 0; i < next.cells.length; i++) {
    if (prev.cells[i] === 0 && next.cells[i] !== 0) return i;
  }
  return null;
}

export function ArenaScreen({
  onNavigate,
  initialRoomCode = '',
  onConsumeRoomCode,
}: {
  onNavigate: (route: Route) => void;
  initialRoomCode?: string;
  onConsumeRoomCode?: () => void;
}) {
  const { player, setPlayer, showMessage } = useStore();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState(player);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<GameMode>(() => (initialRoomCode ? 'online' : readStoredMode()));
  const [difficulty, setDifficulty] = useState<Difficulty>(readStoredDifficulty);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState('');
  const [openRooms, setOpenRooms] = useState<OnlineMatch[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const autoOpenedRef = useRef(false);

  useEffect(() => {
    const unsub = subscribeAuth((u) => {
      setAuthUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (initialRoomCode) {
      setMode('online');
      setJoinCode(normalizeRoomCode(initialRoomCode));
      onConsumeRoomCode?.();
    }
  }, [initialRoomCode, onConsumeRoomCode]);

  const refreshOpenRooms = useCallback(async () => {
    if (!authUser) return;
    setLoadingRooms(true);
    try {
      const rooms = await listWaitingMatches();
      setOpenRooms(rooms);
    } catch {
      setOpenRooms([]);
    } finally {
      setLoadingRooms(false);
    }
  }, [authUser]);

  useEffect(() => {
    if (mode === 'online' && authReady && authUser) {
      void refreshOpenRooms();
    }
  }, [mode, authReady, authUser, refreshOpenRooms]);

  useEffect(() => {
    if (!autoOpenedRef.current && !player && mode !== 'online') {
      autoOpenedRef.current = true;
      setDraft('');
      setError('');
      setDialogOpen(true);
    }
  }, [player, mode]);

  const handleGoogleSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setOnlineError('');
    try {
      const user = await signInWithGoogle();
      if (!player && user.displayName) {
        setPlayer(user.displayName.slice(0, 24));
      }
    } catch {
      setOnlineError('Sign-in was cancelled or blocked. Please allow popups and try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateRoom = async (gameIndex: 0 | 1 | 2) => {
    if (onlineBusy || !authUser) return;
    setOnlineBusy(true);
    setOnlineError('');
    try {
      const displayName = player || authUser.displayName || 'Student';
      const match = await createOnlineMatch(gameIndex, displayName);
      onNavigate({ name: 'onlineMatch', roomCode: match.code });
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleJoinRoom = async (rawCode: string) => {
    if (onlineBusy || !authUser) return;
    setOnlineBusy(true);
    setOnlineError('');
    try {
      const displayName = player || authUser.displayName || 'Student';
      const match = await joinOnlineMatch(rawCode, displayName);
      setJoinCode('');
      onNavigate({ name: 'onlineMatch', roomCode: match.code });
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const updateMode = (next: GameMode) => {
    setMode(next);
    setOnlineError('');
    saveArenaPrefs(next, difficulty);
  };

  const updateDifficulty = (next: Difficulty) => {
    setDifficulty(next);
    saveArenaPrefs(mode, next);
  };

  const openEditor = () => {
    setDraft(player);
    setError('');
    setDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      setError('Enter an ID');
      return;
    }
    if (setPlayer(trimmed)) {
      setDialogOpen(false);
    }
  };

  return (
    <Feed>
      <Heading className="text-[28px]">Games Arena</Heading>
      <p className="mt-1.5 text-[14px] text-[var(--ink-muted)]">
        {mode === 'online'
          ? 'Play with friends across devices using a room code'
          : mode === 'ai'
            ? 'No players online • Play against AI'
            : 'Two players • One phone • Offline'}
      </p>

      <div className="mt-6">
        <Panel onClick={openEditor}>
          <div className="flex items-center gap-3">
            <Badge icon={<Gamepad2 className="h-5 w-5" />} />
            <Heading className="flex-1 truncate text-[16px]">{player || 'Set Arena ID'}</Heading>
            <Pencil className="h-[19px] w-[19px] text-[var(--ink)]" />
          </div>
        </Panel>
      </div>

      {/* Mode toggle */}
      <div className="mt-4 grid grid-cols-3 gap-1 rounded-[16px] border border-[var(--outline)] bg-[var(--surface)] p-1">
        <button
          type="button"
          onClick={() => updateMode('online')}
          className={`flex items-center justify-center gap-1.5 rounded-[12px] py-2.5 text-[13px] font-bold transition ${
            mode === 'online'
              ? 'bg-[var(--primary)] text-white dark:text-[#003716]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <Wifi className="h-4 w-4" />
          <span>Online</span>
        </button>
        <button
          type="button"
          onClick={() => updateMode('ai')}
          className={`flex items-center justify-center gap-1.5 rounded-[12px] py-2.5 text-[13px] font-bold transition ${
            mode === 'ai'
              ? 'bg-[var(--primary)] text-white dark:text-[#003716]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <Bot className="h-4 w-4" />
          <span>vs AI</span>
        </button>
        <button
          type="button"
          onClick={() => updateMode('local')}
          className={`flex items-center justify-center gap-1.5 rounded-[12px] py-2.5 text-[13px] font-bold transition ${
            mode === 'local'
              ? 'bg-[var(--primary)] text-white dark:text-[#003716]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Local</span>
        </button>
      </div>

      {mode === 'online' ? (
        <div className="mt-4 space-y-4">
          {!authReady ? (
            <div className="flex items-center justify-center py-10 text-[var(--ink-muted)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
            </div>
          ) : !authUser ? (
            <Panel>
              <div className="flex flex-col items-center py-2 text-center">
                <Badge icon={<Wifi className="h-5 w-5" />} />
                <Heading className="mt-3 text-[18px]">Play online with classmates</Heading>
                <p className="mt-1 max-w-[320px] text-[13px] text-[var(--ink-muted)]">
                  Sign in with Google to create or join live game rooms from any phone or laptop.
                </p>
                {onlineError && (
                  <p className="mt-3 text-[12.5px] font-semibold text-red-500">{onlineError}</p>
                )}
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-6 py-2.5 text-[14px] font-bold text-white transition hover:opacity-90 disabled:opacity-60 dark:text-[#003716]"
                >
                  {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Sign in with Google</span>
                </button>
              </div>
            </Panel>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 px-0.5 text-[12px] text-[var(--ink-muted)]">
                <span className="truncate">
                  Signed in as <strong className="text-[var(--ink)]">{authUser.displayName || 'Player'}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void signOutUser().then(() => showMessage('Signed out'));
                  }}
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--primary)] hover:underline"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>

              {/* Join by room code */}
              <Panel>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleJoinRoom(joinCode);
                  }}
                >
                  <div className="mb-2 text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Join with room code
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => {
                        setJoinCode(normalizeRoomCode(e.target.value));
                        if (onlineError) setOnlineError('');
                      }}
                      placeholder="ABC123"
                      aria-label="Room code"
                      className="min-w-0 flex-1 rounded-xl border border-[var(--outline)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] font-bold uppercase tracking-[0.2em] text-[var(--ink)] placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--ink-muted)] focus:border-[var(--primary)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={onlineBusy || joinCode.length !== 6}
                      className="shrink-0 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-[14px] font-bold text-white transition hover:opacity-90 disabled:opacity-45 dark:text-[#003716]"
                    >
                      Join
                    </button>
                  </div>
                  {onlineError && (
                    <p className="mt-2 text-[12.5px] font-semibold text-red-500">{onlineError}</p>
                  )}
                </form>
              </Panel>

              {/* Open waiting rooms */}
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Open rooms ({openRooms.length})
                  </span>
                  <button
                    type="button"
                    disabled={loadingRooms}
                    onClick={() => void refreshOpenRooms()}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--primary)] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
                {openRooms.length === 0 ? (
                  <p className="rounded-[16px] border border-dashed border-[var(--outline)] px-4 py-3 text-center text-[13px] text-[var(--ink-muted)]">
                    No open rooms right now. Create one below and share the code!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {openRooms.map((room) => {
                      const isMine = room.hostUid === authUser.uid;
                      return (
                        <Panel
                          key={room.code}
                          paddingClass="px-3.5 py-3"
                          onClick={() => {
                            if (isMine) {
                              onNavigate({ name: 'onlineMatch', roomCode: room.code });
                            } else {
                              void handleJoinRoom(room.code);
                            }
                          }}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[14px] font-bold text-[var(--ink)]">
                                {GAMES[room.game]} • {room.hostName}
                              </div>
                              <div className="text-[12px] text-[var(--ink-muted)]">
                                Code {room.code} {isMine ? '• Your room' : '• Tap to join'}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-[var(--primary-container)] px-3 py-1 text-[12px] font-bold text-[var(--primary)]">
                              {isMine ? 'Open' : 'Join'}
                            </span>
                          </div>
                        </Panel>
                      );
                    })}
                  </div>
                )}
              </div>

              <SectionHeader title="Create a room" />
              <div className="space-y-3">
                {([0, 1, 2] as const).map((gameIndex) => (
                  <Panel
                    key={GAMES[gameIndex]}
                    onClick={() => {
                      if (!onlineBusy) void handleCreateRoom(gameIndex);
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <MiniBoard game={gameIndex} />
                      <div className="min-w-0 flex-1">
                        <Heading className="text-[18px]">{GAMES[gameIndex]}</Heading>
                        <p className="text-[14px] text-[var(--ink-muted)]">
                          {GAME_SUBTITLES[gameIndex]} • New room
                        </p>
                      </div>
                      {onlineBusy ? (
                        <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
                      ) : (
                        <Play className="h-5 w-5 fill-current text-[var(--ink)]" />
                      )}
                    </div>
                  </Panel>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          {/* Difficulty selector for AI mode */}
          {mode === 'ai' && (
            <div className="mt-4">
              <div className="mb-2 text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                AI difficulty
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTIES.map((level) => {
                  const selected = difficulty === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => updateDifficulty(level)}
                      aria-pressed={selected}
                      className={`flex flex-col items-center rounded-[14px] border px-2 py-2.5 text-center transition ${
                        selected
                          ? 'border-[var(--primary)] bg-[var(--primary-container)] text-[var(--primary)]'
                          : 'border-[var(--outline)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--primary)]/50'
                      }`}
                    >
                      <span className="text-[14px] font-bold">{DIFFICULTY_LABEL[level]}</span>
                      <span className="mt-0.5 text-[11px] font-medium opacity-80">
                        Chess {CHESS_ELO_LABEL[level]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <SectionHeader title={mode === 'ai' ? 'Play vs AI' : 'Pass and play'} />

          <div className="space-y-3">
            {([0, 1, 2] as const).map((gameIndex) => (
              <Panel
                key={GAMES[gameIndex]}
                onClick={() => {
                  if (!player) {
                    openEditor();
                  } else {
                    onNavigate({
                      name: 'match',
                      game: gameIndex,
                      playerName: player,
                      mode,
                      difficulty,
                    });
                  }
                }}
              >
                <div className="flex items-center gap-3">
                  <MiniBoard game={gameIndex} />
                  <div className="min-w-0 flex-1">
                    <Heading className="text-[18px]">{GAMES[gameIndex]}</Heading>
                    <p className="text-[14px] text-[var(--ink-muted)]">
                      {mode === 'ai'
                        ? `${GAME_SUBTITLES[gameIndex]} • ${difficultyChipLabel(gameIndex, difficulty)}`
                        : GAME_SUBTITLES[gameIndex]}
                    </p>
                  </div>
                  <Play className="h-5 w-5 fill-current text-[var(--ink)]" />
                </div>
              </Panel>
            ))}
          </div>
        </>
      )}

      <Modal open={dialogOpen} onClose={() => setDialogOpen(false)} title="Your Arena ID">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="arena-id" className="mb-1.5 block text-xs font-semibold text-[var(--primary)]">
              Name, nickname or ID
            </label>
            <input
              id="arena-id"
              type="text"
              autoFocus
              maxLength={24}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (error) setError('');
              }}
              className="w-full rounded-xl border border-[var(--outline)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className={error ? 'text-red-500 font-medium' : 'text-[var(--ink-muted)]'}>
                {error || 'Saved only on this device'}
              </span>
              <span className="text-[var(--ink-muted)]">{draft.length}/24</span>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setDialogOpen(false)}
              className="rounded-xl px-4 py-2 text-sm font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-container)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[var(--primary)] px-5 py-2 text-sm font-semibold text-white dark:text-[#003716] transition hover:opacity-90"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>
    </Feed>
  );
}

export function MatchScreen({
  game,
  playerName,
  mode: initialMode,
  difficulty: initialDifficulty,
  onBack,
}: {
  game: 0 | 1 | 2;
  playerName: string;
  mode: Exclude<GameMode, 'online'>;
  difficulty: Difficulty;
  onBack: () => void;
}) {
  const isChess = game === 0;
  const [mode, setMode] = useState<Exclude<GameMode, 'online'>>(initialMode);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty);
  const [chessVersion, setChessVersion] = useState(0);
  const chessRef = useRef<Chess>(new Chess());
  const [selected, setSelected] = useState<Square | null>(null);
  const [targets, setTargets] = useState<Set<Square>>(() => new Set());
  const [lastChessMove, setLastChessMove] = useState<{ from: Square; to: Square } | null>(null);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [lineGame, setLineGame] = useState<LineGame>(() => new LineGame(game === 1));
  const [lastLineIndex, setLastLineIndex] = useState<number | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const aiTimerRef = useRef<number | null>(null);

  const opponentName = useMemo(
    () => (mode === 'ai' ? aiOpponentLabel(game, difficulty) : 'Guest'),
    [mode, game, difficulty],
  );

  // Ensure chess instance refreshes cleanly when restarting
  const chess = useMemo(() => {
    void chessVersion;
    return chessRef.current;
  }, [chessVersion]);

  const isGameOver = isChess ? chess.isGameOver() : lineGame.result !== null;
  const isAiTurn =
    mode === 'ai' &&
    !isGameOver &&
    (isChess ? chess.turn() === 'b' : lineGame.player === 2);

  const clearAiTimer = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    setAiThinking(false);
  }, []);

  useEffect(() => {
    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
      }
    };
  }, []);

  // Schedule AI move whenever it is AI's turn.
  useEffect(() => {
    if (!isAiTurn) {
      setAiThinking(false);
      return;
    }

    setAiThinking(true);
    const delayMs = isChess
      ? difficulty === 'hard'
        ? 180
        : difficulty === 'medium'
          ? 340
          : 420
      : difficulty === 'hard'
        ? 260
        : 360;

    aiTimerRef.current = window.setTimeout(() => {
      aiTimerRef.current = null;

      if (isChess) {
        const current = chessRef.current;
        if (current.isGameOver() || current.turn() !== 'b') {
          setAiThinking(false);
          return;
        }
        const move = chooseChessMove(current, difficulty);
        if (move) {
          current.move({
            from: move.from,
            to: move.to,
            promotion: move.promotion,
          });
          setLastChessMove({ from: move.from as Square, to: move.to as Square });
          setSelected(null);
          setTargets(new Set());
          setChessVersion((v) => v + 1);
        }
        setAiThinking(false);
        return;
      }

      setLineGame((prev) => {
        if (prev.result !== null || prev.player !== 2) return prev;
        const pick =
          game === 1
            ? chooseConnect4Move(prev, difficulty)
            : chooseTicTacToeMove(prev, difficulty);
        if (pick === null) return prev;
        const next = prev.clone();
        if (!next.play(pick)) return prev;
        setLastLineIndex(findLandedIndex(prev, next));
        return next;
      });
      setAiThinking(false);
    }, delayMs);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [isAiTurn, isChess, chessVersion, lineGame, game, difficulty]);

  const statusText = useMemo(() => {
    const first = isChess ? chess.turn() === 'w' : lineGame.player === 1;
    const who = first ? playerName : opponentName;

    if (isChess && chess.isCheckmate()) {
      return `${first ? opponentName : playerName} wins by checkmate`;
    }
    if (isChess ? chess.isDraw() : lineGame.result === 0) {
      return 'Draw';
    }
    if (!isChess && lineGame.result !== null) {
      const winner = lineGame.result === 1 ? playerName : opponentName;
      return `${winner} wins!`;
    }

    const marks = [
      ['White', 'Black'],
      ['Green', 'Gold'],
      ['X', 'O'],
    ] as const;
    if (aiThinking) {
      return `${opponentName} • Thinking…`;
    }
    const checkSuffix = isChess && chess.isCheck() ? ' • Check' : '';
    return `${who} • ${marks[game][first ? 0 : 1]}${checkSuffix}`;
  }, [isChess, chess, chessVersion, lineGame, game, playerName, opponentName, aiThinking]);

  const resetBoard = useCallback(() => {
    clearAiTimer();
    chessRef.current = new Chess();
    setChessVersion((v) => v + 1);
    setSelected(null);
    setTargets(new Set());
    setLastChessMove(null);
    setPromotion(null);
    setLineGame(new LineGame(game === 1));
    setLastLineIndex(null);
  }, [clearAiTimer, game]);

  const handleSquareClick = (sq: Square) => {
    if (chess.isGameOver() || isAiTurn || aiThinking) return;

    if (selected && targets.has(sq)) {
      const moving = chess.get(selected);
      if (moving?.type === 'p' && (sq[1] === '1' || sq[1] === '8')) {
        setPromotion({ from: selected, to: sq });
        return;
      }
      chess.move({ from: selected, to: sq });
      setLastChessMove({ from: selected, to: sq });
      setSelected(null);
      setTargets(new Set());
      setChessVersion((v) => v + 1);
      return;
    }

    const piece = chess.get(sq);
    if (piece && piece.color === chess.turn() && selected !== sq) {
      const legal = chess.moves({ square: sq, verbose: true }).map((m) => m.to as Square);
      setSelected(sq);
      setTargets(new Set(legal));
    } else {
      setSelected(null);
      setTargets(new Set());
    }
  };

  const applyPromotion = (piece: PieceSymbol) => {
    if (!promotion) return;
    chess.move({ from: promotion.from, to: promotion.to, promotion: piece });
    setLastChessMove({ from: promotion.from, to: promotion.to });
    setPromotion(null);
    setSelected(null);
    setTargets(new Set());
    setChessVersion((v) => v + 1);
  };

  const handleLineClick = (index: number) => {
    if (isAiTurn || aiThinking) return;
    const next = lineGame.clone();
    if (next.play(index)) {
      setLastLineIndex(findLandedIndex(lineGame, next));
      setLineGame(next);
    }
  };

  const switchDifficulty = (next: Difficulty) => {
    if (next === difficulty && mode === 'ai') return;
    setDifficulty(next);
    setMode('ai');
    saveArenaPrefs('ai', next);
    resetBoard();
  };

  const toggleMode = () => {
    const nextMode: Exclude<GameMode, 'online'> = mode === 'ai' ? 'local' : 'ai';
    setMode(nextMode);
    saveArenaPrefs(nextMode, difficulty);
    resetBoard();
  };

  const instruction = [
    'Select a piece, then a highlighted square.',
    'Tap any column to drop a disc.',
    'Tap an empty square.',
  ][game];

  return (
    <div>
      <SubPageHeader
        onBack={onBack}
        titleNode={
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-heading truncate text-[20px] font-extrabold text-[var(--ink)]">
              {GAMES[game]}
            </h1>
            <span className="shrink-0 rounded-full border border-[var(--outline)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary)]">
              {mode === 'ai' ? difficultyChipLabel(game, difficulty) : '2P Local'}
            </span>
          </div>
        }
      />
      <Feed>
        <div className="flex items-center gap-2">
          {aiThinking && (
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-[var(--primary)]" />
          )}
          <Heading className="text-[22px]">{statusText}</Heading>
        </div>
        <p className="mt-2 text-[14px] text-[var(--ink-muted)]">{instruction}</p>

        <div className="mx-auto mt-[22px] w-full max-w-[480px] overflow-hidden rounded-[12px] bg-[var(--outline)]">
          {isChess ? (
            <div className="grid grid-cols-8">
              {Array.from({ length: 64 }, (_, i) => {
                const pos = squareAt(i);
                const piece = chess.get(pos);
                const isWhite = piece?.color === 'w';
                const isSelected = pos === selected;
                const isLast =
                  lastChessMove !== null &&
                  (pos === lastChessMove.from || pos === lastChessMove.to);
                const isTarget = targets.has(pos);
                const isLight = (i % 8 + Math.floor(i / 8)) % 2 === 0;
                const bgClass = isSelected
                  ? 'bg-[#f3c960]'
                  : isLast
                    ? isLight
                      ? 'bg-[#e8e3a8]'
                      : 'bg-[#8db583]'
                    : isLight
                      ? 'bg-[#e4f1df]'
                      : 'bg-[#68ab8b]';

                return (
                  <button
                    key={pos}
                    type="button"
                    aria-label={`${pos}${piece ? ` ${PIECE_NAME[piece.type]}` : ''}`}
                    onClick={() => handleSquareClick(pos)}
                    className={`relative flex aspect-square items-center justify-center ${bgClass} ${
                      isTarget ? 'ring-[3px] ring-inset ring-[#007044]' : ''
                    }`}
                  >
                    {!piece && isTarget ? (
                      <span className="h-3 w-3 rounded-full bg-[#007044]" />
                    ) : piece ? (
                      <span
                        className={`font-pieces select-none text-[clamp(22px,8vw,46px)] leading-none ${
                          isWhite
                            ? 'text-white [text-shadow:0_0_3px_#000000]'
                            : 'text-[#0a211c]'
                        }`}
                      >
                        {PIECE_GLYPH[piece.type]}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              className={`grid p-1 ${
                lineGame.gravity ? 'grid-cols-7 gap-1.5' : 'grid-cols-3 gap-1.5'
              }`}
            >
              {lineGame.cells.map((cell, i) => {
                const isLast = lastLineIndex === i;
                if (lineGame.gravity) {
                  const colorClass =
                    cell === 0
                      ? 'bg-[var(--surface)]'
                      : cell === 1
                        ? 'bg-[#10b981]'
                        : 'bg-[#ffbd42]';
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-label={`Column ${(i % lineGame.width) + 1} row ${Math.floor(i / lineGame.width) + 1}`}
                      onClick={() => handleLineClick(i)}
                      className={`aspect-square rounded-full transition active:scale-95 ${colorClass} ${
                        isLast ? 'ring-[3px] ring-inset ring-white/90' : ''
                      }`}
                    />
                  );
                }
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Square ${i + 1}`}
                    onClick={() => handleLineClick(i)}
                    className={`flex aspect-square items-center justify-center rounded-[14px] bg-[var(--surface)] transition active:scale-95 ${
                      isLast ? 'ring-2 ring-inset ring-[var(--primary)]' : ''
                    }`}
                  >
                    {cell === 1 && (
                      <X
                        className="h-[58%] w-[58%] text-[var(--primary)]"
                        strokeWidth={2.8}
                      />
                    )}
                    {cell === 2 && (
                      <Circle
                        className="h-[54%] w-[54%] text-[#c67b16]"
                        strokeWidth={2.8}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Inline difficulty switcher when playing vs AI */}
        {mode === 'ai' && (
          <div className="mx-auto mt-5 grid max-w-[480px] grid-cols-3 gap-2">
            {DIFFICULTIES.map((level) => {
              const selectedLevel = difficulty === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => switchDifficulty(level)}
                  aria-pressed={selectedLevel}
                  className={`rounded-full border py-2 text-[13px] font-bold transition ${
                    selectedLevel
                      ? 'border-[var(--primary)] bg-[var(--primary-container)] text-[var(--primary)]'
                      : 'border-[var(--outline)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {difficultyChipLabel(game, level)}
                </button>
              );
            })}
          </div>
        )}

        <div className="mx-auto mt-3 flex max-w-[480px] gap-2.5">
          <button
            type="button"
            onClick={resetBoard}
            className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[var(--outline)] py-2.5 text-[14px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-container)]"
          >
            <RotateCw className="h-4 w-4" />
            <span>New game</span>
          </button>
          <button
            type="button"
            onClick={toggleMode}
            className="flex items-center justify-center gap-1.5 rounded-full border border-[var(--outline)] bg-[var(--surface)] px-4 py-2.5 text-[13px] font-semibold text-[var(--ink-muted)] transition hover:bg-[var(--primary-container)] hover:text-[var(--primary)]"
          >
            {mode === 'ai' ? <Users className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            <span>{mode === 'ai' ? '2P local' : 'vs AI'}</span>
          </button>
        </div>
      </Feed>

      <Modal open={promotion !== null} onClose={() => setPromotion(null)} title="Promote pawn">
        <div className="flex flex-col">
          {(
            [
              ['Queen', 'q'],
              ['Rook', 'r'],
              ['Bishop', 'b'],
              ['Knight', 'n'],
            ] as const
          ).map(([label, symbol]) => (
            <button
              key={symbol}
              type="button"
              onClick={() => applyPromotion(symbol)}
              className="rounded-xl px-4 py-3 text-left text-[15px] font-medium text-[var(--ink)] transition hover:bg-[var(--primary-container)]"
            >
              {label}
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}

const CONNECT_GOLD = new Set([3, 6, 9, 12, 15]);
const CONNECT_MINT = new Set([7, 10, 11, 13, 14]);
const TTT_MINT = new Set([1, 5, 6]);

function MiniBoard({ game }: { game: 0 | 1 | 2 }) {
  return (
    <div
      aria-hidden="true"
      className="relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-[16px] bg-[#073e2c]"
    >
      {game === 0 && (
        <>
          <div className="grid h-full w-full grid-cols-4 grid-rows-4">
            {Array.from({ length: 16 }, (_, i) => (
              <div
                key={i}
                className={
                  (i % 4 + Math.floor(i / 4)) % 2 === 0
                    ? 'bg-[#217252]'
                    : 'bg-[#0b523e]'
                }
              />
            ))}
          </div>
          <span className="font-pieces pointer-events-none absolute inset-0 flex items-center justify-center text-[47px] leading-none text-white">
            ♞
          </span>
        </>
      )}

      {game === 1 && (
        <div className="grid h-full w-full grid-cols-4 grid-rows-4 gap-[3px] p-[9px]">
          {Array.from({ length: 16 }, (_, i) => (
            <span
              key={i}
              className={`rounded-full ${
                CONNECT_GOLD.has(i)
                  ? 'bg-[#ffc35c]'
                  : CONNECT_MINT.has(i)
                    ? 'bg-[#5de0a9]'
                    : 'bg-white/25'
              }`}
            />
          ))}
        </div>
      )}

      {game === 2 && (
        <div className="grid h-full w-full grid-cols-3 grid-rows-3 place-items-center p-[7px]">
          {Array.from({ length: 9 }, (_, i) =>
            i % 4 === 0 ? (
              <X key={i} className="h-[17px] w-[17px] text-[#ffc35c]" strokeWidth={2.5} />
            ) : (
              <Circle
                key={i}
                className={`h-[15px] w-[15px] ${
                  TTT_MINT.has(i) ? 'text-[#5de0a9]' : 'text-white/15'
                }`}
                strokeWidth={2.5}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}
