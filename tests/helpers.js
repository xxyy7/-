import { hashFromBoard } from '../src/core/zobrist.js';

/**
 * Build a state directly from a list of [cell, color] pairs.
 * Heights for gravity and lastSpin for spin are derived so the state is
 * internally consistent (only useful for positions reachable by dropping).
 */
export function makeState(game, stones, side) {
  const board = new Int8Array(game.cellCount);
  for (const [cell, color] of stones) board[cell] = color;
  const [h1, h2] = hashFromBoard(board, game.z, side);
  const state = {
    board,
    side,
    moves: stones.length,
    winner: 0,
    winLine: [],
    lastMove: -1,
    h1,
    h2,
  };
  if (game.type === 'spin') state.lastSpin = null;
  if (game.type === 'gravity') {
    state.heights = new Int8Array(game.cols);
    for (let c = 0; c < game.cols; c++) {
      let h = 0;
      for (let r = game.rows - 1; r >= 0; r--) {
        if (board[r * game.cols + c] === 0) break;
        h++;
      }
      state.heights[c] = h;
    }
    state.lastColumn = -1;
  }
  return state;
}

export function play(game, state, moves) {
  let s = state;
  for (const m of moves) s = game.apply(s, m);
  return s;
}
