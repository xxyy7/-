// Precomputed Chebyshev-distance-2 neighbour lists, shared by the variants
// that restrict AI candidate moves to the neighbourhood of existing stones.

export function buildNear2(rows, cols) {
  const near2 = new Array(rows * cols);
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
      near2[r * cols + c] = list;
    }
  }
  return near2;
}
