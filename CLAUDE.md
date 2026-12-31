# Working on Sudoku Studio

## Change only what was asked

- Change only what the owner asked for. If anything else looks worth changing
  (wording, labels, layout, behaviour), ask first, as its own question. Never
  fold it into the change.
- Before changing behaviour, read the requirement that covers it and keep to
  it. If the ask needs a requirement to change, change its text and its tests
  in the same PR, and say so.
- Before a change is done, bring the requirements, tests and README in line with
  it. Fold new behaviour into the rule and the test that already cover it, and
  add a new one only when nothing existing fits.
- Every word the game shows is recorded in `tests/screen-text.json`. Update it
  (`UPDATE_SCREEN_TEXT=1 node --test tests/screen-text.test.js`) only for
  wording the owner asked to change.
- Never remove a rule, a test, a check inside a test, or anything the README
  describes without asking the owner first.
- Every PR description has these lines, and a GitHub check
  (`tools/check-pr-description.mjs`) fails the PR without them:
  - "Requirements changed:" and "Wording changed:", each listing what changed or
    saying none.
  - "Removed, with the owner's OK:", naming everything removed or renamed, or
    saying none. List a removal only once the owner has agreed to it.
  - "README updated:" and "Root problem:", when the game changes. Each needs a
    real answer, not just none.
- `tools/before-done.mjs` runs when Claude is about to finish. If the game
  changed but the requirements, tests or README didn't, it asks once: bring them
  in line, or tell the owner why they need no change.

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

- REQUIREMENTS.md holds eight rules (R1 to R8). Every test name starts with its
  rule number and is listed under that rule; `tests/requirements.test.js`
  fails if the two drift apart.
- Logic checks: `node --test tests/*.test.js` (no dependencies). Tests that
  generate puzzles use a fixed seed (`tests/seeded-random.js`).
- Browser checks: `tests/browser/*.browser.mjs` run on GitHub in Chromium and
  WebKit through `.github/workflows/browser-tests.yml`. Keep the game itself
  free of dependencies; Playwright is installed only on GitHub's test machine.
- Expert puzzles come from `src/expert-bank.js`, built ahead of time with
  `tools/find-expert-puzzles.mjs`.
