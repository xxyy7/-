// Deterministic Zobrist hashing for the transposition table.
// Two 32-bit halves are kept so that a 53-bit numeric key can be formed
// without BigInt allocations in the search hot path.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0);
  };
}

/**
 * Create hash tables for a board. Index layout: cell * 3 + color.
 * Color is 1 (black) or 2 (white); index 0 is unused.
 */
export function makeZobrist(cellCount, seed = 0x9e3779b9) {
  const rng = mulberry32(seed);
  const n = cellCount * 3;
  const z1 = new Uint32Array(n);
  const z2 = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    z1[i] = rng();
    z2[i] = rng();
  }
  return { z1, z2, side1: rng(), side2: rng() };
}

/** Recompute a hash from scratch. side = player to move. */
export function hashFromBoard(board, z, side = 1) {
  let h1 = z.side1;
  let h2 = z.side2;
  for (let i = 0; i < board.length; i++) {
    const v = board[i];
    if (v !== 0) {
      h1 ^= z.z1[i * 3 + v];
      h2 ^= z.z2[i * 3 + v];
    }
  }
  return [h1 >>> 0, h2 >>> 0];
}

/** 53-bit key from two 32-bit halves (safe as a JS number). */
export function hashKey(h1, h2) {
  return h1 * 2097152 + (h2 >>> 11);
}

/** Hash of the stones only (no side-to-move constant). Side follows parity. */
export function hashBoard(board, z) {
  let h1 = 0;
  let h2 = 0;
  for (let i = 0; i < board.length; i++) {
    const v = board[i];
    if (v !== 0) {
      h1 ^= z.z1[i * 3 + v];
      h2 ^= z.z2[i * 3 + v];
    }
  }
  return [h1 >>> 0, h2 >>> 0];
}

/**
 * Stack tables index a whole cell state: (cell, height, top colour).
 * Buried colours never affect play, so they are deliberately excluded.
 */
export function makeZobristStack(cellCount, maxStack, seed = 0x9e3779b9) {
  const rng = mulberry32(seed);
  const n = cellCount * (maxStack + 1) * 3;
  const z1 = new Uint32Array(n);
  const z2 = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    z1[i] = rng();
    z2[i] = rng();
  }
  return { z1, z2, maxStack };
}

export function stackIndex(cell, height, color, maxStack) {
  return (cell * (maxStack + 1) + height) * 3 + color;
}

/** Recompute a stack hash from heights and top colours. */
export function hashFromStacks(stacks, heights, z) {
  let h1 = 0;
  let h2 = 0;
  for (let cell = 0; cell < heights.length; cell++) {
    const h = heights[cell];
    if (h === 0) continue;
    const top = stacks[cell * z.maxStack + h - 1];
    const idx = stackIndex(cell, h, top, z.maxStack);
    h1 ^= z.z1[idx];
    h2 ^= z.z2[idx];
  }
  return [h1 >>> 0, h2 >>> 0];
}
