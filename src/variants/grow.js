import { Game, DRAW } from '../core/game.js';
import { winAt, virtualWinAt } from '../core/windows.js';
import { buildNear2 } from '../core/neighbors.js';

/**
 * Growing Gomoku: play begins on a small centred square and the playable
 * region expands by one ring every `growEvery` stones, up to the full board.
 * Cells outside the current region are locked and not legal moves.
 */
export class GrowGame extends Game {
  constructor({ rows = 15, cols = 15, win = 5, startSize = 7, growEvery = 8 } = {}) {
    super({ rows, cols, win, seed: 13000 + rows * 31 + cols });
    this.type = 'grow';
    this.startSize = Math.min(startSize, rows);
    this.growEvery = growEvery;
    this.near2 = buildNear2(rows, cols);
  }

  activeSize(moves) {
    const grown = this.startSize + 2 * Math.floor(moves / this.growEvery);
    return Math.min(this.rows, grown);
  }

  activeBounds(moves) {
    const size = this.activeSize(moves);
    return { size, off: Math.floor((this.rows - size) / 2) };
  }

  inActive(cell, moves) {
    const { size, off } = this.activeBounds(moves);
    const r = Math.floor(cell / this.cols);
    const c = cell % this.cols;
    return r >= off && r < off + size && c >= off && c < off + size;
  }

  /** Stone count at which the next ring appears, or null when fully grown. */
  nextGrowthAt(moves) {
    if (this.activeSize(moves) >= this.rows) return null;
    return (Math.floor(moves / this.growEvery) + 1) * this.growEvery;
  }

  initial() {
    return {
      board: new Int8Array(this.cellCount),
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
    const { size, off } = this.activeBounds(state.moves);
    const board = state.board;
    for (let r = off; r < off + size; r++) {
      for (let c = off; c < off + size; c++) {
        const cell = r * this.cols + c;
        if (board[cell] === 0) moves.push(cell);
      }
    }
    return moves;
  }

  aiMoves(state) {
    if (state.moves === 0) {
      return [Math.floor(this.rows / 2) * this.cols + Math.floor(this.cols / 2)];
    }
    const moves = [];
    const board = state.board;
    const { size, off } = this.activeBounds(state.moves);
    for (let r = off; r < off + size; r++) {
      for (let c = off; c < off + size; c++) {
        const cell = r * this.cols + c;
        if (board[cell] !== 0) continue;
        const near = this.near2[cell];
        for (let j = 0; j < near.length; j++) {
          if (board[near[j]] !== 0) {
            moves.push(cell);
            break;
          }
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
      if (board[near[j]] !== 0) score += 3;
    }
    if (virtualWinAt(board, move, state.side, this.rows, this.cols, this.win)) score += 1e7;
    if (virtualWinAt(board, move, 3 - state.side, this.rows, this.cols, this.win)) score += 5e6;
    return score;
  }

  apply(state, move) {
    if (!Number.isInteger(move) || move < 0 || move >= this.cellCount) {
      throw new Error(`Illegal grow move: ${move}`);
    }
    if (!this.inActive(move, state.moves) || state.board[move] !== 0) {
      throw new Error(`Illegal grow move (locked or occupied): ${move}`);
    }
    const side = state.side;
    const board = state.board.slice();
    board[move] = side;
    const winLine = winAt(board, move, side, this.rows, this.cols, this.win);

    const z = this.z;
    const h1 = (state.h1 ^ z.z1[move * 3 + side]) >>> 0;
    const h2 = (state.h2 ^ z.z2[move * 3 + side]) >>> 0;

    const nextMoves = state.moves + 1;
    const nextSize = this.activeSize(nextMoves);
    let winner = 0;
    if (winLine) winner = side;
    else if (nextSize === this.rows && nextMoves === nextSize * nextSize) winner = DRAW;

    return {
      board,
      side: 3 - side,
      moves: nextMoves,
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
