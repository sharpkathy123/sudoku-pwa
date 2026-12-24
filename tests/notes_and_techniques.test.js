// tests/notes_and_techniques.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { applyMove, undoMove } from '../src/state.js';
import { getNextHumanHint } from '../src/engine.js';

const GIVENS = Array(81).fill(0);
GIVENS[0] = 5;
GIVENS[1] = 8;
const SOLUTION = Array.from({ length: 81 }, (_, i) => (i % 9) + 1);
SOLUTION[0] = 5;
SOLUTION[1] = 8;

test('REQ-NOTES-01 & REQ-NOTES-04: Auto-fill board notes populates empty cells and preserves manual note prunings', () => {
  let state = createInitialGameState({ puzzleId: 'n1', givens: GIVENS, solution: SOLUTION });

  // Manually prune cell 2 so it only has [1, 2]
  state = applyMove(state, { type: 'TOGGLE_NOTE', index: 2, digit: 1 });
  state = applyMove(state, { type: 'TOGGLE_NOTE', index: 2, digit: 2 });

  // Auto-fill all empty cells without existing notes
  state = applyMove(state, { type: 'AUTO_FILL_NOTES', scope: 'board' });

  // Cell 0 is a given -> must have no notes
  assert.deepEqual(state.pencilMarks[0], []);
  // Cell 2 already had manual notes -> must preserve [1, 2] (REQ-NOTES-04)
  assert.deepEqual(state.pencilMarks[2], [1, 2]);
  // Cell 3 was completely empty -> must receive all valid candidates except 5 and 8 (in same row)
  assert.deepEqual(state.pencilMarks[3], [1, 2, 3, 4, 6, 7, 9]);
});

test('REQ-NOTES-02 & REQ-NOTES-03: Clear all notes empties pencil marks and is fully reversible via Undo', () => {
  let state = createInitialGameState({ puzzleId: 'n2', givens: GIVENS, solution: SOLUTION });
  state = applyMove(state, { type: 'AUTO_FILL_NOTES', scope: 'board' });
  assert.ok(state.pencilMarks[3].length > 0);

  state = applyMove(state, { type: 'CLEAR_ALL_NOTES' });
  assert.equal(state.pencilMarks.every((m) => m.length === 0), true, 'All notes must be cleared');

  state = undoMove(state);
  assert.deepEqual(state.pencilMarks[3], [1, 2, 3, 4, 6, 7, 9], 'Undo must restore cleared notes');
});
// The Naked Pair test lives in advanced_hints.test.js, on a real board (see the fixture rule there).
