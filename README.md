# Sudoku Studio (PWA)

**Play it here: [sharpkathy123.github.io/sudoku-pwa](https://sharpkathy123.github.io/sudoku-pwa/)** — it runs in any modern browser and installs as an app on iPhone, iPad, Android, and desktop.

A free sudoku game with four levels, hints that teach, and no ads or sign-in. The rest of this page starts with how to play; the technical details are further down.

---

## How to Play

**The goal:** fill the grid so that every row, every column and every 3 x 3 box holds each number from 1 to 9 once. Every puzzle has exactly one solution.

### Filling in numbers

* **Square first:** tap an empty square, then a number. When a tap would fill the selected square, the number buttons are outlined in blue.
* **Number first:** with no square selected, tap a number, then tap each square where it goes. Tap another number to switch.
* The small count on each number button is how many of that number are left to place.
* **Undo** and **Redo** step back and forward through your moves. **Erase** empties the selected square. **Deselect** clears the selected square and any lit number.

### Mistakes

Any wrong number turns red and counts as a mistake, even if it doesn't clash with anything you can see. There is no limit on mistakes. Undo or Erase removes the number, but the count stays. A correct number can't be replaced by a wrong one, but you can erase it.

### Notes

Notes are small numbers that show what could still go in a square.

* **Notes** switches between writing notes (ON) and numbers (OFF).
* **Auto Notes** fills in every possible note for squares that have none. Squares with notes are left alone, so the ones you removed stay removed.
* **Clear Notes** wipes all notes. Undo brings them back.
* Placing a number removes it from the notes in the same row, column and box.

### Highlighting a number

Tap a number on the board, or its button with no square selected, to light it up everywhere. Press and hold another number button to light up several. While several are lit, tapping a square won't fill it.

### Hints and the Coach

* **Hint** finds the next step and starts with a nudge. **Tell Me More** shows where to look, then explains the move. The blue **Apply Hint** button then makes the move for you; it says what it will do, such as "Place 2 in row 9, column 7". **Fill Unit Notes** appears when a hint needs notes that aren't there yet. **Close Hint** is the × in the corner.
* **Coach** is off until you turn it on. It always shows which kind of step to try next, without giving away a number or a place. **All Steps** shows the whole solving order, and **Close** closes that list.

### Starting, stopping and settings

* **Levels:** choose **Easy**, **Medium**, **Hard** or **Expert** from the menu at the top left. Choosing one starts a new game, just like **New**.
* **Reset** starts the same puzzle again from the beginning.
* If you would lose progress, the game asks first: **Confirm** goes ahead, and **Cancel** goes back to your game.
* **Pause Game** (the clock) stops the clock and hides the numbers. The game also pauses by itself when you switch away. **Resume Game** carries on.
* **Play Next Puzzle** appears when you finish, and starts another puzzle at the level shown.
* **Theme** switches between Light, Dark and High Contrast. **About** opens this page.
* Your game saves by itself on this device, and is there when you come back.

### Keyboard shortcuts

| Key | What it does |
|---|---|
| 1 to 9 | Same as tapping that number |
| Shift + 1 to 9 | Lights up another number (same as press and hold) |
| Arrow keys | Move the selected square |
| Backspace or Delete | Erase |
| N | Notes on or off |
| Escape | Clears the selected square, or closes the Coach's list |
| Ctrl + Z (Cmd + Z on a Mac) | Undo; add Shift for Redo |

---

## Installing as an App

**Android (Chrome):** open the [game](https://sharpkathy123.github.io/sudoku-pwa/), tap the **⋮** menu, then **Install app** (or **Add to Home screen**).

**Desktop (Chrome or Edge):** open the game and click the install icon in the address bar.

**iPhone & iPad (Safari):**

1. Open the [game](https://sharpkathy123.github.io/sudoku-pwa/) in **Safari**.
2. Tap the **Share** button (the square with an upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Launch **Sudoku Coach** (a teal icon with a 5 in the middle) directly from your Home Screen for a full-screen, offline-ready experience.

---

## Features

A zero-dependency, offline-capable Progressive Web App (PWA) for Sudoku, engineered with a mathematically verified Exact-Cover solver (Donald Knuth's Algorithm X) and a progressive 4-tier hint engine modeled after human solving habits.

* **Provably Unique Puzzles:** Every generated board is verified via Exact Cover (Algorithm X) to guarantee at least 17 clues, at least 8 distinct starting digits, and **exactly one** valid solution.
* **Difficulty You Can Trust:** Each puzzle is solved by the hint engine before you see it, and its level is set by the hardest step it needs: Easy needs only scanning, Medium needs a Naked Single, Hard needs notes (pointing, claiming, pairs, triples), and Expert needs an X-Wing, a Y-Wing, a Swordfish or Coloring. Expert puzzles come from a bank of checked puzzles, reshuffled on every deal so repeats are rare.
* **Human-Centric 4-Tier Hint System:** Scans the board in authentic human order—prioritizing visual cross-hatching and singles before suggesting pencil marks—and reveals guidance progressively:
  1. **Tier 1 (Conceptual Nudge):** Names the strategy and target digit without giving away coordinates.
  2. **Tier 2 (Region Focus):** Narrows focus to the specific Box, Row, or Column.
  3. **Tier 3 (Visual Proof):** Highlights the target cells and explains the deduction in plain English.
  4. **Tier 4 (Actionable Execution):** Applies the placement or candidate elimination with one tap.
* **Coach (off by default):** Turn on **Coach** and the hint area always shows which step of a good solving order to try now, without giving away a number or a place. Tap **Hint** for the full hint.
* **Supported Logical Techniques:** Full House, Cross-Hatching (Box Hidden Singles), Hidden Singles in a line, Naked Singles, Pointing Pairs/Triples, Box-Line Reduction (Claiming), Naked Pairs, Hidden Pairs, Naked Triples, Hidden Triples, X-Wing, Y-Wing, Swordfish, and Coloring, plus automatic mistake interception. A correct number can't be overwritten by a wrong one. Note-based steps read the same pencil marks you see, so every hint moves the game forward.
* **Smart Candidate Management:** Includes a 3 x 3 positional pencil-mark micro-grid, automatic peer note cleanup on placement, localized unit note filling, and an **Auto Notes** tool that leaves squares that already have notes alone, so your own removals stay. **Clear Notes** wipes every note, and Undo brings them back.
* **Offline-First & Persistent State:** Automatically saves your board, elapsed timer, and full Undo/Redo history locally, with a Network-First Service Worker for seamless offline play.
* **Number Highlighting:** Tap a number on the board, or its number button with no square selected, to light it up everywhere, notes included. Press and hold more number buttons (or Shift and a number key) to light up several at once. **Deselect** clears it. When a tap would fill the selected square, the number buttons are outlined.
* **Accessible & Responsive:** Fits 100dvh without scrolling on iPhone, iPad, and desktop, with the board as big as the window allows. Turn a phone or iPad on its side and everything else moves beside the board; when space is short, buttons and hints shrink to make room for it. Features Light, Dark, and High-Contrast WCAG AA themes.

---

## Project Architecture

* **CLAUDE.md** — How to work on the project: fix problems at the root, sweep for every instance, enforce the rule with a check.
* **REQUIREMENTS.md** — Eight rules (R1 to R8) that describe the whole app, each listing the tests that check it.
* **index.html** — Semantic ARIA grid layout, progressive hint drawer, and confirmation modals.
* **styles.css** — Responsive 100dvh viewport styling, 3 x 3 candidate micro-grids, and themes.
* **src/schemas.js** — Canonical state/hint contracts and runtime mathematical invariant assertions.
* **src/engine.js** — Pure functional Exact-Cover solver, puzzle generator, and human hint pipeline.
* **src/state.js** — Immutable state reducer, Undo/Redo history stack, and localStorage serialization.
* **src/app.js** — UI controller, keyboard/touch input handling, focus-aware timer, and persistence.
* **sw.js** — Network-First Service Worker for automatic cache updates and offline support.
* **src/expert-bank.js** — Expert puzzles found ahead of time by **tools/find-expert-puzzles.mjs**; each needs an X-Wing, a Y-Wing, a Swordfish or Coloring.
* **icons/** — App icons for the home screen and browser tab (see icons/README.md).
* **tests/*.test.js** — Automated requirements traceability test suite powered by Node.js. Technique tests use real mid-game boards where the technique is the first available step, and progress tests play whole puzzles on hints alone at every level.
* **tools/check-pr-description.mjs** — GitHub check that every pull request lists its changes, what it removes and the root problem.
* **tools/before-done.mjs** — Reminds Claude to update the requirements, tests and README before finishing (set up in **.claude/settings.json**).

---

## Running Automated Tests

This repository uses Node.js's built-in test runner with zero external dependencies. Every push triggers GitHub Actions (.github/workflows/test.yml) to verify all requirements:

    node --test tests/*.test.js

Real-browser checks (phone, iPad and desktop sizes) live in `tests/browser/` and run on GitHub through `.github/workflows/browser-tests.yml`.
