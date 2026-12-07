import { Game, DRAW } from '../core/game.js';
import { winAt, virtualWinAt } from '../core/windows.js';

/**
 * Classic free-style Gomoku: place a stone on any empty intersection.
 * Default 15x15; 7x7 is available as a controlled "lab board".
 * No forbidden moves (no renju rules), any line of 5 or more wins.
 */
export class ClassicGame extends Game {
  constructor({ rows = 15, cols = 15, win = 5 } = {}) {
    super({ rows, cols, win, seed: 1000 + rows * 31 + cols });
    this.type = 'classic';

    // Cells within Chebyshev distance 2, used to restrict AI candidate moves.
    this.near2 = new Array(this.cellCount);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const list = [];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            if (dr === 0 && dc === 0) continue;
            const rr = r + dr;
            const cc = c + dc;
            if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) list.push(rr * cols + cc);
          }
        }
        this.near2[r * cols + c] = list;
      }
    }
  }

  initial() {
    return {
      board: new Int8Array(this.cellCount),
      side: 1,
      moves: 0,
      winner: 0,
      winLine: [],
      lastMove: -1,
      h1: this.z.side1,
      h2: this.z.side2,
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

  apply(state, move) {
    if (!Number.isInteger(move) || move < 0 || move >= this.cellCount || state.board[move] !== 0) {
      throw new Error(`Illegal classic move: ${move}`);
    }
    const board = state.board.slice();
    board[move] = state.side;
    const winLine = winAt(board, move, state.side, this.rows, this.cols, this.win);

    const z = this.z;
    const h1 = (state.h1 ^ z.z1[move * 3 + state.side] ^ z.side1) >>> 0;
    const h2 = (state.h2 ^ z.z2[move * 3 + state.side] ^ z.side2) >>> 0;

    let winner = 0;
    if (winLine) winner = state.side;
    else if (state.moves + 1 === this.cellCount) winner = DRAW;

    return {
      board,
      side: 3 - state.side,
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
