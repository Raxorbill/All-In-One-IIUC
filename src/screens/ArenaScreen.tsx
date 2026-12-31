import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  Circle,
  Gamepad2,
  Pencil,
  Play,
  RotateCw,
  X,
} from 'lucide-react';
import { LineGame } from '../models/lineGame';
import { useStore } from '../services/store';
import type { Route } from '../types/navigation';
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

export function ArenaScreen({ onNavigate }: { onNavigate: (route: Route) => void }) {
  const { player, setPlayer } = useStore();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState(player);
  const [error, setError] = useState('');
  const autoOpenedRef = useRef(false);

  useEffect(() => {
    if (!autoOpenedRef.current && !player) {
      autoOpenedRef.current = true;
      setDraft('');
      setError('');
      setDialogOpen(true);
    }
  }, [player]);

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
        Two players • One phone • Offline
      </p>

      <div className="mt-6">
        <Panel onClick={openEditor}>
          <div className="flex items-center gap-3">
            <Badge icon={<Gamepad2 className="h-5 w-5" />} />
            <Heading className="flex-1 text-[16px]">{player || 'Set Arena ID'}</Heading>
            <Pencil className="h-[19px] w-[19px] text-[var(--ink)]" />
          </div>
        </Panel>
      </div>

      <SectionHeader title="Pass and play" />

      <div className="space-y-3">
        {([0, 1, 2] as const).map((gameIndex) => (
          <Panel
            key={GAMES[gameIndex]}
            onClick={() => {
              if (!player) {
                openEditor();
              } else {
                onNavigate({ name: 'match', game: gameIndex, playerName: player });
              }
            }}
          >
            <div className="flex items-center gap-3">
              <MiniBoard game={gameIndex} />
              <div className="min-w-0 flex-1">
                <Heading className="text-[18px]">{GAMES[gameIndex]}</Heading>
                <p className="text-[14px] text-[var(--ink-muted)]">{GAME_SUBTITLES[gameIndex]}</p>
              </div>
              <Play className="h-5 w-5 fill-current text-[var(--ink)]" />
            </div>
          </Panel>
        ))}
      </div>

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
  onBack,
}: {
  game: 0 | 1 | 2;
  playerName: string;
  onBack: () => void;
}) {
  const isChess = game === 0;
  const [chessVersion, setChessVersion] = useState(0);
  const chessRef = useRef<Chess>(new Chess());
  const [selected, setSelected] = useState<Square | null>(null);
  const [targets, setTargets] = useState<Set<Square>>(() => new Set());
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [lineGame, setLineGame] = useState<LineGame>(() => new LineGame(game === 1));

  // Ensure chess instance refreshes cleanly when restarting
  const chess = useMemo(() => {
    void chessVersion;
    return chessRef.current;
  }, [chessVersion]);

  const statusText = useMemo(() => {
    const first = isChess ? chess.turn() === 'w' : lineGame.player === 1;
    const who = first ? playerName : 'Guest';

    if (isChess && chess.isCheckmate()) {
      return `${first ? 'Guest' : playerName} wins by checkmate`;
    }
    if (isChess ? chess.isDraw() : lineGame.result === 0) {
      return 'Draw';
    }
    if (!isChess && lineGame.result !== null) {
      return `${who} wins!`;
    }

    const marks = [
      ['White', 'Black'],
      ['Green', 'Gold'],
      ['X', 'O'],
    ] as const;
    const checkSuffix = isChess && chess.isCheck() ? ' • Check' : '';
    return `${who} • ${marks[game][first ? 0 : 1]}${checkSuffix}`;
  }, [isChess, chess, chessVersion, lineGame, game, playerName]);

  const handleSquareClick = (sq: Square) => {
    if (chess.isGameOver()) return;

    if (selected && targets.has(sq)) {
      const moving = chess.get(selected);
      if (moving?.type === 'p' && (sq[1] === '1' || sq[1] === '8')) {
        setPromotion({ from: selected, to: sq });
        return;
      }
      chess.move({ from: selected, to: sq });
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
    setPromotion(null);
    setSelected(null);
    setTargets(new Set());
    setChessVersion((v) => v + 1);
  };

  const handleLineClick = (index: number) => {
    const next = lineGame.clone();
    if (next.play(index)) {
      setLineGame(next);
    }
  };

  const handleReset = () => {
    chessRef.current = new Chess();
    setChessVersion((v) => v + 1);
    setSelected(null);
    setTargets(new Set());
    setPromotion(null);
    setLineGame(new LineGame(game === 1));
  };

  const instruction = [
    'Select a piece, then a highlighted square.',
    'Tap any column to drop a disc.',
    'Tap an empty square.',
  ][game];

  return (
    <div>
      <SubPageHeader title={GAMES[game]} onBack={onBack} />
      <Feed>
        <Heading className="text-[22px]">{statusText}</Heading>
        <p className="mt-2 text-[14px] text-[var(--ink-muted)]">{instruction}</p>

        <div className="mx-auto mt-[22px] w-full max-w-[480px] overflow-hidden rounded-[12px] bg-[var(--outline)]">
          {isChess ? (
            <div className="grid grid-cols-8">
              {Array.from({ length: 64 }, (_, i) => {
                const pos = squareAt(i);
                const piece = chess.get(pos);
                const isWhite = piece?.color === 'w';
                const isSelected = pos === selected;
                const isTarget = targets.has(pos);
                const isLight = (i % 8 + Math.floor(i / 8)) % 2 === 0;
                const bgClass = isSelected
                  ? 'bg-[#f3c960]'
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
                      className={`aspect-square rounded-full transition active:scale-95 ${colorClass}`}
                    />
                  );
                }
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Square ${i + 1}`}
                    onClick={() => handleLineClick(i)}
                    className="flex aspect-square items-center justify-center rounded-[14px] bg-[var(--surface)] transition active:scale-95"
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

        <div className="mt-[22px]">
          <button
            type="button"
            onClick={handleReset}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-[var(--outline)] py-2.5 text-[14px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-container)]"
          >
            <RotateCw className="h-4 w-4" />
            <span>New game</span>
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
