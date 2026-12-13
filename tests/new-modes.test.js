import test from 'node:test';
import assert from 'node:assert/strict';

import { StackGame } from '../src/variants/stack.js';
import { GrowGame } from '../src/variants/grow.js';
import { FogGame } from '../src/variants/fog.js';
import { DynamicGame } from '../src/variants/dynamic.js';
import { BLACK, WHITE } from '../src/core/game.js';
import { hashBoard, hashFromStacks } from '../src/core/zobrist.js';
import { Searcher } from '../src/core/search.js';
import { perft } from '../src/core/perft.js';
import { play } from './helpers.js';

test('stack: covering a cell changes both height and top colour', () => {
  const g = new StackGame();
  const s = play(g, g.initial(), [40, 41, 41]);
  assert.equal(s.heights[41], 2);
  assert.equal(s.board[41], BLACK);
  assert.equal(s.stacks[41 * 3], WHITE);
  assert.equal(s.stacks[41 * 3 + 1], BLACK);
  assert.equal(s.side, WHITE);
});

test('stack: only the top colour counts, and covering back restores the line', () => {
  const g = new StackGame();
  // Black builds 30-34, white covers 32, so the line is broken.
  const broken = play(g, g.initial(), [30, 0, 31, 1, 32, 2, 33, 32, 34]);
  assert.equal(broken.winner, 0);
  assert.equal(broken.heights[32], 2);
  assert.equal(broken.board[32], WHITE);

  // White plays elsewhere, black reclaims 32 on the third layer and wins.
  const won = play(g, broken, [5, 32]);
  assert.equal(won.winner, BLACK);
  assert.equal(won.heights[32], 3);
  assert.deepEqual(won.winLine.sort((a, b) => a - b), [30, 31, 32, 33, 34]);
});

test('stack: a full cell is illegal and excluded from legal moves', () => {
  const g = new StackGame();
  const s = play(g, g.initial(), [40, 0, 40, 1, 40]);
  assert.equal(s.heights[40], 3);
  assert.ok(!g.legalMoves(s).includes(40));
  assert.throws(() => g.apply(s, 40), /full/);
});

test('stack: incremental hash equals a recomputation from stacks', () => {
  const g = new StackGame();
  const s = play(g, g.initial(), [40, 41, 41, 40, 31]);
  const [h1, h2] = hashFromStacks(s.stacks, s.heights, g.z);
  assert.equal(s.h1, h1);
  assert.equal(s.h2, h2);
});

test('stack: search takes an immediate five on top', () => {
  const g = new StackGame();
  const s = play(g, g.initial(), [30, 0, 31, 1, 32, 2, 33, 3]);
  const search = new Searcher(g);
  const res = search.search(s, { maxDepth: 3, timeMs: 1500 });
  // Both ends of the four (29 and 34) complete a five; either is correct.
  assert.ok([29, 34].includes(res.move), `unexpected move ${res.move}`);
  assert.ok(res.score > 1e8);
});

test('grow: the playable square expands every eight stones', () => {
  const g = new GrowGame();
  let s = g.initial();
  assert.equal(g.activeSize(0), 7);
  assert.equal(g.legalMoves(s).length, 49);
  assert.throws(() => g.apply(s, 0), /Illegal grow/);

  s = play(g, s, [112, 113, 111, 97, 127, 98, 96]);
  assert.equal(s.moves, 7);
  assert.equal(g.activeSize(7), 7);
  assert.equal(g.legalMoves(s).length, 49 - 7);

  s = play(g, s, [128]);
  assert.equal(s.moves, 8);
  assert.equal(g.activeSize(8), 9);
  assert.equal(g.legalMoves(s).length, 81 - 8);
  assert.equal(g.inActive(83, 8), true);
  assert.equal(g.inActive(0, 8), false);
  assert.equal(g.nextGrowthAt(8), 16);
});

test('grow: five inside the active region still wins', () => {
  const g = new GrowGame();
  const s = play(g, g.initial(), [110, 96, 111, 97, 112, 98, 113, 99, 114]);
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 5);
  assert.deepEqual(s.winLine.sort((a, b) => a - b), [110, 111, 112, 113, 114]);
});

test('grow: hash after an odd number of stones matches recomputation', () => {
  const g = new GrowGame();
  const s = play(g, g.initial(), [112, 113, 111]);
  const [h1, h2] = hashBoard(s.board, g.z);
  assert.equal(s.h1, h1);
  assert.equal(s.h2, h2);
});

test('fog: enemies are visible only near the player last stone', () => {
  const g = new FogGame();
  const s = play(g, g.initial(), [112, 114, 113, 40]);
  assert.equal(s.lastB, 113);
  assert.equal(s.lastW, 40);
  assert.equal(g.isVisible(s, BLACK, 114), true, 'adjacent enemy should be visible');
  assert.equal(g.isVisible(s, BLACK, 40), false, 'distant enemy should be hidden');
  assert.equal(g.isVisible(s, BLACK, 112), true, 'own stone always visible');
});

test('fog: own stones stay visible even when far from the last move', () => {
  const g = new FogGame();
  const s = play(g, g.initial(), [0, 112, 100, 113]);
  assert.equal(g.isVisible(s, BLACK, 0), true);
  assert.equal(g.isVisible(s, BLACK, 112), false);
  assert.equal(g.isVisible(s, BLACK, 100), true);
});

test('fog: hash after an odd number of stones matches recomputation', () => {
  const g = new FogGame();
  const s = play(g, g.initial(), [112, 113, 111]);
  const [h1, h2] = hashBoard(s.board, g.z);
  assert.equal(s.h1, h1);
  assert.equal(s.h2, h2);
});

