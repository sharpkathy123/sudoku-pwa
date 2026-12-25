// tests/hint-samples.js
// Real hints from fixed games, one of every kind the engine knows. Used by the
// R3 wording rules and the R8 list of words the game shows.
import { createInitialGameState } from '../src/schemas.js';
import { generateRatedPuzzle, generatePuzzle, getNextHumanHint, countSolutions } from '../src/engine.js';
import { applyMove } from '../src/state.js';
import { useSeed } from './seeded-random.js';

export function collectHints() {
  useSeed(31); // the same games on every run
  const hints = [];
  const play = (givens, solution, autoNotes, prep) => {
    let state = createInitialGameState({ puzzleId: 'p', givens, solution });
    if (autoNotes) state = applyMove(state, { type: 'AUTO_FILL_NOTES', scope: 'board' });
    if (prep) state = prep(state);
    for (let step = 0; step < 300; step++) {
      const hint = getNextHumanHint(state);
      if (!hint) return;
      hints.push({ hint, state });
      if (hint.technique === 'REVEAL_ANSWER' && step > 5) return;
      state = applyMove(state, { type: 'APPLY_HINT', hint });
    }
  };
  for (const level of ['easy', 'medium', 'hard']) {
    for (let n = 0; n < 6; n++) {
      const p = generateRatedPuzzle(level, 0);
      play(p.givens, p.solution, n % 2 === 1);
    }
  }
  for (let n = 0; n < 6; n++) {
    const p = generatePuzzle('expert');
    play(p.givens, p.solution, n % 2 === 1);
  }
  // A puzzle that needs steps these hints don't know, for the revealed answer.
  const hard = [...'100007090030020008009600500005300900010080002600004000300000010040000007007000300'].map(Number);
  play(hard, countSolutions(hard, 2).solution, true);
  // A wrong entry and a wrong note, for the two fix-it hints.
  const p = generateRatedPuzzle('easy', 0);
  const cell = p.givens.findIndex((d) => d === 0);
  play(p.givens, p.solution, false, (s) => applyMove(s, { type: 'SET_DIGIT', index: cell, digit: (p.solution[cell] % 9) + 1 }));
  play(p.givens, p.solution, true, (s) => {
    const c = s.pencilMarks.findIndex((notes) => notes.length >= 2);
    return applyMove(s, { type: 'TOGGLE_NOTE', index: c, digit: p.solution[c] });
  });
  // Triples, Y-Wing, Swordfish and Coloring rarely come up in these games, so real positions that need them.
  for (const [board, notes] of [
    ['063800250200600903004523060007900300030005096000300572000030610070050430310006020', '17,,,,149,149,,,147,,58,158,,147,147,,48,,1789,89,,,,,178,,178,1568,258,,,168,128,,48,148,148,,128,1247,1478,,18,,,14689,489,1689,,1468,148,,,,4589,24589,2589,27,,2789,,,5789,689,,2689,12,,1289,,,89,,,589,47,4789,,78,,5789'],
    ['008090640006400000245618003000042060864071320520006004603704100419063000702109436', '13,37,,23,,57,,,125,139,379,,,23,57,258,158,1258,,,,,,,79,79,,39,39,17,58,,,578,,1578,,,,59,,,,,59,,,17,389,38,,789,1789,,,58,,,258,,,89,289,,,,28,,,2578,578,2578,,58,,,58,,,,'],
    ['910007230300210007700389006593020070081703000607090300165834729839572004070961583', ',,68,46,45,,,,58,,45,68,,,56,489,459,,,245,24,,,,14,145,,,,,146,,68,48,,18,24,,,,45,,69,69,25,,24,,14,,58,,45,128,,,,,,,,,,,,,,,,16,16,,24,,24,,,,,,'],
    ['465901037030060400200354006054009002000502003082600900723096504040000069090400000', ',,,,28,,28,,,189,,189,278,,78,,12589,158,,17,1789,,,,18,189,,136,,,178,1378,,1678,178,,169,17,1679,,148,,168,148,,13,,,,1347,37,,1457,15,,,,18,,,,18,,158,,18,1278,12378,3578,237,,,1568,,168,,12378,3578,237,27,18'],
    ['020834579547002836983576124470003950090057240000008007039061485000089000060005790', '16,,16,,,,,,,,,,19,19,,,,,,,,,,,,,,,,168,126,12,,,,18,1368,,168,16,,,,,138,123,15,125,49,49,,36,16,,27,,,27,,,,,,127,15,1245,2347,,,36,16,123,128,,1248,234,24,,,,123'],
    ['001040900060900520090030400050402090000389000009000004246807300785103640913004008', '358,237,,2567,,568,,3678,367,348,,478,,17,18,,,137,58,,278,2567,,1568,,1678,167,1368,,78,,167,,178,,367,146,27,247,,,,127,567,2567,1368,237,,567,1567,156,1278,367,,,,,,59,,,15,159,,,,,29,,,,29,,,,56,256,,27,57,']
  ]) {
    const givens = [...board].map(Number);
    play(givens, countSolutions(givens, 2).solution, false, (s) => ({ ...s, pencilMarks: notes.split(',').map((c) => [...c].map(Number)) }));
  }
  return hints;
}
