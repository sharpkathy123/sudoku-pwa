# Software Requirements Specification (SRS)
## Sudoku Studio — Progressive Web Application

**Version:** 1.1  
**Status:** Baseline + Automated Notes & Expanded Techniques  

---

## 1. Universal Mathematical & Logical Requirements

### 1.1 Structural & Domain Constraints
* **REQ-MATH-01 (Grid Dimensions):** The puzzle board must be modeled as a 9 x 9 matrix of 81 cells, indexed by row r in {1..9} and column c in {1..9}.
* **REQ-MATH-02 (Sub-Grid Partitioning):** The 81 cells must be partitioned into nine non-overlapping 3 x 3 sub-grids (boxes/blocks), indexed b in {1..9}.
* **REQ-MATH-03 (Symbol Domain):** Each cell must hold a single integer from the finite set D = {1, 2, 3, 4, 5, 6, 7, 8, 9}, treated strictly as distinct symbols without arithmetic operations.

### 1.2 Core Placement & Uniqueness Rules
* **REQ-MATH-04 (Unit Uniqueness):** Every unit (each of the 9 rows, 9 columns, and 9 boxes) must contain a permutation of {1..9} with zero duplicate digits upon completion.
* **REQ-MATH-05 (Peer Constraint):** Each cell (r, c) shares a unit with exactly 20 distinct peer cells (8 in its row, 8 in its column, and 4 remaining in its box). A value placed in (r, c) must never appear in any of its 20 peers.

### 1.3 Puzzle Generation & Validity Invariants
* **REQ-MATH-06 (Mutability Lock):** Initial clue cells ("givens") must be locked as read-only constants throughout gameplay.
* **REQ-MATH-07 (Unique Solution / Well-Posedness):** Every generated or imported puzzle must have **exactly one** valid completion (verified via Exact Cover / Algorithm X). Grids with 0 solutions or >= 2 solutions are invalid.
* **REQ-MATH-08 (Minimum Clue Threshold):** Initial puzzle states must contain at least 17 givens (18 if enforcing rotational symmetry) and include at least 8 of the 9 distinct digits.
* **REQ-MATH-09 (Logical Solvability):** Generated puzzles must be solvable purely through deductive logic without requiring guessing or brute-force backtracking. Enforced by solving every generated puzzle with the hint engine before it is shown. Difficulty is the hardest technique needed: Easy = scanning singles, Medium = Naked Single, Hard = note-based techniques (pairs, pointing, claiming), Expert = X-Wing. A puzzle is never rated above its level.

### 1.4 Win & Error Conditions
* **REQ-MATH-10 (Peer Conflict Detection):** A rule violation occurs when a digit d entered into (r, c) already exists in any of (r, c)'s 20 peers.
* **REQ-MATH-11 (Solution Mismatch):** Any entry d != Solution(r, c) is logically incorrect, even if it does not immediately conflict with a visible peer.
* **REQ-MATH-12 (Win Condition):** The game terminates in a win state when all 81 cells are filled and satisfy all unit uniqueness constraints (matching the unique solution).

---

## 2. Online Application, Persistence & State Architecture

### 2.1 Client-Side State Persistence & Caching
* **REQ-ONLINE-01 (Local State Snapshot):** Serialize active game state (puzzleId, givens, solution, userEntries, pencilMarks, elapsedMs, mistakeCount, hintCount, lastModified) to localStorage or IndexedDB on every state mutation (debounced by <= 200ms).

* **REQ-ONLINE-02 (Session Restoration):** On application load, detect any unfinished local game snapshot and automatically restore the board state.
* **REQ-ONLINE-03 (Persistent Command History):** Maintain and cache a linear Undo/Redo action stack recording cell coordinates, previous state, and new state so history survives page refreshes.
* **REQ-ONLINE-04 (Offline PWA Caching):** Cache all application assets via a Network-First Service Worker so the app installs on iPhone/iPad Home Screens and runs instantaneously offline.
* **REQ-ONLINE-05 (Schema Versioning):** Tag all cached state payloads with a schemaVersion attribute to safely migrate or invalidate stale local data after app deployments.
* **REQ-ONLINE-12 (Always the Latest Version Online):** When online, every load must show the latest published version, with no manual cache version to bump. The service worker fetches network-first with the browser's HTTP cache bypassed (`cache: 'no-store'`), stores only successful responses, falls back to the cache only when offline, and the page reloads once when a new version takes over.

