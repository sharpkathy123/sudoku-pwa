// tests/advanced_hints.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { countSolutions, getNextHumanHint, getWorkingCandidates } from '../src/engine.js';

// Rule for every technique test: the board must be one where the technique under
// test is the FIRST step a player could take. Hints follow human order, so a board
// with an easier step (such as a Full House) tests that easier step instead.
// These boards are real mid-game positions found by playing generated puzzles on hints.
function stateFrom(puzzleId, boardString, notesString = null) {
  const givens = [...boardString].map(Number);
  const solved = countSolutions(givens, 2);
  assert.equal(solved.count, 1, puzzleId + ' must have a unique solution');
  const state = createInitialGameState({ puzzleId, givens, solution: solved.solution });
  if (notesString) {
    state.pencilMarks = notesString.split(',').map((cell) => [...cell].map(Number));
  }
  return state;
}

function assertFirstStepIs(state, technique) {
  const hint = getNextHumanHint(state);
  assert.ok(hint !== null, 'Expected a ' + technique + ' hint');
  assert.equal(hint.technique, technique, 'Fixture rule: ' + technique + ' must be the first available step');
  assert.equal(hint.action.type, 'ELIMINATE_NOTES');
  assert.ok(hint.action.changes.length > 0);
  // Every elimination must remove a number the player still has, and never an answer.
  const working = getWorkingCandidates(state);
  for (const { index, digit } of hint.action.changes) {
    assert.ok(working[index].includes(digit), 'Elimination must change what the player sees');
    assert.notEqual(state.solution[index], digit, 'Elimination must never remove the answer');
  }
  for (const tier of ['tier1', 'tier2', 'tier3', 'tier4Label']) {
    assert.equal(typeof hint.tiers[tier], 'string');
  }
}

test('REQ-HINT-06: Engine detects BOX_LINE_REDUCTION (Claiming) when it is the first available step', () => {
  assertFirstStepIs(
    stateFrom('blr', '012600000040010000970400200159876324823549007764123589030000700690050038080360090'),
    'BOX_LINE_REDUCTION'
  );
});

test('REQ-HINT-07: Engine detects HIDDEN_PAIR when it is the first available step', () => {
  assertFirstStepIs(
    stateFrom('hidden_pair', '670100030230060500195340860526400378983500146417638200061000020059200680842906703'),
    'HIDDEN_PAIR'
  );
});

test('REQ-HINT-08: Engine detects X_WING from the notes the player has', () => {
  assertFirstStepIs(
    stateFrom(
      'xwing',
      '806307124200100500007042030000003000062804300300200001500009003008000700020000009',
      ',,,,,,,,,,34,34,,,,,679,67,,,,,,,,,,147,1478,59,,,,,,,17,,,,,,,,,,478,59,,,,,,,,47,,,2678,,,,,469,349,,,2356,,,,,467,,,,35678,,,,'
    ),
    'X_WING'
  );
});

test('REQ-HINT-07: Engine detects NAKED_PAIR when it is the first available step', () => {
  assertFirstStepIs(
    stateFrom('naked_pair', '106034058009080000083100060004008310918320070007401829005209080801040502002800700'),
    'NAKED_PAIR'
  );
});

test('REQ-HINT-01: Engine detects POINTING_PAIR when it is the first available step', () => {
  assertFirstStepIs(
    stateFrom('pointing', '000400000070063000000050120600000300009005000358000004000910000921004070003002910'),
    'POINTING_PAIR'
  );
});
