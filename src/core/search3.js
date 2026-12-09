import { DRAW } from './game.js';

const MATE = 1e9;
const MATE_THRESHOLD = MATE - 1000;

function now() {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now();
}

/**
 * Max-n search for three-player variants.
 *
 * Each node returns a score *vector* [_, s1, s2, s3]; the player to move picks
 * the move that maximises their own entry. Alpha-beta does not generalise to
 * three players, so pruning comes from a hard candidate cap (near-stone moves
 * only) plus iterative deepening with a wall-clock budget. EncIRCLEMENT nodes
 * have one or two legal blocks, which keeps the tree small where it matters.
 */
export class TripleSearcher {
  constructor(game) {
    this.game = game;
    this.nodes = 0;
    this.stopAt = Infinity;
    this.timeUp = false;
  }

  clear() {}

  search(state, { maxDepth = 3, timeMs = 900, margin = 0 } = {}) {
    const start = now();
    this.stopAt = start + timeMs;
    this.nodes = 0;
    this.timeUp = false;

    if (this.game.isTerminal(state)) {
      return { move: null, score: 0, scores: [0, 0, 0, 0], depth: 0, nodes: 0, ms: 0, pv: [] };
    }
    const legal = this.game.aiMoves(state);
    if (legal.length === 0) {
      return { move: null, score: 0, scores: [0, 0, 0, 0], depth: 0, nodes: 0, ms: 0, pv: [] };
    }

    let order = this.order(state, legal, 0);
    let bestMove = order[0];
    let bestScores = null;
    let bestScore = 0;
    let completed = 0;

    for (let depth = 1; depth <= maxDepth; depth++) {
      let topMove = order[0];
      let topScore = -Infinity;
      let topScores = null;
      const scored = [];

      for (const move of order) {
        const child = this.game.apply(state, move);
        let scores;
        if (child.winner) scores = this.terminalScores(child, 1);
        else if (depth === 1) scores = this.game.evaluate3(child);
        else scores = this.maxn(child, depth - 1, 1);
        if (this.timeUp) break;
        scored.push({ move, scores });
        const v = scores[state.side];
        if (v > topScore) {
          topScore = v;
          topMove = move;
          topScores = scores;
        }
      }

      if (this.timeUp || scored.length === 0) {
        this.timeUp = false;
        break;
      }

      completed = depth;
      bestMove = topMove;
      bestScore = topScore;
      bestScores = topScores;
      scored.sort((a, b) => b.scores[state.side] - a.scores[state.side]);
      order = scored.map((x) => x.move);
      if (Math.abs(bestScore) > MATE_THRESHOLD) break;
      if (now() > this.stopAt) break;
    }

    if (margin > 0 && bestScores) {
      // Low difficulties: occasionally pick a near-best move.
      if (Math.random() < 0.25) {
        const pool = order.filter((m) => m !== bestMove);
        if (pool.length) bestMove = pool[Math.floor(Math.random() * pool.length)];
      }
    }

    return {
      move: bestMove,
      score: bestScore,
      scores: bestScores,
      depth: completed,
      nodes: this.nodes,
      ms: now() - start,
      pv: [bestMove],
    };
  }

  maxn(state, depth, ply) {
    this.nodes++;
    if ((this.nodes & 1023) === 0 && now() > this.stopAt) this.timeUp = true;
    if (this.timeUp) return [0, 0, 0, 0];
    if (this.game.isTerminal(state)) return this.terminalScores(state, ply);
    if (depth <= 0) return this.game.evaluate3(state);

    const moves = this.game.aiMoves(state);
    if (moves.length === 0) return this.game.evaluate3(state);

    const ordered = this.order(state, moves, depth);
    const me = state.side;
    let best = null;
    let bestValue = -Infinity;
    for (const move of ordered) {
      const child = this.game.apply(state, move);
      const scores = this.maxn(child, depth - 1, ply + 1);
      if (this.timeUp) return [0, 0, 0, 0];
      if (scores[me] > bestValue) {
        bestValue = scores[me];
        best = scores;
      }
    }
    return best || this.game.evaluate3(state);
  }

  terminalScores(state, ply) {
    const scores = [0, 0, 0, 0];
    if (state.winner === DRAW) return scores;
    for (let p = 1; p <= 3; p++) {
      scores[p] = p === state.winner ? MATE - ply : -(MATE - ply);
    }
    return scores;
  }

  order(state, moves, depth) {
    const scored = moves.map((move) => ({ move, s: this.game.orderScore(state, move) }));
    scored.sort((a, b) => b.s - a.s);
    const cap = depth === 0 ? 22 : depth <= 1 ? 12 : 14;
    return scored.slice(0, cap).map((x) => x.move);
  }
}
