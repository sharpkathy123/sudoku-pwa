import { readFileSync } from 'node:fs';
// tests/hints.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { applyMove } from '../src/state.js';
import { getNextHumanHint } from '../src/engine.js';

const SAMPLE_GIVENS = [
  0,0,3, 0,2,0, 6,0,0,
  9,0,0, 3,0,5, 0,0,1,
  0,0,1, 8,0,6, 4,0,0,
  0,0,8, 1,0,2, 9,0,0,
  7,0,0, 0,0,0, 0,0,8,
  0,0,6, 7,0,8, 2,0,0,
  0,0,2, 6,0,9, 5,0,0,
  8,0,0, 2,0,3, 0,0,9,
  0,0,5, 0,1,0, 3,0,0
];

const SAMPLE_SOLUTION = [
  4,8,3, 9,2,1, 6,5,7,
  9,6,7, 3,4,5, 8,2,1,
  2,5,1, 8,7,6, 4,9,3,
  5,4,8, 1,3,2, 9,7,6,
  7,2,9, 5,6,4, 1,3,8,
  1,3,6, 7,9,8, 2,4,5,
  3,7,2, 6,8,9, 5,1,4,
  8,1,4, 2,5,3, 7,6,9,
  6,9,5, 4,1,7, 3,8,2
];

test('R3: First hint uses visual scanning with four tiers', () => {
  const state = createInitialGameState({
    puzzleId: 'sample',
    givens: SAMPLE_GIVENS,
    solution: SAMPLE_SOLUTION
  });

  const hint = getNextHumanHint(state);
  assert.equal(hint.requiresNotes, false, 'Initial hint should not require pencil marks');
  assert.ok(hint.tiers.tier1.length > 0, 'Tier 1 conceptual nudge must be present');
  assert.ok(hint.tiers.tier2.length > 0, 'Tier 2 region focus must be present');
  assert.ok(hint.tiers.tier3.length > 0, 'Tier 3 visual explanation must be present');
  assert.ok(hint.tiers.tier4Label.length > 0, 'Tier 4 Apply button label must be present');
  assert.equal(hint.action.type, 'PLACE_DIGIT');

  // The label the player sees must count the same four tiers.
  const appSrc = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(appSrc, /'Tier ' \+ hintTier \+ ' of 4'/, 'Hint label must count four tiers');
  assert.match(html, /id="hintTierLabel"[^>]*>Tier 1 of 4</, 'Default hint label must read Tier 1 of 4');

  // Provable correctness check: suggested digit MUST match the unique solution
  const { index, digit } = hint.action.changes[0];
  assert.equal(digit, SAMPLE_SOLUTION[index], 'Hint must never suggest an incorrect digit');
});

test('R3: Mistakes are pointed out before any forward step', () => {
  let state = createInitialGameState({
    puzzleId: 'sample',
    givens: SAMPLE_GIVENS,
    solution: SAMPLE_SOLUTION
  });

  // Place an incorrect digit (9 instead of 4) in cell 0
  state = applyMove(state, { type: 'SET_DIGIT', index: 0, digit: 9 });

  const hint = getNextHumanHint(state);
  assert.equal(hint.technique, 'ERROR_INTERCEPT');
  assert.deepEqual(hint.targetCells, [0]);
});
