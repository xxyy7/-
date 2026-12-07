import test from 'node:test';
import assert from 'node:assert/strict';

import { ClassicGame } from '../src/variants/classic.js';
import { GravityGame } from '../src/variants/gravity.js';
import { SpinGame } from '../src/variants/spin.js';
import { BLACK, WHITE } from '../src/core/game.js';
import { Searcher } from '../src/core/search.js';
import { makeState } from './helpers.js';

test('search: classic finds a one-move win', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const s = makeState(g, [
    [21, BLACK], [22, BLACK], [23, BLACK], [24, BLACK],
    [0, WHITE], [1, WHITE], [2, WHITE],
  ], BLACK);
  const search = new Searcher(g);
  const res = search.search(s, { maxDepth: 2, timeMs: 2000 });
  assert.equal(res.move, 25);
  assert.ok(res.score > 1e8, `expected a mate score, got ${res.score}`);
});

test('search: classic blocks an immediate five', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const s = makeState(g, [
    [0, BLACK], [1, BLACK], [2, BLACK], [9, BLACK],
    [21, WHITE], [22, WHITE], [23, WHITE], [24, WHITE],
  ], BLACK);
  const search = new Searcher(g);
  const res = search.search(s, { maxDepth: 2, timeMs: 3000 });
  assert.equal(res.move, 25);
});

test('search: gravity blocks a five at the bottom row', () => {
  const g = new GravityGame();
  const s = makeState(g, [
    [42, WHITE], [43, WHITE], [44, WHITE], [45, WHITE],
    [35, BLACK], [36, BLACK], [37, BLACK], [38, BLACK],
    [48, BLACK],
  ], BLACK);
  const search = new Searcher(g);
  const res = search.search(s, { maxDepth: 2, timeMs: 2000 });
  assert.equal(res.move, 4);
});

test('search: spin takes a placement win instead of rotating', () => {
  const g = new SpinGame();
  const s = makeState(g, [
    [0, BLACK], [1, BLACK], [2, BLACK], [3, BLACK],
    [30, WHITE], [31, WHITE], [32, WHITE], [33, WHITE],
  ], BLACK);
  const search = new Searcher(g);
  const res = search.search(s, { maxDepth: 2, timeMs: 3000 });
  assert.notEqual(res.move, null);
  const { cell } = g.decode(res.move);
  assert.equal(cell, 4);
});

test('search: respects the time budget and always returns a legal move', () => {
  const g = new ClassicGame({ rows: 15, cols: 15 });
  let s = g.initial();
  s = g.apply(s, 112);
  s = g.apply(s, 113);
  const search = new Searcher(g);
  const res = search.search(s, { maxDepth: 20, timeMs: 120 });
  assert.ok(res.ms < 2000, `search took too long: ${res.ms}ms`);
  assert.ok(g.legalMoves(s).includes(res.move));
});

test('search: easy margin can pick a different root move', () => {
  const g = new ClassicGame({ rows: 7, cols: 7 });
  const s = makeState(g, [
    [24, BLACK], [15, WHITE], [16, BLACK], [17, WHITE],
  ], BLACK);
  const search = new Searcher(g);
  const strong = search.search(s, { maxDepth: 2, timeMs: 1000 });
  const weak = search.search(s, { maxDepth: 1, timeMs: 1000, margin: 1e6 });
  assert.ok(g.legalMoves(s).includes(strong.move));
  assert.ok(g.legalMoves(s).includes(weak.move));
});
