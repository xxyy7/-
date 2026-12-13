/**
 * Scripted demo positions, also used to reproduce the screenshots in docs/.
 * Open index.html?scene=<name> to load one. Scenes disable the AI so the
 * position stays put while you look at it.
 *
 * Move formats: classic/gravity use the engine's numeric move (cell or
 * column); spin uses [cell, quadrant, direction] triples.
 */
export const SCENES = {
  'classic-mid': {
    mode: 'classic',
    size: 15,
    moves: [
      112, 113, 127, 97, 128, 126, 142, 98, 143, 111,
      144, 99, 158, 83, 157, 129, 159, 82, 174, 145,
    ],
  },
  'classic-rect': {
    mode: 'classic',
    params: { rows: 9, cols: 15, win: 5 },
    moves: [60, 0, 61, 1, 62, 2, 63, 3, 64],
  },
  'classic-win': {
    mode: 'classic',
    size: 15,
    moves: [109, 192, 110, 193, 111, 207, 112, 208, 113],
  },
  'gravity-mid': {
    mode: 'gravity',
    moves: [3, 2, 3, 2, 4, 1, 4, 1, 5, 0, 3, 2, 4, 0, 5, 3, 5, 0],
  },
  'spin-mid': {
    mode: 'spin',
    moves: [
      [23, 3, -1], [9, 1, -1], [23, 1, 1], [35, 3, -1],
      [24, 2, -1], [20, 3, -1], [4, 3, 1], [30, 1, -1],
      [22, 3, -1], [25, 3, 1], [24, 2, 1], [7, 3, 1],
    ],
  },
  'spin-pending': {
    mode: 'spin',
    pending: 14,
    hoverQuad: 3,
    moves: [
      [23, 3, -1], [9, 1, -1], [23, 1, 1], [35, 3, -1],
      [24, 2, -1], [20, 3, -1], [4, 3, 1], [30, 1, -1],
      [22, 3, -1], [25, 3, 1], [24, 2, 1], [7, 3, 1],
    ],
  },
  'stack-mid': {
    mode: 'stack',
    hoverCell: 41,
    moves: [40, 41, 41, 40, 31, 32, 30, 22, 49, 50, 48, 39],
  },
  'grow-mid': {
    mode: 'grow',
    hoverCell: 83,
    moves: [112, 113, 111, 97, 127, 98, 96, 128, 126, 84, 140, 143, 70, 144, 114, 129, 115, 130],
  },
  'fog-mid': {
    mode: 'fog',
    viewer: 1,
    moves: [127, 40, 128, 41, 129, 42, 130, 55, 143, 70, 112],
  },
  'dynamic-mid': {
    mode: 'dynamic',
    hoverCell: 29,
    moves: [60, 59, 49, 61, 72, 73, 62, 48, 86, 51, 95, 39, 28],
  },
  'sphere-pole-diag': {
    mode: 'sphere',
    params: { rows: 7, cols: 14, win: 5 },
    moves: [98, 40, 0, 41, 15, 42, 30, 43, 45],
  },
  'sphere-mid': {
    mode: 'sphere',
    params: { rows: 7, cols: 14, win: 5 },
    hoverCell: 33,
    moves: [98, 55, 5, 54, 19, 57, 43, 58, 56, 70, 44, 59, 45],
  },
  'hex-mid': {
    mode: 'hex',
    params: { radius: 4, win: 5 },
    hoverCell: 43,
    moves: [
      [0, 0], [1, 0], [0, 1], [1, -1], [-1, 1], [2, 0], [-1, 0],
      [0, 2], [2, -1], [-2, 1], [1, 1], [-2, 0], [3, -1],
    ],
  },
  'octagon-mid': {
    mode: 'octagon',
    params: { rows: 11, cols: 11, cut: 2, win: 5 },
    hoverCell: 52,
    moves: [60, 49, 72, 48, 50, 59, 61, 73, 38, 62, 84, 37, 51],
  },
  // Black builds a live four along the r=-1 axis and triggers encirclement.
  'triad-encircle': {
    mode: 'triad',
    params: { radius: 5 },
    moves: [34, 56, 24, 35, 66, 25, 36, 65, 26, 37],
  },
  'triad-mid': {
    mode: 'triad',
    params: { radius: 5 },
    moves: [46, 44, 56, 35, 34, 47, 36, 43, 57, 37, 55, 66],
  },
  'movable-mid': {
    mode: 'movable',
    params: { rows: 15, cols: 15, stockPct: 10 },
    // Two placements, a two-cell slide each, then two more placements.
    moves: [113, 111, 98, 97, [113, 114], [111, 110], 99, 96],
    select: 99,
  },
  // Wuxing scenes list [cell, element] pairs; the loader encodes them for the
  // current phase (place / extra / break / free).
  'wuxing-mid': {
    mode: 'wuxing',
    params: { variant: 'standard' },
    attr: 0,
    hoverCell: 96,
    moves: [
      [80, 0], [98, 4], [141, 1], [142, 2], [143, 0], [144, 1], [140, 2],
      [129, 3], [128, 4], [99, 0], [139, 3], [113, 2], [125, 0], [128, 1],
      [112, 1], [142, 0], [111, 0], [97, 4], [82, 1], [127, 2], [114, 3],
    ],
  },
  // Black's last move completes three wood in a row, so black gets the
  // three-star bonus placement before the turn passes.
  'wuxing-star': {
    mode: 'wuxing',
    params: { variant: 'standard' },
    attr: 1,
    hoverCell: 111,
    moves: [
      [96, 2], [80, 4], [124, 4], [79, 0], [95, 2], [123, 3], [64, 1],
      [122, 2], [94, 2],
    ],
  },
  // Black has just completed an ordinary five on the J file; white must break
  // it with metal (which overcomes wood) or lose.
  'wuxing-break': {
    mode: 'wuxing',
    params: { variant: 'standard' },
    attr: 3,
    hoverCell: 129,
    moves: [
      [100, 4], [94, 3], [160, 2], [101, 0], [145, 0], [159, 3], [115, 1],
      [99, 0], [130, 0],
    ],
  },
  'custom-mid': {
    mode: 'custom',
    params: { rows: 11, cols: 11, win: 5 },
    // A fat plus: three full rows and three full columns; diagonals are cut.
    cells: [
      4, 5, 6, 15, 16, 17, 26, 27, 28, 37, 38, 39, 44, 45, 46, 47, 48, 49,
      50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66,
      67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 81, 82, 83, 92, 93, 94, 103,
      104, 105, 114, 115, 116,
    ],
    moves: [58, 50, 59, 51, 60, 52, 61, 72],
  },
  'custom-edit': {
    mode: 'custom',
    params: { rows: 11, cols: 11, win: 5 },
    cells: [
      4, 5, 6, 15, 16, 17, 26, 27, 28, 37, 38, 39, 44, 45, 46, 47, 48, 49,
      50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66,
      67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 81, 82, 83, 92, 93, 94, 103,
      104, 105, 114, 115, 116,
    ],
    editing: true,
    hoverCell: 0,
  },
};
