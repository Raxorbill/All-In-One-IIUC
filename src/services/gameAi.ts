import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type { LineGame } from '../models/lineGame';
import type { Difficulty } from '../types/navigation';

export const CHESS_ELO_LABEL: Record<Difficulty, string> = {
  easy: '500 Elo',
  medium: '1000 Elo',
  hard: '1500 Elo',
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

/* -------------------------------------------------------------------------- */
/*                                  Chess AI                                  */
/* -------------------------------------------------------------------------- */

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables written from White's perspective (rank 8 at index 0, rank 1 at index 7).
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 27, 27, 10, 5, 5,
  0, 0, 0, 24, 24, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING_MID = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const PST_KING_END = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

function evaluateChessBoard(game: Chess): number {
  const board = game.board();
  let whiteMaterialNoKing = 0;
  let blackMaterialNoKing = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.type === 'k') continue;
      if (piece.color === 'w') {
        whiteMaterialNoKing += PIECE_VALUE[piece.type];
        if (piece.type === 'b') whiteBishops++;
      } else {
        blackMaterialNoKing += PIECE_VALUE[piece.type];
        if (piece.type === 'b') blackBishops++;
      }
    }
  }

  const isEndgame = whiteMaterialNoKing + blackMaterialNoKing <= 2600;
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const whiteIdx = r * 8 + c;
      const blackIdx = (7 - r) * 8 + c;
      const idx = piece.color === 'w' ? whiteIdx : blackIdx;

      let positional = 0;
      switch (piece.type) {
        case 'p':
          positional = PST_PAWN[idx];
          break;
        case 'n':
          positional = PST_KNIGHT[idx];
          break;
        case 'b':
          positional = PST_BISHOP[idx];
          break;
        case 'r':
          positional = PST_ROOK[idx];
          break;
        case 'q':
          positional = PST_QUEEN[idx];
          break;
        case 'k':
          positional = isEndgame ? PST_KING_END[idx] : PST_KING_MID[idx];
          break;
      }

      const val = PIECE_VALUE[piece.type] + positional;
      score += piece.color === 'w' ? val : -val;
    }
  }

  if (whiteBishops >= 2) score += 30;
  if (blackBishops >= 2) score -= 30;

  // Return score from the perspective of the side to move (negamax convention).
  return game.turn() === 'w' ? score : -score;
}

function scoreMoveOrder(move: Move): number {
  let score = 0;
  if (move.captured) {
    score += 10 * PIECE_VALUE[move.captured] - PIECE_VALUE[move.piece];
  }
  if (move.promotion) {
    score += PIECE_VALUE[move.promotion];
  }
  if (move.san.includes('+')) {
    score += 120;
  }
  if (move.san.includes('#')) {
    score += 10000;
  }
  if (move.flags.includes('k') || move.flags.includes('q')) {
    score += 65;
  }
  return score;
}

const MATE_SCORE = 100000;

function quiescence(game: Chess, alpha: number, beta: number, qDepth: number): number {
  const standPat = evaluateChessBoard(game);
  if (qDepth <= 0) return standPat;
  if (standPat >= beta) return beta;
  let bestAlpha = alpha;
  if (standPat > bestAlpha) bestAlpha = standPat;

  const tacticalMoves = game
    .moves({ verbose: true })
    .filter((m) => m.captured || m.promotion);
  if (tacticalMoves.length === 0) return standPat;

  tacticalMoves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  for (const move of tacticalMoves) {
    // Simple delta check: skip captures that cannot possibly raise alpha (except promotions).
    if (move.captured && !move.promotion && standPat + PIECE_VALUE[move.captured] + 200 < bestAlpha) {
      continue;
    }
    game.move(move);
    const score = -quiescence(game, -beta, -bestAlpha, qDepth - 1);
    game.undo();

    if (score >= beta) return beta;
    if (score > bestAlpha) bestAlpha = score;
  }

  return bestAlpha;
}

function negamaxChess(
  game: Chess,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  useQuiescence: boolean,
): number {
  if (depth === 0) {
    return useQuiescence ? quiescence(game, alpha, beta, 1) : evaluateChessBoard(game);
  }

  const moves = game.moves({ verbose: true });
  if (moves.length === 0) {
    return game.inCheck() ? -MATE_SCORE + ply : 0;
  }
  moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
  let bestAlpha = alpha;

  for (const move of moves) {
    game.move(move);
    const score = -negamaxChess(game, depth - 1, -beta, -bestAlpha, ply + 1, useQuiescence);
    game.undo();

    if (score >= beta) return beta;
    if (score > bestAlpha) bestAlpha = score;
  }

  return bestAlpha;
}

