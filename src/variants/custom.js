import { Game, DRAW } from '../core/game.js';
import { buildWindows, winAt, virtualWinAt } from '../core/windows.js';

/**
 * 自定义棋盘五子棋
 *
 * The player paints the playable points on a rows x cols lattice, then plays
 * ordinary free-style Gomoku on exactly those points. A line only counts when
 * all five points were painted, so gaps and cut-out shapes behave as holes.
 */
export class CustomGame extends Game {
  constructor({ rows = 15, cols = 15, cells = [], win = 5 } = {}) {
    super({ rows, cols, win, seed: 51000 + rows * 53 + cols * 7 + win });
    this.type = 'custom';
    this.active = new Uint8Array(this.cellCount);
    this.activeCount = 0;
    for (const cell of cells) {
      if (cell >= 0 && cell < this.cellCount && !this.active[cell]) {
        this.active[cell] = 1;
        this.activeCount++;
      }
    }
    this.valid = this.active;
    this.windows = buildWindows(rows, cols, win).filter((w) =>
      w.every((cell) => this.active[cell])
    );

    this.near2 = new Array(this.cellCount);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = r * cols + c;
        const list = [];
        if (this.active[cell]) {
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              if (dr === 0 && dc === 0) continue;
              const rr = r + dr;
              const cc = c + dc;
              if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
              const other = rr * cols + cc;
              if (this.active[other]) list.push(other);
            }
          }
        }
        this.near2[cell] = list;
      }
    }
  }

  get isPlayable() {
    return this.activeCount >= this.win && this.windows.length > 0;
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

  centerCell() {
    let best = -1;
    let bestD = Infinity;
    for (let cell = 0; cell < this.cellCount; cell++) {
      if (!this.active[cell]) continue;
      const r = Math.floor(cell / this.cols);
      const c = cell % this.cols;
      const d = Math.abs(r - this.centerR) + Math.abs(c - this.centerC);
      if (d < bestD) {
        bestD = d;
        best = cell;
      }
    }
    return best;
  }

  legalMoves(state) {
    const moves = [];
    const board = state.board;
    for (let cell = 0; cell < board.length; cell++) {
      if (this.active[cell] && board[cell] === 0) moves.push(cell);
    }
    return moves;
  }

  aiMoves(state) {
    if (state.moves === 0) {
      const c = this.centerCell();
      return c < 0 ? [] : [c];
    }
    const board = state.board;
    const moves = [];
    for (let cell = 0; cell < board.length; cell++) {
      if (!this.active[cell] || board[cell] !== 0) continue;
      const near = this.near2[cell];
      for (let j = 0; j < near.length; j++) {
        if (board[near[j]] !== 0) {
          moves.push(cell);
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
      !this.active[move] ||
      state.board[move] !== 0
    ) {
      throw new Error(`Illegal custom move: ${move}`);
    }
    const board = state.board.slice();
    board[move] = state.side;
    const winLine = winAt(board, move, state.side, this.rows, this.cols, this.win);

    const z = this.z;
    const h1 = (state.h1 ^ z.z1[move * 3 + state.side] ^ z.side1) >>> 0;
    const h2 = (state.h2 ^ z.z2[move * 3 + state.side] ^ z.side2) >>> 0;

    let winner = 0;
    if (winLine) winner = state.side;
    else if (state.moves + 1 === this.activeCount) winner = DRAW;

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
