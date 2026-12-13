import { Game, DRAW } from '../core/game.js';
import { mulberry32, hashKey } from '../core/zobrist.js';

/**
 * 五行连珠 · 整合版
 *
 * Black and white each bring 35 stones: seven of each element
 * (wood 木, fire 火, earth 土, metal 金, water 水). Every placement declares an
 * element. The first three main placements are free; afterwards a new stone
 * must touch an orthogonally adjacent stone of a *different* element, because
 * any two distinct elements already stand in a generating (相生) or
 * overcoming (相克) relation.
 *
 * Resolution order after a main placement:
 *   1. a generating five (五行相生五连) wins immediately;
 *   2. an ordinary five starts a break turn for the opponent;
 *   3. the placed element removes adjacent unprotected enemies that it
 *      overcomes (no chaining);
 *   4. three in a row of the same element grants one extra placement.
 *
 * A stone is protected when an orthogonally adjacent friendly stone is its
 * generator (e.g. metal is protected by earth). Break turns may ignore the
 * consecutive-element ban in standard mode; competitive mode keeps it. A
 * breaker who makes a generating five wins on the spot. If every stone of the
 * five is protected, or no break response exists, the five stands and wins.
 */

export const ELEMENTS = ['木', '火', '土', '金', '水'];
/** 相生: wood → fire → earth → metal → water → wood. */
export const GEN = [1, 2, 3, 4, 0];
/** 相克: wood overcomes earth, fire metal, earth water, metal wood, water fire. */
export const KE = [2, 3, 4, 0, 1];
/** The element that generates each element (inverse of GEN). */
export const PROTECT = [4, 0, 1, 2, 3];

const ORTHO = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];
const LINES = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

const KINDS = { place: 0, free: 1, extra: 2, break: 3 };

function makeWuxingZobrist(cellCount, seed) {
  const rng = mulberry32(seed);
  const n = cellCount * 10; // cell × side × element
  const z1 = new Uint32Array(n);
  const z2 = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    z1[i] = rng();
    z2[i] = rng();
  }
  return { z1, z2, side1: rng(), side2: rng() };
}

