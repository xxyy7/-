import test from 'node:test';
import assert from 'node:assert/strict';

import { SphereGame } from '../src/variants/sphere.js';
import { HexGame } from '../src/variants/hex.js';
import { OctagonGame } from '../src/variants/octagon.js';
import { ClassicGame } from '../src/variants/classic.js';
import { GravityGame } from '../src/variants/gravity.js';
import { SpinGame } from '../src/variants/spin.js';
import { StackGame } from '../src/variants/stack.js';
import { GrowGame } from '../src/variants/grow.js';
import { FogGame } from '../src/variants/fog.js';
import { DynamicGame } from '../src/variants/dynamic.js';
import { BLACK } from '../src/core/game.js';
import { hashBoard, mulberry32 } from '../src/core/zobrist.js';
import { Searcher } from '../src/core/search.js';
import { play } from './helpers.js';

test('sphere: poles extend diagonal lines, not only meridians', () => {
  const g = new SphereGame({ rows: 7, cols: 10, win: 5 });
  // North pole + diagonal (0,2),(1,3),(2,4),(3,5).
  let s = play(g, g.initial(), [g.poleN, 40, 2, 41, 13, 42, 24, 43]);
  assert.equal(s.winner, 0);
  s = g.apply(s, 35);
  assert.equal(s.winner, BLACK);
  assert.deepEqual(s.winLine, [g.poleN, 2, 13, 24, 35]);

  // The pole itself may complete the same diagonal when played last.
  s = play(g, g.initial(), [2, 40, 13, 41, 24, 42, 35, 43]);
  assert.equal(s.winner, 0);
  s = g.apply(s, g.poleN);
  assert.equal(s.winner, BLACK);
  assert.ok(s.winLine.includes(g.poleN));

  // South pole mirrors the rule along the bottom ring.
  s = play(g, g.initial(), [g.poleS, 0, 62, 1, 51, 2, 40, 3]);
  assert.equal(s.winner, 0);
  s = g.apply(s, 39);
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 5);
  assert.ok(s.winLine.includes(g.poleS));
});

test('sphere: antipodal meridians join into one great circle through a pole', () => {
  const g = new SphereGame({ rows: 7, cols: 10, win: 5 });

  // North pole + two stones on column 2 + two on the antipodal column 7.
  let s = play(g, g.initial(), [g.poleN, 40, 2, 41, 12, 42, 7, 43]);
  assert.equal(s.winner, 0);
  s = g.apply(s, 17); // row 1 of column 7
  assert.equal(s.winner, BLACK);
  assert.deepEqual(
    s.winLine.slice().sort((a, b) => a - b),
    [g.poleN, 2, 7, 12, 17].sort((a, b) => a - b)
  );

  // The pole itself may be the last stone of such a line.
  s = play(g, g.initial(), [2, 40, 12, 41, 7, 42, 17, 43]);
  assert.equal(s.winner, 0);
  s = g.apply(s, g.poleN);
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 5);

  // South pole mirrors it along the bottom ring (rows 5 and 6).
  s = play(g, g.initial(), [g.poleS, 40, 62, 41, 52, 42, 67, 43]);
  assert.equal(s.winner, 0);
  s = g.apply(s, 57);
  assert.equal(s.winner, BLACK);
  assert.ok(s.winLine.includes(g.poleS));
});

test('sphere: five across the date line wins', () => {
  const g = new SphereGame({ rows: 7, cols: 10, win: 5 });
  assert.equal(g.cellCount, 72);
  assert.equal(g.legalMoves(g.initial()).length, 72);

  const s = play(g, g.initial(), [
    38, 0, 39, 1, 30, 2, 31, 3, 32,
  ]);
  assert.equal(s.winner, BLACK);
  assert.deepEqual(
    s.winLine.slice().sort((a, b) => a - b),
    [30, 31, 32, 38, 39]
  );
  assert.equal(g.moveLabel(30), 'A4');
});

