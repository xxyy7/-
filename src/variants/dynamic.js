import { Game, DRAW } from '../core/game.js';
import { winAt, virtualWinAt, findWindowWin } from '../core/windows.js';
import { hashBoard } from '../core/zobrist.js';
import { buildNear2 } from '../core/neighbors.js';

const TRANSFORMS = [
  { kind: 'rotate', label: '顺时针旋转 90°' },
  { kind: 'shift', label: '环形平移' },
  { kind: 'swap', label: '对角区域交换' },
];

/**
 * Morphing Gomoku: every `transformEvery` stones the whole board is rotated,
 * translated (toroidally) or flipped. A transform can create a five for either
 * side: one side -> that side wins, both sides -> draw. A placement that wins
 * immediately ends the game before the transform.
 */
export class DynamicGame extends Game {
  constructor({ rows = 11, cols = 11, win = 5, transformEvery = 4 } = {}) {
    super({ rows, cols, win, seed: 15000 + rows * 31 + cols });
    this.type = 'dynamic';
    this.transformEvery = transformEvery;
    this.near2 = buildNear2(rows, cols);
    this.transforms = TRANSFORMS.map((t) => ({ ...t, map: this.buildMap(t.kind) }));
  }

  buildMap(kind) {
    const n = this.rows;
    const map = new Int32Array(this.cellCount);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let nr = r;
        let nc = c;
        if (kind === 'rotate') {
          nr = c;
          nc = n - 1 - r;
        } else if (kind === 'shift') {
          nr = (r + 1) % n;
          nc = (c + 1) % n;
        } else if (kind === 'swap') {
          // Exchange the top-left and bottom-right 5x5 corners; the central
          // cross stays put. Unlike a rotation this is not an isometry, so it
          // can join separated stones into a new line.
          const mid = Math.floor(n / 2);
          if (r < mid && c < mid) {
            nr = r + mid + 1;
            nc = c + mid + 1;
          } else if (r > mid && c > mid) {
            nr = r - mid - 1;
            nc = c - mid - 1;
          }
        }
        map[r * this.cols + c] = nr * this.cols + nc;
      }
    }
    return map;
  }

  transform(kind, board) {
    const tr = this.transforms.find((t) => t.kind === kind);
    if (!tr) throw new Error(`Unknown transform: ${kind}`);
    const next = new Int8Array(board.length);
    for (let i = 0; i < board.length; i++) {
      if (board[i] !== 0) next[tr.map[i]] = board[i];
    }
    return next;
  }

  /** Transform scheduled after the current number of stones. */
  nextTransform(moves) {
    const done = Math.floor(moves / this.transformEvery);
    const info = this.transforms[done % this.transforms.length];
    return {
      at: (done + 1) * this.transformEvery,
      kind: info.kind,
      label: info.label,
      index: done % this.transforms.length,
    };
  }

  movesToTransform(moves) {
    return this.nextTransform(moves).at - moves;
  }

  initial() {
    return {
      board: new Int8Array(this.cellCount),
      side: 1,
      moves: 0,
      winner: 0,
      winLine: [],
      lastMove: -1,
      lastTransform: null,
      h1: 0,
      h2: 0,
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
      throw new Error(`Illegal dynamic move: ${move}`);
    }
    const side = state.side;
    const nextMoves = state.moves + 1;
    let board = state.board.slice();
    board[move] = side;

    let winner = 0;
    let winLine = [];
    let lastMove = move;
    let lastTransform = null;

    const placementWin = winAt(board, move, side, this.rows, this.cols, this.win);
    if (placementWin) {
      winner = side;
      winLine = placementWin;
    } else {
      if (nextMoves % this.transformEvery === 0) {
        const index = (Math.floor(nextMoves / this.transformEvery) - 1) % this.transforms.length;
        const tr = this.transforms[index];
        const moved = this.transform(tr.kind, board);
        const myWin = findWindowWin(moved, side, this.windows);
        const oppWin = findWindowWin(moved, 3 - side, this.windows);

        if (oppWin && !myWin) {
          // The transform would hand the opponent a five for free. Cancel it
          // instead of punishing the player who happened to trigger the cycle.
          lastTransform = { kind: 'cancel', label: '变形取消（会替对手成五）', index };
        } else {
          board = moved;
          lastMove = tr.map[lastMove];
          lastTransform = { kind: tr.kind, label: tr.label, index };
          if (myWin && oppWin) {
            winner = DRAW;
            winLine = myWin;
          } else if (oppWin) {
            winner = 3 - side;
            winLine = oppWin;
          } else if (myWin) {
            winner = side;
            winLine = myWin;
          }
        }
      }
      if (winner === 0 && nextMoves === this.cellCount) winner = DRAW;
    }

    const [h1, h2] = hashBoard(board, this.z);

    return {
      board,
      side: 3 - side,
      moves: nextMoves,
      winner,
      winLine,
      lastMove,
      lastTransform,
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
