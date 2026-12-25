// tests/hint-wording.test.js
// R3: hints are written for a beginner. Collects real hints from fixed games
// (every technique the engine knows) and checks every word a player sees.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialGameState } from '../src/schemas.js';
import {
  generateRatedPuzzle, generatePuzzle, getNextHumanHint, countSolutions, TECHNIQUES
} from '../src/engine.js';
import { applyMove } from '../src/state.js';
import { useSeed } from './seeded-random.js';

useSeed(31); // the same games on every run

// Words a beginner wouldn't know, or that the hints used to lean on.
const JARGON = /\b(candidates?|cells?|units?|eliminat\w*|sole|digits?|peers?|R\d+C\d+|intersecting|confined|stalled|aligned)\b/i;
// Technique names: only at the end of the last step, after the explanation.
const NAMES = /Full House|cross-hatch|Hidden Single|Naked Single|Pointing|Claiming|Box-Line|Naked Pair|Hidden Pair|X-Wing/i;

function collectHints() {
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

test('R3: Hints speak plainly to a beginner: notes explained first, no jargon, names only after the explanation', () => {
  const hints = collectHints();
  const seen = new Set(hints.map(({ hint }) => hint.technique));
  for (const technique of Object.keys(TECHNIQUES)) {
    assert.ok(seen.has(technique), 'no hint of kind ' + technique + ' was checked');
  }
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /id="autoNotesBtn"[^>]*>Auto Notes</,
    'hints point to the Auto Notes button, so it must exist with that label');

  for (const { hint, state } of hints) {
    const where = hint.technique;
    const { tier1, tier2, tier3, tier4Label } = hint.tiers;
    assert.ok(hint.title && !hint.title.includes('_') && hint.title.length <= 32, where + ': needs a short plain title');
    for (const [label, text] of Object.entries({ tier1, tier2, tier3, tier4Label, title: hint.title })) {
      assert.doesNotMatch(text, JARGON, where + ' ' + label + ' uses jargon: ' + text);
      for (const sentence of text.split(/(?<=[.?!])\s+/)) {
        assert.ok(sentence.split(/\s+/).length <= 32, where + ' ' + label + ' has a long sentence: ' + sentence);
      }
    }
    for (const [label, text] of Object.entries({ tier1, tier2, tier4Label, title: hint.title })) {
      assert.doesNotMatch(text, NAMES, where + ' ' + label + ' names the technique before explaining it');
    }
    const named = tier3.match(NAMES);
    if (named) assert.ok(tier3.indexOf('This is called') > -1 && tier3.indexOf('This is called') < named.index,
      where + ': the name must come after the explanation');
    if (hint.action.type === 'ELIMINATE_NOTES') assert.ok(hint.requiresNotes, where + ' removes notes, so it must say it uses notes');
    if (hint.requiresNotes && hint.technique !== 'NOTE_ERROR') {
      const noNotes = hint.targetCells.some((i) => state.pencilMarks[i].length === 0 &&
        state.givens[i] === 0 && state.userEntries[i] === 0);
      if (noNotes) assert.match(tier1, /^This step uses notes: .*Tap Auto Notes/, where + ': must explain notes first');
      else assert.match(tier1, /^Use your notes\./, where + ': must say it works from the notes');
    }
  }
});
