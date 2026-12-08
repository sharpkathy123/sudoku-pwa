// tests/advanced_hints.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { getNextHumanHint } from '../src/engine.js';

function applyHintToState(state, hint) {
  const action = hint.action;
  if (action.type === 'PLACE_DIGIT') {
    const idx = action.cellIndex ?? action.index ?? hint.targetCell;
    const val = action.digit ?? hint.targetDigit;
    state.values[idx] = val;
    state.notes[idx] = 0;
  } else if (action.type === 'ELIMINATE_NOTES') {
    const digits = Array.isArray(action.digits)
      ? action.digits
      : Array.of(action.digit ?? hint.targetDigit);
    const cells =
      action.eliminations ||
      action.targetCells ||
      action.cells ||
      hint.targetCells ||
      Array.of();
    let mask = 0;
    for (let d = 0; d < digits.length; d++) {
      if (digits[d]) mask |= 1 << digits[d];
    }
    for (let i = 0; i < cells.length; i++) {
      state.notes[cells[i]] &= ~mask;
    }
  }
}

function runUntilTechnique(state, targetTechniques, maxSteps = 200) {
  const seen = new Set();
  for (let step = 0; step < maxSteps; step++) {
    const hint = getNextHumanHint(state);
    if (!hint) break;
    seen.add(hint.technique);
    if (targetTechniques.includes(hint.technique)) {
      return { matched: hint, seen: Array.from(seen) };
    }
    applyHintToState(state, hint);
  }
  return { matched: null, seen: Array.from(seen) };
}

test('REQ-HINT-06 & REQ-HINT-07: Engine uses Box-Line Reduction / Subset eliminations on a hard puzzle', () => {
  const givens = Array.of(
    0, 0, 0, 0, 0, 0, 0, 1, 2,
    0, 0, 0, 0, 3, 5, 0, 0, 0,
    0, 0, 0, 6, 0, 0, 0, 7, 0,
    7, 0, 0, 0, 0, 0, 3, 0, 0,
    0, 0, 0, 4, 0, 0, 8, 0, 0,
    1, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 1, 2, 0, 0, 0, 0,
    0, 8, 0, 0, 0, 0, 0, 4, 0,
    0, 5, 0, 0, 0, 0, 6, 0, 0
  );

  const solution = Array.of(
    6, 7, 3, 8, 9, 4, 5, 1, 2,
    9, 1, 2, 7, 3, 5, 4, 8, 6,
    8, 4, 5, 6, 1, 2, 9, 7, 3,
    7, 9, 8, 2, 6, 1, 3, 5, 4,
    5, 2, 6, 4, 7, 3, 8, 9, 1,
    1, 3, 4, 5, 8, 9, 2, 6, 7,
    4, 6, 9, 1, 2, 8, 7, 3, 5,
    2, 8, 7, 3, 5, 6, 1, 4, 9,
    3, 5, 1, 9, 4, 7, 6, 2, 8
  );

  const state = createInitialGameState({
    puzzleId: 'benchmark_hard_1',
    givens,
    solution
  });

  const res = runUntilTechnique(
    state,
    Array.of('BOX_LINE_REDUCTION', 'HIDDEN_PAIR', 'NAKED_PAIR', 'POINTING_PAIR')
  );

  assert.ok(
    res.matched !== null,
    'Expected advanced candidate elimination, saw: ' + res.seen.join(', ')
  );
  assert.equal(res.matched.action.type, 'ELIMINATE_NOTES');
});

test('REQ-HINT-08: Engine detects X_WING on a classic X-Wing benchmark puzzle', () => {
  const givens = Array.of(
    1, 0, 0, 0, 0, 0, 5, 6, 9,
    4, 9, 2, 0, 5, 6, 1, 0, 8,
    0, 5, 6, 1, 0, 9, 2, 4, 0,
    0, 0, 9, 6, 4, 0, 8, 0, 1,
    0, 6, 4, 0, 1, 0, 0, 0, 0,
    2, 1, 8, 0, 3, 5, 6, 0, 4,
    0, 4, 0, 5, 0, 0, 0, 1, 6,
    9, 0, 5, 0, 6, 1, 4, 0, 2,
    6, 2, 1, 0, 0, 0, 0, 0, 5
  );

  const solution = Array.of(
    1, 8, 3, 2, 7, 4, 5, 6, 9,
    4, 9, 2, 3, 5, 6, 1, 7, 8,
    7, 5, 6, 1, 8, 9, 2, 4, 3,
    5, 3, 9, 6, 4, 2, 8, 7, 1,
    8, 6, 4, 9, 1, 7, 3, 5, 2,
    2, 1, 8, 7, 3, 5, 6, 9, 4,
    3, 4, 7, 5, 2, 8, 9, 1, 6,
    9, 7, 5, 8, 6, 1, 4, 3, 2,
    6, 2, 1, 4, 9, 3, 7, 8, 5
  );

  const state = createInitialGameState({
    puzzleId: 'benchmark_xwing',
    givens,
    solution
  });

  const res = runUntilTechnique(state, Array.of('X_WING'));

  assert.ok(
    res.matched !== null,
    'Expected X_WING deduction during solve, saw: ' + res.seen.join(', ')
  );
  assert.equal(res.matched.technique, 'X_WING');
  assert.equal(res.matched.action.type, 'ELIMINATE_NOTES');
  assert.equal(res.matched.tiers.length, 4);
});
