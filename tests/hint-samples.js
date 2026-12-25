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
  return hints;
}