test('sphere: poles are playable and extend meridian lines', () => {
  const g = new SphereGame({ rows: 7, cols: 10, win: 5 });
  assert.equal(g.poleN, 70);
  assert.equal(g.poleS, 71);
  assert.equal(g.moveLabel(g.poleN), '北极');
  assert.equal(g.moveLabel(g.poleS), '南极');

  // North pole plus four stones on the first ring finishes a meridian.
  let s = play(g, g.initial(), [g.poleN, 40, 2, 41, 12, 42, 22, 43]);
  assert.equal(s.winner, 0);
  s = g.apply(s, 32); // 5th black stone in column 2
  assert.equal(s.winner, BLACK);
  assert.deepEqual(s.winLine, [g.poleN, 2, 12, 22, 32]);

  // The pole already on the board joins a meridian finished lower down.
  s = play(g, g.initial(), [g.poleN, 40, 5, 41, 15, 42, 25, 43]);
  assert.equal(s.winner, 0);
  s = g.apply(s, 35);
  assert.equal(s.winner, BLACK);
  assert.deepEqual(s.winLine, [g.poleN, 5, 15, 25, 35]);

  // A pole is a legal candidate next to an occupied top ring.
  const t = play(g, g.initial(), [0]);
  assert.ok(g.aiMoves(t).includes(g.poleN));
});

test('sphere: meridian and wrapped diagonal lines are detected', () => {
  const g = new SphereGame({ rows: 7, cols: 10, win: 4 });
  // Vertical line in column 8.
  let s = play(g, g.initial(), [18, 0, 28, 1, 38, 2, 48]);
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 4);

  // Diagonal that wraps: (3,8),(4,9),(5,0),(6,1).
  s = play(g, g.initial(), [38, 0, 49, 1, 50, 2, 61]);
  assert.equal(s.winner, BLACK);
});

test('sphere: occupied cells are illegal and the hash stays consistent', () => {
  const g = new SphereGame();
  const s = play(g, g.initial(), [50, 51, 52]);
  assert.throws(() => g.apply(s, 50), /Illegal sphere move/);
  const [h1, h2] = hashBoard(s.board, g.z);
  assert.equal(s.h1, h1);
  assert.equal(s.h2, h2);
  assert.ok(g.windows.length > 0);
  assert.ok(g.windows.every((w) => w.length === g.win));
});

test('sphere: search finds an immediate five across the seam', () => {
  const g = new SphereGame({ rows: 7, cols: 10, win: 5 });
  const s = play(g, g.initial(), [38, 0, 39, 1, 30, 2, 31, 3]);
  const res = new Searcher(g).search(s, { maxDepth: 2, timeMs: 2000 });
  assert.ok([32, 37].includes(res.move), `unexpected move ${res.move}`);
  assert.ok(res.score > 1e8);
});

test('hex: the board has the right number of cells and six-line wins', () => {
  const g = new HexGame({ radius: 4, win: 5 });
  assert.equal(g.cellCount, 61);
  assert.equal(g.indexOf(0, 0), 30);
  assert.equal(g.indexOf(5, 0), -1);
  assert.equal(g.legalMoves(g.initial()).length, 61);

  // Black runs along +q through the centre.
  const center = g.indexOf(0, 0);
  const moves = [
    center,
    g.indexOf(0, 3),
    g.indexOf(1, 0),
    g.indexOf(1, 2),
    g.indexOf(2, 0),
    g.indexOf(2, 1),
    g.indexOf(3, 0),
    g.indexOf(3, -1),
    g.indexOf(4, 0),
  ];
  const s = play(g, g.initial(), moves);
  assert.equal(s.winner, BLACK);
  assert.deepEqual(
    s.winLine.slice().sort((a, b) => a - b),
    [center, g.indexOf(1, 0), g.indexOf(2, 0), g.indexOf(3, 0), g.indexOf(4, 0)]
  );
  assert.equal(g.moveLabel(center), '+0+0');
});

test('hex: near lists and order scores keep candidate moves on the board', () => {
  const g = new HexGame({ radius: 3, win: 4 });
  const s = play(g, g.initial(), [g.indexOf(0, 0), g.indexOf(0, 1)]);
  const moves = g.aiMoves(s);
  assert.ok(moves.length > 0);
  assert.ok(moves.every((m) => m >= 0 && m < g.cellCount));
  assert.ok(moves.includes(g.indexOf(1, 0)));
  assert.throws(() => g.apply(s, g.indexOf(0, 0)), /Illegal hex move/);
});

