// Small reproducible benchmark: perft counts and a single AI search per mode.
// Run with: node experiments/benchmark.mjs
import { ClassicGame } from '../src/variants/classic.js';
import { GravityGame } from '../src/variants/gravity.js';
import { SpinGame } from '../src/variants/spin.js';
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

bench('classic-15 normal', classic, [112, 113, 111], 3, {
  maxDepth: 3,
  timeMs: 450,
});
bench('classic-15 hard', classic, [112, 113, 111], 4, {
  maxDepth: 4,
  timeMs: 1400,
});
bench('gravity normal', gravity, [3, 2, 3], 6, { maxDepth: 5, timeMs: 450 });
bench('gravity hard', gravity, [3, 2, 3], 8, { maxDepth: 8, timeMs: 1400 });
bench('spin normal', spin, [spin.encode(14, 0, 1), spin.encode(21, 3, -1)], 2, {
  maxDepth: 2,
  timeMs: 500,
});
bench('spin hard', spin, [spin.encode(14, 0, 1), spin.encode(21, 3, -1)], 3, {
  maxDepth: 3,
  timeMs: 1400,
});

const perftRows = [
  ['classic 7x7', new ClassicGame({ rows: 7, cols: 7 }), 3],
  ['gravity 7x7', new GravityGame(), 5],
  ['spin 6x6', new SpinGame(), 2],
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
