import test from 'node:test';
import assert from 'node:assert/strict';

import { WuxingGame, ELEMENTS, GEN, KE, PROTECT } from '../src/variants/wuxing.js';
import { BLACK, WHITE, DRAW } from '../src/core/game.js';

const C = (g, r, c) => r * g.cols + c;

/**
 * Build a wuxing position directly. The engine only needs board/attr/side and
 * the bookkeeping fields, so tests can jump straight to interesting shapes.
 */
function position(g, stones, side, extra = {}) {
  const board = new Int8Array(g.cellCount);
  const attr = new Int8Array(g.cellCount).fill(-1);
  const used = new Int8Array(10);
  for (const [cell, color, a] of stones) {
    board[cell] = color;
    attr[cell] = a;
    used[(color - 1) * 5 + a]++;
  }
  return {
    board,
    attr,
    side,
    phase: 0,
    turn: 12,
    moves: stones.length,
    winner: 0,
    winLine: [],
    fiveLine: [],
    fiveOwner: 0,
    lastMove: -1,
    lastAttrPlayed: -1,
    lastAttr: [-1, -1, -1],
    fallback: [0, 2, 2],
    used,
    captured: [],
    h1: 0x12345678,
    h2: 0x9abcdef0,
    ...extra,
  };
}

const fiveCells = (g, r, c0) => [0, 1, 2, 3, 4].map((i) => C(g, r, c0 + i));

test('wuxing: every cell offers five elements on the empty board', () => {
  const g = new WuxingGame();
  const s = g.initial();
  assert.equal(s.board.length, 225);
  assert.equal(g.legalMoves(s).length, 225 * 5);
  assert.equal(g.stockOf(s, BLACK, 0), 7);
  assert.equal(s.fallback[BLACK], 2);

  const move = g.encode(C(g, 7, 7), 0);
  const after = g.apply(s, move);
  assert.equal(after.side, WHITE);
  assert.equal(after.board[C(g, 7, 7)], BLACK);
  assert.equal(after.attr[C(g, 7, 7)], 0);
  assert.equal(after.lastAttrPlayed, 0);
  assert.equal(g.stockOf(after, BLACK, 0), 6);
  assert.equal(after.turn, 1);

  assert.deepEqual(g.decode(move), { cell: C(g, 7, 7), attr: 0, kind: 'place' });
  assert.equal(g.moveLabel(move), '木 H8');
});

test('wuxing: after three turns a stone must touch a different element', () => {
  const g = new WuxingGame();
  const stone = C(g, 7, 7);
  const s = position(g, [[stone, BLACK, 1]], BLACK, { turn: 3 });
  const far = C(g, 0, 0);
  const near = C(g, 7, 8);

  assert.equal(g.isLegalMove(s, g.encode(far, 0)), false);
  assert.equal(g.isLegalMove(s, g.encode(near, 0)), true);
  assert.equal(g.isLegalMove(s, g.encode(near, 1)), false, 'same element is not adjacent');
});

test('wuxing: the same element cannot be played twice in a row', () => {
  const g = new WuxingGame();
  const s = position(g, [[C(g, 7, 7), BLACK, 1]], BLACK, {
    turn: 12,
    lastAttr: [-1, 0, -1],
  });
  const near = C(g, 7, 8);
  assert.equal(g.isLegalMove(s, g.encode(near, 0)), false);
  assert.equal(g.isLegalMove(s, g.encode(near, 2)), true);
});

test('wuxing: casual keeps unlimited stock and drops the repeat ban', () => {
  const g = new WuxingGame({ variant: 'casual' });
  const s = position(g, [[C(g, 7, 7), BLACK, 1]], BLACK, {
    turn: 12,
    lastAttr: [-1, 0, -1],
  });
  s.used[(BLACK - 1) * 5 + 0] = 7;
  assert.equal(g.stockOf(s, BLACK, 0), Infinity);
  assert.equal(g.isLegalMove(s, g.encode(C(g, 7, 8), 0)), true);
});

test('wuxing: a generating five wins immediately', () => {
  const g = new WuxingGame();
  const base = C(g, 7, 3);
  const stones = [];
  for (let i = 0; i < 4; i++) stones.push([base + i, BLACK, i]); // 木 火 土 金
  const s = position(g, stones, BLACK);
  const move = g.encode(C(g, 7, 7), 4); // 水 completes 木→火→土→金→水
  assert.ok(g.isLegalMove(s, move));
  const out = g.apply(s, move);
  assert.equal(out.winner, BLACK);
  assert.deepEqual(out.winLine, fiveCells(g, 7, 3));
  assert.equal(out.phase, 0);
});

