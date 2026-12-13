import { Game, DRAW } from '../core/game.js';
import { buildCylinderWindows } from '../core/windows.js';
import { makeZobrist } from '../core/zobrist.js';

const AXES = [
  [0, 1], // around a latitude circle
  [1, 0], // along a meridian
  [1, 1], // diagonal, wrapping in longitude
  [1, -1],
];

/**
 * Spherical Gomoku: the board is a latitude/longitude grid wrapped into a
 * sphere. Longitude is cyclic (you can sail around the world), latitude is
 * not. The two poles are extra cells, each joined to the whole adjacent
 * latitude ring; a meridian line may end at a pole, so five can run from the
 * pole down a meridian.
 *
 * The renderer projects the grid onto a rotatable globe, but the rules are a
 * plain cylinder graph plus two hub cells, which keeps windows, hashing and
 * the shared search exactly as cheap as the other variants.
 */
export class SphereGame extends Game {
  constructor({ rows = 7, cols = 14, win = 5 } = {}) {
    const seed = 16000 + rows * 31 + cols * 7 + win;
    super({ rows, cols, win, seed });
    this.type = 'sphere';
    const base = rows * cols;
    this.poleN = base;
    this.poleS = base + 1;
    this.cellCount = base + 2;
    this.z = makeZobrist(this.cellCount, seed);
    this.windows = buildCylinderWindows(rows, cols, win);
    this.windows.push(...this.buildPoleWindows());
    this.centerWeight = new Float32Array(this.cellCount);
    this.near2 = new Array(this.cellCount);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const list = [];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            if (dr === 0 && dc === 0) continue;
            const rr = r + dr;
            if (rr < 0 || rr >= rows) continue;
            const cc = this.wrap(c + dc);
            list.push(rr * cols + cc);
          }
        }
        if (r <= 1) list.push(this.poleN);
        if (r >= rows - 2) list.push(this.poleS);
        this.near2[r * cols + c] = list;
      }
    }
    const north = [];
    const south = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r <= 1) north.push(r * cols + c);
        if (r >= rows - 2) south.push(r * cols + c);
      }
    }
    this.near2[this.poleN] = north;
    this.near2[this.poleS] = south;

    // Latitude matters, longitude is symmetric; keep a mild equatorial pull.
    for (let r = 0; r < rows; r++) {
      const w = ((rows - 1) / 2 - Math.abs(r - (rows - 1) / 2)) * 0.3;
      for (let c = 0; c < cols; c++) this.centerWeight[r * cols + c] = w;
    }
  }

  buildPoleWindows() {
    const k = this.win;
    const out = [];
    if (k - 1 > this.rows) return out;
    for (let c = 0; c < this.cols; c++) {
      const north = [this.poleN];
      const south = [];
      for (let i = 0; i < k - 1; i++) {
        north.push(i * this.cols + c);
        south.push((this.rows - 1 - i) * this.cols + c);
      }
      out.push(north);
      south.push(this.poleS);
      out.push(south);
    }
    // A meridian is half of a great circle. The other half is the antipodal
    // meridian (longitude + 180°), so the two are one straight line through the
    // pole: stones may sit on both sides and still form a single run.
    if (this.cols % 2 === 0 && k > 1) {
      const half = this.cols / 2;
      for (let c = 0; c < this.cols; c++) {
        const c2 = this.wrap(c + half);
        if (c2 <= c) continue; // one window set per antipodal pair
        for (let a = 1; a <= k - 2; a++) {
          const b = k - 1 - a;
          if (a > this.rows || b > this.rows) continue;
          const north = [this.poleN];
          const south = [];
          for (let i = 0; i < a; i++) north.push(i * this.cols + c);
          for (let i = 0; i < b; i++) north.push(i * this.cols + c2);
          for (let i = 0; i < a; i++) south.push((this.rows - 1 - i) * this.cols + c);
          for (let i = 0; i < b; i++) south.push((this.rows - 1 - i) * this.cols + c2);
          south.push(this.poleS);
          out.push(north, south);
        }
      }
    }
    return out;
  }

  wrap(c) {
    return ((c % this.cols) + this.cols) % this.cols;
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

  countDir(board, r, c, dr, dc, player, limit) {
    let n = 0;
    let rr = r + dr;
    let cc = this.wrap(c + dc);
    while (n < limit && rr >= 0 && rr < this.rows && board[rr * this.cols + cc] === player) {
      n++;
      rr += dr;
      cc = this.wrap(cc + dc);
    }
    return n;
  }

  /**
   * Stones of `player` running from the ring next to `pole` away from it along
   * column `c`. This is the half of a great circle that starts at the pole.
   */
  meridianRun(board, pole, c, player) {
    const north = pole === this.poleN;
    const r0 = north ? 0 : this.rows - 1;
    const dr = north ? 1 : -1;
    let n = 0;
    let r = r0;
    while (r >= 0 && r < this.rows && board[r * this.cols + c] === player) {
      n++;
      r += dr;
    }
    return n;
  }

  /**
   * Longest run of `player` stones that starts on the latitude ring next to a
   * pole and continues away from it. A meridian is only half of a great
   * circle: its other half is the antipodal meridian (longitude + 180°), so
   * stones on both columns join at the pole and count as one straight line.
   * The two diagonal directions can also finish at the pole.
   */
  poleRun(board, pole, player) {
    const north = pole === this.poleN;
    const r0 = north ? 0 : this.rows - 1;
    const dr = north ? 1 : -1;
    let best = 0;

    if (this.cols % 2 === 0) {
      const half = this.cols / 2;
      for (let c = 0; c < this.cols; c++) {
        const total =
          this.meridianRun(board, pole, c, player) +
          this.meridianRun(board, pole, this.wrap(c + half), player);
        if (total > best) best = total;
      }
    }

    for (let c = 0; c < this.cols; c++) {
      if (board[r0 * this.cols + c] !== player) continue;
      for (const dc of [1, -1]) {
        let n = 0;
        let r = r0;
        let cc = c;
        while (
          r >= 0 &&
          r < this.rows &&
          board[r * this.cols + this.wrap(cc)] === player
        ) {
          n++;
          r += dr;
          cc += dc;
        }
        if (n > best) best = n;
      }
    }
    return best;
  }

  wouldWin(board, idx, player) {
    if (idx === this.poleN || idx === this.poleS) {
      return 1 + this.poleRun(board, idx, player) >= this.win;
    }
    const r = Math.floor(idx / this.cols);
    const c = idx % this.cols;
    for (const [dr, dc] of AXES) {
      const up = this.countDir(board, r, c, -dr, -dc, player, this.win - 1);
      const down = this.countDir(board, r, c, dr, dc, player, this.win - 1);
      let total = 1 + up + down;
      // A pole is a hub on the first/last latitude ring, so it extends a
      // vertical or diagonal line whose far end reaches that ring.
      if (dr !== 0) {
        if (r - up * dr === 0 && board[this.poleN] === player) total++;
        if (r + down * dr === this.rows - 1 && board[this.poleS] === player) total++;
      }
      if (total >= this.win) return true;
    }
    // Symmetric great circle: the antipodal column continues the same meridian
    // on the far side of the pole, so the new stone may be on either half.
    if (this.cols % 2 === 0) {
      const c2 = this.wrap(c + this.cols / 2);
      for (const pole of [this.poleN, this.poleS]) {
        if (board[pole] !== player) continue;
        const north = pole === this.poleN;
        const ringRow = north ? 0 : this.rows - 1;
        const step = north ? 1 : -1;
        const run = this.meridianRun(board, pole, c, player);
        // The new stone must be the next cell of the run, away from the pole.
        if (r !== ringRow + step * run) continue;
        const other = this.meridianRun(board, pole, c2, player);
        // It may also fill a gap, joining stones further along the meridian.
        const beyond = this.countDir(board, r, c, step, 0, player, this.win - 1);
        if (2 + run + beyond + other >= this.win) return true;
      }
    }
    return false;
  }

  poleLine(board, pole, player) {
    const north = pole === this.poleN;
    const r0 = north ? 0 : this.rows - 1;
    const dr = north ? 1 : -1;

    // Symmetric great circle: put the pole in the middle of the drawn path so
    // it visibly connects both halves.
    if (this.cols % 2 === 0) {
      const half = this.cols / 2;
      let best = null;
      for (let c = 0; c < this.cols; c++) {
        const c2 = this.wrap(c + half);
        if (c2 <= c) continue;
        const a = this.meridianRun(board, pole, c, player);
        const b = this.meridianRun(board, pole, c2, player);
        if (!best || a + b > best.a + best.b) best = { c, c2, a, b };
      }
      if (best && 1 + best.a + best.b >= this.win) {
        const line = [];
        for (let i = best.b - 1; i >= 0; i--) {
          line.push((r0 + dr * i) * this.cols + best.c2);
        }
        line.push(pole);
        for (let i = 0; i < best.a; i++) {
          line.push((r0 + dr * i) * this.cols + best.c);
        }
        return line;
      }
    }

    for (let c = 0; c < this.cols; c++) {
      for (const dc of [0, 1, -1]) {
        const line = [pole];
        let r = r0;
        let cc = c;
        while (
          r >= 0 &&
          r < this.rows &&
          board[r * this.cols + this.wrap(cc)] === player
        ) {
          line.push(r * this.cols + this.wrap(cc));
          r += dr;
          cc += dc;
        }
        if (line.length >= this.win) return line;
      }
    }
    return null;
  }

  lineAt(board, idx, player) {
    if (idx === this.poleN || idx === this.poleS) {
      return this.poleLine(board, idx, player);
    }
    const r0 = Math.floor(idx / this.cols);
    const c0 = idx % this.cols;
    for (const [dr, dc] of AXES) {
      const line = [idx];
      let before = -1;
      let after = -1;
      for (const sign of [-1, 1]) {
        let r = r0 + dr * sign;
        let c = this.wrap(c0 + dc * sign);
        let steps = 0;
        while (
          steps < this.rows + this.cols &&
          r >= 0 &&
          r < this.rows &&
          board[r * this.cols + c] === player
        ) {
          const cell = r * this.cols + c;
          if (cell === idx) break;
          if (sign === -1) line.unshift(cell);
          else line.push(cell);
          r += dr * sign;
          c = this.wrap(c + dc * sign);
          steps++;
        }
        // Row of the last stone before this loop went out of range.
        const endRow = r - dr * sign;
        if (dr !== 0) {
          if (sign === -1) before = endRow;
          else after = endRow;
        }
      }
      if (dr !== 0) {
        if (before === 0 && board[this.poleN] === player) line.unshift(this.poleN);
        if (before === this.rows - 1 && board[this.poleS] === player) line.unshift(this.poleS);
        if (after === 0 && board[this.poleN] === player) line.push(this.poleN);
        if (after === this.rows - 1 && board[this.poleS] === player) line.push(this.poleS);
      }
      if (line.length >= this.win) return line;
    }
    // Symmetric great circle through a pole, with idx on one of the two halves.
    if (this.cols % 2 === 0) {
      const c2 = this.wrap(c0 + this.cols / 2);
      for (const pole of [this.poleN, this.poleS]) {
        if (board[pole] !== player) continue;
        const north = pole === this.poleN;
        const ringRow = north ? 0 : this.rows - 1;
        const step = north ? 1 : -1;
        const a = this.meridianRun(board, pole, c0, player);
        const depth = (r0 - ringRow) * step;
        if (depth < 0 || depth >= a) continue; // idx is not part of this run
        const b = this.meridianRun(board, pole, c2, player);
        const line = [];
        for (let i = b - 1; i >= 0; i--) {
          line.push((ringRow + step * i) * this.cols + c2);
        }
        line.push(pole);
        for (let i = 0; i < a; i++) {
          line.push((ringRow + step * i) * this.cols + c0);
        }
        if (line.length >= this.win) return line;
      }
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
      throw new Error(`Illegal sphere move: ${move}`);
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
    if (move === this.poleN) return '北极';
    if (move === this.poleS) return '南极';
    const r = Math.floor(move / this.cols);
    const c = move % this.cols;
    return `${String.fromCharCode(65 + c)}${r + 1}`;
  }
}
