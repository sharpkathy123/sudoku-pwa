// tools/before-done.mjs
// R8: stops Claude from finishing when the game changed but the requirements,
// tests or README didn't. Claude Code runs it (see .claude/settings.json) when a
// session starts, to note how things stand, and each time Claude is about to
// finish. It asks once per change, so Claude can answer that nothing is needed.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isGameFile } from './check-pr-description.mjs';

const DOCS = {
  'the requirements (REQUIREMENTS.md)': (f) => f === 'REQUIREMENTS.md',
  'the tests (tests/)': (f) => f.startsWith('tests/'),
  'the README (README.md)': (f) => f === 'README.md'
};

// One fingerprint for the game and one for each document. `files` is a list of
// [path, content id] pairs.
export function fingerprint(files) {
  const of = (match) => createHash('sha1')
    .update(files.filter(([f]) => match(f)).map((f) => f.join(' ')).sort().join('\n')).digest('hex');
  return { game: of(isGameFile), ...Object.fromEntries(Object.entries(DOCS).map(([name, match]) => [name, of(match)])) };
}

export function reminder(before, now) {
  if (before.game === now.game) return null;
  const stale = Object.keys(DOCS).filter((name) => before[name] === now[name]);
  if (!stale.length) return null;
  return 'The game changed, but these did not: ' + stale.join(', ') + '. Before saying this is done:\n'
    + '1. Bring each one in line with the change, or tell the owner why it needs none.\n'
    + '2. Check that nothing they describe was removed without asking the owner.\n'
    + '3. If this was a fix, check that it fixes the root problem everywhere it occurs, with a check that catches it.\n'
    + 'If the work isn\'t finished, say so.';
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  const cwd = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const git = (args, stdin) => execFileSync('git', args, { cwd, input: stdin, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
  const lines = (text) => text.split('\n').filter(Boolean);

  const paths = [...new Set(lines(git(['ls-files', '-co', '--exclude-standard'])))].filter((f) => existsSync(cwd + '/' + f));
  const ids = lines(git(['hash-object', '--stdin-paths'], paths.join('\n') + '\n'));
  const now = fingerprint(paths.map((f, i) => [f, ids[i]]));

  // Notes are kept per branch inside .git, so they are never committed.
  const store = git(['rev-parse', '--path-format=absolute', '--git-path', 'before-done.json']);
  const notes = existsSync(store) ? JSON.parse(readFileSync(store, 'utf8')) : {};
  const branch = git(['branch', '--show-current']) || 'HEAD';
  const save = () => writeFileSync(store, JSON.stringify({ ...notes, [branch]: now }));

  if (input.hook_event_name === 'SessionStart') {
    if (!notes[branch]) save();
  } else {
    // A branch not seen before is compared with where it left main.
    const startOfBranch = () => {
      try {
        const base = git(['merge-base', 'origin/main', 'HEAD']);
        return fingerprint(lines(git(['ls-tree', '-r', '--format=%(path)%x09%(objectname)', base])).map((l) => l.split('\t')));
      } catch {
        return now;
      }
    };
    const reason = input.stop_hook_active ? null : reminder(notes[branch] || startOfBranch(), now);
    save();
    if (reason) console.log(JSON.stringify({ decision: 'block', reason }));
  }
}
