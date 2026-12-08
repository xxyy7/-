import { Game, DRAW } from '../core/game.js';
import { winAt, virtualWinAt } from '../core/windows.js';
import { buildNear2 } from '../core/neighbors.js';

/**
 * Fog Gomoku: the board is fully shared, but the human only sees enemy stones
 * within `fogRadius` (Chebyshev) of their own most recent stone. Own stones
 * always stay visible. Moves are allowed anywhere; the AI keeps full board
 * information, which is what makes this a deliberately asymmetric challenge.
 */
export class FogGame extends Game {
  constructor({ rows = 15, cols = 15, win = 5, fogRadius = 2 } = {}) {
    super({ rows, cols, win, seed: 14000 + rows * 31 + cols });
    this.type = 'fog';
    this.fogRadius = fogRadius;
    this.near2 = buildNear2(rows, cols);
    this.centerCell = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
  }

  initial() {
    return {
      board: new Int8Array(this.cellCount),
      side: 1,
      moves: 0,
      winner: 0,
      winLine: [],
      lastMove: -1,
      lastB: -1,
      lastW: -1,
      h1: 0,
      h2: 0,
    };
  }

  legalMoves(state) {
    const moves = [];
    const board = state.board;
    for (let i = 0; i < board.length; i++) {
      if (board[i] === 0) moves.push(i);
    }
    return moves;
  }

  aiMoves(state) {
    if (state.moves === 0) {
      return [Math.floor(this.rows / 2) * this.cols + Math.floor(this.cols / 2)];
    }
    const moves = [];
    const board = state.board;
    for (let i = 0; i < board.length; i++) {
      if (board[i] !== 0) continue;
      const near = this.near2[i];
      for (let j = 0; j < near.length; j++) {
        if (board[near[j]] !== 0) {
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
      if (board[near[j]] !== 0) score += 3;
    }
    if (virtualWinAt(board, move, state.side, this.rows, this.cols, this.win)) score += 1e7;
    if (virtualWinAt(board, move, 3 - state.side, this.rows, this.cols, this.win)) score += 5e6;
    return score;
  }

  /** Cells the given player can see: own stones plus a radius around their last move. */
  isVisible(state, side, cell) {
    if (state.board[cell] === side) return true;
    let center = side === 1 ? state.lastB : state.lastW;
    if (center < 0) center = this.centerCell;
    const dr = Math.abs(Math.floor(cell / this.cols) - Math.floor(center / this.cols));
    const dc = Math.abs((cell % this.cols) - (center % this.cols));
    return dr <= this.fogRadius && dc <= this.fogRadius;
  }

  apply(state, move) {
    if (!Number.isInteger(move) || move < 0 || move >= this.cellCount || state.board[move] !== 0) {
      throw new Error(`Illegal fog move: ${move}`);
    }
    const side = state.side;
    const board = state.board.slice();
    board[move] = side;
    const winLine = winAt(board, move, side, this.rows, this.cols, this.win);

    const z = this.z;
    const h1 = (state.h1 ^ z.z1[move * 3 + side]) >>> 0;
    const h2 = (state.h2 ^ z.z2[move * 3 + side]) >>> 0;

    let winner = 0;
    if (winLine) winner = side;
    else if (state.moves + 1 === this.cellCount) winner = DRAW;

    return {
      board,
      side: 3 - side,
      moves: state.moves + 1,
      winner,
      winLine: winLine || [],
      lastMove: move,
      lastB: side === 1 ? move : state.lastB,
      lastW: side === 2 ? move : state.lastW,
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
