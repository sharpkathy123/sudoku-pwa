// tests/advanced_hints.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../src/schemas.js';
import { countSolutions, getNextHumanHint, getWorkingCandidates, getEffectiveBoard, getRow, getCol, getBox } from '../src/engine.js';
import { collectHints } from './hint-samples.js';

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

test('R3: Finds Claiming when it is the first step available', () => {
  assertFirstStepIs(
    stateFrom(
      'blr',
      '500086304800354901043100568058001493300008157007035286085610709709840605030500802',
      ',1279,12,279,,,,27,,,267,26,,,,,27,,29,,,,279,79,,,,26,,,27,267,,,,,,269,246,249,269,,,,,149,19,,49,,,,,,24,,,,,23,,34,,,12,,,,23,,13,,146,,146,,79,79,,14,'
    ),
    'BOX_LINE_REDUCTION'
  );
});

test('R3: Finds a Hidden Pair when it is the first step available', () => {
  assertFirstStepIs(
    stateFrom(
      'hidden_pair',
      '800400006400203970030006400075008004983542167040037050518729643390804700704300000',
      ',25,1279,,1579,15,235,123,,,56,16,,158,,,,158,12,,1279,19,15789,,,128,1258,126,,,169,19,,23,239,,,,,,,,,,,126,,12,169,,,28,,289,,,,,,,,,,,,26,,156,,,12,125,,26,,,156,15,258,1289,12589'
    ),
    'HIDDEN_PAIR'
  );
});

test('R3: Finds an X-Wing from the notes the player has', () => {
  assertFirstStepIs(
    stateFrom(
      'xwing',
      '806307124200100500007042030000003000062804300300200001500009003008000700020000009',
      ',,,,,,,,,,34,34,,,,,679,67,,,,,,,,,,147,1478,59,,,,,,,17,,,,,,,,,,478,59,,,,,,,,47,,,2678,,,,,469,349,,,2356,,,,,467,,,,35678,,,,'
    ),
    'X_WING'
  );
});

test('R3: Finds a Naked Pair when it is the first step available', () => {
  assertFirstStepIs(
    stateFrom('naked_pair', '106034058009080000083100060004008310918320070007401829005209080801040502002800700'),
    'NAKED_PAIR'
  );
});

test('R3: Finds a Pointing Pair when it is the first step available', () => {
  assertFirstStepIs(
    stateFrom('pointing', '560000800047500012010000506485001739731495628926738154070000065093050000650070080'),
    'POINTING_PAIR'
  );
});

// Notes steps come easiest to find first: two squares showing the same two
// numbers in one row, column or box come before Pointing and Claiming, which
// track one number across a box and a line. The owner's own board (Dec 24):
// box 5 had 3 and 9 as the only notes in row 4, column 5 and row 5, column 5.
test('R3: Notes steps come easiest to find first: a pair before Pointing and Claiming', () => {
  const state = stateFrom('owner_box5', '007000000204000306000060400008000260002608001076125890005872100000540600000016050');
  assertFirstStepIs(state, 'NAKED_PAIR');
  const hint = getNextHumanHint(state);
  assert.deepEqual(hint.targetCells.slice(0, 2), [31, 40], 'the pair is row 4, column 5 and row 5, column 5');
  assert.deepEqual(hint.action.changes.map((c) => c.digit).sort(), [3, 3, 9, 9], 'it clears both 3 and 9, not only the 3');

  // Across real games: whenever a later notes step is offered, no useful pair was waiting.
  const units = [];
  for (let n = 0; n < 9; n++) {
    for (const pick of [getRow, getCol, getBox]) units.push([...Array(81).keys()].filter((i) => pick(i) === n));
  }
  const pairWaiting = (s) => {
    const board = getEffectiveBoard(s);
    const notes = getWorkingCandidates(s, board);
    return units.some((unit) => {
      const two = unit.filter((i) => board[i] === 0 && notes[i].length === 2);
      return two.some((a, x) => two.slice(x + 1).some((b) => notes[a].join() === notes[b].join() &&
        unit.some((o) => o !== a && o !== b && board[o] === 0 && notes[o].some((d) => notes[a].includes(d)))));
    });
  };
  let later = 0;
  for (const { hint: h, state: s } of collectHints()) {
    if (['POINTING_PAIR', 'BOX_LINE_REDUCTION', 'HIDDEN_PAIR', 'X_WING'].includes(h.technique)) {
      later++;
      assert.ok(!pairWaiting(s), h.technique + ' was offered while an easier pair was waiting');
    }
  }
  assert.ok(later > 0, 'no later notes step was checked');
});

