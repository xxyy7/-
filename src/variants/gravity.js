import { Game, DRAW } from '../core/game.js';
import { winAt, virtualWinAt } from '../core/windows.js';

/**
 * Gravity Gomoku: the board is 7x7, a move chooses a column and the stone
 * falls to the lowest empty cell in that column. Five in a row wins.
 * This is the "Connect Four" family with a five-in-a-row target.
 */
export class GravityGame extends Game {
  constructor({ rows = 7, cols = 7, win = 5 } = {}) {
    super({ rows, cols, win, seed: 5000 + rows * 31 + cols });
    this.type = 'gravity';
  }

  initial() {
    return {
      board: new Int8Array(this.cellCount),
      heights: new Int8Array(this.cols),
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
    for (let c = 0; c < this.cols; c++) {
      if (state.heights[c] < this.rows) moves.push(c);
    }
    return moves;
  }

  dropCell(state, col) {
    const row = this.rows - 1 - state.heights[col];
    return row * this.cols + col;
  }

  orderScore(state, col) {
    const cell = this.dropCell(state, col);
    let score = this.centerWeight[cell] * 10;
    score += 4 - Math.abs(col - (this.cols - 1) / 2);
    if (virtualWinAt(state.board, cell, state.side, this.rows, this.cols, this.win)) score += 1e7;
    if (virtualWinAt(state.board, cell, 3 - state.side, this.rows, this.cols, this.win)) score += 5e6;
    return score;
  }

  apply(state, col) {
    if (!Number.isInteger(col) || col < 0 || col >= this.cols || state.heights[col] >= this.rows) {
      throw new Error(`Illegal gravity move: ${col}`);
    }
    const row = this.rows - 1 - state.heights[col];
    const cell = row * this.cols + col;

    const board = state.board.slice();
    board[cell] = state.side;

    const heights = state.heights.slice();
    heights[col] += 1;

    const winLine = winAt(board, cell, state.side, this.rows, this.cols, this.win);

    const z = this.z;
    const h1 = (state.h1 ^ z.z1[cell * 3 + state.side] ^ z.side1) >>> 0;
    const h2 = (state.h2 ^ z.z2[cell * 3 + state.side] ^ z.side2) >>> 0;

    let winner = 0;
    if (winLine) winner = state.side;
    else if (state.moves + 1 === this.cellCount) winner = DRAW;

    return {
      board,
      heights,
      side: 3 - state.side,
      moves: state.moves + 1,
      winner,
      winLine: winLine || [],
      lastMove: cell,
      lastColumn: col,
      h1,
      h2,
    };
  }

  moveLabel(col) {
    return String.fromCharCode(65 + col);
  }
}
