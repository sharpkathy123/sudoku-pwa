# Working on Sudoku Studio

## Fix problems at the root, always

The owner wants every problem fixed at the level that prevents the whole class
of mistake, never one symptom at a time.

- Before fixing a reported problem, name the class it belongs to and sweep the
  app for every other instance of that class. Fix them all in the same change.
- State the fix as one broad rule in REQUIREMENTS.md (tighten an existing rule
  before adding a new one; avoid one rule per bug).
- Enforce the rule with a check: a test, a browser check, or a code check that
  fails if the class of mistake comes back. A rule without a check isn't done.
- In the PR, say what class the problem was, what the sweep found, and which
  check now enforces it.

## How the project is checked

- REQUIREMENTS.md holds seven rules (R1 to R7). Every test name starts with its
  rule number and is listed under that rule; `tests/requirements.test.js`
  fails if the two drift apart.
- Logic checks: `node --test tests/*.test.js` (no dependencies). Tests that
  generate puzzles use a fixed seed (`tests/seeded-random.js`).
- Browser checks: `tests/browser/*.browser.mjs` run on GitHub in Chromium and
  WebKit through `.github/workflows/browser-tests.yml`. Keep the game itself
  free of dependencies; Playwright is installed only on GitHub's test machine.
- Expert puzzles come from `src/expert-bank.js`, built ahead of time with
  `tools/find-expert-puzzles.mjs`.
