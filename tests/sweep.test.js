// tests/sweep.test.js
// Plays a few hundred fixed games on hints alone and checks every single hint:
// a placed number is the answer, a removed note is never the answer, every hint
// changes something, and no game needs a revealed answer. Half the games start
// from notes the player has trimmed by hand (keeping each answer), because
// hints must reason correctly from any notes that still hold the answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { generateRatedPuzzle, generatePuzzle, getNextHumanHint, computeValidCandidates } from '../src/engine.js';
import { applyMove } from '../src/state.js';
import { useSeed } from './seeded-random.js';

useSeed(2026); // the same games on every run

const GAMES_PER_LEVEL = 60;

function trimNotesKeepingAnswers(state) {
  const board = state.givens.map((g, i) => g || state.userEntries[i]);
  const candidates = computeValidCandidates(board);
  const pencilMarks = candidates.map((cands, i) => {
    if (board[i] !== 0 || Math.random() < 0.5) return [];
    return cands.filter((d) => d === state.solution[i] || Math.random() < 0.6);
  });
  return { ...state, pencilMarks };
}

test('R3: Hundreds of fixed games: no hint places a wrong number, removes an answer, stalls or reveals', () => {
  let games = 0;
  let hints = 0;
  for (const level of ['easy', 'medium', 'hard', 'expert']) {
    for (let n = 0; n < GAMES_PER_LEVEL; n++) {
      const puzzle = level === 'expert' ? generatePuzzle('expert') : generateRatedPuzzle(level, 0);
      let state = createInitialGameState({ puzzleId: 'p', givens: puzzle.givens, solution: puzzle.solution });
      if (n % 2 === 1) state = trimNotesKeepingAnswers(state);
      for (let step = 0; ; step++) {
        assert.ok(step < 600, level + ' game ' + n + ' did not finish');
        const hint = getNextHumanHint(state);
        if (!hint) break;
        hints++;
        const where = level + ' game ' + n + ', ' + hint.technique;
        assert.notEqual(hint.technique, 'REVEAL_ANSWER', where + ': needed a revealed answer');
        for (const { index, digit } of hint.action.changes) {
          if (hint.action.type === 'PLACE_DIGIT') assert.equal(digit, state.solution[index], where + ': wrong number');
          if (hint.action.type === 'ELIMINATE_NOTES') assert.notEqual(digit, state.solution[index], where + ': removed an answer');
        }
        const before = JSON.stringify([state.userEntries, state.pencilMarks]);
        state = applyMove(state, { type: 'APPLY_HINT', hint });
        assert.notEqual(JSON.stringify([state.userEntries, state.pencilMarks]), before, where + ': changed nothing');
      }
      assert.ok(state.userEntries.every((d, i) => (puzzle.givens[i] || d) === puzzle.solution[i]), level + ' game ' + n + ' not solved');
      games++;
    }
  }
  assert.equal(games, GAMES_PER_LEVEL * 4);
  assert.ok(hints > games * 20);
});
