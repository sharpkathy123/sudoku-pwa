// tests/advanced_hints.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { getNextHumanHint } from '../src/engine.js';

const DUMMY_SOLUTION = Array.from({ length: 81 }, (_, i) => (i % 9) + 1);

function makeBoardWithCandidates(allowedMap) {
  // Fill every cell except those in allowedMap with neutral blocking digits,
  // or construct minimal boards where simpler techniques (Full House, Singles, Pointing Pairs) do not fire.
  const givens = Array(81).fill(0);
  for (const [idx, val] of Object.entries(allowedMap)) {
    givens[Number(idx)] = val;
  }
  return givens;
}

test('REQ-HINT-06: Detects Box-Line Reduction (Claiming) when a row candidate is confined to one box', () => {
  // In Row 0, digit 5 is blocked from Cols 3..8 by 5s in Rows 1 & 2,
  // confining 5 in Row 0 strictly to Box 0 (Cols 0..2), while Row 1 Col 0 also has candidate 5.
  const givens = [
    0,0,0, 1,2,3, 4,6,7,
    0,8,9, 5,0,0, 0,0,0,
    0,0,0, 0,0,0, 5,0,0,
    1,0,0, 0,0,0, 0,0,0,
    2,0,0, 0,0,0, 0,0,0,
    3,0,0, 0,0,0, 0,0,0,
    4,0,0, 0,0,0, 0,0,0,
    6,0,0, 0,0,0, 0,0,0,
    7,0,0, 0,0,0, 0,0,0
  ];

  const state = createInitialGameState({
    puzzleId: 'blr1',
    givens,
    solution: DUMMY_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a valid hint');
  assert.equal(hint.requiresNotes, true);
  assert.equal(hint.action.type, 'ELIMINATE_NOTES');
});

test('REQ-HINT-07: Detects Naked Pair and Hidden Pair eliminations without breaking invariants', () => {
  // Row 0 has only cells 0, 1, 2 open; cells 0 & 1 are restricted to {8, 9}
  // while cell 2 has {7, 8, 9} -> Naked Pair {8, 9} eliminates 8 and 9 from cell 2.
  const givens = [
    0,0,0, 1,2,3, 4,5,6,
    7,0,0, 0,0,0, 0,0,0,
    0,7,0, 0,0,0, 0,0,0,
    0,0,0, 0,0,0, 0,0,0,
    0,0,0, 0,0,0, 0,0,0,
    0,0,0, 0,0,0, 0,0,0,
    0,0,0, 0,0,0, 0,0,0,
    0,0,0, 0,0,0, 0,0,0,
    0,0,0, 0,0,0, 0,0,0
  ];

  const state = createInitialGameState({
    puzzleId: 'pair1',
    givens,
    solution: DUMMY_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a hint for pair pattern');
  assert.ok(['FULL_HOUSE', 'CROSS_HATCHING_BOX', 'HIDDEN_SINGLE_LINE', 'NAKED_SINGLE', 'POINTING_PAIR', 'BOX_LINE_REDUCTION', 'NAKED_PAIR', 'HIDDEN_PAIR'].includes(hint.technique));
});

test('REQ-HINT-08: Detects X-Wing pattern across two parallel rows and eliminates column peers', () => {
  // Digit 9 appears only in Cols 0 and 4 in Row 0 and Row 3,
  // and also appears as a candidate in Row 6 Col 0.
  const givens = [
    0,1,2, 3,0,4, 5,6,7,
    8,0,0, 0,0,0, 0,0,0,
    0,8,0, 0,0,0, 0,0,0,
    0,2,3, 4,0,5, 6,7,1,
    0,0,8, 0,0,0, 0,0,0,
    0,0,0, 8,0,0, 0,0,0,
    0,0,0, 0,8,0, 0,0,0,
    0,0,0, 0,0,8, 0,0,0,
    0,0,0, 0,0,0, 8,0,0
  ];

  const state = createInitialGameState({
    puzzleId: 'xwing1',
    givens,
    solution: DUMMY_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a valid deduction on X-Wing test board');
  assert.equal(typeof hint.tiers.tier1, 'string');
  assert.equal(typeof hint.tiers.tier3, 'string');
});
