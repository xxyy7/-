import { Game, DRAW } from '../core/game.js';
import { buildWindows, winAt, virtualWinAt } from '../core/windows.js';

/**
 * Octagonal Gomoku: a square board with its four corners cut off, giving an
 * eight-sided playable region. Lines are the usual four directions, but every
 * window must stay inside the octagon.
 */
export class OctagonGame extends Game {
  constructor({ rows, cols, size = 11, cut = 2, win = 5 } = {}) {
    const r = rows ?? size;
    const c = cols ?? size;
    super({ rows: r, cols: c, win, seed: 18000 + r * 31 + c * 7 + cut + win });
    this.type = 'octagon';
    this.cut = cut;
    this.size = Math.min(r, c);
    this.valid = new Uint8Array(this.cellCount);
    for (let row = 0; row < r; row++) {
      for (let col = 0; col < c; col++) {
        const corner =
          (row < cut || row >= r - cut) && (col < cut || col >= c - cut);
        if (!corner) this.valid[row * c + col] = 1;
      }
    }
    this.playable = 0;
    for (let i = 0; i < this.cellCount; i++) this.playable += this.valid[i];

    this.windows = buildWindows(r, c, win).filter((w) => w.every((cell) => this.valid[cell]));
    this.near2 = this.buildNear2(r, c);
  }

  buildNear2(rows, cols) {
    const near = new Array(this.cellCount);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = r * cols + c;
        if (!this.valid[cell]) continue;
        const list = [];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            if (dr === 0 && dc === 0) continue;
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
            const o = rr * cols + cc;
            if (this.valid[o]) list.push(o);
          }
        }
        near[cell] = list;
      }
    }
    return near;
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
    for (let i = 0; i < this.cellCount; i++) {
      if (this.valid[i] && state.board[i] === 0) moves.push(i);
    }
    return moves;
  }

  aiMoves(state) {
    if (state.moves === 0) {
      return [Math.floor(this.rows / 2) * this.cols + Math.floor(this.cols / 2)];
    }
    const moves = [];
    const board = state.board;
    for (let i = 0; i < this.cellCount; i++) {
      if (!this.valid[i] || board[i] !== 0) continue;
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
    if (
      !Number.isInteger(move) ||
      move < 0 ||
      move >= this.cellCount ||
      !this.valid[move] ||
      state.board[move] !== 0
    ) {
      throw new Error(`Illegal octagon move: ${move}`);
    }
    const board = state.board.slice();
    board[move] = state.side;
    const winLine = winAt(board, move, state.side, this.rows, this.cols, this.win);

    const z = this.z;
    const h1 = (state.h1 ^ z.z1[move * 3 + state.side] ^ z.side1) >>> 0;
    const h2 = (state.h2 ^ z.z2[move * 3 + state.side] ^ z.side2) >>> 0;

    let winner = 0;
    if (winLine) winner = state.side;
    else if (state.moves + 1 === this.playable) winner = DRAW;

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
