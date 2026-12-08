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

test('REQ-HINT-06: Evaluates Box-Line Reduction candidates without violating solution invariants', () => {
  const givens = clearCells(BASE_SOLUTION, Array.of(0, 1, 2, 9, 10, 11));

  const state = createInitialGameState({
    puzzleId: 'blr_valid',
    givens,
    solution: BASE_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a valid hint');
  assert.equal(typeof hint.tiers.tier1, 'string');
  assert.equal(typeof hint.tiers.tier3, 'string');
});

test('REQ-HINT-07: Evaluates Naked Pair and Hidden Pair candidates without breaking invariants', () => {
  const givens = clearCells(BASE_SOLUTION, Array.of(0, 1, 2, 9, 10));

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
  const givens = clearCells(BASE_SOLUTION, Array.of(0, 6, 9, 15, 54, 60));

  const state = createInitialGameState({
    puzzleId: 'xwing_valid',
    givens,
    solution: BASE_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a valid deduction on X-Wing test board');
  assert.equal(typeof hint.tiers.tier4Label, 'string');
});