test('wuxing: an ordinary five starts a break turn that can be answered', () => {
  const g = new WuxingGame();
  const row = C(g, 7, 3);
  const s = position(
    g,
    [
      [row, BLACK, 1],
      [row + 1, BLACK, 0],
      [row + 2, BLACK, 1],
      [row + 3, BLACK, 0],
      [C(g, 6, 7), BLACK, 2], // support so the fifth wood may touch a different element
    ],
    BLACK
  );
  const out = g.apply(s, g.encode(C(g, 7, 7), 0));
  assert.equal(out.winner, 0);
  assert.equal(out.phase, 2);
  assert.equal(out.side, WHITE);
  assert.equal(out.fiveOwner, BLACK);
  assert.equal(out.fiveLine.length, 5);

  const breakMove = g.encode(C(g, 7, 8), 3, 'break'); // metal overcomes wood
  assert.ok(g.isLegalMove(out, breakMove));
  assert.equal(g.moveLabel(breakMove), '破 金 I8');
  const broken = g.apply(out, breakMove);
  assert.equal(broken.winner, 0);
  assert.equal(broken.side, BLACK);
  assert.equal(broken.phase, 0);
  assert.deepEqual(broken.fiveLine, []);
  assert.equal(broken.board[C(g, 7, 7)], 0, 'the five stone is captured');
});

test('wuxing: a break that removes no five stone is illegal', () => {
  const g = new WuxingGame();
  const row = C(g, 7, 3);
  const s = position(
    g,
    [
      [row, BLACK, 1],
      [row + 1, BLACK, 0],
      [row + 2, BLACK, 1],
      [row + 3, BLACK, 0],
      [C(g, 6, 7), BLACK, 2],
    ],
    BLACK
  );
  const out = g.apply(s, g.encode(C(g, 7, 7), 0));
  // Metal far from the five: legal adjacency, but it captures nothing.
  const far = g.encode(C(g, 0, 0), 3, 'break');
  assert.equal(g.isLegalMove(out, far), false);
});

test('wuxing: a fully protected five simply wins', () => {
  const g = new WuxingGame();
  const row = C(g, 7, 3);
  const stones = [];
  for (let i = 0; i < 4; i++) stones.push([row + i, BLACK, 0]);
  // Wood is protected by water; alternate above/below to avoid a water five.
  stones.push([C(g, 6, 3), BLACK, 4]);
  stones.push([C(g, 8, 4), BLACK, 4]);
  stones.push([C(g, 6, 5), BLACK, 4]);
  stones.push([C(g, 8, 6), BLACK, 4]);
  stones.push([C(g, 6, 7), BLACK, 4]); // this one also protects the fifth stone

  const s = position(g, stones, BLACK);
  assert.ok(g.isProtected(s.board, s.attr, row));
  assert.ok(g.isProtected(s.board, s.attr, C(g, 7, 7)) === false);
  const out = g.apply(s, g.encode(C(g, 7, 7), 0));
  assert.equal(out.winner, BLACK);
  assert.deepEqual(out.winLine, fiveCells(g, 7, 3));
  assert.equal(out.phase, 0);
});

test('wuxing: a breaker who makes a generating five wins on the spot', () => {
  const g = new WuxingGame();
  const blackFive = fiveCells(g, 1, 3);
  const stones = blackFive.map((cell) => [cell, BLACK, 0]);
  const row = C(g, 7, 3);
  for (let i = 0; i < 4; i++) stones.push([row + i, WHITE, i]);
  const s = position(g, stones, WHITE, {
    phase: 2,
    fiveLine: blackFive,
    fiveOwner: BLACK,
  });
  const move = g.encode(C(g, 7, 7), 4, 'break');
  assert.ok(g.isLegalMove(s, move));
  const out = g.apply(s, move);
  assert.equal(out.winner, WHITE);
  assert.deepEqual(out.winLine, fiveCells(g, 7, 3));
});

