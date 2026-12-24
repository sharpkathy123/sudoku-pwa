// tests/progress.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { generatePuzzle, getNextHumanHint, ratePuzzle, DIFFICULTY_LEVEL } from '../src/engine.js';
import { applyMove } from '../src/state.js';

// REQ-HINT-09: every hint must leave the game in a new state, so pressing Hint
// always moves forward. Checked by playing whole puzzles on hints alone.
function playOnHints(puzzle, withAutoNotes) {
  let state = createInitialGameState({ puzzleId: 'p', givens: puzzle.givens, solution: puzzle.solution });
  if (withAutoNotes) state = applyMove(state, { type: 'AUTO_FILL_NOTES', scope: 'board' });
  const techniques = [];
  for (let step = 0; step < 500; step++) {
    const hint = getNextHumanHint(state);
    if (!hint) return { solved: true, techniques };
    techniques.push(hint.technique);
    const before = JSON.stringify([state.userEntries, state.pencilMarks]);
    state = applyMove(state, { type: 'APPLY_HINT', hint });
    assert.notEqual(JSON.stringify([state.userEntries, state.pencilMarks]), before,
      hint.technique + ' hint did not change the board or notes');
  }
  return { solved: false, techniques };
}

for (const difficulty of Object.keys(DIFFICULTY_LEVEL)) {
  test('REQ-HINT-09 & REQ-MATH-09: ' + difficulty + ' puzzles solve on hints alone, never harder than their level', () => {
    for (let n = 0; n < 2; n++) {
      const puzzle = generatePuzzle(difficulty, 500);
      assert.ok(ratePuzzle(puzzle.givens, puzzle.solution) <= DIFFICULTY_LEVEL[difficulty]);
      for (const withAutoNotes of [false, true]) {
        const { solved, techniques } = playOnHints(puzzle, withAutoNotes);
        assert.ok(solved, 'Puzzle was not finished on hints');
        assert.ok(!techniques.includes('REVEAL_ANSWER'), 'Puzzle needed a revealed answer');
      }
    }
  });
}

test('REQ-HINT-09: A note that removes a needed number is caught before any deduction', () => {
  const puzzle = generatePuzzle('hard', 300);
  let state = createInitialGameState({ puzzleId: 'p', givens: puzzle.givens, solution: puzzle.solution });
  state = applyMove(state, { type: 'AUTO_FILL_NOTES', scope: 'board' });
  const cell = puzzle.givens.findIndex((d) => d === 0);
  state = applyMove(state, { type: 'TOGGLE_NOTE', index: cell, digit: puzzle.solution[cell] });
  const hint = getNextHumanHint(state);
  assert.equal(hint.technique, 'NOTE_ERROR');
  state = applyMove(state, { type: 'APPLY_HINT', hint });
  assert.ok(state.pencilMarks[cell].includes(puzzle.solution[cell]));
});