// Triples: the pair steps with three squares and three numbers. They come after
// hidden pairs and before X-Wing. Real mid-game positions from seeded play.
test('R3: Finds a Naked Triple when it is the first step available', () => {
  assertFirstStepIs(
    stateFrom(
      'naked_triple',
      '020834579547002836983576124470003950090057240000008007039061485000089000060005790',
      '16,,16,,,,,,,,,,19,19,,,,,,,,,,,,,,,,168,126,12,,,,18,1368,,168,16,,,,,138,123,15,125,49,49,,36,16,,27,,,27,,,,,,127,15,1245,2347,,,36,16,123,128,,1248,234,24,,,,123'
    ),
    'NAKED_TRIPLE'
  );
});

test('R3: Finds a Hidden Triple when it is the first step available', () => {
  assertFirstStepIs(
    stateFrom(
      'hidden_triple',
      '001040900060900520090030400050402090000389000009000004246807300785103640913004008',
      '358,237,,2567,,568,,3678,367,348,,478,,17,18,,,137,58,,278,2567,,1568,,1678,167,1368,,78,,167,,178,,367,146,27,247,,,,127,567,2567,1368,237,,567,1567,156,1278,367,,,,,,59,,,15,159,,,,,29,,,,29,,,,56,256,,27,57,'
    ),
    'HIDDEN_TRIPLE'
  );
});

// Swordfish: the X-Wing idea across three rows or columns. Rated Expert, after
// X-Wing. A real position from a generated Expert puzzle played on hints.
test('R3: Finds a Swordfish when it is the first step available', () => {
  assertFirstStepIs(
    stateFrom(
      'swordfish',
      '603009000407180639089063072038904561000830947904050283800300000040008306392040000',
      ',12,,247,27,,148,15,458,,25,,,,25,,,,15,,,45,,,14,,,27,,,,27,,,,,125,156,156,,,126,,,,,167,,67,,167,,,,,1567,156,,19,257,47,29,45,157,,15,257,19,,,29,,,,,567,,567,178,15,58'
    ),
    'SWORDFISH'
  );
});

// Y-Wing: three two-number squares that link up. Rated Expert, after X-Wing and
// before Swordfish. A real position from a generated Expert puzzle.
test('R3: Finds a Y-Wing when it is the first step available', () => {
  assertFirstStepIs(
    stateFrom(
      'y_wing',
      '000820673786391254200706819824617935007008426560002781008170362070269548602083197',
      '149,19,159,,,45,,,,,,,,,,,,,,34,35,,45,,,,,,,,,,,,,,139,139,,59,35,,,,,,,39,49,34,,,,,49,59,,,,45,,,,13,,13,,,,,,,,45,,45,,,,,'
    ),
    'Y_WING'
  );
});

// Coloring: following one number's either-or links. Rated Expert, after
// Swordfish. Real positions from generated Expert puzzles, one for each kind:
// a square that sees both turns, and two squares on the same turn that meet.
test('R3: Finds Coloring when it is the first step available, both kinds', () => {
  const trap = stateFrom('coloring_trap', '305400060680053004004860300276534000058076432430208576860305000043709600090601003', ',12,,,19,27,1789,,1789,,,79,19,,,1279,129,,79,12,,,,27,,159,1579,,,,,,,189,189,189,19,,,19,,,,,,,,19,,19,,,,,,,127,,24,,1279,1249,179,15,,,,28,,,1258,158,57,,27,,248,,278,2458,');
  assertFirstStepIs(trap, 'COLORING');
  assert.match(getNextHumanHint(trap).tiers.tier3, /opposite turns/);
  const wrap = stateFrom('coloring_wrap', '813900702729008400645270908084592070072806549956700280438009007591007804267480390', ',,,,456,45,,56,,,,,136,1356,,,13,56,,,,,,13,,13,,13,,,,,,16,,136,13,,,,13,,,,,,,,,134,134,,,13,,,,16,25,,16,25,,,,,36,236,,,26,,,,,,,15,,,15');
  assertFirstStepIs(wrap, 'COLORING');
  assert.match(getNextHumanHint(wrap).tiers.tier3, /same turn/);
});
