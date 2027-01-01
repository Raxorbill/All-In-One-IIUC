import { useEffect, useMemo, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  Check,
  Circle,
  Copy,
  Flag,
  Link2,
  Loader2,
  Plus,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import {
  buildInviteUrl,
  cancelWaitingMatch,
  createOnlineMatch,
  deserializeLineGame,
  resignOnlineMatch,
  serializeLineGame,
  submitOnlineMove,
  subscribeOnlineMatch,
  type MatchEndReason,
  type OnlineMatch,
} from '../services/onlineArena';
import { auth } from '../services/firebase';
import { useStore } from '../services/store';
import {
  copyText,
  EmptyState,
  Feed,
  Heading,
  Modal,
  Panel,
  SubPageHeader,
} from '../components/Common';

const GAMES = ['Chess', 'Connect 4', 'Tic-Tac-Toe'] as const;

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

function squareAt(displayIndex: number, flipped: boolean): Square {
  const index = flipped ? 63 - displayIndex : displayIndex;
  const file = 'abcdefgh'[index % 8];
  const rank = 8 - Math.floor(index / 8);
  return `${file}${rank}` as Square;
}

function findLandedIndex(prevCells: number[], nextCells: number[]): number | null {
  for (let i = 0; i < nextCells.length; i++) {
    if (prevCells[i] === 0 && nextCells[i] !== 0) return i;
  }
  return null;
}

export function OnlineMatchScreen({
  roomCode,
  onBack,
  onSwitchRoom,
}: {
  roomCode: string;
  onBack: () => void;
  onSwitchRoom: (nextCode: string) => void;
}) {
  const { player, showMessage } = useStore();
  const [match, setMatch] = useState<OnlineMatch | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [targets, setTargets] = useState<Set<Square>>(() => new Set());
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);

  const uid = auth.currentUser?.uid ?? '';

  useEffect(() => {
    setLoading(true);
    setSyncError('');
    setSelected(null);
    setTargets(new Set());
    setPromotion(null);

    const unsubscribe = subscribeOnlineMatch(
      roomCode,
      (next) => {
        setMatch(next);
        setLoading(false);
        setSyncError('');
      },
      (err) => {
        setLoading(false);
        setSyncError(err.message.includes('permission') ? 'You do not have access to this room.' : 'Connection lost. Check your internet and retry.');
      },
    );

    return unsubscribe;
  }, [roomCode]);

  // Clear local selection when turn or board changes remotely
  useEffect(() => {
    setSelected(null);
    setTargets(new Set());
  }, [match?.moveCount, match?.status]);

  const role: 1 | 2 | null = useMemo(() => {
    if (!match || !uid) return null;
    if (match.hostUid === uid) return 1;
    if (match.guestUid === uid) return 2;
    return null;
  }, [match, uid]);

  const isHost = role === 1;
  const isMyTurn = Boolean(match && match.status === 'playing' && role !== null && match.turn === role);
  const isChess = match?.game === 0;
  const flipped = isChess && role === 2;

  const chess = useMemo(() => {
    if (!match || match.game !== 0) return null;
    try {
      return new Chess(match.board);
    } catch {
      return new Chess();
    }
  }, [match?.game, match?.board]);

  const lineGame = useMemo(() => {
    if (!match || match.game === 0) return null;
    return deserializeLineGame(match.game, match.board, match.turn, match.winner);
  }, [match?.game, match?.board, match?.turn, match?.winner]);

  const lastChessMove = useMemo(() => {
    if (!match || match.game !== 0 || match.lastMove.length < 4) return null;
    return {
      from: match.lastMove.slice(0, 2) as Square,
      to: match.lastMove.slice(2, 4) as Square,
    };
  }, [match?.game, match?.lastMove]);

  const lastLineIndex = useMemo(() => {
    if (!match || match.game === 0 || !match.lastMove) return null;
    const n = Number(match.lastMove);
    return Number.isInteger(n) && n >= 0 ? n : null;
  }, [match?.game, match?.lastMove]);

  const handleCopy = async (kind: 'code' | 'link') => {
    const text = kind === 'code' ? roomCode : buildInviteUrl(roomCode);
    const ok = await copyText(text);
    if (!ok) {
      showMessage('Could not copy to clipboard.');
      return;
    }
    setCopied(kind);
    showMessage(kind === 'code' ? `Room code ${roomCode} copied` : 'Invite link copied');
    window.setTimeout(() => setCopied((prev) => (prev === kind ? null : prev)), 1800);
  };

  const commitChessMove = async (from: Square, to: Square, promo?: PieceSymbol) => {
    if (!match || !chess || !isMyTurn || busy) return;
    const next = new Chess(chess.fen());
    const move = next.move({ from, to, promotion: promo });
    if (!move) return;

    let winner: -1 | 0 | 1 | 2 = -1;
    let endReason: MatchEndReason = '';
    if (next.isCheckmate()) {
      winner = role === 1 ? 1 : 2;
      endReason = 'checkmate';
    } else if (next.isStalemate()) {
      winner = 0;
      endReason = 'stalemate';
    } else if (next.isDraw()) {
      winner = 0;
      endReason = 'draw';
    }

    setBusy(true);
    setSelected(null);
    setTargets(new Set());
    try {
      await submitOnlineMove({
        roomCode: match.code,
        board: next.fen(),
        lastMove: `${from}${to}${promo ?? ''}`,
        nextTurn: match.turn === 1 ? 2 : 1,
        nextMoveCount: match.moveCount + 1,
        winner,
        endReason,
      });
    } catch {
      showMessage('Move could not be sent. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSquareClick = (sq: Square) => {
    if (!chess || !isMyTurn || busy) return;

    if (selected && targets.has(sq)) {
      const moving = chess.get(selected);
      if (moving?.type === 'p' && (sq[1] === '1' || sq[1] === '8')) {
        setPromotion({ from: selected, to: sq });
        return;
      }
      void commitChessMove(selected, sq);
      return;
    }

    const myColor = role === 1 ? 'w' : 'b';
    const piece = chess.get(sq);
    if (piece && piece.color === myColor && selected !== sq) {
      const legal = chess.moves({ square: sq, verbose: true }).map((m) => m.to as Square);
      setSelected(sq);
      setTargets(new Set(legal));
    } else {
      setSelected(null);
      setTargets(new Set());
    }
  };

  const handleLineClick = async (index: number) => {
    if (!match || !lineGame || !isMyTurn || busy) return;
    const prevCells = [...lineGame.cells];
    const next = lineGame.clone();
    if (!next.play(index)) return;

    const landed = findLandedIndex(prevCells, next.cells);
    let winner: -1 | 0 | 1 | 2 = -1;
    let endReason: MatchEndReason = '';
    if (next.result === 0) {
      winner = 0;
      endReason = 'draw';
    } else if (next.result === 1 || next.result === 2) {
      winner = next.result;
      endReason = match.game === 1 ? 'four' : 'three';
    }

    setBusy(true);
    try {
      await submitOnlineMove({
        roomCode: match.code,
        board: serializeLineGame(next),
        lastMove: landed !== null ? String(landed) : String(index),
        nextTurn: match.turn === 1 ? 2 : 1,
        nextMoveCount: match.moveCount + 1,
        winner,
        endReason,
      });
    } catch {
      showMessage('Move could not be sent. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelWaiting = async () => {
    if (!match || !isHost || match.status !== 'waiting' || busy) return;
    setBusy(true);
    try {
      await cancelWaitingMatch(match.code);
      showMessage('Room closed');
      onBack();
    } catch {
      showMessage('Could not close room.');
      setBusy(false);
    }
  };

  const handleResign = async () => {
    if (!match || busy) return;
    setConfirmResign(false);
    setBusy(true);
    try {
      await resignOnlineMatch(match);
    } catch {
      showMessage('Could not resign match.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlayAgain = async () => {
    if (!match || busy) return;
    setBusy(true);
    try {
      const next = await createOnlineMatch(match.game, player || auth.currentUser?.displayName || 'Student');
      onSwitchRoom(next.code);
    } catch {
      showMessage('Could not create a new room.');
    } finally {
      setBusy(false);
    }
  };

  const statusText = useMemo(() => {
    if (!match) return '';
    if (match.status === 'waiting') return 'Waiting for opponent…';
    if (match.status === 'finished') {
      if (match.winner === 0) return 'Draw';
      const winnerName = match.winner === 1 ? match.hostName : match.guestName || 'Opponent';
      const suffix =
        match.endReason === 'checkmate'
          ? ' by checkmate'
          : match.endReason === 'resign'
            ? ' (opponent resigned)'
            : '';
      return `${winnerName} wins${suffix}`;
    }

    const activeName = match.turn === 1 ? match.hostName : match.guestName || 'Opponent';
    const checkSuffix = chess && chess.isCheck() ? ' • Check' : '';
    return isMyTurn ? `Your turn${checkSuffix}` : `${activeName}’s turn${checkSuffix}`;
  }, [match, chess, isMyTurn]);

  const marks = match
    ? [
        ['White', 'Black'],
        ['Green', 'Gold'],
        ['X', 'O'],
      ][match.game]
    : ['', ''];

  return (
    <div>
      <SubPageHeader
        onBack={onBack}
        titleNode={
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-heading truncate text-[19px] font-extrabold text-[var(--ink)]">
              {match ? GAMES[match.game] : 'Online Match'}
            </h1>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--outline)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-[var(--primary)]">
              <Wifi className="h-3 w-3" />
              <span>{roomCode}</span>
            </span>
          </div>
        }
      />

      <Feed>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-[var(--ink-muted)]">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--primary)]" />
            <p className="mt-3 text-sm font-medium">Connecting to room {roomCode}…</p>
          </div>
        ) : syncError || !match ? (
          <EmptyState
            title="Room unavailable"
            hint={syncError || `Room ${roomCode} was closed or does not exist.`}
            icon={<Wifi className="h-5 w-5" />}
          />
        ) : match.status === 'waiting' ? (
          <div className="mx-auto max-w-[460px] space-y-4 py-4">
            <Panel>
              <div className="flex flex-col items-center text-center">
                <span className="inline-flex items-center gap-2 rounded-full bg-[var(--primary-container)] px-3 py-1 text-[12px] font-bold text-[var(--primary)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Waiting for a player</span>
                </span>
                <div className="font-heading mt-4 text-[38px] font-extrabold tracking-[0.18em] text-[var(--ink)]">
                  {match.code}
                </div>
                <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                  Share this code or invite link with a classmate to start {GAMES[match.game]}.
                </p>

                <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy('code')}
                    className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--primary)] py-2.5 text-[13px] font-bold text-white transition hover:opacity-90 dark:text-[#003716]"
                  >
                    {copied === 'code' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copied === 'code' ? 'Copied' : 'Copy code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy('link')}
                    className="flex items-center justify-center gap-1.5 rounded-full border border-[var(--outline)] bg-[var(--surface)] py-2.5 text-[13px] font-semibold text-[var(--ink)] transition hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
                  >
                    {copied === 'link' ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
                    <span>{copied === 'link' ? 'Copied' : 'Copy link'}</span>
                  </button>
                </div>
              </div>
            </Panel>

            {isHost && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancelWaiting()}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-[var(--outline)] py-2.5 text-[13px] font-semibold text-[var(--ink-muted)] transition hover:border-red-400/60 hover:text-red-500 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                <span>Cancel room</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Compact players bar */}
            <div className="mx-auto grid max-w-[480px] grid-cols-2 gap-2.5">
              {(
                [
                  { num: 1 as const, name: match.hostName, label: marks[0] },
                  { num: 2 as const, name: match.guestName || 'Opponent', label: marks[1] },
                ]
              ).map((p) => {
                const activeTurn = match.status === 'playing' && match.turn === p.num;
                const isMe = role === p.num;
                return (
                  <div
                    key={p.num}
                    className={`rounded-[14px] border px-3 py-2 transition ${
                      activeTurn
                        ? 'border-[var(--primary)] bg-[var(--primary-container)]'
                        : 'border-[var(--outline)] bg-[var(--surface)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[13px] font-bold text-[var(--ink)]">
                        {p.name}
                      </span>
                      {isMe && (
                        <span className="shrink-0 text-[10px] font-bold uppercase text-[var(--primary)]">
                          You
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-medium text-[var(--ink-muted)]">{p.label}</div>
                  </div>
                );
              })}
            </div>

            <div className="mx-auto mt-3 flex max-w-[480px] items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {match.status === 'playing' && (
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      isMyTurn ? 'animate-pulse bg-[var(--primary)]' : 'bg-[var(--outline)]'
                    }`}
                  />
                )}
                <Heading className="truncate text-[20px]">{statusText}</Heading>
              </div>
              {busy && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--primary)]" />}
            </div>

            {/* Live Game Board */}
            <div className="mx-auto mt-4 w-full max-w-[480px] overflow-hidden rounded-[12px] bg-[var(--outline)]">
              {isChess && chess ? (
                <div className="grid grid-cols-8">
                  {Array.from({ length: 64 }, (_, displayIdx) => {
                    const pos = squareAt(displayIdx, flipped);
                    const piece = chess.get(pos);
                    const isWhite = piece?.color === 'w';
                    const isSelected = pos === selected;
                    const isLast =
                      lastChessMove !== null &&
                      (pos === lastChessMove.from || pos === lastChessMove.to);
                    const isTarget = targets.has(pos);
                    const isLight = (displayIdx % 8 + Math.floor(displayIdx / 8)) % 2 === 0;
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
              ) : lineGame ? (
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
                          onClick={() => void handleLineClick(i)}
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
                        onClick={() => void handleLineClick(i)}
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
              ) : null}
            </div>

            {/* Action bar */}
            <div className="mx-auto mt-4 flex max-w-[480px] gap-2.5">
              {match.status === 'finished' ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePlayAgain()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--primary)] py-2.5 text-[14px] font-bold text-white transition hover:opacity-90 disabled:opacity-50 dark:text-[#003716]"
                >
                  <Plus className="h-4 w-4" />
                  <span>New online room</span>
                </button>
              ) : (
                role !== null && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmResign(true)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[var(--outline)] py-2.5 text-[14px] font-semibold text-[var(--ink-muted)] transition hover:border-red-400/60 hover:text-red-500 disabled:opacity-50"
                  >
                    <Flag className="h-4 w-4" />
                    <span>Resign</span>
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => void handleCopy('link')}
                className="flex items-center justify-center gap-1.5 rounded-full border border-[var(--outline)] bg-[var(--surface)] px-4 py-2.5 text-[13px] font-semibold text-[var(--ink)] transition hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
              >
                <Link2 className="h-4 w-4" />
                <span>Share</span>
              </button>
            </div>
          </>
        )}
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
              onClick={() => {
                const pending = promotion;
                setPromotion(null);
                if (pending) void commitChessMove(pending.from, pending.to, symbol);
              }}
              className="rounded-xl px-4 py-3 text-left text-[15px] font-medium text-[var(--ink)] transition hover:bg-[var(--primary-container)]"
            >
              {label}
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={confirmResign} onClose={() => setConfirmResign(false)} title="Resign match?">
        <p className="text-[14px] text-[var(--ink-muted)]">
          Your opponent will win this match immediately.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmResign(false)}
            className="rounded-xl border border-[var(--outline)] px-4 py-2 text-sm font-semibold text-[var(--ink)]"
          >
            Keep playing
          </button>
          <button
            type="button"
            onClick={() => void handleResign()}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-700"
          >
            Resign
          </button>
        </div>
      </Modal>
    </div>
  );
}
