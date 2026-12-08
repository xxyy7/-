// Small reproducible benchmark: perft counts and a single AI search per mode.
// Run with: node experiments/benchmark.mjs
import { ClassicGame } from '../src/variants/classic.js';
import { GravityGame } from '../src/variants/gravity.js';
import { SpinGame } from '../src/variants/spin.js';
import { StackGame } from '../src/variants/stack.js';
import { GrowGame } from '../src/variants/grow.js';
import { FogGame } from '../src/variants/fog.js';
import { DynamicGame } from '../src/variants/dynamic.js';
import { SphereGame } from '../src/variants/sphere.js';
import { HexGame } from '../src/variants/hex.js';
import { OctagonGame } from '../src/variants/octagon.js';
import { perft } from '../src/core/perft.js';
import { Searcher } from '../src/core/search.js';

const rows = [];

function bench(mode, game, setup, depth, cfg) {
  let state = game.initial();
  for (const m of setup) state = game.apply(state, m);
  const searcher = new Searcher(game);
  const res = searcher.search(state, cfg);
  rows.push({
    mode,
    depth: res.depth,
    nodes: res.nodes,
    ms: Math.round(res.ms * 10) / 10,
    move: res.move === null ? '-' : game.moveLabel(res.move),
    score: Math.round(res.score),
  });
}

const classic = new ClassicGame({ rows: 15, cols: 15 });
const gravity = new GravityGame();
const spin = new SpinGame();
const stack = new StackGame();
const grow = new GrowGame();
const fog = new FogGame();
const dynamic = new DynamicGame();
const sphere = new SphereGame();
const hex = new HexGame();
const octagon = new OctagonGame();

bench('classic-15 normal', classic, [112, 113, 111], 4, {
  maxDepth: 4,
  timeMs: 700,
});
bench('classic-15 hard', classic, [112, 113, 111], 5, {
  maxDepth: 5,
  timeMs: 2600,
});
bench('gravity normal', gravity, [3, 2, 3], 7, { maxDepth: 7, timeMs: 600 });
bench('gravity hard', gravity, [3, 2, 3], 10, { maxDepth: 10, timeMs: 1200 });
bench('spin normal', spin, [spin.encode(14, 0, 1), spin.encode(21, 3, -1)], 2, {
  maxDepth: 2,
  timeMs: 500,
});
bench('spin hard', spin, [spin.encode(14, 0, 1), spin.encode(21, 3, -1)], 3, {
  maxDepth: 3,
  timeMs: 1400,
});
bench('stack normal', stack, [40, 41, 41, 40, 31, 32, 30, 22, 49, 50, 48, 39], 3, {
  maxDepth: 3,
  timeMs: 600,
});
bench('stack hard', stack, [40, 41, 41, 40, 31, 32, 30, 22, 49, 50, 48, 39], 4, {
  maxDepth: 4,
  timeMs: 1000,
});
bench('grow normal', grow, [112, 113], 4, {
  maxDepth: 4,
  timeMs: 650,
});
bench('grow hard', grow, [112, 113], 5, {
  maxDepth: 5,
  timeMs: 1000,
});
bench('fog normal', fog, [112, 113, 97, 98], 4, {
  maxDepth: 4,
  timeMs: 800,
});
bench('fog hard', fog, [112, 113, 97, 98], 5, {
  maxDepth: 5,
  timeMs: 2800,
});
bench('dynamic normal', dynamic, [60, 59, 49, 61, 72, 73, 62, 48, 86, 51, 95, 39, 28], 3, {
  maxDepth: 3,
  timeMs: 550,
});
bench('dynamic hard', dynamic, [60, 59, 49, 61, 72, 73, 62, 48, 86, 51, 95, 39, 28], 4, {
  maxDepth: 4,
  timeMs: 1400,
});
const sphereSetup = [73, 33, 79, 18, 57, 23, 20, 80, 88, 84];
bench('sphere normal', sphere, sphereSetup, 3, { maxDepth: 3, timeMs: 700 });
bench('sphere hard', sphere, sphereSetup, 4, { maxDepth: 4, timeMs: 1600 });
const hexSetup = [
  [0, 0], [1, 0], [0, 1], [1, -1], [-1, 1],
  [2, 0], [-1, 0], [0, 2], [2, -1], [-2, 1],
].map(([q, r]) => hex.indexOf(q, r));
bench('hex normal', hex, hexSetup, 3, { maxDepth: 3, timeMs: 700 });
bench('hex hard', hex, hexSetup, 5, { maxDepth: 5, timeMs: 1600 });
const octagonSetup = [60, 49, 72, 48, 50, 59];
bench('octagon normal', octagon, octagonSetup, 4, { maxDepth: 4, timeMs: 650 });
bench('octagon hard', octagon, octagonSetup, 5, { maxDepth: 5, timeMs: 2200 });

const perftRows = [
  ['classic 7x7', new ClassicGame({ rows: 7, cols: 7 }), 3],
  ['gravity 7x7', new GravityGame(), 5],
  ['spin 6x6', new SpinGame(), 2],
  ['stack 9x9', new StackGame(), 2],
  ['grow 7x7', new GrowGame(), 3],
  ['fog 15x15', new FogGame(), 2],
  ['dynamic 11x11', new DynamicGame(), 2],
  ['sphere 7x14', new SphereGame(), 2],
  ['hex radius4', new HexGame(), 2],
  ['octagon 11x11 cut2', new OctagonGame(), 2],
].map(([name, game, depth]) => ({
  name,
  depth,
  nodes: perft(game, game.initial(), depth),
}));

console.log('AI search benchmarks (single thread, Node.js)');
console.table(rows);
console.log('Perft from the empty board');
console.table(perftRows);

export { rows, perftRows };