export function chooseChessMove(source: Chess, difficulty: Difficulty): Move | null {
  const game = new Chess(source.fen());
  const legal = game.moves({ verbose: true });
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  // Immediate checkmate check on any difficulty above easy (or opportunistically on easy)
  const ordered = [...legal].sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
  for (const move of ordered) {
    game.move(move);
    const mateNow = game.isCheckmate();
    game.undo();
    if (mateNow && (difficulty !== 'easy' || Math.random() < 0.7)) {
      return move;
    }
  }

  if (difficulty === 'easy') {
    // ~500 Elo: occasional random moves, shallow 1-ply scoring with wide noise.
    if (Math.random() < 0.38) {
      return legal[Math.floor(Math.random() * legal.length)];
    }
    const scored = ordered.map((move) => {
      game.move(move);
      const base = game.isDraw() ? 0 : -evaluateChessBoard(game);
      game.undo();
      return { move, score: base + (Math.random() - 0.5) * 320 };
    });
    scored.sort((a, b) => b.score - a.score);
    const pool = Math.min(4, scored.length);
    return scored[Math.floor(Math.random() * pool)].move;
  }

  if (difficulty === 'medium') {
    // ~1000 Elo: solid depth-2 tactical lookahead with slight human-like inaccuracy.
    const scored: Array<{ move: Move; score: number }> = [];
    for (const move of ordered) {
      game.move(move);
      const score = -negamaxChess(game, 1, -MATE_SCORE * 2, MATE_SCORE * 2, 1, false);
      game.undo();
      scored.push({ move, score: score + (Math.random() - 0.5) * 45 });
    }
    scored.sort((a, b) => b.score - a.score);
    if (scored.length >= 2 && Math.random() < 0.16 && scored[0].score - scored[1].score < 160) {
      return scored[1].move;
    }
    return scored[0].move;
  }

  // Hard (~1500 Elo): depth-3 alpha-beta search + capture quiescence search.
  // Use strict `score > bestScore` so fail-low bounds returned by alpha-beta can never overwrite bestMove.
  let bestScore = -MATE_SCORE * 2;
  let alpha = -MATE_SCORE * 2;
  const beta = MATE_SCORE * 2;
  let bestMoves: Move[] = [ordered[0]];
  const startedAt = performance.now();

  for (let i = 0; i < ordered.length; i++) {
    const move = ordered[i];
    // Respect a smooth UI responsiveness budget once top candidate moves are searched.
    if (i >= 6 && performance.now() - startedAt > 900) {
      break;
    }
    game.move(move);
    const score = -negamaxChess(game, 2, -beta, -alpha, 1, true);
    game.undo();

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
      if (score > alpha) alpha = score;
    }
  }

  return bestMoves[0];
}

/* -------------------------------------------------------------------------- */
/*                                Connect 4 AI                                */
/* -------------------------------------------------------------------------- */

const C4_ORDER = [3, 2, 4, 1, 5, 0, 6];

function validColumns(game: LineGame): number[] {
  return C4_ORDER.filter((col) => game.cells[col] === 0);
}

function evaluateWindow(window: number[], aiPlayer: number): number {
  const opp = 3 - aiPlayer;
  let aiCount = 0;
  let oppCount = 0;
  let emptyCount = 0;
  for (const cell of window) {
    if (cell === aiPlayer) aiCount++;
    else if (cell === opp) oppCount++;
    else emptyCount++;
  }

  if (aiCount === 4) return 100000;
  if (oppCount === 4) return -100000;
  if (aiCount === 3 && emptyCount === 1) return 80;
  if (aiCount === 2 && emptyCount === 2) return 10;
  if (oppCount === 3 && emptyCount === 1) return -95;
  if (oppCount === 2 && emptyCount === 2) return -8;
  return 0;
}

function evaluateConnect4(game: LineGame, aiPlayer: number): number {
  const { width, height, cells } = game;
  let score = 0;

  // Prefer central columns for maximum horizontal/diagonal flexibility.
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const val = cells[r * width + c];
      if (val === 0) continue;
      const centerBonus = 3 - Math.abs(3 - c);
      score += val === aiPlayer ? centerBonus * 3 : -centerBonus * 3;
    }
  }

  // Horizontal windows
  for (let r = 0; r < height; r++) {
    for (let c = 0; c <= width - 4; c++) {
      const i = r * width + c;
      score += evaluateWindow([cells[i], cells[i + 1], cells[i + 2], cells[i + 3]], aiPlayer);
    }
  }
  // Vertical windows
  for (let c = 0; c < width; c++) {
    for (let r = 0; r <= height - 4; r++) {
      const i = r * width + c;
      score += evaluateWindow(
        [cells[i], cells[i + width], cells[i + 2 * width], cells[i + 3 * width]],
        aiPlayer,
      );
    }
  }
  // Diagonal down-right
  for (let r = 0; r <= height - 4; r++) {
    for (let c = 0; c <= width - 4; c++) {
      const i = r * width + c;
      score += evaluateWindow(
        [cells[i], cells[i + width + 1], cells[i + 2 * (width + 1)], cells[i + 3 * (width + 1)]],
        aiPlayer,
      );
    }
  }
  // Diagonal up-right
  for (let r = 3; r < height; r++) {
    for (let c = 0; c <= width - 4; c++) {
      const i = r * width + c;
      score += evaluateWindow(
        [
          cells[i],
          cells[i - width + 1],
          cells[i - 2 * width + 2],
          cells[i - 3 * width + 3],
        ],
        aiPlayer,
      );
    }
  }

  return game.player === aiPlayer ? score : -score;
}

