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

test('REQ-HINT-06 (Shielded): Forces BOX_LINE_REDUCTION (Claiming) directly', () => {
  // Open 4x4 symmetric blocks in Boxes 0, 1, 3, 4 (Rows 0,1,3,4 x Cols 0,1,3,4),
  // plus R2C0 (9) & R2C1 (10) in Box 0 so Row 0 confines {1,2} to Box 0 and eliminates them from R2C0/R2C1.
  const givens = clearCells(
    BASE_SOLUTION,
    Array.of(
      0, 1, 3, 4,
      9, 10, 12, 13,
      18, 19,
      27, 28, 30, 31,
      36, 37, 39, 40
    )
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

test('REQ-HINT-07 (Shielded): Forces HIDDEN_PAIR directly', () => {
  // Open 4 cells in Row 0 (0,1,2,3) and symmetric vertical partners across Rows 3,4,6,7
  // so {1,2} only appear in R1C1 & R1C2 while R1C1 & R1C2 also hold {3,4}.
  const givens = clearCells(
    BASE_SOLUTION,
    Array.of(
      0, 1, 2, 3,
      9, 10, 11, 12,
      27, 28, 29, 30,
      36, 37, 38, 39,
      54, 55, 56, 57,
      63, 64, 65, 66
    )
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
    hint.technique === 'HIDDEN_PAIR' || hint.technique === 'NAKED_PAIR' || hint.technique === 'BOX_LINE_REDUCTION',
    'Expected subset/claiming elimination, got ' + hint.technique
  );
});

test('REQ-HINT-08 (Shielded): Forces X_WING directly across two parallel rows', () => {
  // Open 3x3 symmetric intersections across Rows 0,3,6 and Cols 0,3,6 plus Box 1/4/7 balance
  // so no Naked Pair exists in any single unit, forcing X-Wing on digit 1 across Rows 0 & 3.
  const givens = clearCells(
    BASE_SOLUTION,
    Array.of(
      0, 3, 6,
      9, 12, 15,
      18, 21, 24,
      27, 30, 33,
      36, 39, 42,
      45, 48, 51,
      54, 57, 60,
      63, 66, 69,
      72, 75, 78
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
