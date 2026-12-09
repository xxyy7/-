import test from 'node:test';
import assert from 'node:assert/strict';

import { TripleGame, SHI_MOVE } from '../src/variants/triple.js';
import { TripleSearcher } from '../src/core/search3.js';
import { BLACK, WHITE } from '../src/core/game.js';
import { play } from './helpers.js';

/** Small helper: every test describes moves by hex coordinates, not indices. */
function cells(game, coords) {
  return coords.map(([q, r]) => {
    const cell = game.indexOf(q, r);
    assert.ok(cell >= 0, `coordinate ${q},${r} is off the board`);
    return cell;
  });
}

function playCoords(game, coords, state = game.initial()) {
  return play(game, state, cells(game, coords));
}

// Black builds (0,0)(1,0)(2,0)(3,0) behind white/red stones parked on the far
// edges. The four is live, so the other two players must block.
const LIVE_FOUR = [
  [0, -1],
  [-5, 5],
  [5, -5],
  [0, 0],
  [-4, 5],
  [4, -5],
  [1, 0],
  [-3, 5],
  [3, -5],
  [2, 0],
  [0, 5],
  [0, -5],
  [3, 0],
];

// Black owns (0,0)(1,0)(2,0)(3,0); white at (-1,0) blocks one end and (4,0)
// is still open. Black to move: a rush four that wins only at (4,0).
const RUSH_FOUR_TURN = [
  [0, -1],
  [-1, 0],
  [-5, 5],
  [0, 0],
  [-4, 5],
  [5, -5],
  [1, 0],
  [-3, 5],
  [4, -5],
  [2, 0],
  [-2, 5],
  [3, -5],
  [3, 0],
  [0, 4],
  [2, -5],
];

test('triad: the first black stone must sit on the ring around the centre', () => {
  const g = new TripleGame({ radius: 5 });
  const opening = g.legalMoves(g.initial());
  assert.equal(opening.length, 6);
  for (const cell of opening) {
    const { q, r } = g.coordOf[cell];
    assert.ok(Math.abs(q) + Math.abs(r) + Math.abs(q + r) === 2, `${q},${r} not adjacent`);
  }
  assert.ok(!opening.includes(g.center));
  assert.throws(() => g.apply(g.initial(), g.center), /must touch the centre/);
});

test('triad: a live four is encircled by both other players in turn order', () => {
  const g = new TripleGame({ radius: 5 });
  const s = playCoords(g, LIVE_FOUR);

  assert.equal(s.phase, 1);
  assert.equal(s.enc.attacker, BLACK);
  assert.deepEqual(s.enc.defenders, [WHITE, 3]);
  assert.equal(s.side, WHITE);
  const ends = s.enc.ends.map((c) => g.coordOf[c]);
  assert.deepEqual(
    ends.sort((a, b) => a.q - b.q),
    [{ q: -1, r: 0 }, { q: 4, r: 0 }]
  );

  // Only the two completion points are legal, and only the current defender
  // decides; an unrelated cell is rejected.
  assert.deepEqual(g.legalMoves(s).sort(), s.enc.ends.slice().sort());
  assert.throws(() => g.apply(s, g.indexOf(0, 1)), /open end/);

  const d1 = g.apply(s, g.indexOf(-1, 0));
  assert.equal(d1.side, 3, 'red defends second');
  assert.equal(d1.enc.index, 1);
  assert.deepEqual(g.legalMoves(d1), [g.indexOf(4, 0)]);

  const d2 = g.apply(d1, g.indexOf(4, 0));
  assert.equal(d2.phase, 0);
  assert.equal(d2.enc, null);
  assert.equal(d2.side, BLACK, 'the encircled player resumes');
  assert.deepEqual(d2.shi, [0, 1, 0, 0], 'and gains one 势');
  assert.equal(d2.winner, 0);
  assert.ok(g.legalMoves(d2).includes(SHI_MOVE), '势 is offered at turn start');
});

test('triad: a rush four (one end already blocked) does not trigger 合围', () => {
  const g = new TripleGame({ radius: 5 });
  // White pre-blocks the (0,0) side at (-1,0); black still makes four.
  const s = playCoords(g, [
    [0, -1],
    [-1, 0],
    [-5, 5],
    [0, 0],
    [-4, 5],
    [5, -5],
    [1, 0],
    [-3, 5],
    [4, -5],
    [2, 0],
    [-2, 5],
    [3, -5],
    [3, 0],
  ]);
  assert.equal(s.phase, 0);
  assert.equal(s.enc, null);
  assert.equal(s.side, WHITE, 'play continues normally');
  assert.equal(s.winner, 0);
});

test('triad: a defender completing five while blocking wins (反杀)', () => {
  const g = new TripleGame({ radius: 5 });
  // White parks (-1,1..4); the far end (-1,5) is red, so this column is a
  // rush four and never encircles. Black then makes a live four whose open
  // end (-1,0) is exactly white's fifth stone.
  const s = playCoords(g, [
    [0, -1],
    [-1, 4],
    [-1, 5],
    [0, 0],
    [-1, 3],
    [-5, 5],
    [1, 0],
    [-1, 2],
    [5, -5],
    [0, 1],
    [-1, 1],
    [4, -5],
    [2, 0],
    [-2, 4],
    [3, -5],
    [3, 0],
  ]);
  assert.equal(s.phase, 1);
  assert.equal(s.side, WHITE);

  const out = g.apply(s, g.indexOf(-1, 0));
  assert.equal(out.winner, WHITE);
  assert.equal(out.phase, 0);
  assert.equal(out.enc, null);
  assert.deepEqual(out.winLine.map((c) => g.coordOf[c]), [
    { q: -1, r: 0 },
    { q: -1, r: 1 },
    { q: -1, r: 2 },
    { q: -1, r: 3 },
    { q: -1, r: 4 },
  ]);
});

