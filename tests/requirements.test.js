// tests/requirements.test.js
// Keeps REQUIREMENTS.md and the tests in step: every rule has tests, every
// test belongs to a rule, and every test a rule lists actually exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TECHNIQUES } from '../src/engine.js';

const root = new URL('../', import.meta.url);
const doc = readFileSync(new URL('REQUIREMENTS.md', root), 'utf8');
const rules = [...doc.matchAll(/^### (R\d+)\. /gm)].map((m) => m[1]);

// Test names as written in the test files (a template name such as
// 'R1: ' + difficulty + ' puzzles…' is expanded for each level).
const testNames = [];
const testFiles = [
  ...readdirSync(new URL('tests/', root)).filter((f) => f.endsWith('.test.js')),
  ...readdirSync(new URL('tests/browser/', root)).filter((f) => f.endsWith('.browser.mjs')).map((f) => 'browser/' + f)
];
for (const file of testFiles) {
  const src = readFileSync(new URL('tests/' + file, root), 'utf8');
  for (const m of src.matchAll(/\btest\(\s*(['"])(.*?)\1\s*(\+\s*\w+\s*\+\s*(['"])(.*?)\4)?\s*,/g)) {
    if (m[3]) {
      for (const level of ['easy', 'medium', 'hard', 'expert']) testNames.push(m[2] + level + m[5]);
    } else {
      testNames.push(m[2]);
    }
  }
}

test('R1: Requirements and tests stay in step (every rule tested, every test tied to a rule)', () => {
  assert.ok(rules.length > 0, 'REQUIREMENTS.md must list rules as "### R1. …"');
  for (const name of testNames) {
    const rule = (name.match(/^(R\d+):/) || [])[1];
    assert.ok(rule && rules.includes(rule), 'Test "' + name + '" must start with a rule number from REQUIREMENTS.md');
  }
  for (const rule of rules) {
    const section = doc.slice(doc.indexOf('### ' + rule + '. '));
    const end = section.indexOf('\n### ', 5);
    const listed = [...(end > 0 ? section.slice(0, end) : section).matchAll(/^- (R\d+: .+)$/gm)].map((m) => m[1]);
    assert.ok(listed.length > 0, rule + ' must list at least one test');
    for (const name of listed) {
      assert.ok(testNames.includes(name), rule + ' lists "' + name + '", but no test has that name');
    }
  }
  for (const name of testNames) {
    assert.ok(doc.includes('- ' + name), 'Test "' + name + '" is not listed under its rule in REQUIREMENTS.md');
  }
  // The README names every solving step the game knows, so it can't fall behind.
  const readme = readFileSync(new URL('README.md', root), 'utf8').toLowerCase();
  for (const { name } of Object.values(TECHNIQUES)) {
    if (!name) continue;
    const short = name.replace(/^an? /, '').split(/,| \(/)[0].toLowerCase();
    assert.ok(readme.includes(short), 'README.md does not mention ' + short);
  }
  // Its How to Play section explains every button and level, by the name on the screen.
  const guide = readme.slice(readme.indexOf('## how to play'), readme.indexOf('## installing'));
  const page = readFileSync(new URL('index.html', root), 'utf8');
  const controls = [...page.matchAll(/<(button|option|a)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map(([, , attributes, inside]) => {
    const words = inside.replace(/<span[\s\S]*?<\/span>/g, '').replace(/&[^;]+;/g, '').trim();
    return words || (attributes.match(/aria-label="([^"]+)"/) || [])[1]; // a button with only a symbol
  });
  assert.equal(controls.length, (page.match(/<(button|option|a)\b/g) || []).length, 'every button was read');
  for (const name of controls) {
    assert.ok(name && guide.includes('**' + name.toLowerCase() + '**'), 'README.md, How to Play, does not explain the button "' + name + '"');
  }
  // The number buttons are the only ones made in code, so none can be missed above.
  const code = readFileSync(new URL('src/app.js', root), 'utf8');
  assert.equal((code.match(/createElement\('button'\)|<button/g) || []).length, 1, 'put new buttons in index.html, where the README check sees them');
});