function negamaxConnect4(
  game: LineGame,
  depth: number,
  alpha: number,
  beta: number,
): number {
  if (game.result !== null) {
    if (game.result === 0) return 0;
    // LineGame.play() leaves game.player set to the winner, so from the caller's
    // (just-moved) perspective this terminal win must be negated into a positive score.
    return -(100000 + depth);
  }
  if (depth === 0) {
    return evaluateConnect4(game, game.player);
  }

  const cols = validColumns(game);
  let bestAlpha = alpha;
  for (const col of cols) {
    const next = game.clone();
    next.play(col);
    const score = -negamaxConnect4(next, depth - 1, -beta, -bestAlpha);
    if (score >= beta) return beta;
    if (score > bestAlpha) bestAlpha = score;
  }
  return bestAlpha;
}

export function chooseConnect4Move(game: LineGame, difficulty: Difficulty): number | null {
  const cols = validColumns(game);
  if (cols.length === 0) return null;
  if (cols.length === 1) return cols[0];

  const aiPlayer = game.player;

  // Immediate winning drop
  for (const col of cols) {
    const test = game.clone();
    test.play(col);
    if (test.result === aiPlayer) return col;
  }

  // Immediate block against opponent's winning drop
  for (const col of cols) {
    const oppTest = game.clone();
    oppTest.player = 3 - aiPlayer;
    oppTest.play(col);
    if (oppTest.result === 3 - aiPlayer) {
      if (difficulty !== 'easy' || Math.random() < 0.5) return col;
    }
  }

  if (difficulty === 'easy') {
    if (Math.random() < 0.55) {
      return cols[Math.floor(Math.random() * cols.length)];
    }
    const weighted = cols.map((col) => {
      const next = game.clone();
      next.play(col);
      const base = next.result === 0 ? 0 : -evaluateConnect4(next, next.player);
      return { col, score: base + (Math.random() - 0.5) * 60 };
    });
    weighted.sort((a, b) => b.score - a.score);
    return weighted[0].col;
  }

  const depth = difficulty === 'medium' ? 2 : 4;
  const jitter = difficulty === 'medium' ? 18 : 0;

  let bestScore = -Infinity;
  const scored: Array<{ col: number; score: number }> = [];

  for (const col of cols) {
    const next = game.clone();
    next.play(col);
    const score =
      -negamaxConnect4(next, depth, -Infinity, Infinity) +
      (jitter > 0 ? (Math.random() - 0.5) * jitter : 0);
    scored.push({ col, score });
    if (score > bestScore) bestScore = score;
  }

  const tied = scored.filter((c) => bestScore - c.score <= (difficulty === 'hard' ? 1 : 0));
  return tied[Math.floor(Math.random() * tied.length)].col;
}

/* -------------------------------------------------------------------------- */
/*                               Tic-Tac-Toe AI                               */
/* -------------------------------------------------------------------------- */

function minimaxTTT(game: LineGame, depth: number, aiPlayer: number): number {
  if (game.result !== null) {
    if (game.result === 0) return 0;
    return game.result === aiPlayer ? 10 - depth : depth - 10;
  }

  const isMax = game.player === aiPlayer;
  let best = isMax ? -Infinity : Infinity;

  for (let i = 0; i < game.cells.length; i++) {
    if (game.cells[i] !== 0) continue;
    const next = game.clone();
    next.play(i);
    const score = minimaxTTT(next, depth + 1, aiPlayer);
    best = isMax ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

export function chooseTicTacToeMove(game: LineGame, difficulty: Difficulty): number | null {
  const empty: number[] = [];
  for (let i = 0; i < game.cells.length; i++) {
    if (game.cells[i] === 0) empty.push(i);
  }
  if (empty.length === 0) return null;
  if (empty.length === 1) return empty[0];

  const aiPlayer = game.player;

  if (difficulty === 'easy') {
    for (const i of empty) {
      const test = game.clone();
      test.play(i);
      if (test.result === aiPlayer && Math.random() < 0.65) return i;
    }
    return empty[Math.floor(Math.random() * empty.length)];
  }

  if (difficulty === 'medium' && Math.random() < 0.42) {
    // Still take immediate wins and block immediate threats most of the time.
    for (const i of empty) {
      const winTest = game.clone();
      winTest.play(i);
      if (winTest.result === aiPlayer) return i;
    }
    for (const i of empty) {
      const blockTest = game.clone();
      blockTest.player = 3 - aiPlayer;
      blockTest.play(i);
      if (blockTest.result === 3 - aiPlayer && Math.random() < 0.75) return i;
    }
    return empty[Math.floor(Math.random() * empty.length)];
  }

  let bestScore = -Infinity;
  const options: Array<{ index: number; score: number }> = [];
  for (const i of empty) {
    const next = game.clone();
    next.play(i);
    const score = minimaxTTT(next, 1, aiPlayer);
    options.push({ index: i, score });
    if (score > bestScore) bestScore = score;
  }

  const bestMoves = options.filter((o) => o.score === bestScore);
  return bestMoves[Math.floor(Math.random() * bestMoves.length)].index;
}