### 2.2 Cloud Synchronization & Multiplayer Features (Future Phase)
* **REQ-ONLINE-06 (Guest-to-Account Migration):** Assign anonymous players a local guestId and merge local active games and stats upon login using lastModified conflict resolution.
* **REQ-ONLINE-07 (Asynchronous Background Sync):** Sync active progress and completed game records asynchronously without blocking UI responsiveness.
* **REQ-ONLINE-08 (Deterministic Daily Challenge):** Serve a global daily puzzle keyed by UTC date (YYYY-MM-DD), validating puzzle ID against server UTC time.

### 2.3 Validation Modes & Timer Lifecycle
* **REQ-ONLINE-09 (Configurable Error Validation):** Support Strict (solution-based mistake tracking), Rule-Based (peer conflict highlighting only), and None (paper mode) validation modes.
* **REQ-ONLINE-10 (Focus-Aware Timer):** Automatically pause the elapsed timer when the browser tab loses visibility (visibilitychange), the window loses focus, or a pause modal is open.
* **REQ-ONLINE-11 (Server-Side Win Verification):** Validate final 81-character board submissions, move logs, and minimum completion durations on the server before updating leaderboards.

## 3. UI/UX & Interaction Requirements

### 3.1 Spatial Layout & Destructive Action Guardrails
* **REQ-UI-01 (Action Isolation):** Separate active gameplay controls (Undo, Redo, Erase, Notes, Hint, Auto Notes, Clear Notes) from session-destroying actions (New Game, Reset Board, Change Difficulty).
* **REQ-UI-02 (Confirmation Modals):** Require explicit user confirmation via modal dialog before executing Reset Board or starting a New Game when an active puzzle has unsaved progress.
* **REQ-UI-03 (Zero-Scroll Responsive Viewport):** Fit the entire playable interface (header, 9 x 9 grid, tool bar, and number pad) within 100dvh across desktop, iPhone, and iPad viewports without vertical scrolling.

### 3.2 Visual Hierarchy & Board Rendering
* **REQ-UI-04 (Givens vs. Entries Styling):** Render immutable givens in a heavy font weight and neutral high-contrast color; render player entries in a distinct primary accent color.
* **REQ-UI-05 (Grid Line Contrast):** Render 3 x 3 box boundaries with thick borders (2.5px-3px) and internal cell boundaries with thin borders (1px).
* **REQ-UI-06 (3 x 3 Candidate Micro-Grid):** Render pencil marks inside each cell using a fixed 3 x 3 positional sub-grid (1 top-left through 9 bottom-right) for rapid spatial pattern recognition.
* **REQ-UI-07 (Layered Cell Highlighting):** Apply cell background highlights using a strict priority stack: (1) Error state, (2) Hint target, (3) Active selected cell, (4) Matching digit instances, (5) Peer group (row, column, box).
* **REQ-UI-08 (Anti-Peek Pause Overlay):** Completely obscure all grid numbers behind a clean pause overlay whenever the timer is paused.

