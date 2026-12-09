import test from 'node:test';
import assert from 'node:assert/strict';

import { CustomGame } from '../src/variants/custom.js';
import { hashFromBoard, hashBoard } from '../src/core/zobrist.js';
import { BLACK, DRAW } from '../src/core/game.js';
import { play } from './helpers.js';

const range = (n) => [...Array(n).keys()];

test('custom: only painted points are playable', () => {
  const g = new CustomGame({ rows: 5, cols: 5, win: 5, cells: [10, 11, 12, 13, 14] });
  assert.equal(g.activeCount, 5);
  assert.equal(g.valid, g.active, 'valid is an alias for older callers');
  assert.equal(g.isPlayable, true);
  assert.equal(g.windows.length, 1);

  const s = g.initial();
  assert.deepEqual(g.legalMoves(s), [10, 11, 12, 13, 14]);
  assert.throws(() => g.apply(s, 0), /Illegal custom move/);
  assert.throws(() => g.apply(s, -1), /Illegal custom move/);

  // A second painted row gives white somewhere to answer while black fills
  // the first row.
  const two = new CustomGame({
    rows: 5,
    cols: 5,
    win: 5,
    cells: [...range(5).map((c) => 10 + c), ...range(5).map((c) => 20 + c)],
  });
  const after = play(two, two.initial(), [10, 20, 11, 21, 12, 22, 13, 23, 14]);
  assert.equal(after.winner, BLACK, 'a painted row still counts as five');
});

test('custom: an unpainted point breaks the line through it', () => {
  // 6x5 board: everything painted except (2,2). Both vertical five-windows in
  // that column pass through the hole, so black can never line up five there.
  const hole = 2 * 5 + 2;
  const cells = range(30).filter((c) => c !== hole);
  const g = new CustomGame({ rows: 6, cols: 5, win: 5, cells });
  assert.equal(g.activeCount, 29);
  assert.ok(g.windows.length > 0);
  assert.ok(g.windows.every((w) => !w.includes(hole)));
  assert.equal(g.isPlayable, true);

  // Black fills the column above and below the hole; white plays elsewhere.
  const s = play(g, g.initial(), [2, 6, 7, 0, 17, 18, 22, 24, 27]);
  assert.equal(s.moves, 9);
  assert.equal(s.winner, 0, 'the hole splits the column into 2 + 3');
});

test('custom: a shape without any five-window cannot start', () => {
  // Middle row of a 5x5 minus its centre: no window of five survives.
  const g = new CustomGame({ rows: 5, cols: 5, win: 5, cells: [10, 11, 13, 14] });
  assert.equal(g.windows.length, 0);
  assert.equal(g.isPlayable, false);
  assert.equal(g.legalMoves(g.initial()).length, 4);

  const tiny = new CustomGame({ rows: 9, cols: 9, win: 5, cells: [40] });
  assert.equal(tiny.isPlayable, false);
});

test('custom: a full 3x3 game with no line is a draw', () => {
  const g = new CustomGame({ rows: 3, cols: 3, win: 3, cells: range(9) });
  const draw = [0, 4, 8, 2, 6, 3, 5, 7, 1];
  let s = g.initial();
  for (let i = 0; i < draw.length; i++) {
    s = g.apply(s, draw[i]);
    if (i < draw.length - 1) assert.equal(s.winner, 0);
  }
  assert.equal(s.moves, 9);
  assert.equal(s.winner, DRAW);
});

test('custom: the board hash matches a recomputation from stones', () => {
  const g = new CustomGame({ rows: 3, cols: 3, win: 3, cells: range(9) });
  let s = g.initial();
  for (const m of [0, 4, 8, 2, 6, 3, 5, 7]) s = g.apply(s, m);
  // Even number of plies: black to move and the side bit is present.
  assert.deepEqual([s.h1, s.h2], hashFromBoard(s.board, g.z, BLACK));
  s = g.apply(s, 1);
  // Odd number of plies: white to move and the side bit has cancelled out.
  assert.deepEqual([s.h1, s.h2], hashBoard(s.board, g.z));
});

test('custom: the AI opens on the painted point closest to the centre', () => {
  const g = new CustomGame({ rows: 5, cols: 5, win: 5, cells: [10, 11, 12, 13, 14] });
  const opening = g.aiMoves(g.initial());
  assert.deepEqual(opening, [12]);
  assert.equal(g.centerCell(), 12);

  const off = new CustomGame({ rows: 11, cols: 11, win: 5, cells: [0, 1, 2] });
  assert.equal(off.centerCell(), 2, 'only painted points are considered');
});
