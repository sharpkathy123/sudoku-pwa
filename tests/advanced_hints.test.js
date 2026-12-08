// tests/advanced_hints.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { solveUnique } from '../src/solver.js';
import { getNextHumanHint } from '../src/engine.js';

function buildStateFromDigits(puzzleId, digits) {
  const solved = solveUnique(digits);
  assert.equal(solved.status, 'UNIQUE', 'Benchmark puzzle must have a unique solution');
  return createInitialGameState({
    puzzleId,
    givens: digits,
    solution: solved.solution
  });
}

function applyHintToState(state, hint) {
  if (hint.action.type === 'PLACE_DIGIT') {
    const idx = hint.action.cellIndex;
    const val = hint.action.digit;
    state.board.values[idx] = val;
    state.board.notes[idx] = 0;
  } else if (hint.action.type === 'ELIMINATE_NOTES') {
    const mask = 1 << hint.action.digit;
    for (let i = 0; i < hint.action.eliminations.length; i++) {
      const idx = hint.action.eliminations[i];
      state.board.notes[idx] &= ~mask;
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
  // Classic Hodoku / SudokuWiki Hard benchmark puzzle requiring locked candidates & pairs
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

  const state = buildStateFromDigits('benchmark_hard_1', givens);
  const res = runUntilTechnique(
    state,
    Array.of('BOX_LINE_REDUCTION', 'HIDDEN_PAIR', 'NAKED_PAIR', 'POINTING_PAIR')
  );

  assert.ok(
    res.matched !== null,
    'Expected advanced candidate elimination, saw: ' + res.seen.join(', ')
  );
  assert.equal(res.matched.action.type, 'ELIMINATE_NOTES');
  assert.ok(res.matched.action.eliminations.length > 0);
});

test('REQ-HINT-08: Engine detects X_WING on a classic X-Wing benchmark puzzle', () => {
  // Famous SudokuWiki X-Wing example puzzle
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

  const state = buildStateFromDigits('benchmark_xwing', givens);
  const res = runUntilTechnique(state, Array.of('X_WING'));

  assert.ok(
    res.matched !== null,
    'Expected X_WING deduction during solve, saw: ' + res.seen.join(', ')
  );
  assert.equal(res.matched.technique, 'X_WING');
  assert.equal(res.matched.action.type, 'ELIMINATE_NOTES');
  assert.ok(res.matched.action.eliminations.length > 0);
  assert.equal(res.matched.tiers.length, 4);
});
