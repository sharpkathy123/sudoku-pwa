// tests/pr-description.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkPrDescription } from '../tools/check-pr-description.mjs';

test('R8: A PR must list every requirement and wording change it makes (PR check)', () => {
  const both = 'Requirements changed: none\nWording changed: none';
  assert.deepEqual(checkPrDescription(both, ['src/engine.js']), [], 'a PR that changes neither can say none');
  assert.equal(checkPrDescription('', ['src/engine.js']).length, 2, 'both lines are always needed');
  assert.equal(checkPrDescription(both, ['REQUIREMENTS.md']).length, 1, 'a changed requirement cannot be "none"');
  assert.equal(checkPrDescription(both, ['tests/screen-text.json']).length, 1, 'changed wording cannot be "none"');
  assert.deepEqual(checkPrDescription('Requirements changed: R3 now says four tiers\nWording changed: hint label',
    ['REQUIREMENTS.md', 'tests/screen-text.json']), [], 'listed changes pass');

  // GitHub runs the check on every PR, and new PRs start from a template with both lines.
  const flow = readFileSync(new URL('../.github/workflows/pr-description.yml', import.meta.url), 'utf8');
  assert.match(flow, /pull_request:/);
  assert.match(flow, /types: \[opened, edited, synchronize, reopened\]/);
  assert.match(flow, /node tools\/check-pr-description\.mjs/);
  const template = readFileSync(new URL('../.github/pull_request_template.md', import.meta.url), 'utf8');
  assert.match(template, /^Requirements changed:/m);
  assert.match(template, /^Wording changed:/m);
});
