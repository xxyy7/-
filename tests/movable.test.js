import test from 'node:test';
import assert from 'node:assert/strict';

import { MovableGame } from '../src/variants/movable.js';
import { hashFromBoard, hashKey } from '../src/core/zobrist.js';
import { BLACK, WHITE, DRAW } from '../src/core/game.js';
import { play } from './helpers.js';

const C = (g, r, c) => r * g.cols + c;

/**
 * Build a movable position directly. The engine only needs board/side plus the
 * bookkeeping fields, so tests can jump straight to interesting shapes.
 */
function makePosition(g, stones, side, extra = {}) {
  const board = new Int8Array(g.cellCount);
  for (const [cell, color] of stones) board[cell] = color;
  const [h1, h2] = hashFromBoard(board, g.z, side);
  return {
    board,
    side,
    moves: stones.length,
    winner: 0,
    winLine: [],
    lastMove: -1,
    lastFrom: -1,
    frozen: [0, 0, 0],
    stock: [0, g.stockEach, g.stockEach],
    noPlace: 0,
    rep: null,
    h1,
    h2,
    ...extra,
  };
}

test('movable: black opens anywhere but the centre, with a full stock', () => {
  const g = new MovableGame();
  const s = g.initial();
  assert.deepEqual(s.stock, [0, 20, 20]);
  assert.equal(g.legalMoves(s).length, 224);
  assert.ok(!g.legalMoves(s).includes(g.center));
  assert.throws(() => g.apply(s, g.center), /Illegal movable move/);

  const after = g.apply(s, C(g, 7, 8));
  assert.equal(after.side, WHITE);
  assert.deepEqual(after.stock, [0, 19, 20]);
  assert.equal(after.board[C(g, 7, 8)], BLACK);
  assert.equal(after.noPlace, 0);
});

test('movable: a stone slides one or two clear points and then freezes', () => {
  const g = new MovableGame();
  let s = play(g, g.initial(), [C(g, 7, 8)]);
  s = play(g, s, [0]);

  const from = C(g, 7, 8);
  const to = C(g, 7, 10);
  s = g.apply(s, g.encodeMove(from, to));
  assert.equal(s.board[from], 0);
  assert.equal(s.board[to], BLACK);
  assert.equal(s.lastFrom, from);
  assert.equal(s.lastMove, to);
  assert.equal(s.frozen[BLACK], to, 'the moved stone is marked');
  assert.equal(s.noPlace, 1);
  assert.equal(g.moveLabel(g.encodeMove(from, to)), 'I8→K8');

  s = play(g, s, [1]);
  assert.equal(s.side, BLACK);
  // On black's next turn the same stone may not move, so no move starts at it.
  const movesFromStone = g
    .legalMoves(s)
    .filter((m) => !g.isPlace(m) && g.decodeMove(m).from === to);
  assert.equal(movesFromStone.length, 0);
  assert.equal(g.isLegalMove(s, g.encodeMove(to, from)), false);
  assert.equal(g.moveDests(s, to).length, 0);
});

test('movable: stones cannot jump over an occupied point', () => {
  const g = new MovableGame();
  const s = makePosition(
    g,
    [
      [C(g, 7, 8), BLACK],
      [C(g, 7, 9), WHITE],
    ],
    BLACK
  );
  const dests = g.moveDests(s, C(g, 7, 8));
  assert.ok(dests.includes(C(g, 7, 7)));
  assert.ok(!dests.includes(C(g, 7, 9)), 'occupied point');
  assert.ok(!dests.includes(C(g, 7, 10)), 'cannot jump the blocker');
});

test('movable: five after a slide wins and names the line', () => {
  const g = new MovableGame();
  const s = makePosition(
    g,
    [
      [C(g, 7, 3), BLACK],
      [C(g, 7, 4), BLACK],
      [C(g, 7, 5), BLACK],
      [C(g, 7, 6), BLACK],
      [C(g, 6, 6), BLACK],
      [C(g, 0, 0), WHITE],
      [C(g, 0, 1), WHITE],
      [C(g, 0, 2), WHITE],
      [C(g, 0, 3), WHITE],
      [C(g, 0, 4), WHITE],
    ],
    BLACK
  );
  const move = g.encodeMove(C(g, 6, 6), C(g, 7, 7));
  assert.ok(g.isLegalMove(s, move));
  const out = g.apply(s, move);
  assert.equal(out.winner, BLACK);
  assert.deepEqual(out.winLine, [C(g, 7, 3), C(g, 7, 4), C(g, 7, 5), C(g, 7, 6), C(g, 7, 7)]);
});

test('movable: 60 plies without a placement is a draw', () => {
  const g = new MovableGame();
  const s = makePosition(g, [[C(g, 7, 7), BLACK]], BLACK, {
    stock: [0, 0, 0],
    noPlace: 59,
  });
  assert.ok(g.legalMoves(s).every((m) => !g.isPlace(m)), 'only slides remain');
  const out = g.apply(s, g.encodeMove(C(g, 7, 7), C(g, 7, 8)));
  assert.equal(out.noPlace, 60);
  assert.equal(out.winner, DRAW);
});

test('movable: threefold repetition is a draw', () => {
  const g = new MovableGame();
  const b1 = C(g, 5, 5);
  const b2 = C(g, 5, 7);
  const w1 = C(g, 9, 5);
  const w2 = C(g, 9, 7);
  const start = makePosition(
    g,
    [
      [b1, BLACK],
      [b2, BLACK],
      [w1, WHITE],
      [w2, WHITE],
    ],
    BLACK,
    { stock: [0, 0, 0] }
  );
  // Count the starting position as the first occurrence.
  start.rep = { key: hashKey(start.h1, start.h2), prev: null };

  // Two stones per side shuffle one point toward each other and back; each
  // side alternates which stone it moves, honouring the freeze rule.
  const cycle = [
    [b1, C(g, 6, 5)],
    [w1, C(g, 8, 5)],
    [b2, C(g, 6, 7)],
    [w2, C(g, 8, 7)],
    [C(g, 6, 5), b1],
    [C(g, 8, 5), w1],
    [C(g, 6, 7), b2],
    [C(g, 8, 7), w2],
  ];
  let s = start;
  for (let round = 0; round < 2; round++) {
    for (const [from, to] of cycle) {
      s = g.apply(s, g.encodeMove(from, to));
    }
  }
  assert.equal(s.noPlace, 16);
  assert.equal(s.winner, DRAW);
  assert.equal(s.moves, start.moves + 16);
});

test('movable: an empty stock leaves only slides, and labels stay readable', () => {
  const g = new MovableGame();
  const s = makePosition(g, [[C(g, 7, 7), BLACK]], BLACK, { stock: [0, 0, 0] });
  const moves = g.legalMoves(s);
  assert.ok(moves.length > 0);
  assert.ok(moves.every((m) => !g.isPlace(m)));
  assert.equal(g.moveLabel(g.encodeMove(C(g, 7, 7), C(g, 6, 6))), 'H8→G7');
  assert.equal(g.moveLabel(C(g, 7, 7)), 'H8');
});

test('movable: a long game with placements is not cut off at cellCount plies', () => {
  const g = new MovableGame({ rows: 9, cols: 9, stock: 8 });
  const s = makePosition(g, [[C(g, 4, 4), BLACK], [C(g, 0, 0), WHITE]], BLACK, {
    moves: 80,
    noPlace: 10,
  });
  assert.equal(g.apply(s, C(g, 4, 6)).winner, 0);
});
