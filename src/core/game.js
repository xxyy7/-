import { buildWindows } from './windows.js';
import { makeZobrist, hashKey } from './zobrist.js';

export const BLACK = 1;
export const WHITE = 2;
export const DRAW = -1;

// Score for a five-cell window containing only one player's stones.
// A completed five is terminal and normally never reaches evaluate(), but the
// last entry keeps the table total for safety. Weights are deliberately steep
// for 3- and 4-stone windows so the AI values open threes/fours and blocks
// them earlier, which measurably strengthens every variant.
const WINDOW_WEIGHTS = [0, 1, 24, 260, 12000, 100000];

/**
 * Common board/game interface. Concrete variants implement:
 *   initial(), legalMoves(state), apply(state, move), aiMoves(state),
 *   orderScore(state, move), moveLabel(move)
 *
 * States are plain immutable objects: every apply() returns a fresh state.
 * This keeps the search simple and makes perft/undo easy to reason about.
 */
export class Game {
  constructor({ rows, cols, win = 5, seed } = {}) {
    if (!rows || !cols) throw new Error('rows/cols required');
    this.rows = rows;
    this.cols = cols;
    this.win = win;
    this.cellCount = rows * cols;
    this.windows = buildWindows(rows, cols, win);
    this.z = makeZobrist(this.cellCount, seed ?? (rows * 10000 + cols * 100 + win));
    this.centerR = (rows - 1) / 2;
    this.centerC = (cols - 1) / 2;
    this.centerWeight = new Float32Array(this.cellCount);
    let maxDist = this.centerR + this.centerC;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = Math.abs(r - this.centerR) + Math.abs(c - this.centerC);
        this.centerWeight[r * cols + c] = Math.max(0, maxDist - d) * 0.12;
      }
    }
  }

  initial() {
    throw new Error('initial() not implemented');
  }

  legalMoves() {
    throw new Error('legalMoves() not implemented');
  }

  apply() {
    throw new Error('apply() not implemented');
  }

  aiMoves(state) {
    return this.legalMoves(state);
  }

  key(state) {
    return hashKey(state.h1, state.h2);
  }

  isTerminal(state) {
    return state.winner !== 0;
  }

  isDraw(state) {
    return state.winner === DRAW;
  }

  winnerOf(state) {
    return state.winner > 0 ? state.winner : null;
  }

  /** Static evaluation from `player`'s point of view. */
  evaluate(state, player = state.side) {
    const opp = 3 - player;
    let score = 0;
    const board = state.board;

    for (const w of this.windows) {
      let mine = 0;
      let theirs = 0;
      for (let i = 0; i < w.length; i++) {
        const v = board[w[i]];
        if (v === player) mine++;
        else if (v === opp) theirs++;
      }
      if (mine && theirs) continue; // blocked window
      if (mine) score += WINDOW_WEIGHTS[mine];
      else if (theirs) score -= WINDOW_WEIGHTS[theirs] * 1.3;
    }

    // Small central-control term; mostly useful in the opening.
    for (let i = 0; i < board.length; i++) {
      const v = board[i];
      if (v === player) score += this.centerWeight[i];
      else if (v === opp) score -= this.centerWeight[i];
    }
    return score;
  }

  /** Heuristic used only for move ordering, never for correctness. */
  orderScore() {
    return 0;
  }

  moveLabel(move) {
    return String(move);
  }

  sideName(player) {
    return player === BLACK ? '黑方' : '白方';
  }
}
