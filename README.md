# Sudoku Studio (PWA)

A zero-dependency, offline-capable Progressive Web App (PWA) for Sudoku, engineered with a mathematically verified Exact-Cover solver (Donald Knuth's Algorithm X) and a progressive 4-tier hint engine modeled after human solving habits.

---

## Features

* **Provably Unique Puzzles:** Every generated board is verified via Exact Cover (Algorithm X) to guarantee at least 17 clues, at least 8 distinct starting digits, and **exactly one** valid solution.
* **Human-Centric 4-Tier Hint System:** Scans the board in authentic human order—prioritizing visual cross-hatching and singles before suggesting pencil marks—and reveals guidance progressively:
  1. **Tier 1 (Conceptual Nudge):** Names the strategy and target digit without giving away coordinates.
  2. **Tier 2 (Region Focus):** Narrows focus to the specific Box, Row, or Column.
  3. **Tier 3 (Visual Proof):** Highlights the target cells and explains the deduction in plain English.
  4. **Tier 4 (Actionable Execution):** Applies the placement or candidate elimination with one tap.
* **Supported Logical Techniques:** Full House, Cross-Hatching (Box Hidden Singles), Line Hidden Singles, Naked Singles, Pointing Pairs/Triples, Box-Line Reduction (Claiming), Naked Pairs, Hidden Pairs, and X-Wing, plus automatic mistake interception.
* **Smart Candidate Management:** Includes a 3 x 3 positional pencil-mark micro-grid, automatic peer note cleanup on placement, localized unit note filling, and **Auto Notes** / **Clear Notes** tools that preserve manual candidate prunings.
* **Offline-First & Persistent State:** Automatically saves your board, elapsed timer, and full Undo/Redo history locally, with a Network-First Service Worker for seamless offline play.
* **Accessible & Responsive:** Fits 100dvh without scrolling on iPhone, iPad, and desktop, featuring Light, Dark, and High-Contrast WCAG AA themes.

---

## Installing on iPhone & iPad

1. Open the live GitHub Pages URL in **Safari** on your iPhone or iPad.
2. Tap the **Share** button (the square with an upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Launch **Sudoku Studio** directly from your Home Screen for a full-screen, offline-ready experience.

---

## Project Architecture

* **SRS.md** — Master Software Requirements Specification (REQ-MATH, REQ-ONLINE, REQ-UI, REQ-NOTES, REQ-HINT).
* **index.html** — Semantic ARIA grid layout, progressive hint drawer, and confirmation modals.
* **styles.css** — Responsive 100dvh viewport styling, 3 x 3 candidate micro-grids, and themes.
* **src/schemas.js** — Canonical state/hint contracts and runtime mathematical invariant assertions.
* **src/engine.js** — Pure functional Exact-Cover solver, puzzle generator, and human hint pipeline.
* **src/state.js** — Immutable state reducer, Undo/Redo history stack, and localStorage serialization.
* **src/app.js** — UI controller, keyboard/touch input handling, focus-aware timer, and persistence.
* **sw.js** — Network-First Service Worker for automatic cache updates and offline support.
* **tests/*.test.js** — Automated requirements traceability test suite powered by Node.js.

---

## Running Automated Tests

This repository uses Node.js's built-in test runner with zero external dependencies. Every push triggers GitHub Actions (.github/workflows/test.yml) to verify all requirements:

    node --test tests/*.test.js
