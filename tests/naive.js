// Independent, deliberately naive reference implementations used only by tests.
// They do not import the project's window/rotation helpers so that perft and
// rule tests compare two separate implementations.

export const N_DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** All 5-cell (or k-cell) lines on the board, brute force. */
export function naiveWindows(rows, cols, k = 5) {
  const out = [];
  for (const [dr, dc] of N_DIRS) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const line = [];
        for (let i = 0; i < k; i++) {
          const rr = r + dr * i;
          const cc = c + dc * i;
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) break;
          line.push(rr * cols + cc);
        }
        if (line.length === k) out.push(line);
      }
    }
  }
  return out;
}

export function naiveHasFive(board, player, windows) {
  return windows.some((w) => w.every((cell) => board[cell] === player));
}

/** Rotate the 3x3 quadrant q (0..3) by 90 degrees, returning a new board. */
export function naiveRotate(board, rows, cols, quad, dir) {
  const next = board.slice();
  const qr = quad >> 1;
  const qc = quad & 1;
  for (let lr = 0; lr < 3; lr++) {
    for (let lc = 0; lc < 3; lc++) {
      const r = qr * 3 + lr;
      const c = qc * 3 + lc;
      const value = board[r * cols + c];
      let nr;
      let nc;
      if (dir === 1) {
        nr = qr * 3 + lc;
        nc = qc * 3 + (2 - lr);
      } else {
        nr = qr * 3 + (2 - lc);
        nc = qc * 3 + lr;
      }
      next[nr * cols + nc] = value;
    }
  }
  return next;
}

/**
 * Enumerate spin moves naively: for every empty cell, if placement wins there
 * is exactly one move (no rotation); otherwise every quadrant containing a
 * stone (after placement) produces two moves, one per direction.
 * Returns an array of { cell, quad, dir }.
 */
export function naiveSpinMoves(board, rows, cols, side, windows) {
  const moves = [];
  for (let cell = 0; cell < board.length; cell++) {
    if (board[cell] !== 0) continue;
    const placed = board.slice();
    placed[cell] = side;
    if (naiveHasFive(placed, side, windows)) {
      moves.push({ cell, quad: 0, dir: 1 });
      continue;
    }
    for (let quad = 0; quad < 4; quad++) {
      const qr = quad >> 1;
      const qc = quad & 1;
      let has = false;
      for (let lr = 0; lr < 3 && !has; lr++) {
        for (let lc = 0; lc < 3; lc++) {
          if (placed[(qr * 3 + lr) * cols + (qc * 3 + lc)] !== 0) {
            has = true;
            break;
          }
        }
      }
      if (!has) continue;
      moves.push({ cell, quad, dir: 1 });
      moves.push({ cell, quad, dir: -1 });
    }
  }
  return moves;
}

/** Apply a spin move naively, returning { board, side, winner }. */
export function naiveSpinApply(board, rows, cols, side, move, windows) {
  let next = board.slice();
  next[move.cell] = side;
  let rotated = false;
  if (!naiveHasFive(next, side, windows)) {
    next = naiveRotate(next, rows, cols, move.quad, move.dir);
    rotated = true;
  }
  const mine = naiveHasFive(next, side, windows);
  const theirs = naiveHasFive(next, 3 - side, windows);
  let winner = 0;
  if (mine && theirs) winner = -1;
  else if (theirs) winner = 3 - side;
  else if (mine) winner = side;
  return { board: next, side: 3 - side, winner, rotated };
}

export function naiveSpinMoveCount(board, rows, cols, side) {
  return naiveSpinMoves(board, rows, cols, side, naiveWindows(rows, cols, 5)).length;
}

export function naiveSpinPerftFrom(board, rows, cols, side, depth) {
  const windows = naiveWindows(rows, cols, 5);
  let count = 0;
  const walk = (b, s, d) => {
    if (d === 0) {
      count++;
      return;
    }
    const moves = naiveSpinMoves(b, rows, cols, s, windows);
    if (moves.length === 0) {
      count++;
      return;
    }
    for (const m of moves) {
      const res = naiveSpinApply(b, rows, cols, s, m, windows);
      if (res.winner !== 0) count++;
      else walk(res.board, res.side, d - 1);
    }
  };
  walk(board, side, depth);
  return count;
}

export function naiveSpinPerft(rows, cols, side, depth) {
  return naiveSpinPerftFrom(new Int8Array(rows * cols), rows, cols, side, depth);
}
