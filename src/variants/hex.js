import { Game, DRAW } from '../core/game.js';

const DIRECTIONS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];
const AXES = [
  [1, 0],
  [0, 1],
  [1, -1],
];

/**
 * Hexagonal Gomoku on a hexagonal board.
 *
 * Cells are axial coordinates (q, r) with |q|, |r|, |q+r| <= radius, so the
 * board is a regular hexagon of 3N(N+1)+1 points. A line may run in any of
 * the six neighbour directions; the three stored axes are enough because a
 * line is the same set whichever end you start from.
 */
export class HexGame extends Game {
  constructor({ radius = 4, win = 5 } = {}) {
    const count = 3 * radius * (radius + 1) + 1;
    super({ rows: 1, cols: count, win, seed: 17000 + radius * 31 + win });
    this.type = 'hex';
    this.radiusN = radius;
    this.coordOf = new Array(count);

    let i = 0;
    for (let r = -radius; r <= radius; r++) {
      const lo = Math.max(-radius, -radius - r);
      const hi = Math.min(radius, radius - r);
      for (let q = lo; q <= hi; q++) {
        this.coordOf[i++] = { q, r };
      }
    }

    this.indexAt = new Map();
    for (let k = 0; k < this.coordOf.length; k++) {
      const { q, r } = this.coordOf[k];
      this.indexAt.set(`${q},${r}`, k);
    }

    this.windows = this.buildHexWindows();
    this.near2 = this.buildNear2();
    for (let k = 0; k < count; k++) {
      const { q, r } = this.coordOf[k];
      const dist = (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
      this.centerWeight[k] = Math.max(0, radius - dist) * 0.25;
    }
  }

  indexOf(q, r) {
    const idx = this.indexAt.get(`${q},${r}`);
    return idx === undefined ? -1 : idx;
  }

  buildHexWindows() {
    const windows = [];
    const k = this.win;
    for (let i = 0; i < this.coordOf.length; i++) {
      const { q, r } = this.coordOf[i];
      for (const [dq, dr] of AXES) {
        const w = [];
        for (let s = 0; s < k; s++) {
          const idx = this.indexOf(q + dq * s, r + dr * s);
          if (idx < 0) break;
          w.push(idx);
        }
        if (w.length === k) windows.push(w);
      }
    }
    return windows;
  }

  buildNear2() {
    const near = new Array(this.cellCount);
    for (let i = 0; i < this.coordOf.length; i++) {
      const { q, r } = this.coordOf[i];
      const list = [];
      for (let j = 0; j < this.coordOf.length; j++) {
        if (i === j) continue;
        const o = this.coordOf[j];
        const dist = (Math.abs(q - o.q) + Math.abs(r - o.r) + Math.abs(q + r - o.q - o.r)) / 2;
        if (dist <= 2) list.push(j);
      }
      near[i] = list;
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
      if (state.board[i] === 0) moves.push(i);
    }
    return moves;
  }

  aiMoves(state) {
    if (state.moves === 0) return [this.indexOf(0, 0)];
    const moves = [];
    const board = state.board;
    for (let i = 0; i < this.cellCount; i++) {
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

  countDir(board, q, r, dq, dr, player, limit) {
    let n = 0;
    let qq = q + dq;
    let rr = r + dr;
    while (n < limit) {
      const idx = this.indexOf(qq, rr);
      if (idx < 0 || board[idx] !== player) break;
      n++;
      qq += dq;
      rr += dr;
    }
    return n;
  }

  wouldWin(board, idx, player) {
    const { q, r } = this.coordOf[idx];
    for (const [dq, dr] of AXES) {
      const total =
        1 +
        this.countDir(board, q, r, dq, dr, player, this.win - 1) +
        this.countDir(board, q, r, -dq, -dr, player, this.win - 1);
      if (total >= this.win) return true;
    }
    return false;
  }

  lineAt(board, idx, player) {
    const { q0, r0 } = { q0: this.coordOf[idx].q, r0: this.coordOf[idx].r };
    for (const [dq, dr] of AXES) {
      const line = [idx];
      for (const sign of [-1, 1]) {
        let q = q0 + dq * sign;
        let r = r0 + dr * sign;
        while (true) {
          const next = this.indexOf(q, r);
          if (next < 0 || board[next] !== player) break;
          if (sign === -1) line.unshift(next);
          else line.push(next);
          q += dq * sign;
          r += dr * sign;
        }
      }
      if (line.length >= this.win) return line;
    }
    return null;
  }

  orderScore(state, move) {
    const board = state.board;
    let score = this.centerWeight[move] * 12;
    const near = this.near2[move];
    for (let j = 0; j < near.length; j++) {
      if (board[near[j]] !== 0) score += 3;
    }
    if (this.wouldWin(board, move, state.side)) score += 1e7;
    if (this.wouldWin(board, move, 3 - state.side)) score += 5e6;
    return score;
  }

  apply(state, move) {
    if (!Number.isInteger(move) || move < 0 || move >= this.cellCount || state.board[move] !== 0) {
      throw new Error(`Illegal hex move: ${move}`);
    }
    const board = state.board.slice();
    board[move] = state.side;
    const winLine = this.lineAt(board, move, state.side);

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
    const { q, r } = this.coordOf[move];
    return `${q >= 0 ? '+' : ''}${q}${r >= 0 ? '+' : ''}${r}`;
  }
}
