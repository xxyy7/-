import { Game, DRAW } from '../core/game.js';
import { winAt } from '../core/windows.js';
import { makeZobrist, hashKey } from '../core/zobrist.js';

const DIRS8 = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const MAX_NO_PLACE = 60; // 30 rounds without a new stone

/**
 * 可移动五子棋 · 标准版
 *
 * Each turn a player either places a new stone from a finite stock or moves
 * one of their own stones. A move must follow one of the eight grid lines by
 * one or two empty points (no jumping, no capture). Five in a row wins after
 * either action. Black may not open on the centre point.
 *
 * Anti-loop rules:
 *   - the stone just moved may not be moved again on that player's next turn
 *     (this also forbids moving straight back);
 *   - the same position (board + side to move) appearing three times is a draw;
 *   - 60 plies (30 rounds) without a placement is a draw.
 */
export class MovableGame extends Game {
  constructor({ rows = 15, cols = 15, win = 5, stock = 20 } = {}) {
    super({ rows, cols, win, seed: 41000 + rows * 37 + cols });
    this.type = 'movable';
    this.stockEach = stock;
    this.center = Math.floor(rows / 2) * cols + Math.floor(cols / 2);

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
    this.z = makeZobrist(this.cellCount, 41000 + rows * 37 + cols);
  }

  initial() {
    return {
      board: new Int8Array(this.cellCount),
      side: 1,
      moves: 0,
      winner: 0,
      winLine: [],
      lastMove: -1,
      lastFrom: -1,
      frozen: [0, 0, 0],
      stock: [0, this.stockEach, this.stockEach],
      noPlace: 0,
      rep: null,
      h1: this.z.side1,
      h2: this.z.side2,
    };
  }

  encodeMove(from, to) {
    return this.cellCount + from * this.cellCount + to;
  }

  isPlace(move) {
    return move >= 0 && move < this.cellCount;
  }

  decodeMove(move) {
    const rest = move - this.cellCount;
    return { from: Math.floor(rest / this.cellCount), to: rest % this.cellCount };
  }

  /** True when the stone at `from` may not move this turn. */
  isFrozen(state, from) {
    return state.frozen[state.side] === from;
  }