export class WuxingGame extends Game {
  constructor({ rows = 15, cols = 15, variant = 'standard', perAttr = 7 } = {}) {
    super({ rows, cols, win: 5, seed: 51500 + rows * 43 + cols });
    this.type = 'wuxing';
    this.variant = variant;
    this.perAttr = perAttr;
    this.cellCount5 = this.cellCount * 5;
    this.freeBase = this.cellCount5;
    this.extraBase = this.freeBase * 2;
    this.breakBase = this.freeBase * 3;
    this.z = makeWuxingZobrist(this.cellCount, 51500 + rows * 43 + cols);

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
      attr: new Int8Array(this.cellCount).fill(-1),
      side: 1,
      phase: 0, // 0 place, 1 extra, 2 break
      turn: 0,
      moves: 0,
      winner: 0,
      winLine: [],
      fiveLine: [],
      fiveOwner: 0,
      lastMove: -1,
      lastAttrPlayed: -1,
      lastAttr: [-1, -1, -1],
      fallback: [0, 2, 2],
      used: new Int8Array(10),
      captured: [],
      h1: this.z.side1,
      h2: this.z.side2,
    };
  }

  encode(cell, attr, kind = 'place') {
    return KINDS[kind] * this.freeBase + cell * 5 + attr;
  }

  /** Encode a click for the current phase (extra / break / free drop). */
  encodeFor(state, cell, attr) {
    if (state.phase === 1) return this.encode(cell, attr, 'extra');
    if (state.phase === 2) return this.encode(cell, attr, 'break');
    if (this.normalPlaceMoves(state).length === 0 && state.fallback[state.side] > 0) {
      return this.encode(cell, attr, 'free');
    }
    return this.encode(cell, attr, 'place');
  }

  decode(move) {
    if (!Number.isInteger(move) || move < 0) return null;
    if (move >= this.breakBase) {
      return this.splitMove(move - this.breakBase, 'break');
    }
    if (move >= this.extraBase) return this.splitMove(move - this.extraBase, 'extra');
    if (move >= this.freeBase) return this.splitMove(move - this.freeBase, 'free');
    return this.splitMove(move, 'place');
  }

  splitMove(rest, kind) {
    if (rest < 0 || rest >= this.cellCount5) return null;
    return { cell: Math.floor(rest / 5), attr: rest % 5, kind };
  }

  stockOf(state, side, attr) {
    if (this.variant === 'casual') return Infinity;
    return this.perAttr - state.used[(side - 1) * 5 + attr];
  }

  hasStock(state, side, attr) {
    return this.variant === 'casual' || this.stockOf(state, side, attr) > 0;
  }

  /** Bitmask of elements on the orthogonally adjacent stones. */
  adjMask(board, attr, cell) {
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    let mask = 0;
    for (const [dr, dc] of ORTHO) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) continue;
      const n = r * this.cols + c;
      if (board[n] !== 0) mask |= 1 << attr[n];
    }
    return mask;
  }

  normalPlaceMoves(state) {
    const out = [];
    const side = state.side;
    const board = state.board;
    const attr = state.attr;
    const requireAdj = state.turn >= 3;
    const banned = state.lastAttr[side];
    for (let cell = 0; cell < this.cellCount; cell++) {
      if (board[cell] !== 0) continue;
      const mask = this.adjMask(board, attr, cell);
      if (requireAdj && mask === 0) continue;
      for (let a = 0; a < 5; a++) {
        if (this.variant !== 'casual' && a === banned) continue;
        if (!this.hasStock(state, side, a)) continue;
        if (requireAdj && (mask & ~(1 << a)) === 0) continue;
        out.push(this.encode(cell, a, 'place'));
      }
    }
    return out;
  }

  freePlaceMoves(state) {
    const out = [];
    const side = state.side;
    const board = state.board;
    for (let cell = 0; cell < this.cellCount; cell++) {
      if (board[cell] !== 0) continue;
      for (let a = 0; a < 5; a++) {
        if (!this.hasStock(state, side, a)) continue;
        out.push(this.encode(cell, a, 'free'));
      }
    }
    return out;
  }

  extraMoves(state) {
    const out = [];
    const side = state.side;
    const board = state.board;
    for (let cell = 0; cell < this.cellCount; cell++) {
      if (board[cell] !== 0) continue;
      for (let a = 0; a < 5; a++) {
        if (a === state.lastAttrPlayed) continue;
        if (!this.hasStock(state, side, a)) continue;
        out.push(this.encode(cell, a, 'extra'));
      }
    }
    return out;
  }

  breakMoves(state) {
    const out = [];
    const side = state.side;
    const board = state.board;
    const attr = state.attr;
    const five = state.fiveLine;
    for (let cell = 0; cell < this.cellCount; cell++) {
      if (board[cell] !== 0) continue;
      const mask = this.adjMask(board, attr, cell);
      if (mask === 0) continue;
      for (let a = 0; a < 5; a++) {
        if (this.variant === 'competitive' && state.lastAttr[side] === a) continue;
        if (!this.hasStock(state, side, a)) continue;
        if ((mask & ~(1 << a)) === 0) continue;
        if (this.breakCapturesFive(state, cell, a, five)) {
          out.push(this.encode(cell, a, 'break'));
          continue;
        }
        if (this.wouldWuxingFive(state, cell, side, a)) {
          out.push(this.encode(cell, a, 'break'));
        }
      }
    }
    return out;
  }

  breakCapturesFive(state, cell, attr, five) {
    const target = KE[attr];
    const enemy = 3 - state.side;
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    for (const [dr, dc] of ORTHO) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) continue;
      const n = r * this.cols + c;
      if (state.board[n] !== enemy) continue;
      if (state.attr[n] !== target) continue;
      if (!five.includes(n)) continue;
      if (this.isProtected(state.board, state.attr, n)) continue;
      return true;
    }
    return false;
  }

  legalMoves(state) {
    if (state.winner) return [];
    if (state.phase === 1) return this.extraMoves(state);
    if (state.phase === 2) return this.breakMoves(state);
    const normal = this.normalPlaceMoves(state);
    if (normal.length > 0) return normal;
    if (state.fallback[state.side] > 0) return this.freePlaceMoves(state);
    return [];
  }

  isLegalMove(state, move) {
    if (state.winner) return false;
    const dec = this.decode(move);
    if (!dec) return false;
    const { cell, attr, kind } = dec;
    if (cell < 0 || cell >= this.cellCount || state.board[cell] !== 0) return false;
    if (!this.hasStock(state, state.side, attr)) return false;

    if (state.phase === 1) {
      return kind === 'extra' && attr !== state.lastAttrPlayed;
    }
    if (state.phase === 2) {
      if (kind !== 'break') return false;
      if (this.variant === 'competitive' && state.lastAttr[state.side] === attr) return false;
      const mask = this.adjMask(state.board, state.attr, cell);
      if (mask === 0 || (mask & ~(1 << attr)) === 0) return false;
      return (
        this.breakCapturesFive(state, cell, attr, state.fiveLine) ||
        this.wouldWuxingFive(state, cell, state.side, attr)
      );
    }

    if (kind === 'free') {
      return state.fallback[state.side] > 0 && this.normalPlaceMoves(state).length === 0;
    }
    if (kind !== 'place') return false;
    if (this.variant !== 'casual' && state.lastAttr[state.side] === attr) return false;
    if (state.turn >= 3) {
      const mask = this.adjMask(state.board, state.attr, cell);
      if (mask === 0 || (mask & ~(1 << attr)) === 0) return false;
    }
    return true;
  }

  isProtected(board, attr, cell) {
    const side = board[cell];
    const v = attr[cell];
    if (v < 0) return false;
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    for (const [dr, dc] of ORTHO) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) continue;
      const n = r * this.cols + c;
      if (board[n] === side && attr[n] === PROTECT[v]) return true;
    }
    return false;
  }

  capturesAt(board, attr, cell, side, element) {
    const target = KE[element];
    const enemy = 3 - side;
    const out = [];
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    for (const [dr, dc] of ORTHO) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) continue;
      const n = r * this.cols + c;
      if (board[n] !== enemy || attr[n] !== target) continue;
      if (this.isProtected(board, attr, n)) continue; // simultaneous, no chaining
      out.push(n);
    }
    return out;
  }

  lineRun(board, cell, side) {
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    const runs = [];
    for (const [dr, dc] of LINES) {
      const neg = [];
      let r = r0 - dr;
      let c = c0 - dc;
      while (r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
        const n = r * this.cols + c;
        if (board[n] !== side) break;
        neg.push(n);
        r -= dr;
        c -= dc;
      }
      neg.reverse();
      const pos = [];
      r = r0 + dr;
      c = c0 + dc;
      while (r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
        const n = r * this.cols + c;
        if (board[n] !== side) break;
        pos.push(n);
        r += dr;
        c += dc;
      }
      runs.push(neg.concat([cell], pos));
    }
    return runs;
  }

  isWuxingWindow(attr, w) {
    const forward = (w) => {
      for (let i = 1; i < w.length; i++) {
        if (GEN[attr[w[i - 1]]] !== attr[w[i]]) return false;
      }
      return true;
    };
    return forward(w) || forward(w.slice().reverse());
  }

  findLines(board, attr, cell, side) {
    const out = { wuxing: null, any: null, all: [] };
    for (const run of this.lineRun(board, cell, side)) {
      if (run.length < 5) continue;
      for (let i = 0; i + 5 <= run.length; i++) {
        const w = run.slice(i, i + 5);
        out.all.push(w);
        if (!out.any) out.any = w;
        if (!out.wuxing && this.isWuxingWindow(attr, w)) out.wuxing = w;
      }
    }
    return out;
  }

  findAnyFive(board, side) {
    for (const w of this.windows) {
      let ok = true;
      for (let i = 0; i < w.length; i++) {
        if (board[w[i]] !== side) {
          ok = false;
          break;
        }
      }
      if (ok) return w;
    }
    return null;
  }

  wouldCreateFive(state, cell, side) {
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    for (const [dr, dc] of LINES) {
      let count = 1;
      for (const sign of [-1, 1]) {
        let r = r0 + dr * sign;
        let c = c0 + dc * sign;
        while (r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
          const n = r * this.cols + c;
          if (state.board[n] !== side) break;
          count++;
          r += dr * sign;
          c += dc * sign;
        }
      }
      if (count >= 5) return true;
    }
    return false;
  }

  wouldWuxingFive(state, cell, side, element) {
    const board = state.board;
    const attr = state.attr;
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    const at = (n) => (n === cell ? element : attr[n]);
    for (const [dr, dc] of LINES) {
      const neg = [];
      const pos = [];
      for (const sign of [-1, 1]) {
        const list = [];
        let r = r0 + dr * sign;
        let c = c0 + dc * sign;
        while (r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
          const n = r * this.cols + c;
          if (board[n] !== side) break;
          list.push(n);
          r += dr * sign;
          c += dc * sign;
        }
        if (sign === -1) neg.push(...list.reverse());
        else pos.push(...list);
      }
      const run = neg.concat([cell], pos);
      if (run.length < 5) continue;
      for (let i = 0; i + 5 <= run.length; i++) {
        const w = run.slice(i, i + 5);
        const forward = (seq) => {
          for (let k = 1; k < seq.length; k++) {
            if (GEN[at(seq[k - 1])] !== at(seq[k])) return false;
          }
          return true;
        };
        if (forward(w) || forward(w.slice().reverse())) return true;
      }
    }
    return false;
  }

  threeStarAt(board, attr, cell) {
    const side = board[cell];
    const element = attr[cell];
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    for (const [dr, dc] of LINES) {
      let count = 1;
      for (const sign of [-1, 1]) {
        let r = r0 + dr * sign;
        let c = c0 + dc * sign;
        while (r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
          const n = r * this.cols + c;
          if (board[n] !== side || attr[n] !== element) break;
          count++;
          r += dr * sign;
          c += dc * sign;
        }
      }
      if (count >= 3) return true;
    }
    return false;
  }

  virtualThreeStar(state, cell, side, element) {
    const board = state.board;
    const attr = state.attr;
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    for (const [dr, dc] of LINES) {
      let count = 1;
      for (const sign of [-1, 1]) {
        let r = r0 + dr * sign;
        let c = c0 + dc * sign;
        while (r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
          const n = r * this.cols + c;
          if (board[n] !== side) break;
          if (attr[n] !== element) break;
          count++;
          r += dr * sign;
          c += dc * sign;
        }
      }
      if (count >= 3) return true;
    }
    return false;
  }

  hasAnyMove(state) {
    if (state.winner) return false;
    if (state.phase === 1) return this.extraMoves(state).length > 0;
    if (state.phase === 2) return this.breakMoves(state).length > 0;
    if (this.normalPlaceMoves(state).length > 0) return true;
    return state.fallback[state.side] > 0 && this.freePlaceMoves(state).length > 0;
  }

  apply(state, move) {
    if (!this.isLegalMove(state, move)) throw new Error(`Illegal wuxing move: ${move}`);
    const dec = this.decode(move);
    if (state.phase === 1) return this.applyExtra(state, dec);
    if (state.phase === 2) return this.applyBreak(state, dec);
    return this.applyPlace(state, dec);
  }

  placeStone(state, dec, board, attr, used, lastAttr, fallback) {
    const side = state.side;
    const idx = (dec.cell * 2 + (side - 1)) * 5 + dec.attr;
    board[dec.cell] = side;
    attr[dec.cell] = dec.attr;
    used[(side - 1) * 5 + dec.attr]++;
    lastAttr[side] = dec.attr;
    if (dec.kind === 'free') fallback[side]--;
    return [state.h1 ^ this.z.z1[idx], state.h2 ^ this.z.z2[idx]];
  }

  removeStones(board, attr, captured, h1, h2) {
    for (const c of captured) {
      const side = board[c];
      const element = attr[c];
      if (side === 0) continue;
      const idx = (c * 2 + (side - 1)) * 5 + element;
      h1 ^= this.z.z1[idx];
      h2 ^= this.z.z2[idx];
      board[c] = 0;
      attr[c] = -1;
    }
    return [h1, h2];
  }

  nextBase(state, board, attr, used, lastAttr, fallback, h1, h2) {
    return {
      board,
      attr,
      side: state.side,
      phase: 0,
      turn: state.turn + 1,
      moves: state.moves + 1,
      winner: 0,
      winLine: [],
      fiveLine: [],
      fiveOwner: 0,
      lastMove: -1,
      lastAttrPlayed: -1,
      lastAttr,
      fallback,
      used,
      captured: [],
      h1: h1 >>> 0,
      h2: h2 >>> 0,
    };
  }

  finish(next, mover) {
    if (!next.winner) {
      let empty = false;
      for (let i = 0; i < next.board.length; i++) {
        if (next.board[i] === 0) {
          empty = true;
          break;
        }
      }
      if (!empty) next.winner = DRAW;
      else if (!this.hasAnyMove(next)) next.winner = 3 - next.side;
    }
    void mover;
    return next;
  }

  applyPlace(state, dec) {
    const side = state.side;
    const board = state.board.slice();
    const attr = state.attr.slice();
    const used = state.used.slice();
    const lastAttr = state.lastAttr.slice();
    const fallback = state.fallback.slice();
    let [h1, h2] = this.placeStone(state, dec, board, attr, used, lastAttr, fallback);

    const found = this.findLines(board, attr, dec.cell, side);
    let winner = 0;
    let winLine = [];
    let phase = 0;
    let fiveLine = [];
    let fiveOwner = 0;
    let nextSide = 3 - side;
    let captured = [];

    if (found.wuxing) {
      winner = side;
      winLine = found.wuxing;
    } else if (found.any) {
      fiveOwner = side;
      fiveLine = found.any;
      phase = 2;
      const probe = {
        ...state,
        board,
        attr,
        side: 3 - side,
        phase: 2,
        fiveLine,
        fiveOwner,
        lastAttr,
        fallback,
        used,
        turn: state.turn + 1,
        moves: state.moves + 1,
        h1,
        h2,
      };
      if (this.breakMoves(probe).length === 0) {
        winner = side;
        winLine = fiveLine;
        fiveLine = [];
        fiveOwner = 0;
        phase = 0;
      }
    } else {
      captured = this.capturesAt(board, attr, dec.cell, side, dec.attr);
      [h1, h2] = this.removeStones(board, attr, captured, h1, h2);
      if (this.threeStarAt(board, attr, dec.cell)) {
        if (this.variant === 'blitz') {
          winner = side;
        } else {
          const probe = {
            ...state,
            board,
            attr,
            side,
            phase: 1,
            lastAttrPlayed: dec.attr,
            lastAttr,
            fallback,
            used,
            turn: state.turn + 1,
            moves: state.moves + 1,
            h1,
            h2,
          };
          if (this.extraMoves(probe).length > 0) {
            phase = 1;
            nextSide = side;
          }
        }
      }
    }

    if (winner) {
      phase = 0;
      nextSide = 3 - winner;
      fiveLine = [];
      fiveOwner = 0;
    } else if (phase === 2) {
      nextSide = 3 - side;
    }

    if (nextSide !== side) {
      h1 ^= this.z.side1 ^ this.z.side2;
      h2 ^= this.z.side1 ^ this.z.side2;
    }

    const next = this.nextBase(state, board, attr, used, lastAttr, fallback, h1, h2);
    next.side = nextSide;
    next.phase = phase;
    next.winner = winner;
    next.winLine = winLine;
    next.fiveLine = fiveLine;
    next.fiveOwner = fiveOwner;
    next.lastMove = dec.cell;
    next.lastAttrPlayed = dec.attr;
    next.captured = captured;
    return this.finish(next, side);
  }

  applyExtra(state, dec) {
    const side = state.side;
    const board = state.board.slice();
    const attr = state.attr.slice();
    const used = state.used.slice();
    const lastAttr = state.lastAttr.slice();
    const fallback = state.fallback.slice();
    let [h1, h2] = this.placeStone(state, dec, board, attr, used, lastAttr, fallback);

    const found = this.findLines(board, attr, dec.cell, side);
    let winner = 0;
    let winLine = [];
    let phase = 0;
    let fiveLine = [];
    let fiveOwner = 0;
    let captured = [];

    if (found.wuxing) {
      winner = side;
      winLine = found.wuxing;
    } else if (found.any) {
      fiveOwner = side;
      fiveLine = found.any;
      phase = 2;
      const probe = {
        ...state,
        board,
        attr,
        side: 3 - side,
        phase: 2,
        fiveLine,
        fiveOwner,
        lastAttr,
        fallback,
        used,
        moves: state.moves + 1,
        h1,
        h2,
      };
      if (this.breakMoves(probe).length === 0) {
        winner = side;
        winLine = fiveLine;
        fiveLine = [];
        fiveOwner = 0;
        phase = 0;
      }
    } else {
      captured = this.capturesAt(board, attr, dec.cell, side, dec.attr);
      [h1, h2] = this.removeStones(board, attr, captured, h1, h2);
    }

    if (winner) {
      phase = 0;
      fiveLine = [];
      fiveOwner = 0;
    }
    h1 ^= this.z.side1 ^ this.z.side2;
    h2 ^= this.z.side1 ^ this.z.side2;

    const next = this.nextBase(state, board, attr, used, lastAttr, fallback, h1, h2);
    next.side = 3 - side;
    next.phase = phase;
    next.winner = winner;
    next.winLine = winLine;
    next.fiveLine = fiveLine;
    next.fiveOwner = fiveOwner;
    next.lastMove = dec.cell;
    next.lastAttrPlayed = dec.attr;
    next.captured = captured;
    next.turn = state.turn; // the extra stone belongs to the same main turn
    return this.finish(next, side);
  }

  applyBreak(state, dec) {
    const side = state.side;
    const owner = 3 - side;
    const board = state.board.slice();
    const attr = state.attr.slice();
    const used = state.used.slice();
    const lastAttr = state.lastAttr.slice();
    const fallback = state.fallback.slice();
    let [h1, h2] = this.placeStone(state, dec, board, attr, used, lastAttr, fallback);

    let winner = 0;
    let winLine = [];
    let phase = 0;
    let captured = [];
    const found = this.findLines(board, attr, dec.cell, side);
    if (found.wuxing) {
      winner = side;
      winLine = found.wuxing;
    } else {
      captured = this.capturesAt(board, attr, dec.cell, side, dec.attr);
      const broke = captured.some((c) => state.fiveLine.includes(c));
      [h1, h2] = this.removeStones(board, attr, captured, h1, h2);
      if (!broke) {
        winner = owner;
        winLine = state.fiveLine.slice();
      } else {
        const remain = this.findAnyFive(board, owner);
        if (remain) {
          winner = owner;
          winLine = remain;
        }
      }
    }

    const nextSide = winner === owner ? side : owner;
    if (nextSide !== side) {
      h1 ^= this.z.side1 ^ this.z.side2;
      h2 ^= this.z.side1 ^ this.z.side2;
    }

    const next = this.nextBase(state, board, attr, used, lastAttr, fallback, h1, h2);
    next.side = nextSide;
    next.phase = phase;
    next.winner = winner;
    next.winLine = winLine;
    next.fiveLine = [];
    next.fiveOwner = 0;
    next.lastMove = dec.cell;
    next.lastAttrPlayed = dec.attr;
    next.captured = captured;
    return this.finish(next, side);
  }

  key(state) {
    // Mix the extra fields into both 32-bit halves so the result keeps the
    // full 53 bits; folding into one int32 made unrelated positions collide.
    let a = state.h1;
    let b = state.h2;
    const mix = (v) => {
      a = Math.imul(a ^ v, 0x01000193);
      a ^= a >>> 15;
      b = Math.imul(b ^ v, 0x5bd1e995);
      b ^= b >>> 13;
    };
    for (let i = 0; i < 10; i++) mix(state.used[i]);
    for (let s = 1; s <= 2; s++) mix(state.lastAttr[s] + 1);
    for (let s = 1; s <= 2; s++) mix(state.fallback[s]);
    mix(state.side);
    mix(state.phase);
    if (state.phase === 2) for (const c of state.fiveLine) mix(c);
    else if (state.phase === 1) mix(state.lastAttrPlayed);
    return hashKey(a >>> 0, b >>> 0);
  }

  candidateScore(state, move) {
    if (state.winner) return -Infinity;
    const dec = this.decode(move);
    if (!dec) return -Infinity;
    const { cell, attr: element, kind } = dec;
    const side = state.side;
    const board = state.board;

    let score = this.centerWeight[cell] * 10;
    if (this.wouldWuxingFive(state, cell, side, element)) score += 1e9;
    else if (this.wouldCreateFive(state, cell, side)) score += 5e8;

    if (kind === 'break') {
      const five = state.fiveLine;
      const captured = this.capturesAt(board, state.attr, cell, side, element);
      for (const c of captured) if (five.includes(c)) score += 2e6;
      return score + 1e6;
    }

    const captured = this.capturesAt(board, state.attr, cell, side, element);
    score += 3e5 * captured.length;

    if (kind !== 'extra' && this.virtualThreeStar(state, cell, side, element)) score += 2e5;
    if (kind !== 'extra' && this.turnNear(state, cell)) score += 40;

    // Blocking an immediate opponent five is nearly as urgent as making one.
    if (this.wouldCreateFiveAt(board, cell, 3 - side)) score += 4e7;
    return score;
  }

  wouldCreateFiveAt(board, cell, side) {
    const r0 = Math.floor(cell / this.cols);
    const c0 = cell % this.cols;
    for (const [dr, dc] of LINES) {
      let count = 1;
      for (const sign of [-1, 1]) {
        let r = r0 + dr * sign;
        let c = c0 + dc * sign;
        while (r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
          if (board[r * this.cols + c] !== side) break;
          count++;
          r += dr * sign;
          c += dc * sign;
        }
      }
      if (count >= 5) return true;
    }
    return false;
  }

  turnNear(state, cell) {
    const near = this.near2[cell];
    for (let i = 0; i < near.length; i++) if (state.board[near[i]] !== 0) return true;
    return false;
  }

  aiMoves(state) {
    if (state.winner) return [];
    const legal = this.legalMoves(state);
    if (legal.length === 0) return [];
    if (state.phase === 1 || state.phase === 2) {
      const scored = legal.map((move) => ({ move, s: this.candidateScore(state, move) }));
      scored.sort((a, b) => b.s - a.s);
      return scored.slice(0, 40).map((x) => x.move);
    }

    let pool = legal;
    if (state.turn === 0) {
      pool = legal.filter((move) => {
        const d = this.decode(move);
        return Math.abs(Math.floor(d.cell / this.cols) - this.centerR) <= 2 &&
          Math.abs((d.cell % this.cols) - this.centerC) <= 2;
      });
      if (pool.length === 0) pool = legal;
    } else if (state.turn < 3) {
      const near = legal.filter((move) => this.turnNear(state, this.decode(move).cell));
      if (near.length > 0) pool = near;
    } else {
      const near = legal.filter((move) => this.turnNear(state, this.decode(move).cell));
      if (near.length > 0) pool = near;
    }

    const scored = pool.map((move) => ({ move, s: this.candidateScore(state, move) }));
    scored.sort((a, b) => b.s - a.s);
    return scored.slice(0, 32).map((x) => x.move);
  }

  orderScore(state, move) {
    return this.candidateScore(state, move);
  }

  evaluate(state, player = state.side) {
    let score = super.evaluate(state, player);
    const opp = 3 - player;
    let mine = 0;
    let theirs = 0;
    for (let i = 0; i < state.board.length; i++) {
      if (state.board[i] === player) mine++;
      else if (state.board[i] === opp) theirs++;
    }
    score += (mine - theirs) * 3;

    // Prefer stones that are protected by their generator and windows whose
    // elements already follow the generating cycle.
    for (const w of this.windows) {
      let own = 0;
      let other = 0;
      for (let i = 0; i < w.length; i++) {
        if (state.board[w[i]] === player) own++;
        else if (state.board[w[i]] === opp) other++;
      }
      if (own === 0 || other > 0) continue;
      let best = 1;
      let run = 1;
      for (let i = 1; i < w.length; i++) {
        if (
          state.board[w[i]] === player &&
          state.board[w[i - 1]] === player &&
          GEN[state.attr[w[i - 1]]] === state.attr[w[i]]
        ) {
          run++;
        } else run = 1;
        if (run > best) best = run;
      }
      if (best >= 4) score += 600;
      if (best >= 5) score += 20000;
    }
    for (let i = 0; i < state.board.length; i++) {
      if (state.board[i] === 0) continue;
      const v = this.isProtected(state.board, state.attr, i) ? 2 : 0;
      score += state.board[i] === player ? v : -v;
    }
    return score;
  }

  sideName(player) {
    return player === 1 ? '黑方' : '白方';
  }

  cellLabel(cell) {
    const r = Math.floor(cell / this.cols);
    const c = cell % this.cols;
    return `${String.fromCharCode(65 + c)}${r + 1}`;
  }

  moveLabel(move) {
    const dec = this.decode(move);
    if (!dec) return String(move);
    const prefix = { place: '', free: '自由 ', extra: '增 ', break: '破 ' }[dec.kind];
    return `${prefix}${ELEMENTS[dec.attr]} ${this.cellLabel(dec.cell)}`;
  }
}
