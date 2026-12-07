/**
 * Perft: count leaf nodes of the legal move tree to a fixed depth.
 * Used to verify move generators against an independent, naive implementation.
 * Terminal positions count as one leaf (no further moves are generated).
 */
export function perft(game, state, depth) {
  if (depth === 0) return 1;
  if (game.isTerminal(state)) return 1;
  const moves = game.legalMoves(state);
  let total = 0;
  for (let i = 0; i < moves.length; i++) {
    total += perft(game, game.apply(state, moves[i]), depth - 1);
  }
  return total;
}

/** Perft split by first move: Map<moveLabel, count>. */
export function perftDivide(game, state, depth) {
  const out = new Map();
  if (depth <= 0) return out;
  for (const move of game.legalMoves(state)) {
    out.set(
      game.moveLabel(move),
      perft(game, game.apply(state, move), depth - 1)
    );
  }
  return out;
}
