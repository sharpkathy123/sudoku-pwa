// tests/bank.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPERT_BANK } from '../src/expert-bank.js';
import { countSolutions, ratePuzzle, reshufflePuzzle, DIFFICULTY_LEVEL, generatePuzzle, getNextHumanHint } from '../src/engine.js';
import { createInitialGameState } from '../src/schemas.js';
import { applyMove } from '../src/state.js';
import { useSeed } from './seeded-random.js';

useSeed(17); // same puzzles on every run

test('R1: Every Expert bank puzzle needs an Expert step, every kind is in the mix, and reshuffling keeps it that way', () => {
  assert.ok(EXPERT_BANK.length >= 20, 'the bank needs enough puzzles to feel varied');
  assert.equal(new Set(EXPERT_BANK).size, EXPERT_BANK.length, 'no duplicates in the bank');
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  EXPERT_BANK.forEach((entry, n) => {
    assert.match(entry, /^[0-9]{81}$/);
    const givens = [...entry].map(Number);
    const { count, solution } = countSolutions(givens, 2);
    assert.equal(count, 1, 'bank puzzle ' + n + ' must have one solution');
    assert.equal(ratePuzzle(givens, solution), DIFFICULTY_LEVEL.expert, 'bank puzzle ' + n + ' must need an Expert step');
    {
      const shuffled = reshufflePuzzle(givens, random);
      const again = countSolutions(shuffled, 2);
      assert.equal(again.count, 1);
      assert.equal(ratePuzzle(shuffled, again.solution), DIFFICULTY_LEVEL.expert, 'reshuffled puzzle ' + n + ' changed level');
    }
  });
  assert.equal(generatePuzzle('expert').level, DIFFICULTY_LEVEL.expert);
  // Every Expert step shows up somewhere in the bank, so players meet them all.
  const seen = new Set();
  for (const entry of EXPERT_BANK) {
    const givens = [...entry].map(Number);
    let state = createInitialGameState({ puzzleId: 'bank', givens, solution: countSolutions(givens, 2).solution });
    for (let k = 0; k < 500; k++) {
      const hint = getNextHumanHint(state);
      if (!hint) break;
      seen.add(hint.technique);
      state = applyMove(state, { type: 'APPLY_HINT', hint });
    }
  }
  for (const step of ['X_WING', 'Y_WING', 'SWORDFISH', 'COLORING']) assert.ok(seen.has(step), 'no bank puzzle needs ' + step);
});

test('R3: Every solving step works the same way whichever way the board is turned', () => {
  // Turning or relabelling a board can't change which steps it needs, so a
  // step found only in one direction (as X-Wing once was) shows up here.
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const entry of EXPERT_BANK.slice(0, 20)) {
    const givens = [...entry].map(Number);
    const level = ratePuzzle(givens, countSolutions(givens, 2).solution);
    for (let k = 0; k < 4; k++) {
      const turned = reshufflePuzzle(givens, random);
      assert.equal(ratePuzzle(turned, countSolutions(turned, 2).solution), level);
    }
  }
});
