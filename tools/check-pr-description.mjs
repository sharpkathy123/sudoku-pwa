// tools/check-pr-description.mjs
// R8: a pull request must say which requirements and wording it changes, what it
// removes, whether the README still fits, and what the root problem was, so the
// owner can see and approve each one. Run on GitHub for every PR; also tested in
// tests/pr-description.test.js.
import { execFileSync } from 'node:child_process';

// The files that make up the game itself.
export const isGameFile = (file) => /^(src\/|icons\/|(index\.html|styles\.css|sw\.js|manifest\.json)$)/.test(file);
const isTestFile = (file) => /^tests\/.*\.(js|mjs)$/.test(file);

const LINES = {
  requirements: { label: 'Requirements changed:', files: ['REQUIREMENTS.md'] },
  wording: { label: 'Wording changed:', files: ['tests/screen-text.json'] }
};
export const REMOVED = 'Removed, with the owner\'s OK:';
const README = 'README updated:';
const ROOT = 'Root problem:';
const LABELS = [LINES.requirements.label, LINES.wording.label, REMOVED, README, ROOT];

const plain = (text) => text.replace(/[*_`]/g, '').replace(/[\u2018\u2019]/g, '\'').replace(/\s+/g, ' ').trim();
const startsWithLabel = (line, label) => plain(line).toLowerCase().startsWith(label.toLowerCase());
const saysNothing = (value) => /^(none|no|yes|n\/?a|-)?\.?$/i.test(value);

// What a line of the description says, including any list right under it.
function answer(body, label) {
  const lines = (body || '').split(/\r?\n/);
  const start = lines.findIndex((l) => startsWithLabel(l, label));
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length && !LABELS.some((l) => startsWithLabel(lines[end], l)) && !/^(---|#|🤖)/.test(lines[end])) end++;
  return plain(lines.slice(start, end).join('\n')).slice(label.length).trim();
}

// Rules, tests and README sections or features that were there before and are
// gone now, and test files that check less than they did.
export function findRemoved(before, after) {
  const removed = [];
  const gone = (file, pattern) => {
    const names = (text) => [...(text || '').matchAll(pattern)].map((m) => m[1].trim());
    const now = new Set(names(after[file]));
    removed.push(...names(before[file]).filter((n) => !now.has(n)));
  };
  gone('REQUIREMENTS.md', /^### (R\d+)\. /gm);
  gone('REQUIREMENTS.md', /^- (R\d+: .+)$/gm);
  gone('README.md', /^#+ (.+)$/gm);
  gone('README.md', /^\* \*\*(.+?):?\*\*/gm);
  const checks = (text) => ((text || '').match(/\bassert\b[.(]/g) || []).length;
  for (const file of Object.keys(before).filter(isTestFile)) {
    if (checks(after[file]) < checks(before[file])) removed.push(file);
  }
  return removed;
}

export function checkPrDescription(body, changedFiles, removed = []) {
  const problems = [];
  for (const { label, files } of Object.values(LINES)) {
    const value = answer(body, label);
    if (value === null) {
      problems.push('The PR description needs a line starting "' + label + '" that lists each change, or says none.');
      continue;
    }
    const touched = changedFiles.filter((f) => files.includes(f));
    if (!value) problems.push('"' + label + '" is empty: list each change, or say none.');
    else if (touched.length && saysNothing(value)) {
      problems.push('"' + label + ' ' + value + '", but this PR changes ' + touched.join(', ') + '. List each change.');
    }
  }

  const listed = answer(body, REMOVED);
  if (!listed) problems.push('The PR description needs a line starting "' + REMOVED + '" that names each thing removed, or says none.');
  const missing = removed.filter((name) => !(listed || '').includes(plain(name)));
  if (missing.length) {
    problems.push('This PR removes, renames or checks less in the following. Ask the owner, then name each one after "' + REMOVED + '"'
      + ' (for a rename, say what it is called now):\n  - ' + missing.join('\n  - '));
  }

  if (changedFiles.some(isGameFile)) {
    if (saysNothing(answer(body, README) || '')) {
      problems.push('This PR changes the game, so "' + README + '" must say what changed in the README, or why nothing needed to.');
    }
    if (saysNothing(answer(body, ROOT) || '')) {
      problems.push('This PR changes the game, so "' + ROOT + '" must name the kind of problem, what else had it, and the check that now catches it.'
        + ' For something new, say it isn\'t a fix.');
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  const base = git('merge-base', process.env.BASE_SHA, 'HEAD').trim();
  const changed = git('diff', '--no-renames', '--name-only', base, 'HEAD').split('\n').filter(Boolean);
  const read = (commit) => Object.fromEntries(git('ls-tree', '-r', '--name-only', commit).split('\n')
    .filter((f) => changed.includes(f) && (isTestFile(f) || /^(REQUIREMENTS|README)\.md$/.test(f)))
    .map((f) => [f, git('show', commit + ':' + f)]));
  const problems = checkPrDescription(process.env.PR_BODY, changed, findRemoved(read(base), read('HEAD')));
  for (const p of problems) console.error(p);
  if (problems.length) process.exit(1);
  console.log('The PR lists its changes, what it removes and the root problem.');
}