test('fog: fair mode masks enemies outside the AI vision', () => {
  const g = new FogGame({ rows: 15, cols: 15, fogRadius: 2, fairAI: true });
  // White at 40 lies 5 rows above black's last stone 113, so black cannot see it.
  const s = play(g, g.initial(), [112, 114, 113, 40]);
  assert.equal(s.side, BLACK);

  const view = g.aiView(s);
  assert.equal(view.board[40], 0, 'hidden enemy is blanked for evaluation');
  assert.equal(view.hidden[40], 1, 'but its cell stays marked');
  assert.equal(view.board[114], WHITE, 'visible enemy is kept');
  assert.equal(view.board[112], BLACK);
  assert.equal(view.board[113], BLACK);

  assert.ok(!g.legalMoves(view).includes(40), 'hidden cell cannot be played');
  assert.ok(!g.aiMoves(view).includes(40));
  const open = { ...view, hidden: null };
  assert.ok(g.legalMoves(open).includes(40), 'without the mask the cell looks empty');
  assert.throws(() => g.apply(view, 40), /Illegal fog move/);
  assert.notEqual(g.key(view), g.key(s), 'belief states hash apart from the real one');

  const full = new FogGame({ rows: 15, cols: 15, fogRadius: 2 });
  const visible = play(full, full.initial(), [112, 114, 113, 40]);
  assert.equal(full.aiView(visible), visible, 'omniscient mode searches the real state');
});

test('dynamic: rotate, shift and region swap maps are correct', () => {
  const g = new DynamicGame();
  const a = new Int8Array(g.cellCount);
  a[0] = BLACK;
  assert.equal(g.transform('rotate', a)[10], BLACK); // (0,0) -> (0,10)
  assert.equal(g.transform('shift', a)[12], BLACK); // (0,0) -> (1,1)
  assert.equal(g.transform('swap', a)[72], BLACK); // (0,0) -> (6,6)

  const b = new Int8Array(g.cellCount);
  b[72] = BLACK;
  assert.equal(g.transform('swap', b)[0], BLACK);
});

test('dynamic: transforms run every four stones in a three-step cycle', () => {
  const g = new DynamicGame();
  assert.equal(g.nextTransform(0).kind, 'rotate');
  assert.equal(g.nextTransform(4).kind, 'shift');
  assert.equal(g.nextTransform(8).kind, 'swap');
  assert.equal(g.nextTransform(12).kind, 'rotate');
  assert.equal(g.movesToTransform(5), 3);
});

test('dynamic: the fourth stone rotates the board and moves the marker', () => {
  const g = new DynamicGame();
  const s3 = play(g, g.initial(), [60, 59, 49]);
  const expected = s3.board.slice();
  expected[61] = WHITE;
  const s4 = g.apply(s3, 61);

  assert.deepEqual([...s4.board], [...g.transform('rotate', expected)]);
  assert.equal(s4.lastTransform.kind, 'rotate');
  assert.equal(s4.lastMove, g.transforms[0].map[61]);
  assert.equal(s4.side, BLACK);

  const [h1, h2] = hashBoard(s4.board, g.z);
  assert.equal(s4.h1, h1);
  assert.equal(s4.h2, h2);
});

test('dynamic: occupied cells are illegal', () => {
  const g = new DynamicGame();
  const s = play(g, g.initial(), [60, 59]);
  assert.throws(() => g.apply(s, 60), /Illegal dynamic move/);
});

test('dynamic: a transform that would gift the opponent five is cancelled', () => {
  const g = new DynamicGame();
  const base = g.initial();
  const board = base.board;
  const at = (r, c) => r * g.cols + c;

  // White owns (0,0..3) and (6,5). The 12th stone triggers the swap, which
  // moves (0,0..3) to (6,6..9) and would complete a white five in row 6.
  for (const [r, c] of [[0, 0], [0, 1], [0, 2], [0, 3], [6, 5]]) board[at(r, c)] = WHITE;
  // Six black stones in the bottom-left corner; none line up to five.
  for (const [r, c] of [[8, 0], [8, 1], [9, 0], [9, 1], [10, 0], [10, 1]]) board[at(r, c)] = BLACK;
  const s = { ...base, side: BLACK, moves: 11 };

  const move = at(0, 10);
  const out = g.apply(s, move);

  assert.equal(out.moves, 12);
  assert.equal(out.lastTransform.kind, 'cancel');
  assert.equal(out.lastMove, move);
  assert.equal(out.winner, 0);
  assert.equal(out.side, WHITE);

  const expected = board.slice();
  expected[move] = BLACK;
  assert.deepEqual([...out.board], [...expected], 'board keeps the pre-swap layout');
  assert.equal(out.board[at(6, 5)], WHITE, 'white four is not promoted to five');
});

test('perft: opening branching for the new variants', () => {
  const stack = new StackGame();
  assert.equal(perft(stack, stack.initial(), 1), 81);
  assert.equal(perft(stack, stack.initial(), 2), 81 * 81);

  const grow = new GrowGame();
  assert.equal(perft(grow, grow.initial(), 1), 49);

  const fog = new FogGame();
  assert.equal(perft(fog, fog.initial(), 1), 225);

  const dynamic = new DynamicGame();
  assert.equal(perft(dynamic, dynamic.initial(), 1), 121);
});

test('dynamic: the toroidal shift can join stones across the edge', () => {
  const g = new DynamicGame();
  const board = new Int8Array(g.cellCount);
  for (const c of [0, 1, 2, 3, 10]) board[5 * 11 + c] = BLACK;
  const moved = g.transform('shift', board);
  assert.deepEqual([...moved.slice(66, 77)], [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0]);
});