test('triad: a live four formed while blocking does not start a new 合围', () => {
  const g = new TripleGame({ radius: 5 });
  // Black's live four is (0,0)(1,0)(2,0)(3,0). White already owns
  // (4,-1)(4,-2)(4,-3), so blocking at (4,0) makes white a live four of its
  // own (ends (4,1) and (4,-4)). That must not interrupt the encirclement:
  // red still blocks (-1,0) and black then resumes with one 势.
  const s = playCoords(g, [
    [0, -1],
    [4, -1],
    [-5, 5],
    [0, 0],
    [4, -2],
    [-5, 3],
    [1, 0],
    [4, -3],
    [-5, 1],
    [2, 0],
    [-4, 5],
    [5, -5],
    [3, 0],
  ]);
  assert.equal(s.phase, 1);
  assert.equal(s.side, WHITE);
  const ends = s.enc.ends.map((c) => g.coordOf[c]).sort((a, b) => a.q - b.q);
  assert.deepEqual(ends, [{ q: -1, r: 0 }, { q: 4, r: 0 }]);

  const white = g.apply(s, g.indexOf(4, 0));
  const whiteFour = g.openFourEnds(white.board, g.indexOf(4, 0), WHITE);
  assert.equal(whiteFour.length, 2, 'the block also creates a live four');
  assert.equal(white.phase, 1, 'still encircling, no second 合围');
  assert.equal(white.enc.index, 1);
  assert.equal(white.side, 3, 'red still gets the second block');

  const red = g.apply(white, g.indexOf(-1, 0));
  assert.equal(red.phase, 0);
  assert.equal(red.enc, null);
  assert.equal(red.winner, 0, 'no accidental five from the extra live four');
  assert.equal(red.side, BLACK);
  assert.deepEqual(red.shi, [0, 1, 0, 0], 'black banks one 势');
});


test('triad: 势 places two stones in one turn, and the bonus stone cannot win', () => {
  const g = new TripleGame({ radius: 5 });
  const base = playCoords(g, RUSH_FOUR_TURN);
  assert.equal(base.side, BLACK);

  const armed = { ...base, shi: [0, 1, 0, 0] };
  assert.ok(g.legalMoves(armed).includes(SHI_MOVE));
  const boosted = g.apply(armed, SHI_MOVE);
  assert.equal(boosted.left, 2);
  assert.equal(boosted.extra, 1);
  assert.equal(boosted.side, BLACK);

  const winCell = g.indexOf(4, 0);
  assert.ok(!g.legalMoves(boosted).includes(winCell), 'winning bonus is filtered out');
  assert.throws(() => g.apply(boosted, winCell), /bonus stone/);

  const afterBonus = g.apply(boosted, g.indexOf(-5, 4));
  assert.equal(afterBonus.side, BLACK, 'the normal stone of the same turn');
  assert.equal(afterBonus.left, 1);
  assert.equal(afterBonus.extra, 0);

  const afterNormal = g.apply(afterBonus, g.indexOf(-4, 4));
  assert.equal(afterNormal.side, WHITE);
  assert.equal(afterNormal.moves, base.moves + 2);
  assert.equal(afterNormal.winner, 0);
});

test('triad: the second stone of a 势 turn may complete five', () => {
  const g = new TripleGame({ radius: 5 });
  const base = playCoords(g, RUSH_FOUR_TURN);
  const armed = { ...base, shi: [0, 1, 0, 0] };

  const boosted = g.apply(armed, SHI_MOVE);
  // 势 is spent once: the second SHI_MOVE would be a third stone.
  assert.throws(() => g.apply(boosted, SHI_MOVE), /势 is not available/);

  // The bonus stone is parked away from the winning point, then the normal
  // stone of the same turn closes the rush four at (4,0).
  const afterBonus = g.apply(boosted, g.indexOf(-5, 4));
  const winCell = g.indexOf(4, 0);
  assert.ok(g.legalMoves(afterBonus).includes(winCell));

  const won = g.apply(afterBonus, winCell);
  assert.equal(won.winner, BLACK);
  assert.equal(won.side, WHITE);
  assert.equal(won.moves, base.moves + 2);
});

test('triad: 势 cannot be used without a token or before the first stone', () => {
  const g = new TripleGame({ radius: 5 });
  assert.throws(() => g.apply(g.initial(), SHI_MOVE), /势 is not available/);
});

test('triad: the three-player search takes an immediate five', () => {
  const g = new TripleGame({ radius: 5 });
  const s = playCoords(g, RUSH_FOUR_TURN);
  const res = new TripleSearcher(g).search(s, { maxDepth: 2, timeMs: 800 });
  assert.equal(res.move, g.indexOf(4, 0));
  assert.ok(res.scores[BLACK] > 1e8);
});

test('triad: hex windows and ring scale with the radius', () => {
  for (const radius of [4, 5, 6, 7]) {
    const g = new TripleGame({ radius });
    assert.equal(g.cellCount, 3 * radius * (radius + 1) + 1);
    assert.equal(g.ring.length, 6);
    assert.equal(g.initial().board.length, g.cellCount);
    assert.ok(g.windows.length > 0);
    for (const w of g.windows) {
      assert.equal(w.length, g.win);
      assert.equal(new Set(w).size, g.win);
    }
  }
});