test('octagon: corners are removed and five in a row still wins', () => {
  const g = new OctagonGame({ size: 11, cut: 2, win: 5 });
  assert.equal(g.cellCount, 121);
  assert.equal(g.playable, 121 - 4 * 4);
  assert.equal(g.valid[0], 0);
  assert.throws(() => g.apply(g.initial(), 0), /Illegal octagon move/);

  const row = 5;
  const moves = [];
  for (let c = 1; c <= 5; c++) {
    moves.push(row * 11 + c);
    if (c < 5) moves.push(0 * 11 + 4 + c);
  }
  const s = play(g, g.initial(), moves.slice(0, 9));
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 5);
});

test('octagon: windows never leave the octagon', () => {
  const g = new OctagonGame({ size: 9, cut: 3, win: 4 });
  assert.ok(g.windows.length > 0);
  assert.ok(g.windows.every((w) => w.every((cell) => g.valid[cell])));
  const s = play(g, g.initial(), [40, 4, 41]);
  assert.throws(() => g.apply(s, 4), /Illegal octagon move/);
});

test('octagon: a line reflects off a chamfer and can win as a bent five', () => {
  const g = new OctagonGame({ size: 11, cut: 2, win: 5 });
  // (0,5)(0,6)(0,7)(0,8) runs into the removed top-right corner, mirrors
  // downward at the chamfer and continues at (1,8).
  const line = [
    [0, 5],
    [0, 6],
    [0, 7],
    [0, 8],
    [1, 8],
  ].map(([r, c]) => r * g.cols + c);
  assert.ok(g.windows.some((w) => w.length === 5 && w.every((cell, i) => cell === line[i])));

  const s = play(g, g.initial(), [
    line[0], 10 * 11 + 5,
    line[1], 10 * 11 + 6,
    line[2], 10 * 11 + 7,
    line[3], 10 * 11 + 8,
    line[4],
  ]);
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 5);
  assert.deepEqual(s.winLine.slice().sort((a, b) => a - b), line.slice().sort((a, b) => a - b));
  assert.notEqual(Math.floor(s.winLine[0] / 11), Math.floor(s.winLine[4] / 11), 'the five bends');
});

test('parameters: rectangular boards keep rows and cols independent', () => {
  const classic = new ClassicGame({ rows: 9, cols: 15, win: 5 });
  assert.equal(classic.cellCount, 135);
  assert.equal(classic.legalMoves(classic.initial()).length, 135);
  const s = play(classic, classic.initial(), [60, 0, 61, 1, 62, 2, 63, 3, 64]);
  assert.equal(s.winner, BLACK);
  assert.equal(s.winLine.length, 5);

  const gravity = new GravityGame({ rows: 10, cols: 12, win: 5 });
  assert.equal(gravity.legalMoves(gravity.initial()).length, 12);
  const gs = gravity.apply(gravity.initial(), 11);
  assert.equal(gs.lastMove, 9 * 12 + 11);

  const fog = new FogGame({ rows: 9, cols: 13, win: 5, fogRadius: 2 });
  assert.equal(fog.rows, 9);
  assert.equal(fog.cols, 13);
  assert.equal(fog.legalMoves(fog.initial()).length, 117);

  const stack = new StackGame({ rows: 7, cols: 11, win: 5, maxStack: 2 });
  assert.equal(stack.cellCount, 77);
  assert.equal(stack.legalMoves(stack.initial()).length, 77);

  const oct = new OctagonGame({ rows: 9, cols: 13, cut: 2, win: 5 });
  assert.equal(oct.cellCount, 117);
  assert.equal(oct.playable, 117 - 4 * 4);
  assert.ok(oct.windows.every((w) => w.every((cell) => oct.valid[cell])));
});

