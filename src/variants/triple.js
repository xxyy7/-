import { Game, DRAW } from '../core/game.js';

const AXES = [
  [1, 0],
  [0, 1],
  [1, -1],
];

const SHI_MOVE = -1;

const COLORS = ['', '黑方', '白方', '红方'];
const W = [0, 1, 24, 260, 12000, 100000];

function nextPlayer(p) {
  return (p % 3) + 1;
}

/**
 * 三足鼎立 · 合围五子棋
 *
 * Three players (black, white, red) take turns on a hexagonal board. Five in
 * a row in any of the six hex directions wins, but a *live four* (four
 * contiguous stones with both ends open) is immediately encircled: the other
 * two players each block one of the two completion points. The encircled
 * player receives one "势" token, which can be spent at the start of a turn
 * to place two stones instead of one (the bonus stone may not complete five).
 *
 * Because a single live four is always blocked, the real winning threats are
 * double live fours or live four + rush four, where two defenders cannot
 * cover every completion point.
 */
export class TripleGame extends Game {
  constructor({ radius = 5, win = 5 } = {}) {
    const count = 3 * radius * (radius + 1) + 1;
    super({ rows: 1, cols: count, win, seed: 31000 + radius * 17 + win });
    this.type = 'triple';
    this.radiusN = radius;
    this.axes = AXES;
    this.coordOf = new Array(count);

    let i = 0;
    for (let r = -radius; r <= radius; r++) {
      const lo = Math.max(-radius, -radius - r);
      const hi = Math.min(radius, radius - r);
      for (let q = lo; q <= hi; q++) this.coordOf[i++] = { q, r };
    }

    this.indexAt = new Map();
    for (let k = 0; k < count; k++) {
      const { q, r } = this.coordOf[k];
      this.indexAt.set(`${q},${r}`, k);
    }

    this.windows = this.buildHexWindows();
    this.near2 = this.buildNear2();
    this.center = this.indexOf(0, 0);
    this.ring = this.neighborsOf(this.center);
    this.centerWeight = new Float32Array(count);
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

  neighborsOf(cell) {
    const { q, r } = this.coordOf[cell];
    const out = [];
    for (const [dq, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, -1],
      [-1, 1],
    ]) {
      const idx = this.indexOf(q + dq, r + dr);
      if (idx >= 0) out.push(idx);
    }
    return out;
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
      shi: [0, 0, 0, 0],
      phase: 0, // 0 normal, 1 encirclement
      enc: null,
      left: 1, // placements remaining this turn
      extra: 0, // current placement is the bonus stone of a 势 turn
      h1: 0,
      h2: 0,
    };
  }

  sideName(player) {
    return COLORS[player] || '—';
  }

  ringMoves() {
    return this.ring.slice();
  }

  /** Completion points of live fours formed by the just-placed stone. */
  openFourEnds(board, idx, player) {
    const { q: q0, r: r0 } = this.coordOf[idx];
    const ends = new Set();
    for (const [dq, dr] of AXES) {
      let count = 1;
      let q = q0 + dq;
      let r = r0 + dr;
      while (true) {
        const c = this.indexOf(q, r);
        if (c < 0 || board[c] !== player) break;
        count++;
        q += dq;
        r += dr;
      }
      const pos = this.indexOf(q, r);
      q = q0 - dq;
      r = r0 - dr;
      while (true) {
        const c = this.indexOf(q, r);
        if (c < 0 || board[c] !== player) break;
        count++;
        q -= dq;
        r -= dr;
      }
      const neg = this.indexOf(q, r);
      if (count !== this.win - 1) continue;
      if (neg < 0 || board[neg] !== 0) continue;
      if (pos < 0 || board[pos] !== 0) continue;
      ends.add(neg);
      ends.add(pos);
    }
    return [...ends];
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
    const { q: q0, r: r0 } = this.coordOf[idx];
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

  legalMoves(state) {
    if (state.winner) return [];
    if (state.phase === 1) {
      const blocked = state.enc?.blocked || [];
      return (state.enc?.ends || []).filter((c) => !blocked.includes(c));
    }
    const board = state.board;
    // Encirclement aside, 势 is an action available at the start of a turn.
    const moves = [];
    if (state.moves > 0 && state.shi[state.side] === 1 && state.left === 1) {
      moves.push(SHI_MOVE);
    }
    for (let i = 0; i < board.length; i++) {
      if (board[i] !== 0) continue;
      if (state.moves === 0 && !this.ring.includes(i)) continue;
      // The bonus stone of a 势 turn may not complete five directly.
      if (state.extra && this.wouldWin(board, i, state.side)) continue;
      moves.push(i);
    }
    return moves;
  }

  aiMoves(state) {
    if (state.winner) return [];
    if (state.phase === 1) return this.legalMoves(state);
    const legal = this.legalMoves(state);
    if (state.moves === 0) return legal;
    const board = state.board;
    const near = [];
    for (const move of legal) {
      if (move === SHI_MOVE) {
        near.push(move);
        continue;
      }
      if (this.anyStoneNear(board, move)) near.push(move);
    }
    return near.length ? near : legal;
  }

  anyStoneNear(board, cell) {
    const list = this.near2[cell];
    for (let i = 0; i < list.length; i++) {
      if (board[list[i]] !== 0) return true;
    }
    return false;
  }

  orderScore(state, move) {
    if (move === SHI_MOVE) return 200;
    const board = state.board;
    let score = this.centerWeight[move] * 10;
    const near = this.near2[move];
    let neighbours = 0;
    for (let j = 0; j < near.length; j++) {
      const v = board[near[j]];
      if (v !== 0) {
        neighbours++;
        if (v === state.side) score += 4;
        else score += 2;
      }
    }
    score += neighbours * 2;
    if (this.wouldWin(board, move, state.side)) score += 1e7;
    for (let p = 1; p <= 3; p++) {
      if (p === state.side) continue;
      if (this.wouldWin(board, move, p)) score += 4e6;
    }
    // Creating a live four is a strong (though encircled) threat.
    if (this.openFourEndsAfter(board, move, state.side).length) score += 8e5;
    return score;
  }

  /** Live-four ends if `player` placed on `cell`; used for move ordering. */
  openFourEndsAfter(board, cell, player) {
    if (board[cell] !== 0) return [];
    board[cell] = player;
    const ends = this.openFourEnds(board, cell, player);
    board[cell] = 0;
    return ends;
  }

  /** 32-bit hash of board + turn state; search3 does not use it, but undo/UI may. */
  key(state) {
    let h = 2166136261;
    const board = state.board;
    for (let i = 0; i < board.length; i++) {
      h = Math.imul(h ^ (board[i] + i * 4), 16777619);
    }
    h = Math.imul(h ^ state.side, 16777619);
    h = Math.imul(h ^ (state.phase * 7 + state.left * 3 + state.extra), 16777619);
    h = Math.imul(h ^ (state.shi[1] + state.shi[2] * 2 + state.shi[3] * 4), 16777619);
    return h >>> 0;
  }

  /** Score each player from the current board (three-player evaluation). */
  evaluate3(state) {
    const board = state.board;
    const scores = [0, 0, 0, 0];
    for (const w of this.windows) {
      let c1 = 0;
      let c2 = 0;
      let c3 = 0;
      for (let i = 0; i < w.length; i++) {
        const v = board[w[i]];
        if (v === 1) c1++;
        else if (v === 2) c2++;
        else if (v === 3) c3++;
      }
      const kinds = (c1 > 0) + (c2 > 0) + (c3 > 0);
      if (kinds > 1) continue; // contested window
      if (c1) scores[1] += W[c1];
      else if (c2) scores[2] += W[c2];
      else if (c3) scores[3] += W[c3];
    }
    for (let i = 0; i < board.length; i++) {
      const v = board[i];
      if (v) scores[v] += this.centerWeight[i] * 0.5;
    }
    return scores;
  }

  apply(state, move) {
    if (state.winner) throw new Error('game already finished');
    if (state.phase === 1) return this.applyEncircle(state, move);
    if (move === SHI_MOVE) return this.applyShi(state);
    if (!Number.isInteger(move) || move < 0 || move >= this.cellCount) {
      throw new Error(`Illegal triad move: ${move}`);
    }
    if (state.board[move] !== 0) throw new Error(`Occupied triad cell: ${move}`);
    if (state.moves === 0 && !this.ring.includes(move)) {
      throw new Error('First black stone must touch the centre');
    }
    if (state.extra && this.wouldWin(state.board, move, state.side)) {
      throw new Error('The bonus stone may not complete five');
    }

    const mover = state.side;
    const board = state.board.slice();
    board[move] = mover;
    const moves = state.moves + 1;
    const winLine = state.extra ? null : this.lineAt(board, move, mover);
    const base = {
      board,
      moves,
      lastMove: move,
      winLine: winLine || [],
      side: mover,
      shi: state.shi,
      phase: 0,
      enc: null,
      left: state.left,
      extra: state.extra,
      h1: 0,
      h2: 0,
      winner: 0,
    };

    if (winLine) {
      base.winner = mover;
      base.side = nextPlayer(mover);
      return base;
    }

    const ends = this.openFourEnds(board, move, mover);
    if (ends.length) {
      const d1 = nextPlayer(mover);
      const d2 = nextPlayer(d1);
      return {
        ...base,
        side: d1,
        phase: 1,
        enc: { attacker: mover, ends, defenders: [d1, d2], index: 0, blocked: [] },
        left: 1,
        extra: 0,
      };
    }

    if (state.extra) {
      // Bonus stone placed; the same player still has the normal stone.
      base.left = 1;
      base.extra = 0;
      base.side = mover;
    } else {
      base.side = nextPlayer(mover);
      base.left = 1;
      base.extra = 0;
    }
    if (moves === this.cellCount) base.winner = DRAW;
    return base;
  }

  applyShi(state) {
    if (state.phase !== 0 || state.left !== 1 || state.shi[state.side] !== 1) {
      throw new Error('势 is not available');
    }
    if (state.moves === 0) throw new Error('势 cannot be used before the first stone');
    const shi = state.shi.slice();
    shi[state.side] = 0;
    return {
      ...state,
      shi,
      left: 2,
      extra: 1,
    };
  }

  applyEncircle(state, move) {
    const enc = state.enc;
    if (!enc) throw new Error('No encirclement in progress');
    if (!enc.ends.includes(move) || enc.blocked.includes(move)) {
      throw new Error(`Encirclement block must use an open end: ${move}`);
    }
    if (state.board[move] !== 0) throw new Error(`Occupied triad cell: ${move}`);

    const defender = state.side;
    const board = state.board.slice();
    board[move] = defender;
    const moves = state.moves + 1;
    const winLine = this.lineAt(board, move, defender);
    const blocked = [...enc.blocked, move];

    const base = {
      ...state,
      board,
      moves,
      lastMove: move,
      winLine: winLine || [],
      h1: 0,
      h2: 0,
      winner: 0,
    };

    if (winLine) {
      // The defender completed five while blocking: 反杀.
      base.winner = defender;
      base.phase = 0;
      base.enc = null;
      base.side = nextPlayer(defender);
      base.left = 1;
      base.extra = 0;
      return base;
    }

    const index = enc.index + 1;
    if (index < 2) {
      return {
        ...base,
        phase: 1,
        enc: { ...enc, index, blocked },
        side: enc.defenders[index],
        left: 1,
        extra: 0,
      };
    }

    // Both ends are blocked. The encircled player gains one 势 and play
    // resumes with their normal turn (the two defenders spent theirs).
    const shi = state.shi.slice();
    if (shi[enc.attacker] === 0) shi[enc.attacker] = 1;
    const out = {
      ...base,
      shi,
      phase: 0,
      enc: null,
      side: enc.attacker,
      left: 1,
      extra: 0,
    };
    if (moves === this.cellCount) out.winner = DRAW;
    return out;
  }

  moveLabel(move) {
    if (move === SHI_MOVE) return '用势';
    const { q, r } = this.coordOf[move];
    return `${q >= 0 ? '+' : ''}${q}${r >= 0 ? '+' : ''}${r}`;
  }
}

export { SHI_MOVE, nextPlayer };
