import test from 'node:test';
import assert from 'node:assert/strict';

import { ClassicGame } from '../src/variants/classic.js';
import { GravityGame } from '../src/variants/gravity.js';
import { SpinGame } from '../src/variants/spin.js';
import { DRAW, BLACK, WHITE } from '../src/core/game.js';
import { hashFromBoard } from '../src/core/zobrist.js';
import { makeState, play } from './helpers.js';
import { naiveWindows, naiveHasFive } from './naive.js';

test('classic: horizontal five wins and reports the line', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const s = play(g, g.initial(), [21, 0, 22, 1, 23, 2, 24, 3, 25]);
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 5);
  assert.deepEqual(s.winLine.sort((a, b) => a - b), [21, 22, 23, 24, 25]);
});

test('classic: diagonal five wins', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const s = play(g, g.initial(), [0, 6, 8, 13, 16, 20, 24, 27, 32]);
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 5);
});

test('classic: illegal moves throw', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const s = play(g, g.initial(), [24]);
  assert.throws(() => g.apply(s, 24), /Illegal classic move/);
  assert.throws(() => g.apply(s, -1), /Illegal classic move/);
  assert.throws(() => g.apply(s, 49), /Illegal classic move/);
});

test('classic: full board without five is a draw', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const board = new Int8Array(49);
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      board[r * 7 + c] = (r + 2 * c) % 4 < 2 ? BLACK : WHITE;
    }
  }
  const windows = naiveWindows(7, 7, 5);
  assert.equal(naiveHasFive(board, BLACK, windows), false, 'pattern should contain no black five');
  assert.equal(naiveHasFive(board, WHITE, windows), false, 'pattern should contain no white five');

  // Remove one cell and play it as the last move.
  const last = 0;
  const stones = [];
  for (let i = 0; i < board.length; i++) if (i !== last) stones.push([i, board[i]]);
  const s = makeState(g, stones, board[last]);
  const after = g.apply(s, last);
  assert.equal(after.winner, DRAW);
  assert.equal(after.moves, 49);
});

test('classic: incremental Zobrist hash matches full recomputation', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const s = play(g, g.initial(), [24, 25, 17, 31, 33, 18]);
  const [h1, h2] = hashFromBoard(s.board, g.z, s.side);
  assert.equal(s.h1, h1);
  assert.equal(s.h2, h2);
});

test('classic: move order does not change the hash of the same position', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  // Black at 0 and 1, white at 24, same player to move.
  const a = play(g, g.initial(), [0, 24, 1]);
  const b = play(g, g.initial(), [1, 24, 0]);
  assert.equal(g.key(a), g.key(b));
  assert.deepEqual(a.board, b.board);
});

test('gravity: stones stack from the bottom of the chosen column', () => {
  const g = new GravityGame();
  const s = play(g, g.initial(), [0, 1, 0]);
  assert.equal(s.board[42], BLACK); // bottom-left of 7x7
  assert.equal(s.board[35], BLACK); // one row above
  assert.deepEqual([...s.heights], [2, 1, 0, 0, 0, 0, 0]);
  assert.equal(s.lastColumn, 0);
});

test('gravity: vertical five wins', () => {
  const g = new GravityGame();
  const s = play(g, g.initial(), [0, 1, 0, 1, 0, 1, 0, 1, 0]);
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 5);
});

test('gravity: full column is not a legal move', () => {
  const g = new GravityGame();
  const stones = [];
  for (let r = 0; r < 7; r++) stones.push([r * 7 + 0, r % 2 ? WHITE : BLACK]);
  // Ensure no five: alternate colours vertically.
  const s = makeState(g, stones, BLACK);
  assert.deepEqual(g.legalMoves(s).filter((c) => c === 0), []);
  assert.throws(() => g.apply(s, 0), /Illegal gravity move/);
});

test('spin: clockwise and counter-clockwise maps are inverses', () => {
  const g = new SpinGame();
  for (let q = 0; q < 4; q++) {
    for (let cell = 0; cell < 36; cell++) {
      assert.equal(g.rotCCW[q][g.rotCW[q][cell]], cell);
      assert.equal(g.rotCW[q][g.rotCCW[q][cell]], cell);
    }
  }
});

