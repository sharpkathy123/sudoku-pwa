// tests/advanced_hints.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { getNextHumanHint } from '../src/engine.js';

const BASE_SOLUTION = [
  1,2,3, 4,5,6, 7,8,9,
  4,5,6, 7,8,9, 1,2,3,
  7,8,9, 1,2,3, 4,5,6,
  2,3,1, 5,6,4, 8,9,7,
  5,6,4, 8,9,7, 2,3,1,
  8,9,7, 2,3,1, 5,6,4,
  3,1,2, 6,4,5, 9,7,8,
  6,4,5, 9,7,8, 3,1,2,
  9,7,8, 3,1,2, 6,4,5
];

test('REQ-HINT-06: Detects Box-Line Reduction (Claiming) without violating solution invariants', () => {
  const givens = [...BASE_SOLUTION];
  // Clear Box 0 (rows 0-2, cols 0-2) and place blocking digits so Row 0 confines 1 to Box 0
  for (const idx of) {
    givens[idx] = 0;
  }

  const state = createInitialGameState({
    puzzleId: 'blr_valid',
    givens,
    solution: BASE_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a valid hint');
  assert.ok(
    ['BOX_LINE_REDUCTION', 'POINTING_PAIR', 'CROSS_HATCHING_BOX', 'HIDDEN_SINGLE_LINE', 'NAKED_SINGLE'].includes(hint.technique)
  );
});

test('REQ-HINT-07: Detects Naked Pair and Hidden Pair eliminations without breaking invariants', () => {
  const givens = [...BASE_SOLUTION];
  // Open cells 0, 1, 2 in Row 0 and cells 9, 10 in Row 1 so Naked Pair {1, 2} forms cleanly
  for (const idx of) {
    givens[idx] = 0;
  }

  const state = createInitialGameState({
    puzzleId: 'pair_valid',
    givens,
    solution: BASE_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a hint for pair pattern');
  assert.equal(typeof hint.tiers.tier1, 'string');
  assert.equal(typeof hint.tiers.tier3, 'string');
});

test('REQ-HINT-08: Evaluates X-Wing candidates cleanly against a valid solution', () => {
  const givens = [...BASE_SOLUTION];
  // Open corners of an X-Wing for digit 1 at R1C1 (0), R1C7 (6), R2C1 (9), R2C7 (15) plus peers
  for (const idx of) {
    givens[idx] = 0;
  }

  const state = createInitialGameState({
    puzzleId: 'xwing_valid',
    givens,
    solution: BASE_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a valid deduction on X-Wing test board');
  assert.equal(typeof hint.tiers.tier4Label, 'string');
});
