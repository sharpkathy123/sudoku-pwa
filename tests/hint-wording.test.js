// tests/hint-wording.test.js
// R3: hints are written for a beginner. Collects real hints from fixed games
// (every technique the engine knows) and checks every word a player sees.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialGameState } from '../src/schemas.js';
import {
  generateRatedPuzzle, generatePuzzle, getNextHumanHint, countSolutions, TECHNIQUES,
  COACH_ROUTINE, getCoachStep
} from '../src/engine.js';
import { applyMove } from '../src/state.js';
import { collectHints } from './hint-samples.js';

// Words a beginner wouldn't know, or that the hints used to lean on.
const JARGON = /\b(candidates?|cells?|units?|eliminat\w*|sole|digits?|peers?|R\d+C\d+|intersecting|confined|stalled|aligned)\b/i;
// Technique names: only at the end of the last step, after the explanation.
const NAMES = /Full House|cross-hatch|Hidden Single|Naked Single|Pointing|Claiming|Box-Line|Naked Pair|Hidden Pair|Naked Triple|Hidden Triple|X-Wing|Y-Wing|Swordfish|Coloring|color chain/i;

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

test("R3: The Coach follows the hints' own order and gives away no number or place", () => {
  const steps = COACH_ROUTINE.flatMap((group) => group.steps);
  // The order the hints try the steps is the order they appear in findHint.
  const src = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
  const tried = [...new Set([...src.slice(src.indexOf('function findHint(')).matchAll(/technique: '(\w+)'/g)].map((m) => m[1]))];
  const notSteps = ['ERROR_INTERCEPT', 'NOTE_ERROR', 'REVEAL_ANSWER'];
  assert.deepEqual(steps, tried.filter((t) => !notSteps.includes(t)), 'the Coach must list every step in the order hints try them');

  for (const { hint } of collectHints()) {
    const coach = getCoachStep(hint);
    if (notSteps.includes(hint.technique)) {
      assert.equal(coach, null, hint.technique + ' must show straight away, not wait behind the Coach');
      continue;
    }
    assert.equal(coach.number, steps.indexOf(hint.technique) + 1);
    // The Coach's words are fixed for each step, so they can't hold this puzzle's answer.
    // With no notes yet, the Coach's step is to fill them in, just as the hint says first.
    const look = TECHNIQUES[hint.technique].look;
    const notesFirst = hint.tiers.tier1.match(/^This step uses notes: .*Tap Auto Notes to fill them in\./);
    assert.equal(coach.look, notesFirst ? notesFirst[0] : (hint.requiresNotes ? 'Use your notes. ' : '') + look);
    for (const text of [coach.look, coach.title, coach.nextTitle || '']) {
      assert.doesNotMatch(text, JARGON);
      assert.doesNotMatch(text, NAMES);
      assert.doesNotMatch(text, /\b(row|column|box) \d/i);
      for (const sentence of text.split(/(?<=[.?!])\s+/)) assert.ok(sentence.split(/\s+/).length <= 32, 'long sentence: ' + sentence);
    }
  }
});
