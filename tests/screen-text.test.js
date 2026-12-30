// tests/screen-text.test.js
// R8: every word the game shows is recorded in tests/screen-text.json, so no
// wording changes by accident. If a change was asked for, record the new
// wording with:  UPDATE_SCREEN_TEXT=1 node --test tests/screen-text.test.js
// and list it on the PR's "Wording changed:" line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { collectHints } from './hint-samples.js';
import { COACH_ROUTINE, TECHNIQUES } from '../src/engine.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const listFile = new URL('tests/screen-text.json', root);
const sorted = (items) => [...new Set(items.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean))].sort();

// The page: text between tags, and the labels screen readers and tooltips use.
function pageText() {
  const html = read('index.html')
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const words = [...html.matchAll(/>([^<>]+)</g)].map((m) => m[1]);
  const labels = [...html.matchAll(/\b(?:aria-label|title|placeholder|alt)="([^"]*)"/g)].map((m) => m[1]);
  const manifest = JSON.parse(read('manifest.json'));
  return sorted([...words, ...labels, manifest.name, manifest.short_name, manifest.description || '']);
}

// The app's own messages: quoted text with a space, or one capitalised word.
function appText() {
  const src = read('src/app.js').replace(/^\s*\/\/.*$/gm, '');
  const literals = [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map((m) => m[1]);
  // Keyboard key names (e.key === 'Escape') are never shown, so they are left out.
  const keys = new Set([...src.matchAll(/e\.key(?: === |\.startsWith\()'([^']+)'/g)].map((m) => m[1]));
  return sorted(literals.filter((t) => !keys.has(t) && /[A-Za-z]/.test(t) && (/ /.test(t) || /^[A-Z][a-z]*$|^[A-Z]+$/.test(t))));
}

// Hints, from real games, with the numbers taken out so only the wording counts.
// Rows, columns and boxes read as one word too, so the list holds each kind of
// hint once and doesn't shift when a hint happens to land in a column, not a row.
function hintText() {
  const lines = [];
  for (const { hint } of collectHints()) {
    const { tier1, tier2, tier3, tier4Label } = hint.tiers;
    // The opening about notes ("Use your notes." or the longer one with Auto
    // Notes) depends on whether the player has notes yet, so it is its own line.
    const parts = [hint.title, tier2, tier3, tier4Label];
    const intro = tier1.match(/^(Use your notes\. |.*Tap Auto Notes to fill them in\. )/);
    if (intro) parts.push(intro[1], tier1.slice(intro[1].length)); else parts.push(tier1);
    for (const text of parts) {
      lines.push(text.replace(/\d+/g, '#').replace(/\b(row|column|box)(s?) #/gi, (m, w, s) => (w[0] === w[0].toUpperCase() ? 'Place' : 'place') + s + ' #'));
    }
  }
  return sorted(lines);
}

// The Coach: its headings, step names and what it says to look for.
function coachText() {
  return sorted(COACH_ROUTINE.flatMap(({ heading, steps }) => [heading, ...steps.flatMap((t) => [TECHNIQUES[t].title, TECHNIQUES[t].look])]));
}

test('R8: The words the game shows match the recorded list', () => {
  const now = { page: pageText(), app: appText(), hints: hintText(), coach: coachText() };
  if (process.env.UPDATE_SCREEN_TEXT) {
    writeFileSync(listFile, JSON.stringify(now, null, 2) + '\n');
    return;
  }
  const recorded = JSON.parse(readFileSync(listFile, 'utf8'));
  for (const part of Object.keys(now)) {
    const added = now[part].filter((t) => !recorded[part].includes(t));
    const removed = recorded[part].filter((t) => !now[part].includes(t));
    assert.ok(added.length === 0 && removed.length === 0,
      'The ' + part + ' wording changed.\n  New: ' + JSON.stringify(added) + '\n  Gone: ' + JSON.stringify(removed) +
      '\nChange wording only when the owner asked for it. Then run UPDATE_SCREEN_TEXT=1 node --test tests/screen-text.test.js' +
      ' and list the change on the PR\'s "Wording changed:" line.');
  }
});
