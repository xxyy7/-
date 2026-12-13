import { Game, DRAW } from '../core/game.js';

/**
 * Octagonal Gomoku: a square board with its four corners cut off, giving an
 * eight-sided playable region. Lines are the usual four directions, but the
 * four diagonal cut edges act as mirrors: a line that runs into a cut corner
 * reflects (like a billiard ball) and continues into the board, so a window
 * may bend around a corner. The flat outer edges still end a line.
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

    this.windows = this.buildReflectedWindows();
    this.winAtCell = Array.from({ length: this.cellCount }, () => []);
    for (const w of this.windows) {
      for (const cell of w) this.winAtCell[cell].push(w);
    }
    this.near2 = this.buildNear2(r, c);
  }

  /**
   * Reflect a step that would enter a cut corner. The four chamfers are 45°
   * mirrors, so a horizontal/vertical step becomes vertical/horizontal. Cells
   * in the removed corner squares are never entered, which keeps every window
   * on playable points.
   */
  reflectStep(r, c, dr, dc) {
    const top = r < this.cut;
    const bottom = r >= this.rows - this.cut;
    const left = c < this.cut;
    const right = c >= this.cols - this.cut;
    if (!((top || bottom) && (left || right))) return null;
    // Top-left / bottom-right chamfer has normal (1, 1); the other two (1, -1).
    const diagA = (top && left) || (bottom && right);
    return diagA ? [-dc, -dr] : [dc, dr];
  }

  /** Ray-trace windows with mirror reflections at the four chamfers. */
  buildReflectedWindows() {
    const { rows, cols, win: k, valid } = this;
    const windows = [];
    const seen = new Set();
    // All eight directions: a bent path read backwards starts in a different
    // direction, and a chamfer is not always hit from both ends, so tracing
    // only four would miss every bend at the top-left corner. Straight lines
    // found twice are removed by `seen`.
    const dirs = [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
      [0, -1],
      [-1, 0],
      [-1, -1],
      [-1, 1],
    ];

    for (let start = 0; start < this.cellCount; start++) {
      if (!valid[start]) continue;
      const r0 = Math.floor(start / cols);
      const c0 = start % cols;
      for (const [dr0, dc0] of dirs) {
        const path = [start];
        let r = r0;
        let c = c0;
        let dr = dr0;
        let dc = dc0;
        let reflections = 0;
        while (path.length < k && reflections < 12) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
          if (!valid[nr * cols + nc]) {
            const refl = this.reflectStep(nr, nc, dr, dc);
            if (!refl) break;
            dr = refl[0];
            dc = refl[1];
            reflections++;
            continue;
          }
          r = nr;
          c = nc;
          path.push(r * cols + c);
        }
        if (path.length !== k) continue;
        if (new Set(path).size !== k) continue;
        const forward = path.join(',');
        const backward = [...path].reverse().join(',');
        const key = forward < backward ? forward : backward;
        if (seen.has(key)) continue;
        seen.add(key);
        windows.push(path);
      }
    }
    return windows;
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

  /** Would `player` on the empty cell `cell` complete a (possibly bent) line? */
  wouldWin(board, cell, player) {
    const list = this.winAtCell[cell];
    if (!list) return false;
    for (const w of list) {
      let ok = true;
      for (let i = 0; i < w.length; i++) {
        if (w[i] !== cell && board[w[i]] !== player) {
          ok = false;
          break;
        }
      }
      if (ok) return true;
    }
    return false;
  }

  lineAt(board, cell, player) {
    const list = this.winAtCell[cell];
    if (!list) return null;
    for (const w of list) {
      let ok = true;
      for (let i = 0; i < w.length; i++) {
        if (board[w[i]] !== player) {
          ok = false;
          break;
        }
      }
      if (ok) return w.slice();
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
    const winLine = this.lineAt(board, move, state.side);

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
