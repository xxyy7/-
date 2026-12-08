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
};