  moveDests(state, from) {
    const board = state.board;
    if (board[from] !== state.side) return [];
    if (this.isFrozen(state, from)) return [];
    const r0 = Math.floor(from / this.cols);
    const c0 = from % this.cols;
    const out = [];
    for (const [dr, dc] of DIRS8) {
      for (let d = 1; d <= 2; d++) {
        const r = r0 + dr * d;
        const c = c0 + dc * d;
        if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) break;
        const cell = r * this.cols + c;
        if (board[cell] !== 0) break; // blocked; no jumping
        out.push(cell);
      }
    }
    return out;
  }

  legalMoves(state) {
    if (state.winner) return [];
    const moves = [];
    const board = state.board;
    if (state.stock[state.side] > 0) {
      for (let i = 0; i < board.length; i++) {
        if (board[i] !== 0) continue;
        if (state.moves === 0 && i === this.center) continue;
        moves.push(i);
      }
    }
    for (let from = 0; from < board.length; from++) {
      if (board[from] !== state.side) continue;
      const dests = this.moveDests(state, from);
      for (const to of dests) moves.push(this.encodeMove(from, to));
    }
    return moves;
  }

  aiMoves(state) {
    if (state.winner) return [];
    if (state.moves === 0) {
      // Opening: stay near the centre but not on it.
      const r0 = Math.floor(this.rows / 2);
      const c0 = Math.floor(this.cols / 2);
      const out = [];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) continue;
          const cell = r * this.cols + c;
          if (cell !== this.center) out.push(cell);
        }
      }
      return out;
    }

    const board = state.board;
    const legal = this.legalMoves(state);
    const near = legal.filter((move) => {
      if (this.isPlace(move)) return this.anyStoneNear(board, move, this.near2);
      const { from, to } = this.decodeMove(move);
      return (
        this.anyStoneNear(board, from, this.near2) ||
        this.anyStoneNear(board, to, this.near2) ||
        this.wouldWinAt(state, to, state.side)
      );
    });
    const pool = near.length ? near : legal;
    if (pool.length <= 32) return pool;
    const scored = pool.map((move) => ({ move, s: this.candidateScore(state, move) }));
    scored.sort((a, b) => b.s - a.s);
    return scored.slice(0, 32).map((x) => x.move);
  }

  anyStoneNear(board, cell, table) {
    const list = table[cell];
    for (let i = 0; i < list.length; i++) {
      if (board[list[i]] !== 0) return true;
    }
    return false;
  }

  candidateScore(state, move) {
    const board = state.board;
    const side = state.side;
    const opp = 3 - side;
    let score = 0;
    const target = this.isPlace(move) ? move : this.decodeMove(move).to;
    score += this.centerWeight[target] * 10;
    const near = this.near2[target];
    for (let j = 0; j < near.length; j++) {
      const v = board[near[j]];
      if (v === side) score += 3;
      else if (v === opp) score += 2;
    }
    if (this.wouldWinAt(state, target, side)) score += 1e7;
    if (this.wouldWinAt(state, target, opp)) score += 4e6;
    if (!this.isPlace(move)) score += 2;
    return score;
  }

  wouldWinAt(state, cell, player) {
    if (state.board[cell] !== 0 && state.board[cell] !== player) return false;
    const board = state.board.slice();
    board[cell] = player;
    return winAt(board, cell, player, this.rows, this.cols, this.win) !== null;
  }

  orderScore(state, move) {
    return this.candidateScore(state, move);
  }

  isLegalMove(state, move) {
    if (state.winner) return false;
    if (!Number.isInteger(move)) return false;
    const board = state.board;
    if (this.isPlace(move)) {
      return (
        move >= 0 &&
        move < this.cellCount &&
        board[move] === 0 &&
        state.stock[state.side] > 0 &&
        !(state.moves === 0 && move === this.center)
      );
    }
    if (move < this.cellCount) return false;
    const { from, to } = this.decodeMove(move);
    if (from < 0 || from >= this.cellCount || to < 0 || to >= this.cellCount) return false;
    if (board[from] !== state.side || board[to] !== 0) return false;
    if (this.isFrozen(state, from)) return false;
    return this.moveDests(state, from).includes(to);
  }

  apply(state, move) {
    if (!this.isLegalMove(state, move)) {
      throw new Error(`Illegal movable move: ${move}`);
    }
    const side = state.side;
    const board = state.board.slice();
    const z = this.z;
    let h1;
    let h2;
    let stock = state.stock;
    let lastFrom = -1;
    let noPlace;
    let dest;
    const frozen = state.frozen.slice();
    frozen[side] = 0;

    if (this.isPlace(move)) {
      board[move] = side;
      dest = move;
      stock = state.stock.slice();
      stock[side] -= 1;
      noPlace = 0;
      h1 = (state.h1 ^ z.z1[move * 3 + side] ^ z.side1) >>> 0;
      h2 = (state.h2 ^ z.z2[move * 3 + side] ^ z.side2) >>> 0;
    } else {
      const dec = this.decodeMove(move);
      board[dec.from] = 0;
      board[dec.to] = side;
      dest = dec.to;
      lastFrom = dec.from;
      frozen[side] = dec.to;
      noPlace = state.noPlace + 1;
      h1 =
        (state.h1 ^
          z.z1[dec.from * 3 + side] ^
          z.z1[dec.to * 3 + side] ^
          z.side1) >>>
        0;
      h2 =
        (state.h2 ^
          z.z2[dec.from * 3 + side] ^
          z.z2[dec.to * 3 + side] ^
          z.side2) >>>
        0;
    }

    const winLine = winAt(board, dest, side, this.rows, this.cols, this.win);
    let winner = 0;
    if (winLine) winner = side;
    else if (noPlace >= MAX_NO_PLACE) winner = DRAW;
    else if (state.moves + 1 >= this.cellCount) winner = DRAW;

    const rep = { key: hashKey(h1, h2), prev: state.rep };
    if (!winner) {
      let count = 0;
      for (let node = rep; node; node = node.prev) {
        if (node.key === rep.key) count++;
      }
      if (count >= 3) winner = DRAW;
    }

    return {
      board,
      side: 3 - side,
      moves: state.moves + 1,
      winner,
      winLine: winLine || [],
      lastMove: dest,
      lastFrom,
      frozen,
      stock,
      noPlace,
      rep,
      h1,
      h2,
    };
  }

  moveLabel(move) {
    if (this.isPlace(move)) return this.cellLabel(move);
    const { from, to } = this.decodeMove(move);
    return `${this.cellLabel(from)}→${this.cellLabel(to)}`;
  }

  cellLabel(cell) {
    const r = Math.floor(cell / this.cols);
    const c = cell % this.cols;
    return `${String.fromCharCode(65 + c)}${r + 1}`;
  }
}