test('wuxing: three of one element grant an extra placement with another element', () => {
  const g = new WuxingGame();
  const row = C(g, 7, 3);
  const s = position(
    g,
    [
      [row, BLACK, 0],
      [row + 1, BLACK, 0],
      [C(g, 6, 5), BLACK, 2], // different element lets the third wood touch it
    ],
    BLACK,
    { turn: 8 }
  );
  const out = g.apply(s, g.encode(C(g, 7, 5), 0));
  assert.equal(out.winner, 0);
  assert.equal(out.phase, 1);
  assert.equal(out.side, BLACK);
  assert.equal(out.lastAttrPlayed, 0);
  assert.ok(out.moves === s.moves + 1);

  const extras = g.legalMoves(out);
  assert.ok(extras.length > 0);
  assert.ok(extras.every((m) => g.decode(m).kind === 'extra'));
  assert.ok(extras.every((m) => g.decode(m).attr !== 0));
  assert.equal(g.isLegalMove(out, g.encode(C(g, 0, 0), 0, 'extra')), false);

  const after = g.apply(out, g.encode(C(g, 0, 0), 1, 'extra'));
  assert.equal(after.side, WHITE);
  assert.equal(after.phase, 0);
  assert.equal(after.turn, out.turn, 'the bonus stone belongs to the same turn');
  assert.equal(after.board[0], BLACK);
});

test('wuxing: blitz turns three of a kind into an immediate win', () => {
  const g = new WuxingGame({ variant: 'blitz' });
  const row = C(g, 7, 3);
  const s = position(
    g,
    [
      [row, BLACK, 0],
      [row + 1, BLACK, 0],
      [C(g, 6, 5), BLACK, 2],
    ],
    BLACK,
    { turn: 8 }
  );
  const out = g.apply(s, g.encode(C(g, 7, 5), 0));
  assert.equal(out.winner, BLACK);
  assert.equal(out.phase, 0);
});

test('wuxing: competitive keeps the repeat ban on the break turn', () => {
  const five = fiveCells(new WuxingGame(), 7, 3);
  const build = (variant) => {
    const g = new WuxingGame({ variant });
    const stones = five.map((cell) => [cell, BLACK, 0]);
    const s = position(g, stones, WHITE, {
      phase: 2,
      fiveLine: five,
      fiveOwner: BLACK,
      lastAttr: [-1, -1, 3],
    });
    return { g, s, move: g.encode(C(g, 7, 8), 3, 'break') };
  };
  const std = build('standard');
  const comp = build('competitive');
  assert.ok(std.g.isLegalMove(std.s, std.move), 'standard ignores the repeat ban');
  assert.equal(comp.g.isLegalMove(comp.s, comp.move), false, 'competitive keeps it');
  // Another element cannot capture wood, so competitive has no break at all.
  assert.deepEqual(comp.g.legalMoves(comp.s), []);
});

test('wuxing: when nothing is legal a free drop spends one of two fallbacks', () => {
  const g = new WuxingGame({ rows: 3, cols: 3 });
  const stones = [
    [0, BLACK, 1],
    [3, BLACK, 1],
    [6, BLACK, 1],
    [8, BLACK, 1],
    [2, WHITE, 1],
    [5, WHITE, 1],
    [7, WHITE, 1],
  ];
  const s = position(g, stones, BLACK, { turn: 8 });
  // Black only has fire left, and every empty point is surrounded by fire.
  s.used[(BLACK - 1) * 5 + 0] = 7;
  for (const a of [2, 3, 4]) s.used[(BLACK - 1) * 5 + a] = 7;

  assert.equal(g.normalPlaceMoves(s).length, 0);
  const legal = g.legalMoves(s);
  assert.equal(legal.length, 2);
  assert.ok(legal.every((m) => g.decode(m).kind === 'free'));

  const free = g.encode(1, 1, 'free');
  assert.ok(g.isLegalMove(s, free));
  const out = g.apply(s, free);
  assert.equal(out.board[1], BLACK);
  assert.equal(out.fallback[BLACK], 1);
  assert.equal(out.side, WHITE);

  const spent = position(g, stones, BLACK, { turn: 8, fallback: [0, 0, 0] });
  spent.used[(BLACK - 1) * 5 + 0] = 7;
  for (const a of [2, 3, 4]) spent.used[(BLACK - 1) * 5 + a] = 7;
  assert.deepEqual(g.legalMoves(spent), []);
  assert.equal(g.hasAnyMove(spent), false);
});

