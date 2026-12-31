# Sudoku Coach: Requirements

Eight rules describe the whole app. Each one names the tests that check it,
and `tests/requirements.test.js` fails if a rule has no test, if a test names
no rule, if a listed test is missing, or if the README leaves out a solving
step or doesn't explain a button in its How to Play section. Fix problems by tightening a rule and
its check, not by adding one rule per bug.

Run the logic checks with `node --test tests/*.test.js`. Checks that generate
puzzles use a fixed seed, so every run plays the same games and any failure
shows up again. Checks marked
**(browser check)** open the game in two real browser engines, Chromium and
WebKit (Safari's engine), at phone, iPad and desktop sizes; they run on GitHub (`.github/workflows/browser-tests.yml`). Both run on
every push. Checks marked **(code check)** confirm a mechanism is in the code.

---

### R1. Every puzzle is fair

A puzzle has exactly one solution, at least 17 clues and at least 8 different
starting digits, and can be finished using only the steps the hint system
knows. Its level is the hardest step it needs: Easy needs only scanning,
Medium needs a Naked Single, Hard needs notes (pointing, claiming, pairs,
triples) and Expert needs an X-Wing, a Y-Wing, a
Swordfish or Coloring. A puzzle is never harder than its level.
Expert puzzles are found ahead of time (they take about 30 seconds each to
find) and kept in a bank (`src/expert-bank.js`); each deal reshuffles one
(digits swapped, rows, columns, bands and stacks reordered, maybe flipped),
which keeps the steps it needs, so repeats are rare.

Covers the 9 x 9 grid with rows, columns and boxes, each cell's 20 peers, and
the exact-cover solver that proves uniqueness.

Tests:
- R1: Grid has 81 cells in 9 rows, columns and boxes
- R1: Every cell has exactly 20 peers
- R1: The solver proves a unique solution and catches puzzles with several
- R1: Generated puzzles have at least 17 clues, 8 different digits and one solution
- R1: easy puzzles solve on hints alone, never harder than their level
- R1: medium puzzles solve on hints alone, never harder than their level
- R1: hard puzzles solve on hints alone, never harder than their level
- R1: expert puzzles solve on hints alone, never harder than their level
- R1: Requirements and tests stay in step (every rule tested, every test tied to a rule)
- R1: Every Expert bank puzzle needs an Expert step, every kind is in the mix, and reshuffling keeps it that way

### R2. The game knows right from wrong

Clues can't be changed, and a correct entry can be erased but not replaced by a
wrong number. Any entry that differs from the solution counts as a
mistake, even with no visible clash. The game is won when all 81 cells match
the solution.

Tests:
- R2: Clues cannot be changed, and a correct entry cannot be replaced by a wrong number
- R2: A wrong entry counts as a mistake even with no visible clash
- R2: Peer clashes are detected and a complete correct board wins

### R3. Hints teach, never mislead, and always move forward

Hints follow the order a person scans a board: visual steps first, then steps
that need notes, and each group easiest to find first. Among notes steps that
means: a square left with one number, or a number left with one square; then
two squares in one row, column or box showing the same two numbers; then one
number traced across a box and a line (Pointing, then Claiming); then two
numbers that fit only the same two squares; then three squares whose notes
together hold only three numbers; then three numbers that fit only the same
three squares; then an X-Wing; then a Y-Wing, three two-number squares that
link up; then a Swordfish, the X-Wing idea across three rows or columns;
then Coloring, following one number's either-or links. Each hint has four tiers, and its label counts them ("Tier 1 of 4"):
the idea, the area, the proof, and then an Apply button that makes the move.
Hints go by the notes on the board, not by the Notes switch, which only decides
whether a tap writes a note or a number. Hints speak plainly to a beginner: a
step that works from notes first says what notes are and to tap Auto Notes,
no hint uses grid jargon (cells, candidates, units, R3C4), each hint card has
a plain title, and a technique's proper name comes only at the end of the
last step, after the move is explained. Mistakes are pointed out before anything else, and so is a note
that removes a cell's answer. Note-based steps read the player's own notes,
every applied hint changes the board or the notes, and no hint ever removes an
answer. When no known step applies, the hint says plainly that it reveals an
answer. A Coach switch, off until the player turns it on and remembered after a
reload, shows the step of the solving order to try now whenever no hint is
open, and keeps it up to date after every move: the step's name and place in
the order, and what to look for (or, when the step needs notes that aren't
there yet, to fill them in first), with the whole order and the hint itself one
tap away. The Coach
uses the hints' own order and never gives a number or a place. When a number or
note is wrong it says only that something needs fixing and to tap Hint.
Every step works the same whichever way the board is turned (X-Wing
in rows and in columns). The R1 level tests also play every puzzle on hints alone and fail if
any hint changes nothing.

Test boards must be real positions where the step under test is the first one
available, or the test checks an easier step by mistake.

Tests:
- R3: First hint uses visual scanning with four tiers
- R3: Hints speak plainly to a beginner: notes explained first, no jargon, names only after the explanation
- R3: The Coach follows the hints' own order and gives away no number or place
- R3: In a real browser, the Coach is off until turned on, then always shows the current step when no hint is open (browser check)
- R3: Mistakes are pointed out before any forward step
- R3: A note that removes a needed number is caught before any deduction
- R3: Finds a Pointing Pair when it is the first step available
- R3: Notes steps come easiest to find first: a pair before Pointing and Claiming
- R3: Finds a Naked Triple when it is the first step available
- R3: Finds a Hidden Triple when it is the first step available
- R3: Finds a Y-Wing when it is the first step available
- R3: Finds a Swordfish when it is the first step available
- R3: Finds Coloring when it is the first step available, both kinds
- R3: Finds Claiming when it is the first step available
- R3: Finds a Naked Pair when it is the first step available
- R3: Finds a Hidden Pair when it is the first step available
- R3: Finds an X-Wing from the notes the player has
- R3: Every solving step works the same way whichever way the board is turned
- R3: Hundreds of fixed games: no hint places a wrong number, removes an answer, stalls or reveals

### R4. Notes help and never fight the player

Notes can be filled in for a cell, a unit or the whole board, and cleared in
one action. Placing a digit removes it from its 20 peers' notes. Filling the
whole board skips cells that already have notes, so the player's own removals
stay. Every notes action can be undone. Tapping a number highlights it
everywhere on the board, in the notes as well as the filled squares, whether
it is tapped on the board or, with no square selected, on its number button. A
finished number can be highlighted this way but is never placed. Pressing and
holding a number button (or Shift with a number key) adds that number to the
highlight or takes it away, and a tap goes back to one; while several are
lit, tapping a square places nothing. A short tip says so while a number is lit.

Tests:
- R4: Auto Notes fills empty cells and keeps the player's own removals
- R4: Clear Notes empties every note and can be undone
- R4: Placing a digit removes it from its peers' notes
- R4: In a real browser, tapping a number, on the board or on its button, or holding several, highlights them in the notes too (browser check)

### R5. Nothing is lost

The game saves after every change and whenever the player leaves, and comes back as it was after a reload,
including the timer and the full undo and redo history. What the screen says
about the game (level, mistakes, time, Coach) is always that game's own, and
the theme is always the player's, from the first moment anything shows. The
timer counts
only while the game is in view. Saved games carry a
version number so a future update can't load them wrongly.

Tests:
- R5: A saved game comes back with its undo and redo history
- R5: A saved game from another version is not loaded
- R5: In a real browser, the level, mistakes, time and Coach on screen always match the game, also after a reload (browser check)
- R5: In a real browser, the timer counts only while the game is in view (browser check)

### R6. Always available, always current

The game is called Sudoku Coach everywhere. It installs to a home screen under
that name, with its own icon, and
works offline after the first visit. When online, every load shows the latest published version
with no version number to bump by hand, and an open app reloads itself once
when a new version arrives. The game shows when the loaded copy was published
("App updated …") so the player can tell which version they have.

Tests:
- R6: The service worker always fetches fresh files online and caches every file the page loads (code check)
- R6: The page shows when the loaded copy was published (code check)
- R6: The app has real icon files for every platform (code check)
- R6: In a real browser, the game loads with no errors and shows when it was updated (browser check)
- R6: In a real browser, the game works offline after the first visit (browser check)

### R7. Easy to read and safe to tap

Nothing sits under the notch, the home bar or the iPad window buttons. The board
comes first: in any window it is as big as it can be, up to the window's edges.
A tall window stacks everything; a squarish one puts the tools and numbers
beside the board and the hint below both; a wide one, such as a phone on its
side, gives the board the full height and puts everything else beside it.
Buttons and text shrink to make room, to 70% of full size at most, and the
board never shrinks more than they do until then. The board, hint, tools and
numbers never overlap and nothing is cut off, notes included, also right after
the device is turned; only in a very short window does a long hint scroll. The
hint uses the full width it has. Every button shares one text size and style (the tools go
smaller only where their words wouldn't fit), and the top bar takes one row
wherever it fits (two on a phone or beside the board) and never moves as the clock ticks.
The game interrupts, warns or advises only when it applies right now: New
(or choosing a level, which does the same) and Reset ask before discarding
unfinished progress and never when there is nothing to lose (a fresh board or a
finished puzzle), an open hint closes as soon as the board or notes change, and
an offered action (such as Fill Unit Notes or Deselect) is available only when
it would change something. The number
buttons use all the width the screen allows (the full width below the board,
or the whole column beside it), so they are hard to miss. Every
button is at least 44 points tall when there is room, and never under 30 when
everything has shrunk, pinch-to-zoom works, the keyboard can play
the game, and pausing hides the board. A game starts with no square
selected; tapping the selected square again, or pressing Escape, deselects it
and clears its highlights, and a Deselect button clears a selected number too.
No number goes in by surprise: a square filled from a lit number isn't left
selected, so tapping another number switches to it, and whenever a tap would
fill the selected square, the number buttons are outlined and a tip says so. Light, Dark and High-Contrast themes keep text at a contrast of at
least 4.5 to 1.

Tests:
- R7: Layout honours every safe-area inset and keeps clear of window controls (code check)
- R7: New and Reset ask before discarding progress (code check)
- R7: New and Reset ask only when unfinished progress would be lost
- R7: Fill Unit Notes is offered only when it would add notes
- R7: Every board change closes a hint that no longer applies (code check)
- R7: In a real browser, a hint closes as soon as the board or notes change (browser check)
- R7: In a real browser, the keyboard can play the game (browser check)
- R7: In a real browser, tapping the selected square again, pressing Escape or tapping Deselect clears the selection, and switching numbers never needs it (browser check)
- R7: Buttons are at least 44 points tall at full size and zoom is allowed (code check)
- R7: Pausing hides the board (code check)
- R7: Every theme keeps text contrast at 4.5 to 1 or more (code check)
- R7: In a real browser, the game fits phone, iPad, desktop and small window sizes, with a hint open or closed, without scrolling, overlaps or small buttons (browser check)
- R7: In a real browser, the number buttons are as wide as the screen allows (browser check)
- R7: In a real browser, pausing hides the numbers, and New or choosing a level asks first only when there is progress (browser check)
- R7: In a real browser, an iPad window keeps the top strip clear (browser check)

### R8. Every change is one the owner asked for

A change touches only what the owner asked for. The words the game shows (the
screen, its buttons and messages, and every kind of hint) are recorded in one
list, and the checks fail on any change to them until the list is updated on
purpose. Every pull request says which requirements and which wording it
changes, and names every rule, test and README section or feature it removes,
so the owner approves each one. One that changes the game also says how the
README was kept in line and what the root problem was. Claude can't finish
without being asked about it when the game changed but the requirements, tests
or README didn't.

Tests:
- R8: The words the game shows match the recorded list
- R8: A PR must list every requirement and wording change, everything it removes, the README and the root problem (PR check)
- R8: Claude is stopped before finishing when the game changed but the requirements, tests or README did not

---

## Later (not built yet)

Ideas from the first plan, kept here so they aren't lost. None of them is
built, so none has a test. Moving one into a rule above means adding its
test in the same change.

- Accounts with cloud sync of games and stats.
- A daily challenge puzzle shared by everyone.
- Leaderboards with the server checking wins.
- A choice of mistake checking: against the solution, clashes only, or none.
