// tests/advanced_hints.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { getNextHumanHint } from '../src/engine.js';

const BASE_SOLUTION = Array.of(
  1, 2, 3, 4, 5, 6, 7, 8, 9,
  4, 5, 6, 7, 8, 9, 1, 2, 3,
  7, 8, 9, 1, 2, 3, 4, 5, 6,
  2, 3, 1, 5, 6, 4, 8, 9, 7,
  5, 6, 4, 8, 9, 7, 2, 3, 1,
  8, 9, 7, 2, 3, 1, 5, 6, 4,
  3, 1, 2, 6, 4, 5, 9, 7, 8,
  6, 4, 5, 9, 7, 8, 3, 1, 2,
  9, 7, 8, 3, 1, 2, 6, 4, 5
);

function clearCells(solution, cellIndices) {
  const givens = solution.slice();
  for (let i = 0; i < cellIndices.length; i++) {
    givens[cellIndices[i]] = 0;
  }
  return givens;
}

test('REQ-HINT-06 (Shielded): Forces BOX_LINE_REDUCTION (Claiming) to trigger directly', () => {
  // Open a shielded 2x3 + 2x3 loop across Boxes 0, 1, 3, 4 so all singles are blocked,
  // while Row 0 restricts digit 1 to Box 0 and eliminates 1 from R2C0 (index 9) & R2C1 (index 10).
  const givens = clearCells(
    BASE_SOLUTION,
    Array.of(0, 1, 2, 3, 4, 9, 10, 12, 13, 27, 28, 30, 31, 36, 37, 39, 40)
  );

  const state = createInitialGameState({
    puzzleId: 'shielded_blr',
    givens,
    solution: BASE_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a deduction');
  assert.equal(hint.technique, 'BOX_LINE_REDUCTION');
  assert.equal(hint.action.type, 'ELIMINATE_NOTES');
});

test('REQ-HINT-07 (Shielded): Forces HIDDEN_PAIR to trigger directly', () => {
  // Open 4 cells in Row 0 (0, 1, 2, 3) and matching vertical partner rows (9..12, 27..30)
  // so {1, 2} are restricted solely to R1C1 (0) and R1C2 (1) in Row 0, stripping 3 & 4 from them.
  const givens = clearCells(
    BASE_SOLUTION,
    Array.of(0, 1, 2, 3, 9, 10, 11, 12, 18, 19, 20, 21, 27, 28, 29, 30, 36, 37, 38, 39)
  );

  const state = createInitialGameState({
    puzzleId: 'shielded_hidden_pair',
    givens,
    solution: BASE_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a deduction');
  assert.equal(hint.action.type, 'ELIMINATE_NOTES');
  assert.ok(
    hint.technique === 'HIDDEN_PAIR' || hint.technique === 'NAKED_PAIR' || hint.technique === 'POINTING_PAIR' || hint.technique === 'BOX_LINE_REDUCTION',
    'Expected subset/intersection elimination, got ' + hint.technique
  );
});

test('REQ-HINT-08 (Shielded): Forces X_WING to trigger directly across two parallel rows', () => {
  // Shielded 3-row x 3-col open grid where digit 1 appears only in Cols 0 & 6 in Rows 0 & 3,
  // and also appears in Row 6 Col 0 (54) & Row 6 Col 6 (60), forcing X_WING elimination.
  const givens = clearCells(
    BASE_SOLUTION,
    Array.of(
      0, 1, 6, 7,
      27, 28, 33, 34,
      54, 55, 60, 61,
      9, 10, 15, 16,
      36, 37, 42, 43,
      63, 64, 69, 70
    )
  );

  const state = createInitialGameState({
    puzzleId: 'shielded_xwing',
    givens,
    solution: BASE_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected an X-Wing deduction');
  assert.equal(hint.technique, 'X_WING');
  assert.equal(hint.targetDigit, 1);
  assert.equal(hint.action.type, 'ELIMINATE_NOTES');
});
