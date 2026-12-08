import { Game, DRAW } from '../core/game.js';
import { winAt, virtualWinAt, findWindowWin } from '../core/windows.js';
import { hashFromBoard } from '../core/zobrist.js';

/**
 * Spin Gomoku (Pentago-style): an even square board split into four equal
 * quadrants (3x3 on the classic 6x6 board, 4x4 on the 8x8 variant).
 * A turn is: place one stone, then rotate one quadrant 90 degrees.
 *
 * Custom rule details used by this project:
 *  - A placement that immediately makes five skips the rotation.
 *  - A rotation may only be applied to a quadrant containing at least one stone.
 *  - If a rotation completes five for both players, the game is a draw.
 *  - A rotation that completes five for the opponent gives the opponent the win.
 */
export class SpinGame extends Game {
  constructor({ rows = 6, cols = 6, win = 5, spinEvery = 1 } = {}) {
    if (rows !== cols || rows % 2 !== 0) {
      throw new Error('Spin board must be an even square');
    }
    if (!Number.isInteger(spinEvery) || spinEvery < 1) {
      throw new Error('spinEvery must be a positive integer');
    }
    super({ rows, cols, win, seed: 9000 + rows * 31 + cols });
    this.type = 'spin';
    this.spinEvery = spinEvery;
    this.half = rows / 2;
    this.quadOf = new Int8Array(this.cellCount);
    this.quadCells = [[], [], [], []];
    this.rotCW = [];
    this.rotCCW = [];

    for (let q = 0; q < 4; q++) {
      const qr = q >> 1;
      const qc = q & 1;
      const cw = new Int32Array(this.cellCount);
      const ccw = new Int32Array(this.cellCount);
      for (let i = 0; i < this.cellCount; i++) {
        cw[i] = i;
        ccw[i] = i;
      }
      const n = this.half;
      for (let lr = 0; lr < n; lr++) {
        for (let lc = 0; lc < n; lc++) {
          const r = qr * n + lr;
          const c = qc * n + lc;
          const cell = r * this.cols + c;
          this.quadOf[cell] = q;
          this.quadCells[q].push(cell);

          // Clockwise: (lr, lc) -> (lc, n - 1 - lr)
          cw[cell] = (qr * n + lc) * this.cols + (qc * n + (n - 1 - lr));
          // Counter-clockwise: (lr, lc) -> (n - 1 - lc, lr)
          ccw[cell] = (qr * n + (n - 1 - lc)) * this.cols + (qc * n + lr);
        }
      }
      this.rotCW.push(cw);
      this.rotCCW.push(ccw);
    }
  }

  initial() {
    return {
      board: new Int8Array(this.cellCount),
      side: 1,
      moves: 0,
      winner: 0,
      winLine: [],
      lastMove: -1,
      lastSpin: null,
      h1: this.z.side1,
      h2: this.z.side2,
    };
  }

  encode(cell, quad, dir) {
    return (cell * 4 + quad) * 2 + (dir === 1 ? 1 : 0);
  }

  decode(move) {
    const cell = Math.floor(move / 8);
    const rest = move % 8;
    return {
      cell,
      quad: Math.floor(rest / 2),
      dir: rest % 2 === 1 ? 1 : -1,
    };
  }

  quadHasStone(board, quad) {
    const cells = this.quadCells[quad];
    for (let i = 0; i < cells.length; i++) {
      if (board[cells[i]] !== 0) return true;
    }
    return false;
  }

  /**
   * Rotation cadence: with spinEvery = 1 every placement rotates. With a
   * larger value, only every Nth placement of the whole game rotates; other
   * turns are plain placements. This is exposed as the “旋转间隔” parameter.
   */
  rotatesAt(moves) {
    return moves % this.spinEvery === 0;
  }

  /**
   * Legal rotation quadrants after placing at `cell`.
   * Empty array means the placement itself wins or this turn has no rotation,
   * so no quadrant choice is needed.
   */
  rotationOptions(state, cell) {
    if (state.board[cell] !== 0) return [];
    if (virtualWinAt(state.board, cell, state.side, this.rows, this.cols, this.win)) return [];
    if (!this.rotatesAt(state.moves + 1)) return [];
    const out = [];
    for (let q = 0; q < 4; q++) {
      if (this.quadHasStone(state.board, q) || this.quadOf[cell] === q) out.push(q);
    }
    return out;
  }

  legalMoves(state) {
    const moves = [];
    const board = state.board;
    for (let cell = 0; cell < board.length; cell++) {
      if (board[cell] !== 0) continue;
      const quads = this.rotationOptions(state, cell);
      if (quads.length === 0) {
        // Placement wins immediately; rotation is skipped.
        moves.push(this.encode(cell, 0, 1));
        continue;
      }
      for (const q of quads) {
        moves.push(this.encode(cell, q, 1));
        moves.push(this.encode(cell, q, -1));
      }
    }
    return moves;
  }

  orderScore(state, move) {
    const { cell, quad, dir } = this.decode(move);
    let score = this.centerWeight[cell] * 12;
    if (virtualWinAt(state.board, cell, state.side, this.rows, this.cols, this.win)) score += 1e7;
    if (virtualWinAt(state.board, cell, 3 - state.side, this.rows, this.cols, this.win)) score += 5e6;
    // Slight preference for rotating quadrants near the centre.
    const qr = quad >> 1;
    const qc = quad & 1;
    score += (1 - Math.abs(qr - 0.5) - Math.abs(qc - 0.5)) * 2;
    score += dir * 0.1;
    return score;
  }

  apply(state, move) {
    const { cell, quad, dir } = this.decode(move);
    if (cell < 0 || cell >= this.cellCount || state.board[cell] !== 0) {
      throw new Error(`Illegal spin move (cell): ${move}`);
    }
    const side = state.side;
    let board = state.board.slice();
    board[cell] = side;

    const placementWin = winAt(board, cell, side, this.rows, this.cols, this.win);
    let rotated = false;
    const shouldRotate = !placementWin && this.rotatesAt(state.moves + 1);

    if (shouldRotate) {
      if (!this.quadHasStone(board, quad)) {
        throw new Error(`Illegal spin move (empty quadrant): ${move}`);
      }
      const map = dir === 1 ? this.rotCW[quad] : this.rotCCW[quad];
      const next = board.slice();
      const cells = this.quadCells[quad];
      for (let i = 0; i < cells.length; i++) {
        const oldCell = cells[i];
        next[map[oldCell]] = board[oldCell];
      }
      board = next;
      rotated = true;
    }

    const myWin = findWindowWin(board, side, this.windows);
    const oppWin = findWindowWin(board, 3 - side, this.windows);

    let winner = 0;
    let winLine = [];
    if (myWin && oppWin) {
      winner = DRAW;
      winLine = myWin;
    } else if (oppWin) {
      winner = 3 - side;
      winLine = oppWin;
    } else if (myWin) {
      winner = side;
      winLine = myWin;
    } else if (state.moves + 1 === this.cellCount) {
      winner = DRAW;
    }

    const [h1, h2] = hashFromBoard(board, this.z, 3 - side);

    return {
      board,
      side: 3 - side,
      moves: state.moves + 1,
      winner,
      winLine,
      lastMove: cell,
      lastSpin: rotated ? { quad, dir } : null,
      h1,
      h2,
    };
  }

  moveLabel(move) {
    const { cell, quad, dir } = this.decode(move);
    const r = Math.floor(cell / this.cols);
    const c = cell % this.cols;
    return `${String.fromCharCode(65 + c)}${r + 1}${dir === 1 ? '↻' : '↺'}Q${quad + 1}`;
  }
}
