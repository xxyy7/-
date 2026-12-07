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
};
