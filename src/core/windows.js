// Precomputed five-in-a-row windows and win detection helpers.
// A "window" is an array of cell indices that form one possible winning line.

export const DIRECTIONS = [
  [0, 1],   // horizontal
  [1, 0],   // vertical
  [1, 1],   // diagonal down-right
  [1, -1],  // diagonal down-left
];

/**
 * Build every consecutive k-cell window on a rows x cols board.
 * Windows are used for evaluation; win detection also uses them in spin mode
 * where a rotation can move the winning line away from the last placed stone.
 */
export function buildWindows(rows, cols, k) {
  const windows = [];
  if (k > rows || k > cols) return windows;

  // Horizontal
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c + k <= cols; c++) {
      const w = [];
      for (let i = 0; i < k; i++) w.push(r * cols + c + i);
      windows.push(w);
    }
  }
  // Vertical
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r + k <= rows; r++) {
      const w = [];
      for (let i = 0; i < k; i++) w.push((r + i) * cols + c);
      windows.push(w);
    }
  }
  // Diagonal down-right
  for (let r = 0; r + k <= rows; r++) {
    for (let c = 0; c + k <= cols; c++) {
      const w = [];
      for (let i = 0; i < k; i++) w.push((r + i) * cols + c + i);
      windows.push(w);
    }
  }
  // Diagonal down-left
  for (let r = 0; r + k <= rows; r++) {
    for (let c = k - 1; c < cols; c++) {
      const w = [];
      for (let i = 0; i < k; i++) w.push((r + i) * cols + c - i);
      windows.push(w);
    }
  }
  return windows;
}

/**
 * Windows on a cylinder: rows are ordinary, columns wrap around.
 * Used by the spherical board, whose meridians form a closed loop.
 */
export function buildCylinderWindows(rows, cols, k) {
  const windows = [];
  if (k > rows || k > cols) return windows;
  const wrap = (c) => ((c % cols) + cols) % cols;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const w = [];
      for (let i = 0; i < k; i++) w.push(r * cols + wrap(c + i));
      windows.push(w);
    }
  }
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r + k <= rows; r++) {
      const w = [];
      for (let i = 0; i < k; i++) w.push((r + i) * cols + c);
      windows.push(w);
    }
  }
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r + k <= rows; r++) {
      const a = [];
      const b = [];
      for (let i = 0; i < k; i++) {
        a.push((r + i) * cols + wrap(c + i));
        b.push((r + i) * cols + wrap(c - i));
      }
      windows.push(a);
      windows.push(b);
    }
  }
  return windows;
}

/** Return the full contiguous line through idx for player, or null. */
export function winAt(board, idx, player, rows, cols, k) {
  const r0 = Math.floor(idx / cols);
  const c0 = idx % cols;
  for (const [dr, dc] of DIRECTIONS) {
    const line = [idx];
    for (const sign of [-1, 1]) {
      let r = r0 + dr * sign;
      let c = c0 + dc * sign;
      while (r >= 0 && r < rows && c >= 0 && c < cols && board[r * cols + c] === player) {
        const cell = r * cols + c;
        if (sign === -1) line.unshift(cell);
        else line.push(cell);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length >= k) return line;
  }
  return null;
}

/**
 * Would `player` on top of idx complete a line? Unlike virtualWinAt this also
 * accepts occupied cells, which is what stacking variants need.
 */
export function virtualWinAtCell(board, idx, player, rows, cols, k) {
  const r0 = Math.floor(idx / cols);
  const c0 = idx % cols;
  for (const [dr, dc] of DIRECTIONS) {
    let count = 1; // the stone being placed
    for (const sign of [-1, 1]) {
      let r = r0 + dr * sign;
      let c = c0 + dc * sign;
      while (r >= 0 && r < rows && c >= 0 && c < cols && board[r * cols + c] === player) {
        count++;
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (count >= k) return true;
  }
  return false;
}

/**
 * Would placing `player` at the empty cell idx complete a line?
 * Does not mutate the board.
 */
export function virtualWinAt(board, idx, player, rows, cols, k) {
  if (board[idx] !== 0) return false;
  const r0 = Math.floor(idx / cols);
  const c0 = idx % cols;
  for (const [dr, dc] of DIRECTIONS) {
    let count = 1; // the virtual stone
    for (const sign of [-1, 1]) {
      let r = r0 + dr * sign;
      let c = c0 + dc * sign;
      while (r >= 0 && r < rows && c >= 0 && c < cols && board[r * cols + c] === player) {
        count++;
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (count >= k) return true;
  }
  return false;
}

/** Find a winning window for player; returns the window (array) or null. */
export function findWindowWin(board, player, windows) {
  outer:
  for (const w of windows) {
    for (const cell of w) {
      if (board[cell] !== player) continue outer;
    }
    return w;
  }
  return null;
}

/**
 * Naive win check used by tests: scan every window independently.
 * Kept separate from the bitmask/precomputed helpers so tests can compare.
 */
export function naiveWinAt(board, idx, player, rows, cols, k) {
  const r0 = Math.floor(idx / cols);
  const c0 = idx % cols;
  for (const [dr, dc] of DIRECTIONS) {
    for (let start = -k + 1; start <= 0; start++) {
      let ok = true;
      let line = [];
      for (let i = 0; i < k; i++) {
        const r = r0 + (start + i) * dr;
        const c = c0 + (start + i) * dc;
        if (r < 0 || r >= rows || c < 0 || c >= cols || board[r * cols + c] !== player) {
          ok = false;
          break;
        }
        line.push(r * cols + c);
      }
      if (ok) return line;
    }
  }
  return null;
}