### 3.3 Input Mechanics & Accessibility
* **REQ-UI-09 (Dual Input Modes & Auto-Cleanup):** Support Normal Mode (places final digit and automatically strips that digit from all 20 peers' pencil marks) and Notes Mode (toggles candidate marks) with an unmistakable ON/OFF badge.
* **REQ-UI-10 (Flexible Input Workflows):** Support both Cell-First (select cell -> tap digit) and Digit-First (lock digit -> tap multiple cells) workflows.
* **REQ-UI-11 (Remaining Digit Feedback):** Display remaining unplaced counts on number-pad buttons (1-9) and visually dim completed digits once all 9 valid instances are placed.
* **REQ-UI-12 (Cross-Device Parity & Touch Targets):** Support full keyboard navigation (arrows, 1-9, Backspace, N for notes, Ctrl/Cmd+Z) and enforce >= 44 x 44px touch targets on mobile.
* **REQ-UI-13 (Accessibility & Themes):** Provide Light, Dark, and High-Contrast themes meeting WCAG AA (>= 4.5:1 contrast), color-blind-safe error indicators, and ARIA grid semantics.
* **REQ-UI-14 (Visible Version Stamp):** The app shows when the loaded copy was published ("App updated …", from the page's own publish time), so the player can tell whether they have the latest version.
* **REQ-UI-15 (Nothing Under System Controls):** No control may sit under the notch, home bar, or window controls. The layout honours all four safe-area insets, and when the installed app runs in a resizable window (iPad Split View, Slide Over, Stage Manager) it keeps a clear strip at the top for the window controls.

### 3.4 Automated Candidate (Pencil-Mark) Management
* **REQ-NOTES-01 (Auto-Fill Notes):** Allow the player to automatically populate valid candidates (all digits 1..9 not already visible in a cell's 20 peers) for a single cell, an active unit (row, column, or box), or the entire board, skipping populated cells.
* **REQ-NOTES-02 (Clear All Notes):** Allow the player to clear all pencil marks across the entire board in a single action without altering placed digits.
* **REQ-NOTES-03 (Undo/Redo History Integration):** Record full cell-by-cell diffs for AUTO_FILL_NOTES and CLEAR_ALL_NOTES onto the linear Undo/Redo stack so they are completely reversible.
* **REQ-NOTES-04 (Preserve Manual Prunings):** When auto-filling notes across the board, populate only empty cells that have zero existing notes so manual candidate eliminations on partially noted cells are preserved.

---

## 4. Human-Centric Hint System Requirements

### 4.1 Human-Ordered Solving Pipeline
* **REQ-HINT-01 (Natural Solving Priority):** Search for the next logical move in the order a human solver scans a board—prioritizing visual scanning before requiring pencil marks:
  1. **Full House (Last Remaining Cell):** Units missing only one digit.
  2. **Cross-Hatching (Box Hidden Singles):** Ranked by visual obviousness (favoring digits with 5-8 instances already placed on the board).
  3. **Line Hidden Singles:** Rows or columns where a digit is restricted to one cell.
  4. **Naked Singles:** Cells with 8 distinct visible peers.
  5. **Pointing Pairs & Triples:** Candidates in a box confined to a single row or column.
* **REQ-HINT-06 (Box-Line Reduction / Claiming):** When all candidates for a digit d within a row or column are confined to a single 3 x 3 box, eliminate d from all other cells inside that box.
* **REQ-HINT-07 (Naked Pairs & Hidden Pairs):** Detect Naked Pairs (two cells in a unit sharing the exact same two candidates) and Hidden Pairs (two digits restricted to the exact same two cells in a unit) and eliminate conflicting candidates.
* **REQ-HINT-08 (X-Wing Pattern):** Detect X-Wing patterns (a candidate digit restricted to the exact same two columns across two rows) and eliminate that digit from the intersecting columns.

### 4.2 Progressive 4-Tier Hint Scaffolding
* **REQ-HINT-02 (Tiered Disclosure):** Reveal each hint gradually across four user-controlled steps:
  * **Tier 1 (Conceptual Nudge):** Names the strategy and target digit without revealing any coordinates.
  * **Tier 2 (Region Focus):** Identifies the target unit (Box, Row, or Column) without naming the exact cell.
  * **Tier 3 (Visual Proof & Explanation):** Highlights the target cell(s) on the grid and explains the deduction in plain English.
  * **Tier 4 (Actionable Execution):** Provides an "Apply Hint" button that executes the placement or note elimination and logs it to the Undo stack.

### 4.3 Board-State & Pencil-Mark Awareness
* **REQ-HINT-03 (Error Interception):** Before computing a forward logical step, check the grid for incorrect player entries. If errors exist, pause progression and guide the user to identify and clear the mistake first.
* **REQ-HINT-04 (Respect Existing Notes & Localized Auto-Notes):** When a Tier 2/3 subset or fish pattern requires notes, offer a localized "Fill Unit Notes" action rather than auto-filling all 81 cells.
* **REQ-HINT-05 (Non-Destructive UX & Telemetry):** Allow players to dismiss hints at any tier (1-3) to execute the move manually, and log hintCount and maxHintTierUsed per game.
* **REQ-HINT-09 (Every Hint Moves Forward):** Note-based techniques must read the player's own pencil marks (a cell with no notes counts as holding every board candidate). Applying any hint must change the board or the notes, so pressing Hint never repeats the same step. Before any note-based deduction, notes that remove a cell's answer are flagged and restored. Enforced by tests that play whole puzzles on hints alone at every level.