test('wuxing: overcoming removes adjacent unprotected enemies simultaneously', () => {
  const g = new WuxingGame();
  const s = position(
    g,
    [
      [C(g, 7, 8), WHITE, 0],
      [C(g, 6, 7), WHITE, 0],
      [C(g, 8, 7), WHITE, 0],
      [C(g, 9, 7), WHITE, 4], // water below protects only the wood above it
    ],
    BLACK
  );
  assert.ok(g.isProtected(s.board, s.attr, C(g, 8, 7)));
  const out = g.apply(s, g.encode(C(g, 7, 7), 3)); // metal overcomes wood
  assert.equal(out.captured.length, 2);
  assert.equal(out.board[C(g, 7, 8)], 0);
  assert.equal(out.board[C(g, 6, 7)], 0);
  assert.equal(out.board[C(g, 8, 7)], WHITE, 'protected stone survives');
});

test('wuxing: the element tables match the stated cycles', () => {
  assert.deepEqual(ELEMENTS, ['木', '火', '土', '金', '水']);
  assert.deepEqual(GEN, [1, 2, 3, 4, 0]);
  assert.deepEqual(KE, [2, 3, 4, 0, 1]);
  assert.deepEqual(PROTECT, [4, 0, 1, 2, 3]);
});

test('wuxing: encodeFor picks the right move kind for each phase', () => {
  const g = new WuxingGame();
  const normal = position(g, [[C(g, 7, 7), BLACK, 1]], BLACK, { turn: 12 });
  assert.equal(g.decode(g.encodeFor(normal, C(g, 7, 8), 0)).kind, 'place');

  const extra = { ...normal, phase: 1, side: BLACK, lastAttrPlayed: 1 };
  assert.equal(g.decode(g.encodeFor(extra, C(g, 7, 8), 0)).kind, 'extra');

  const five = fiveCells(g, 7, 3);
  const brk = position(g, five.map((c) => [c, BLACK, 0]), WHITE, {
    phase: 2,
    fiveLine: five,
    fiveOwner: BLACK,
  });
  assert.equal(g.decode(g.encodeFor(brk, C(g, 7, 8), 3)).kind, 'break');

  const tiny = new WuxingGame({ rows: 3, cols: 3 });
  const stones = [
    [0, BLACK, 1],
    [3, BLACK, 1],
    [6, BLACK, 1],
    [8, BLACK, 1],
    [2, WHITE, 1],
    [5, WHITE, 1],
    [7, WHITE, 1],
  ];
  const freeState = position(tiny, stones, BLACK, { turn: 8 });
  freeState.used[(BLACK - 1) * 5 + 0] = 7;
  for (const a of [2, 3, 4]) freeState.used[(BLACK - 1) * 5 + a] = 7;
  assert.equal(tiny.decode(tiny.encodeFor(freeState, 1, 1)).kind, 'free');
});

test('wuxing: the Zobrist key separates side, phase and last element', () => {
  const g = new WuxingGame();
  const base = position(g, [[C(g, 7, 7), BLACK, 0]], BLACK);
  const a = g.key(base);
  const b = g.key({ ...base, side: WHITE });
  const c = g.key({ ...base, phase: 2, fiveLine: fiveCells(g, 7, 3) });
  const d = g.key({ ...base, lastAttr: [-1, 2, -1] });
  assert.notEqual(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, d);
});

test('wuxing: the AI ranks an immediate generating five first', () => {
  const g = new WuxingGame();
  const base = C(g, 7, 3);
  const stones = [];
  for (let i = 0; i < 4; i++) stones.push([base + i, BLACK, i]);
  const s = position(g, stones, BLACK);
  const win = g.encode(C(g, 7, 7), 4);
  const moves = g.aiMoves(s);
  assert.ok(moves.includes(win));
  assert.ok(moves.every((m) => g.isLegalMove(s, m)));
  assert.ok(g.orderScore(s, win) > 5e8);
});

test('wuxing: the table key uses more than 32 bits', () => {
  const g = new WuxingGame();
  const s = g.initial();
  const keys = g.legalMoves(s).map((m) => g.key(g.apply(s, m)));
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.every((k) => Number.isSafeInteger(k) && k >= 0));
  assert.ok(keys.some((k) => k > 2 ** 40));
});
