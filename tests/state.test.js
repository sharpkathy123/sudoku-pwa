// tests/state.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState, SCHEMA_VERSION } from '../src/schemas.js';
import { applyMove, undoMove, redoMove, serializeState, hydrateState, hasProgressToLose, unitHasCellsWithoutNotes } from '../src/state.js';
import { getPeers } from '../src/engine.js';

const GIVENS = Array(81).fill(0);
GIVENS[0] = 5; // Cell 0 is a read-only given
const SOLUTION = Array.from({ length: 81 }, (_, i) => (i % 9) + 1);
SOLUTION[0] = 5;

test('R2: Clues cannot be changed, and a correct entry cannot be replaced by a wrong number', () => {
  let state = createInitialGameState({ puzzleId: 'p1', givens: GIVENS, solution: SOLUTION });
  state = applyMove(state, { type: 'SET_DIGIT', index: 0, digit: 9 });
  assert.equal(state.givens[0], 5);
  assert.equal(state.userEntries[0], 0, 'Player cannot overwrite a given cell');

  // A correct entry stays, and trying to replace it is not a mistake.
  const right = SOLUTION[1];
  const wrong = right === 9 ? 1 : 9;
  state = applyMove(state, { type: 'SET_DIGIT', index: 1, digit: right });
  const kept = applyMove(state, { type: 'SET_DIGIT', index: 1, digit: wrong });
  assert.equal(kept, state, 'nothing changes: the entry, the mistakes and the undo history all stay');
  // It can still be erased, and a wrong entry can still be replaced.
  state = applyMove(state, { type: 'ERASE', index: 1 });
  assert.equal(state.userEntries[1], 0);
  state = applyMove(state, { type: 'SET_DIGIT', index: 1, digit: wrong });
  state = applyMove(state, { type: 'SET_DIGIT', index: 1, digit: right });
  assert.equal(state.userEntries[1], right);
});

test("R4: Placing a digit removes it from its peers' notes", () => {
  let state = createInitialGameState({ puzzleId: 'p1', givens: GIVENS, solution: SOLUTION });
  // Add pencil mark '4' to Cell 1 and Cell 2 (same row)
  state = applyMove(state, { type: 'TOGGLE_NOTE', index: 1, digit: 4 });
  state = applyMove(state, { type: 'TOGGLE_NOTE', index: 2, digit: 4 });
  assert.deepEqual(state.pencilMarks[2], [4]);

  // Place '4' in Cell 1 -> Cell 2 must lose '4' from its notes
  state = applyMove(state, { type: 'SET_DIGIT', index: 1, digit: 4 });
  assert.deepEqual(state.pencilMarks[2], [], 'Peer pencil mark must be auto-cleared');
});

test('R5: A saved game comes back with its undo and redo history', () => {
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

test('R2: A wrong entry counts as a mistake even with no visible clash', () => {
  let state = createInitialGameState({ puzzleId: 'p1', givens: GIVENS, solution: SOLUTION });
  const cell = GIVENS.findIndex((d) => d === 0);
  // Pick a digit that clashes with no placed peer but is not the answer.
  const board = GIVENS.map((g, i) => g || state.userEntries[i]);
  const peers = [...getPeers(cell)].map((i) => board[i]);
  const wrong = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => d !== SOLUTION[cell] && !peers.includes(d));
  assert.ok(wrong, 'test board needs a cell with a non-clashing wrong digit');
  state = applyMove(state, { type: 'SET_DIGIT', index: cell, digit: wrong });
  assert.equal(state.mistakeCount, 1);
});

test('R5: A saved game from another version is not loaded', () => {
  const state = createInitialGameState({ puzzleId: 'p1', givens: GIVENS, solution: SOLUTION });
  const other = JSON.parse(serializeState(state));
  other.schemaVersion = SCHEMA_VERSION + 1;
  assert.equal(hydrateState(JSON.stringify(other)), null);
  assert.equal(hydrateState('not json'), null);
});

test('R7: New and Reset ask only when unfinished progress would be lost', () => {
  let state = createInitialGameState({ puzzleId: 'p1', givens: GIVENS, solution: SOLUTION });
  assert.equal(hasProgressToLose(state), false, 'a fresh game has nothing to lose');
  state = applyMove(state, { type: 'SET_DIGIT', index: 1, digit: 2 });
  assert.equal(hasProgressToLose(state), true, 'an entry is progress');
  assert.equal(hasProgressToLose({ ...state, status: 'won' }), false, 'a finished puzzle has nothing to lose');
});

test('R7: Fill Unit Notes is offered only when it would add notes', () => {
  let state = createInitialGameState({ puzzleId: 'p1', givens: GIVENS, solution: SOLUTION });
  const row0 = { type: 'row', index: 0 };
  assert.equal(unitHasCellsWithoutNotes(state, row0), true);
  state = applyMove(state, { type: 'FILL_UNIT_NOTES', unitType: 'row', unitIndex: 0 });
  assert.equal(unitHasCellsWithoutNotes(state, row0), false, 'nothing left to fill in that row');
});
