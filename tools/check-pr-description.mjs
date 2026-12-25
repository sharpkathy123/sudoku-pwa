// tools/check-pr-description.mjs
// R8: a pull request must say which requirements and which wording it changes,
// so the owner approves each one. Run on GitHub for every PR; also tested in
// tests/pr-description.test.js.
import { execFileSync } from 'node:child_process';

const LINES = {
  requirements: { label: 'Requirements changed:', files: ['REQUIREMENTS.md'] },
  wording: { label: 'Wording changed:', files: ['tests/screen-text.json'] }
};

export function checkPrDescription(body, changedFiles) {
  const problems = [];
  for (const { label, files } of Object.values(LINES)) {
    const line = (body || '').split(/\r?\n/).find((l) => l.trim().toLowerCase().startsWith(label.toLowerCase()));
    if (!line) {
      problems.push('The PR description needs a line starting "' + label + '" that lists each change, or says none.');
      continue;
    }
    const value = line.trim().slice(label.length).trim().replace(/[.*_]/g, '').trim();
    const touched = changedFiles.filter((f) => files.includes(f));
    if (!value) problems.push('"' + label + '" is empty: list each change, or say none.');
    else if (touched.length && /^none$/i.test(value)) {
      problems.push('"' + label + ' none", but this PR changes ' + touched.join(', ') + '. List each change.');
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const base = process.env.BASE_SHA;
  const changed = execFileSync('git', ['diff', '--name-only', base + '...HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const problems = checkPrDescription(process.env.PR_BODY, changed);
  for (const p of problems) console.error(p);
  if (problems.length) process.exit(1);
  console.log('The PR lists its requirement and wording changes.');
}
