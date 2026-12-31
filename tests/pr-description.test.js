// tests/pr-description.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPrDescription, findRemoved } from '../tools/check-pr-description.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');

test('R8: A PR must list every requirement and wording change, everything it removes, the README and the root problem (PR check)', () => {
  const none = 'Requirements changed: none\nWording changed: none\nRemoved, with the owner\'s OK: none';
  assert.deepEqual(checkPrDescription(none, ['tools/x.mjs']), [], 'a PR that changes none of them can say none');
  assert.equal(checkPrDescription('', ['tools/x.mjs']).length, 3, 'these three lines are always needed');
  assert.equal(checkPrDescription(none, ['REQUIREMENTS.md']).length, 1, 'a changed requirement cannot be "none"');
  assert.equal(checkPrDescription(none, ['tests/screen-text.json']).length, 1, 'changed wording cannot be "none"');
  assert.deepEqual(checkPrDescription(none.replace('changed: none', 'changed: R3 now says four tiers').replace('Wording changed: none', 'Wording changed: hint label'),
    ['REQUIREMENTS.md', 'tests/screen-text.json']), [], 'listed changes pass');

  // A change to the game needs a real answer about the README and the root problem.
  const game = (readme, problem) => checkPrDescription(none + '\nREADME updated: ' + readme + '\nRoot problem: ' + problem, ['src/app.js']);
  assert.equal(checkPrDescription(none, ['src/app.js']).length, 2, 'both lines are needed');
  assert.equal(game('', '').length, 2, 'the empty template does not pass');
  assert.equal(game('no', 'none').length, 2, 'a bare no or none does not pass');
  assert.deepEqual(game('no, it already says this', 'not a fix, a new button'), []);

  // Anything removed, renamed or checked less is found, and must be named.
  const before = {
    'REQUIREMENTS.md': '### R1. One\n- R1: First test\n- R1: Second test\n### R2. Two\n- R2: Third test\n',
    'README.md': '## Features\n* **Hints:** four tiers\n* **Offline:** yes\n## Installing\n',
    'tests/a.test.js': 'assert.ok(1); assert.equal(1, 1);',
    'tests/b.test.js': 'assert(1);'
  };
  assert.deepEqual(findRemoved(before, before), []);
  const removed = findRemoved(before, {
    'REQUIREMENTS.md': '### R1. One, reworded\n- R1: First test\n- R1: New test\n',
    'README.md': '## Features\n* **Hints:** reworded\n',
    'tests/a.test.js': 'assert.ok(1);'
  });
  assert.deepEqual(removed, ['R2', 'R1: Second test', 'R2: Third test', 'Installing', 'Offline', 'tests/a.test.js', 'tests/b.test.js']);
  assert.match(checkPrDescription(none, [], removed)[0], /Second test[\s\S]*Offline/, 'each one is named');
  const partly = none.replace('OK: none', 'OK:\n- R2 and `R2: Third test`\n- R1: Second test (now "New test")\n- Installing');
  const left = checkPrDescription(partly, [], removed);
  assert.equal(left.length, 1);
  assert.ok(!left[0].includes('Installing') && left[0].includes('Offline'), 'only the ones not named are left');
  assert.deepEqual(checkPrDescription(partly + ', Offline, tests/a.test.js, tests/b.test.js', [], removed), []);

  // GitHub runs the check on every PR, and new PRs start from a template with every line.
  const flow = read('.github/workflows/pr-description.yml');
  assert.match(flow, /pull_request:/);
  assert.match(flow, /types: \[opened, edited, synchronize, reopened\]/);
  assert.match(flow, /fetch-depth: 0/);
  assert.match(flow, /node tools\/check-pr-description\.mjs/);
  const template = read('.github/pull_request_template.md');
  for (const label of ['Requirements changed:', 'Wording changed:', 'Removed, with the owner\'s OK:', 'README updated:', 'Root problem:']) {
    assert.ok(template.includes('\n' + label), 'the template needs "' + label + '"');
  }
});

test('R8: Claude is stopped before finishing when the game changed but the requirements, tests or README did not', () => {
  const hooks = JSON.parse(read('.claude/settings.json')).hooks;
  for (const event of ['SessionStart', 'Stop']) {
    assert.match(hooks[event][0].hooks[0].command, /tools\/before-done\.mjs/, event + ' runs the reminder');
  }

  // Play a session out in a small project of its own.
  const dir = mkdtempSync(join(tmpdir(), 'before-done-'));
  try {
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, stdio: 'pipe' });
    const write = (file, text) => writeFileSync(join(dir, file), text);
    const run = (event, extra) => {
      const out = execFileSync('node', [join(dir, 'tools/before-done.mjs')], {
        cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, input: JSON.stringify({ hook_event_name: event, ...extra })
      });
      return out ? JSON.parse(out) : null;
    };
    mkdirSync(join(dir, 'src'));
    mkdirSync(join(dir, 'tests'));
    cpSync(join(root, 'tools'), join(dir, 'tools'), { recursive: true });
    for (const f of ['src/app.js', 'tests/a.test.js', 'README.md', 'REQUIREMENTS.md']) write(f, 'one');
    git('init', '-q', '-b', 'main');
    git('add', '-A');
    git('commit', '-qm', 'one');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');

    run('SessionStart');
    assert.equal(run('Stop'), null, 'nothing changed');
    write('README.md', 'two');
    assert.equal(run('Stop'), null, 'the game did not change');
    write('src/app.js', 'two');
    write('tests/a.test.js', 'two');
    const asked = run('Stop');
    assert.equal(asked.decision, 'block');
    assert.match(asked.reason, /REQUIREMENTS\.md.*README\.md/, 'an earlier README change does not count for this one');
    assert.doesNotMatch(asked.reason, /\(tests\/\)/, 'the tests did change');
    assert.equal(run('Stop', { stop_hook_active: true }), null, 'it never blocks twice in a row');
    assert.equal(run('Stop'), null, 'the same change is not asked about again');
    write('src/new.js', 'a new file');
    git('add', '-A');
    git('commit', '-qm', 'two');
    assert.equal(run('Stop').decision, 'block', 'new and committed files count');
    for (const f of ['src/app.js', 'tests/a.test.js', 'README.md', 'REQUIREMENTS.md']) write(f, 'three');
    assert.equal(run('Stop'), null, 'everything was brought in line');

    // A branch it has no notes for is compared with main.
    git('checkout', '-q', '-f', '-b', 'other', 'origin/main');
    write('src/app.js', 'four');
    assert.equal(run('Stop').decision, 'block');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
