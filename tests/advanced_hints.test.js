// tests/advanced_hints.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { countSolutions, getNextHumanHint } from '../src/engine.js';

function createVerifiedState(puzzleId, givens) {
  const solved = countSolutions(givens, 2);
  assert.equal(solved.count, 1, puzzleId + ' must have a unique solution');
  return createInitialGameState({
    puzzleId,
    givens,
    solution: solved.solution
  });
}

test('REQ-HINT-06: Engine detects BOX_LINE_REDUCTION (Claiming) and returns valid ELIMINATE_NOTES payload', () => {
  const givens = Array.of(
    0, 0, 0, 8, 9, 4, 5, 1, 2,
    9, 1, 2, 7, 3, 5, 4, 8, 6,
    0, 0, 5, 6, 1, 2, 9, 7, 3,
    7, 9, 8, 2, 6, 1, 3, 5, 4,
    5, 2, 6, 4, 7, 3, 8, 9, 1,
    1, 3, 4, 5, 8, 9, 2, 6, 7,
    4, 0, 9, 1, 2, 8, 7, 3, 5,
    2, 8, 7, 3, 5, 6, 1, 4, 9,
    3, 5, 1, 9, 4, 7, 6, 2, 8
  );

  const state = createVerifiedState('verified_blr', givens);
  const hint = getNextHumanHint(state);

  assert.ok(hint !== null, 'Expected a BOX_LINE_REDUCTION hint');
  assert.equal(hint.technique, 'BOX_LINE_REDUCTION');
  assert.equal(hint.action.type, 'ELIMINATE_NOTES');
  assert.ok(Array.isArray(hint.action.changes) && hint.action.changes.length > 0);
  assert.ok(hint.tiers && typeof hint.tiers.tier1 === 'string');
});

test('REQ-HINT-07: Engine detects HIDDEN_PAIR and returns valid ELIMINATE_NOTES payload', () => {
  const givens = Array.of(
    0, 0, 0, 0, 9, 4, 5, 1, 2,
    9, 1, 2, 7, 3, 5, 4, 8, 6,
    0, 0, 5, 6, 1, 2, 9, 7, 3,
    7, 9, 0, 0, 6, 1, 3, 5, 4,
    5, 2, 6, 4, 7, 3, 8, 9, 1,
    1, 3, 4, 5, 8, 9, 2, 6, 7,
    4, 0, 9, 1, 2, 8, 7, 3, 5,
    2, 8, 7, 3, 5, 6, 1, 4, 9,
    3, 5, 1, 9, 4, 7, 6, 2, 8
  );

  const state = createVerifiedState('verified_hidden_pair', givens);
  const hint = getNextHumanHint(state);

  assert.ok(hint !== null, 'Expected a HIDDEN_PAIR hint');
  assert.equal(hint.technique, 'HIDDEN_PAIR');
  assert.equal(hint.action.type, 'ELIMINATE_NOTES');
  assert.ok(Array.isArray(hint.action.changes) && hint.action.changes.length > 0);
  assert.ok(hint.tiers && typeof hint.tiers.tier1 === 'string');
});

test('REQ-HINT-08: Engine detects X_WING across parallel lines and returns valid ELIMINATE_NOTES payload', () => {
  const givens = Array.of(
    0, 0, 3, 8, 9, 4, 5, 0, 2,
    9, 0, 2, 7, 3, 5, 4, 8, 0,
    8, 4, 5, 6, 0, 2, 9, 7, 3,
    0, 9, 8, 2, 6, 0, 3, 5, 4,
    5, 2, 6, 4, 7, 3, 8, 9, 1,
    1, 3, 4, 5, 8, 9, 2, 6, 7,
    4, 6, 9, 1, 2, 8, 7, 3, 5,
    2, 8, 7, 3, 5, 6, 0, 4, 9,
    3, 5, 0, 9, 4, 7, 6, 2, 8
  );

  const state = createVerifiedState('verified_xwing', givens);
  const hint = getNextHumanHint(state);

  assert.ok(hint !== null, 'Expected an X_WING hint');
  assert.equal(hint.technique, 'X_WING');
  assert.equal(hint.action.type, 'ELIMINATE_NOTES');
  assert.ok(Array.isArray(hint.action.changes) && hint.action.changes.length > 0);
  assert.ok(hint.tiers && typeof hint.tiers.tier1 === 'string');
});
