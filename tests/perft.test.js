import test from 'node:test';
import assert from 'node:assert/strict';

import { ClassicGame } from '../src/variants/classic.js';
import { GravityGame } from '../src/variants/gravity.js';
import { SpinGame } from '../src/variants/spin.js';
import { perft, perftDivide } from '../src/core/perft.js';
import {
  naiveSpinPerft,
  naiveSpinMoveCount,
  naiveSpinPerftFrom,
} from './naive.js';

test('perft: classic 7x7 counts all empty cells, no terminal positions at depth 3', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const s = g.initial();
  assert.equal(perft(g, s, 1), 49);
  assert.equal(perft(g, s, 2), 49 * 48);
  assert.equal(perft(g, s, 3), 49 * 48 * 47);
});

test('perft: perftDivide sums back to the total', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const s = g.initial();
  const div = perftDivide(g, s, 2);
  const total = [...div.values()].reduce((a, b) => a + b, 0);
  assert.equal(total, perft(g, s, 2));
  assert.equal(div.size, 49);
});

test('perft: gravity 7x7 branching is one move per non-full column', () => {
  const g = new GravityGame();
  const s = g.initial();
  assert.equal(perft(g, s, 1), 7);
  assert.equal(perft(g, s, 2), 49);
  assert.equal(perft(g, s, 3), 343);
  assert.equal(perft(g, s, 4), 2401);
  // Five stones of one colour need five plies of that colour, so no five can
  // appear within four plies; depth 5 also counts 7^5 leaves.
  assert.equal(perft(g, s, 5), 7 ** 5);
});

test('perft: spin move count matches an independent naive generator', () => {
  const g = new SpinGame();
  const s = g.initial();
  const moves = g.legalMoves(s);
  // 36 empty cells, each may rotate any quadrant containing a stone. After
  // placement there is exactly one stone, in the cell's own quadrant, so every
  // cell has exactly 2 moves.
  assert.equal(moves.length, 36 * 2);

  const total1 = perft(g, s, 1);
  const naive1 = naiveSpinPerft(6, 6, s.side, 1);
  assert.equal(total1, naive1);

  const total2 = perft(g, s, 2);
  const naive2 = naiveSpinPerft(6, 6, s.side, 2);
  assert.equal(total2, naive2);
});

test('perft: spin expansion from a non-empty position matches naive', () => {
  const g = new SpinGame();
  let s = g.initial();
  s = g.apply(s, g.encode(14, 0, 1)); // black centre
  s = g.apply(s, g.encode(21, 3, -1)); // white bottom-right
  s = g.apply(s, g.encode(8, 0, 1)); // black bottom-left
  assert.equal(perft(g, s, 1), naiveSpinMoveCount(s.board, 6, 6, s.side));
  assert.equal(perft(g, s, 2), naiveSpinPerftFrom(s.board, 6, 6, s.side, 2));
});
