import { Game, DRAW } from '../core/game.js';
import { winAt, virtualWinAtCell } from '../core/windows.js';
import { makeZobristStack, stackIndex } from '../core/zobrist.js';
import { buildNear2 } from '../core/neighbors.js';

/**
 * Stacking Gomoku: every cell holds up to `maxStack` stones. A move may be
 * played on an empty cell or on top of either colour; only the top colour of
 * each cell participates in lines. Covering an opponent stone therefore cuts
 * their line, and covering your own stone is legal but wasteful.
 */
export class StackGame extends Game {
  constructor({ rows = 9, cols = 9, win = 5, maxStack = 3 } = {}) {
    super({ rows, cols, win, seed: 12000 + rows * 31 + cols });
    this.type = 'stack';
    this.maxStack = maxStack;
    this.z = makeZobristStack(this.cellCount, maxStack, 12000 + rows * 31 + cols);
    this.near2 = buildNear2(rows, cols);
  }

  initial() {
    return {
      board: new Int8Array(this.cellCount),
      heights: new Int8Array(this.cellCount),
      stacks: new Int8Array(this.cellCount * this.maxStack),
      side: 1,
      moves: 0,
      winner: 0,
      winLine: [],
      lastMove: -1,
      h1: 0,
      h2: 0,
    };
  }

  legalMoves(state) {
    const moves = [];
    for (let i = 0; i < this.cellCount; i++) {
      if (state.heights[i] < this.maxStack) moves.push(i);
    }
    return moves;
  }

  aiMoves(state) {
    if (state.moves === 0) {
      return [Math.floor(this.rows / 2) * this.cols + Math.floor(this.cols / 2)];
    }
    const moves = [];
    for (let i = 0; i < this.cellCount; i++) {
      if (state.heights[i] >= this.maxStack) continue;
      if (state.heights[i] > 0) {
        moves.push(i);
        continue;
      }
      const near = this.near2[i];
      for (let j = 0; j < near.length; j++) {
        if (state.heights[near[j]] > 0) {
          moves.push(i);
          break;
        }
      }
    }
    return moves.length ? moves : this.legalMoves(state);
  }

  orderScore(state, move) {
    const board = state.board;
    let score = this.centerWeight[move] * 12;
    const near = this.near2[move];
    for (let j = 0; j < near.length; j++) {
      if (state.heights[near[j]] > 0) score += 3;
    }
    if (virtualWinAtCell(board, move, state.side, this.rows, this.cols, this.win)) score += 1e7;
    if (virtualWinAtCell(board, move, 3 - state.side, this.rows, this.cols, this.win)) score += 5e6;
    if (board[move] === 3 - state.side) score += 4; // taking over a cell
    else if (board[move] === state.side) score -= 6; // pointless self-cover
    return score;
  }

  apply(state, move) {
    if (!Number.isInteger(move) || move < 0 || move >= this.cellCount) {
      throw new Error(`Illegal stack move: ${move}`);
    }
    const h = state.heights[move];
    if (h >= this.maxStack) throw new Error(`Illegal stack move (full): ${move}`);

    const side = state.side;
    const oldTop = state.board[move];
    const board = state.board.slice();
    const heights = state.heights.slice();
    const stacks = state.stacks.slice();

    board[move] = side;
    heights[move] = h + 1;
    stacks[move * this.maxStack + h] = side;

    const winLine = winAt(board, move, side, this.rows, this.cols, this.win);

    const z = this.z;
    let h1 = state.h1;
    let h2 = state.h2;
    if (h > 0) {
      const oi = stackIndex(move, h, oldTop, this.maxStack);
      h1 ^= z.z1[oi];
      h2 ^= z.z2[oi];
    }
    const ni = stackIndex(move, h + 1, side, this.maxStack);
    h1 = (h1 ^ z.z1[ni]) >>> 0;
    h2 = (h2 ^ z.z2[ni]) >>> 0;

    let winner = 0;
    if (winLine) winner = side;
    else if (state.moves + 1 === this.cellCount * this.maxStack) winner = DRAW;

    return {
      board,
      heights,
      stacks,
      side: 3 - side,
      moves: state.moves + 1,
      winner,
      winLine: winLine || [],
      lastMove: move,
      h1,
      h2,
    };
  }

  moveLabel(move) {
    const r = Math.floor(move / this.cols);
    const c = move % this.cols;
    return `${String.fromCharCode(65 + c)}${r + 1}`;
  }
}