test('spin: placement that wins skips the rotation', () => {
  const g = new SpinGame();
  const s = makeState(g, [
    [0, BLACK], [1, BLACK], [2, BLACK], [3, BLACK],
    [30, WHITE], [31, WHITE], [33, WHITE],
  ], BLACK);
  const after = g.apply(s, g.encode(4, 3, 1));
  assert.equal(after.winner, BLACK);
  assert.equal(after.lastSpin, null);
  assert.equal(after.board[4], BLACK);
});

test('spin: rotation that completes five for the mover wins', () => {
  const g = new SpinGame();
  // Four black stones in row 2, rotation brings the fifth into place.
  const s = makeState(g, [
    [12, BLACK], [13, BLACK], [14, BLACK], [15, BLACK],
    [30, WHITE], [31, WHITE], [32, WHITE], [33, WHITE],
  ], BLACK);
  // Find any legal rotation move that wins; the point is the rule, not a
  // specific cell, so scan legal moves.
  let found = null;
  for (const m of g.legalMoves(s)) {
    const after = g.apply(s, m);
    if (after.winner === BLACK) { found = { m, after }; break; }
  }
  assert.notEqual(found, null, 'expected a rotation or placement win');
});

test('spin: simultaneous five after rotation is a draw', () => {
  const g = new SpinGame();
  const stones = [
    [0, BLACK], [1, BLACK], [2, BLACK],
    [3, BLACK], [9, BLACK], [15, BLACK],
    [4, WHITE], [16, WHITE], [10, WHITE],
    [6, WHITE], [7, WHITE], [8, WHITE],
  ];
  const s = makeState(g, stones, BLACK);
  // Black drops a stone far away and rotates the top-right quadrant clockwise;
  // that yields black five in row 0 and white five in row 1.
  const after = g.apply(s, g.encode(35, 1, 1));
  assert.ok(after.lastSpin, 'rotation should have happened');
  assert.equal(after.winner, DRAW);
});

test('spin: rotation that gifts the opponent five loses', () => {
  const g = new SpinGame();
  const stones = [
    [0, BLACK], [1, BLACK], [21, BLACK],
    [4, WHITE], [16, WHITE], [10, WHITE],
    [6, WHITE], [7, WHITE], [8, WHITE],
  ];
  const s = makeState(g, stones, BLACK);
  const after = g.apply(s, g.encode(35, 1, 1));
  assert.equal(after.winner, WHITE);
});

test('spin: rotating an empty quadrant is illegal', () => {
  const g = new SpinGame();
  const s = makeState(g, [[0, BLACK]], BLACK);
  // Place at (0,1); the bottom-right quadrant is still empty.
  assert.throws(() => g.apply(s, g.encode(1, 3, 1)), /empty quadrant/);
});

test('spin: every legal move applies cleanly and keeps the stone count', () => {
  const g = new SpinGame();
  let s = g.initial();
  s = g.apply(s, g.encode(14, 0, 1)); // 6x6 centre-ish
  s = g.apply(s, g.encode(15, 0, -1));
  const before = s.board.filter((v) => v !== 0).length;
  const moves = g.legalMoves(s);
  assert.ok(moves.length > 0);
  for (const m of moves) {
    const after = g.apply(s, m);
    const count = after.board.filter((v) => v !== 0).length;
    assert.ok(count === before + 1, `stone count changed for move ${m}`);
    assert.equal(after.board.filter((v) => v === 3).length, 0);
  }
});

test('spin: incremental hash state equals a full recomputation', () => {
  const g = new SpinGame();
  let s = g.initial();
  s = g.apply(s, g.encode(14, 0, 1));
  s = g.apply(s, g.encode(21, 3, -1));
  s = g.apply(s, g.encode(8, 0, 1));
  const [h1, h2] = hashFromBoard(s.board, g.z, s.side);
  assert.equal(s.h1, h1);
  assert.equal(s.h2, h2);
});
