// tests/state.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState, SCHEMA_VERSION } from '../src/schemas.js';
import { applyMove, undoMove, redoMove, serializeState, hydrateState } from '../src/state.js';

const GIVENS = Array(81).fill(0);
GIVENS[0] = 5; // Cell 0 is a read-only given
const SOLUTION = Array.from({ length: 81 }, (_, i) => (i % 9) + 1);
SOLUTION[0] = 5;

test('REQ-MATH-06: Initial given cells are immutable', () => {
  let state = createInitialGameState({ puzzleId: 'p1', givens: GIVENS, solution: SOLUTION });
  state = applyMove(state, { type: 'SET_DIGIT', index: 0, digit: 9 });
  assert.equal(state.givens[0], 5);
  assert.equal(state.userEntries[0], 0, 'Player cannot overwrite a given cell');
});

test('REQ-UI-09: Entering a digit automatically strips that digit from peers pencil marks', () => {
  let state = createInitialGameState({ puzzleId: 'p1', givens: GIVENS, solution: SOLUTION });
  // Add pencil mark '4' to Cell 1 and Cell 2 (same row)
  state = applyMove(state, { type: 'TOGGLE_NOTE', index: 1, digit: 4 });
  state = applyMove(state, { type: 'TOGGLE_NOTE', index: 2, digit: 4 });
  assert.deepEqual(state.pencilMarks[2], [4]);

  // Place '4' in Cell 1 -> Cell 2 must lose '4' from its notes
  state = applyMove(state, { type: 'SET_DIGIT', index: 1, digit: 4 });
  assert.deepEqual(state.pencilMarks[2], [], 'Peer pencil mark must be auto-cleared');
});

test('REQ-ONLINE-01, REQ-ONLINE-03, REQ-ONLINE-05: Serialization preserves Undo/Redo stack and checks schemaVersion', () => {
  let state = createInitialGameState({ puzzleId: 'p1', givens: GIVENS, solution: SOLUTION });
  state = applyMove(state, { type: 'SET_DIGIT', index: 1, digit: 2 });
  state = applyMove(state, { type: 'SET_DIGIT', index: 2, digit: 3 });

  const json = serializeState(state);
  const restored = hydrateState(json);
  assert.equal(restored.schemaVersion, SCHEMA_VERSION);
  assert.equal(restored.userEntries[2], 3);

  const undone = undoMove(restored);
  assert.equal(undone.userEntries[2], 0, 'Undo after page reload must revert last move');

  const redone = redoMove(undone);
  assert.equal(redone.userEntries[2], 3, 'Redo after page reload must restore undone move');
});