test('parameters: spin rotation cadence can skip turns', () => {
  const g = new SpinGame({ rows: 6, cols: 6, win: 5, spinEvery: 2 });
  assert.deepEqual(g.rotationOptions(g.initial(), 14), []);
  let s = g.apply(g.initial(), g.encode(14, 0, 1));
  assert.equal(s.lastSpin, null);
  s = g.apply(s, g.encode(21, 0, 1));
  assert.ok(s.lastSpin);
  assert.equal(s.lastSpin.quad, 0);
});

test('parameters: every variant honours its public options', () => {
  const classic = new ClassicGame({ rows: 11, cols: 11, win: 4 });
  assert.equal(classic.rows, 11);
  assert.equal(classic.win, 4);
  assert.equal(classic.windows.length, 2 * 11 * 8 + 2 * 8 * 8);

  const gravity = new GravityGame({ rows: 6, cols: 6, win: 4 });
  assert.equal(gravity.rows, 6);
  assert.equal(gravity.win, 4);

  const spin = new SpinGame({ rows: 8, cols: 8, win: 5 });
  assert.equal(spin.half, 4);
  assert.equal(spin.quadCells[0].length, 16);
  assert.equal(spin.rotCW[0][0], 3);
  assert.throws(() => new SpinGame({ rows: 7, cols: 7 }), /even square/);

  const stack = new StackGame({ rows: 7, cols: 7, maxStack: 2 });
  assert.equal(stack.maxStack, 2);
  assert.equal(stack.cellCount, 49);
  assert.equal(stack.z.maxStack, 2);

  const grow = new GrowGame({ startSize: 5, growEvery: 6 });
  assert.equal(grow.activeSize(0), 5);
  assert.equal(grow.activeSize(6), 7);

  const fog = new FogGame({ rows: 11, cols: 11, fogRadius: 3 });
  assert.equal(fog.rows, 11);
  assert.equal(fog.fogRadius, 3);

  const dynamic = new DynamicGame({ rows: 9, cols: 9, transformEvery: 6 });
  assert.equal(dynamic.movesToTransform(0), 6);
  assert.equal(dynamic.rows, 9);

  const sphere = new SphereGame({ rows: 5, cols: 12, win: 4 });
  assert.equal(sphere.cellCount, 62);
  assert.equal(sphere.poleN, 60);

  const hex = new HexGame({ radius: 5, win: 5 });
  assert.equal(hex.cellCount, 91);

  const oct = new OctagonGame({ size: 13, cut: 3, win: 5 });
  assert.equal(oct.playable, 169 - 36);
});

test('octagon: the line set has the full symmetry of the square octagon', () => {
  const n = 11;
  const g = new OctagonGame({ size: n, cut: 2, win: 5 });
  const id = (w) => {
    const a = w.join(',');
    const b = w.slice().reverse().join(',');
    return a < b ? a : b;
  };
  const all = new Set(g.windows.map(id));
  const maps = [
    (r, c) => c * n + (n - 1 - r), // quarter turn
    (r, c) => r * n + (n - 1 - c), // left-right mirror
  ];
  for (const map of maps) {
    for (const w of g.windows) {
      const image = w.map((cell) => map(Math.floor(cell / n), cell % n));
      assert.ok(all.has(id(image)), `missing mirror image of ${w}`);
    }
  }
});

test('octagon: wouldWin recognises the empty cell that completes a line', () => {
  const g = new OctagonGame({ size: 11, cut: 2, win: 5 });
  for (const w of g.windows) {
    const board = new Int8Array(g.cellCount);
    for (const cell of w.slice(1)) board[cell] = BLACK;
    assert.ok(g.wouldWin(board, w[0], BLACK));
    assert.ok(!g.wouldWin(board, w[0], 3 - BLACK));
  }
});

test('sphere: wouldWin agrees with lineAt, also when filling a gap near a pole', () => {
  const g = new SphereGame();
  const rng = mulberry32(2026);
  for (let k = 0; k < 4000; k++) {
    const board = new Int8Array(g.cellCount).map(() => (rng() % 100 < 45 ? BLACK : 0));
    const cell = rng() % g.cellCount;
    board[cell] = 0;
    const predicted = g.wouldWin(board, cell, BLACK);
    board[cell] = BLACK;
    assert.equal(predicted, g.lineAt(board, cell, BLACK) !== null, `cell ${cell}`);
  }
});
