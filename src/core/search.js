import { DRAW } from './game.js';

const MATE = 1e9;
const MATE_THRESHOLD = MATE - 1000;

const EXACT = 0;
const LOWER = 1;
const UPPER = 2;

function now() {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now();
}

/**
 * Depth-limited negamax with alpha-beta pruning, iterative deepening, a
 * transposition table keyed by the game's 53-bit Zobrist hash, and move
 * ordering from the variant's orderScore().
 *
 * The searcher is game-agnostic: it only uses initial/aiMoves/apply/evaluate/
 * orderScore/key/isTerminal from the Game interface, so the same code drives
 * classic, gravity and spin boards.
 */
export class Searcher {
  constructor(game, { maxTT = 300000 } = {}) {
    this.game = game;
    this.tt = new Map();
    this.maxTT = maxTT;
    this.nodes = 0;
    this.stopAt = Infinity;
    this.timeUp = false;
  }

  clear() {
    this.tt.clear();
  }

  /**
   * Search the position and return the chosen move.
   *
   * maxDepth  hard depth ceiling for iterative deepening
   * timeMs    wall-clock budget; the last fully completed depth is kept
   * margin    if > 0, pick randomly among root moves within `margin` of the
   *           best score (used to make low difficulties beatable)
   */
  search(state, { maxDepth = 4, timeMs = 800, margin = 0, onIteration } = {}) {
    const start = now();
    this.stopAt = start + timeMs;
    this.nodes = 0;
    this.timeUp = false;

    if (this.game.isTerminal(state)) {
      return { move: null, score: 0, depth: 0, nodes: 0, ms: 0, pv: [] };
    }

    const legal = this.game.aiMoves(state);
    if (legal.length === 0) {
      return { move: null, score: 0, depth: 0, nodes: 0, ms: 0, pv: [] };
    }

    const ordered = this.orderRoot(state, legal);
    let finalScores = null;
    let completedDepth = 0;
    let pv = [ordered[0]];

    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -Infinity;
      let bestScore = -Infinity;
      let bestMove = ordered[0];
      let aborted = false;
      const iterScores = new Map();

      for (let i = 0; i < ordered.length; i++) {
        const move = ordered[i];
        const child = this.game.apply(state, move);
        // Fail-soft: a move that fails low only returns an upper bound. With a
        // margin the window is widened by it, otherwise a losing move whose
        // bound sits just under the best score would enter the random pool.
        const floor = alpha - margin;
        // Some variants (五行连珠's
        // three-star bonus) let the same side move twice, so the score is not
        // negated in that case.
        const score =
          child.side === state.side
            ? this.negamax(child, depth - 1, floor, Infinity, 1)
            : -this.negamax(child, depth - 1, -Infinity, -floor, 1);
        if (this.timeUp) {
          aborted = true;
          break;
        }
        iterScores.set(move, score);
        if (score > bestScore) {
          bestScore = score;
          bestMove = move;
        }
        if (score > alpha) alpha = score;
      }

      if (aborted) {
        this.timeUp = false;
        break;
      }

      completedDepth = depth;
      finalScores = iterScores;
      ordered.sort(
        (a, b) => (iterScores.get(b) ?? -Infinity) - (iterScores.get(a) ?? -Infinity)
      );
      pv = [bestMove];

      if (onIteration) {
        onIteration({ depth, bestMove, bestScore, nodes: this.nodes });
      }
      if (Math.abs(bestScore) > MATE_THRESHOLD) break; // forced result found
      if (now() > this.stopAt) break;
    }

    let chosen = pv[0];
    if (margin > 0 && finalScores && finalScores.size > 1) {
      const scores = [...finalScores.values()];
      const best = Math.max(...scores);
      const pool = ordered.filter(
        (m) => finalScores.has(m) && (m === pv[0] || finalScores.get(m) > best - margin)
      );
      if (pool.length > 0) {
        chosen = pool[Math.floor(Math.random() * pool.length)];
      }
    }

    return {
      move: chosen,
      score: finalScores?.get(chosen) ?? 0,
      depth: completedDepth,
      nodes: this.nodes,
      ms: now() - start,
      pv,
    };
  }

  orderRoot(state, moves) {
    const scored = moves.map((move) => ({ move, s: this.game.orderScore(state, move) }));
    scored.sort((a, b) => b.s - a.s);
    return scored.map((x) => x.move);
  }

  negamax(state, depth, alpha, beta, ply) {
    this.nodes++;
    if ((this.nodes & 1023) === 0 && now() > this.stopAt) {
      this.timeUp = true;
    }
    if (this.timeUp) return 0; // caller discards this branch

    const g = this.game;
    if (g.isTerminal(state)) {
      if (state.winner === DRAW) return 0;
      // Usually the previous player just won, but a spin rotation may hand the
      // five to the opponent, who is then the side to move.
      return state.winner === state.side ? MATE - ply : -(MATE - ply);
    }
    if (depth <= 0) return g.evaluate(state, state.side);

    const key = g.key(state);
    const hit = this.tt.get(key);
    let ttMove = -1;
    if (hit) {
      ttMove = hit.move;
      if (hit.depth >= depth) {
        let s = hit.score;
        if (s > MATE_THRESHOLD) s -= ply;
        else if (s < -MATE_THRESHOLD) s += ply;
        if (hit.flag === EXACT) return s;
        if (hit.flag === LOWER && s >= beta) return s;
        if (hit.flag === UPPER && s <= alpha) return s;
      }
    }

    const moves = g.aiMoves(state);
    if (moves.length === 0) return 0;

    const order = new Array(moves.length);
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      order[i] = {
        move,
        s: g.orderScore(state, move) + (move === ttMove ? 3e7 : 0),
      };
    }
    order.sort((a, b) => b.s - a.s);

    const alphaOrig = alpha;
    let bestScore = -Infinity;
    let bestMove = order[0].move;

    for (let i = 0; i < order.length; i++) {
      const move = order[i].move;
      const child = g.apply(state, move);
      // Same-side bonus moves (e.g. a three-star extra placement) are another
      // maximizing ply for the current player, not a negated opponent ply.
      const score =
        child.side === state.side
          ? this.negamax(child, depth - 1, alpha, beta, ply + 1)
          : -this.negamax(child, depth - 1, -beta, -alpha, ply + 1);
      if (this.timeUp) return 0;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }

    let flag = EXACT;
    if (bestScore <= alphaOrig) flag = UPPER;
    else if (bestScore >= beta) flag = LOWER;

    let stored = bestScore;
    if (stored > MATE_THRESHOLD) stored += ply;
    else if (stored < -MATE_THRESHOLD) stored -= ply;

    if (this.tt.size >= this.maxTT) this.tt.clear();
    this.tt.set(key, { depth, score: stored, flag, move: bestMove });

    return bestScore;
  }
}
