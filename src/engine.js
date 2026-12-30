// src/engine.js
import { DIGITS, assertInvariant, createHintPayload } from './schemas.js';
import { EXPERT_BANK } from './expert-bank.js';

export const getRow = (index) => Math.floor(index / 9);
export const getCol = (index) => index % 9;
export const getBox = (index) => Math.floor(getRow(index) / 3) * 3 + Math.floor(getCol(index) / 3);
// Plain words for a square's position (R3: no grid shorthand like R3C4).
export const formatCoord = (index) => 'row ' + (getRow(index) + 1) + ', column ' + (getCol(index) + 1);

const PEERS_TABLE = Array.from({ length: 81 }, (_, i) => {
  const peers = new Set();
  const r = getRow(i);
  const c = getCol(i);
  const b = getBox(i);
  for (let j = 0; j < 81; j++) {
    if (j !== i && (getRow(j) === r || getCol(j) === c || getBox(j) === b)) {
      peers.add(j);
    }
  }
  assertInvariant(peers.size === 20, 'Cell ' + i + ' failed peer count invariant');
  return peers;
});

export const getPeers = (index) => PEERS_TABLE[index];

const UNITS = (() => {
  const rows = Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => r * 9 + c)
  );
  const cols = Array.from({ length: 9 }, (_, c) =>
    Array.from({ length: 9 }, (_, r) => r * 9 + c)
  );
  const boxes = Array.from({ length: 9 }, (_, b) => {
    const startR = Math.floor(b / 3) * 3;
    const startC = (b % 3) * 3;
    const cells = [];
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        cells.push((startR + dr) * 9 + (startC + dc));
      }
    }
    return cells;
  });
  return { rows, cols, boxes };
})();

export function hasPeerConflict(board, index, digit = board[index]) {
  if (!digit) return false;
  for (const peer of getPeers(index)) {
    if (board[peer] === digit) return true;
  }
  return false;
}

export function isBoardValid(board) {
  if (!Array.isArray(board) || board.length !== 81) return false;
  for (let i = 0; i < 81; i++) {
    const d = board[i];
    if (d !== 0) {
      if (!DIGITS.includes(d) || hasPeerConflict(board, i, d)) return false;
    }
  }
  return true;
}

export function isBoardComplete(board) {
  return isBoardValid(board) && board.every((d) => d >= 1 && d <= 9);
}

export function countSolutions(board, limit = 2) {
  if (!isBoardValid(board)) return { count: 0, solution: null };

  const colToRows = Array.from({ length: 324 }, () => new Set());
  const rowToCols = [];
  const rowMeta = [];

  for (let idx = 0; idx < 81; idx++) {
    const r = getRow(idx);
    const c = getCol(idx);
    const b = getBox(idx);
    const allowedDigits = board[idx] !== 0 ? [board[idx]] : DIGITS;

    for (const d of allowedDigits) {
      const rowId = rowToCols.length;
      const cols = [
        idx,
        81 + r * 9 + (d - 1),
        162 + c * 9 + (d - 1),
        243 + b * 9 + (d - 1)
      ];
      rowToCols.push(cols);
      rowMeta.push({ idx, d });
      for (const col of cols) colToRows[col].add(rowId);
    }
  }

  const uncoveredCols = new Set(Array.from({ length: 324 }, (_, i) => i));
  const chosenRows = [];
  let count = 0;
  let firstSolution = null;

  function search() {
    if (count >= limit) return;
    if (uncoveredCols.size === 0) {
      count++;
      if (!firstSolution) {
        const solved = Array(81).fill(0);
        for (const rId of chosenRows) {
          const { idx, d } = rowMeta[rId];
          solved[idx] = d;
        }
        firstSolution = solved;
      }
      return;
    }

    let bestCol = -1;
    let minSize = Infinity;
    for (const col of uncoveredCols) {
      const size = colToRows[col].size;
      if (size === 0) return;
      if (size < minSize) {
        minSize = size;
        bestCol = col;
        if (size === 1) break;
      }
    }

    const candidateRows = [...colToRows[bestCol]];
    for (const rId of candidateRows) {
      if (count >= limit) break;

      const coveredCols = [];
      const removedRowEntries = [];

      for (const c of rowToCols[rId]) {
        uncoveredCols.delete(c);
        coveredCols.push(c);
        for (const otherRow of [...colToRows[c]]) {
          for (const otherCol of rowToCols[otherRow]) {
            if (otherCol !== c && colToRows[otherCol].has(otherRow)) {
              colToRows[otherCol].delete(otherRow);
              removedRowEntries.push([otherCol, otherRow]);
            }
          }
        }
      }

      chosenRows.push(rId);
      search();
      chosenRows.pop();

      for (let i = removedRowEntries.length - 1; i >= 0; i--) {
        const [col, row] = removedRowEntries[i];
        colToRows[col].add(row);
      }
      for (let i = coveredCols.length - 1; i >= 0; i--) {
        uncoveredCols.add(coveredCols[i]);
      }
    }
  }

  search();
  return { count, solution: firstSolution };
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateSolvedGrid() {
  const grid = Array(81).fill(0);

  function fill(pos) {
    if (pos === 81) return true;
    for (const d of shuffle(DIGITS)) {
      if (!hasPeerConflict(grid, pos, d)) {
        grid[pos] = d;
        if (fill(pos + 1)) return true;
        grid[pos] = 0;
      }
    }
    return false;
  }

  fill(0);
  assertInvariant(isBoardComplete(grid), 'Generated base grid must be complete and valid');
  return grid;
}

const TARGET_CLUES = { easy: 38, medium: 30, hard: 25, expert: 22 };

// Each level is defined by the hardest solving step a puzzle needs (R1).
export const TECHNIQUE_LEVEL = Object.freeze({
  FULL_HOUSE: 1,
  CROSS_HATCHING_BOX: 1,
  HIDDEN_SINGLE_LINE: 1,
  NAKED_SINGLE: 2,
  NAKED_SINGLE_NOTES: 3,
  HIDDEN_SINGLE_NOTES: 3,
  POINTING_PAIR: 3,
  BOX_LINE_REDUCTION: 3,
  NAKED_PAIR: 3,
  HIDDEN_PAIR: 3,
  NAKED_TRIPLE: 3,
  HIDDEN_TRIPLE: 3,
  X_WING: 4,
  Y_WING: 4,
  SWORDFISH: 4,
  COLORING: 4
});
export const DIFFICULTY_LEVEL = Object.freeze({ easy: 1, medium: 2, hard: 3, expert: 4 });
const GENERATION_BUDGET_MS = 1500;

/**
 * Solves the puzzle with the hint engine alone, starting with no notes.
 * Returns the hardest level used, or Infinity if a step outside the engine's
 * techniques is needed (the puzzle is not solvable by its logic).
 */
export function ratePuzzle(givens, solution) {
  const state = {
    givens: [...givens],
    solution: [...solution],
    userEntries: Array(81).fill(0),
    pencilMarks: Array.from({ length: 81 }, () => [])
  };
  let hardest = 0;
  for (let step = 0; step < 2000; step++) {
    const hint = getNextHumanHint(state);
    if (!hint) return hardest;
    const level = TECHNIQUE_LEVEL[hint.technique];
    if (level === undefined) return Infinity;
    hardest = Math.max(hardest, level);
    const board = getEffectiveBoard(state);
    if (hint.action.type === 'PLACE_DIGIT') {
      const { index, digit } = hint.action.changes[0];
      state.userEntries[index] = digit;
      state.pencilMarks[index] = [];
      for (const peer of getPeers(index)) {
        state.pencilMarks[peer] = state.pencilMarks[peer].filter((d) => d !== digit);
      }
    } else if (hint.action.type === 'ELIMINATE_NOTES') {
      const base = computeValidCandidates(board);
      for (const { index, digit } of hint.action.changes) {
        const current = state.pencilMarks[index].length > 0 ? state.pencilMarks[index] : base[index];
        state.pencilMarks[index] = current.filter((d) => d !== digit);
      }
    } else {
      return Infinity;
    }
  }
  return Infinity;
}

/**
 * Reshuffles a puzzle without changing which solving steps it needs: swaps
 * digits, reorders bands and stacks, reorders rows within a band and columns
 * within a stack, and may flip it along the diagonal.
 */
export function reshufflePuzzle(givens, random = Math.random) {
  const pick = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const lineOrder = () => pick([0, 1, 2]).flatMap((band) => pick([0, 1, 2]).map((r) => band * 3 + r));
  const rows = lineOrder();
  const cols = lineOrder();
  const digits = [0, ...pick(DIGITS)];
  const flip = random() < 0.5;
  return Array.from({ length: 81 }, (_, i) => {
    const r = rows[Math.floor(i / 9)];
    const c = cols[i % 9];
    return digits[givens[flip ? c * 9 + r : r * 9 + c]];
  });
}

/**
 * Expert puzzles come from a bank of puzzles found ahead of time that each
 * need an X-Wing (tools/find-expert-puzzles.mjs), reshuffled on every deal so
 * repeats are rare. Finding one live takes about 30 seconds, too slow to wait for.
 */
function dealExpertPuzzle() {
  const base = [...EXPERT_BANK[Math.floor(Math.random() * EXPERT_BANK.length)]].map(Number);
  const givens = reshufflePuzzle(base);
  const { count, solution } = countSolutions(givens, 2);
  assertInvariant(count === 1, 'Expert bank puzzle must have a unique solution');
  return {
    puzzleId: 'puz_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
    difficulty: 'expert',
    givens,
    solution,
    level: DIFFICULTY_LEVEL.expert,
    clues: givens.filter((d) => d !== 0).length
  };
}

/** Deals a puzzle for the level (R1): Expert from the bank, others generated live. */
export function generatePuzzle(difficulty = 'medium', budgetMs = GENERATION_BUDGET_MS) {
  if (difficulty === 'expert' && EXPERT_BANK.length > 0) return dealExpertPuzzle();
  return generateRatedPuzzle(difficulty, budgetMs);
}

/**
 * Generates a unique puzzle that the hint engine can solve and whose hardest
 * step matches the difficulty. Tries until the time budget runs out, then
 * returns the closest solvable puzzle found (never a harder one). Used live for
 * Easy to Hard, and ahead of time to find Expert puzzles for the bank.
 */
export function generateRatedPuzzle(difficulty = 'medium', budgetMs = GENERATION_BUDGET_MS) {
  const targetLevel = DIFFICULTY_LEVEL[difficulty] ?? 2;
  const start = Date.now();
  let best = null;
  do {
    const candidate = generateCandidatePuzzle(difficulty, targetLevel);
    const level = ratePuzzle(candidate.givens, candidate.solution);
    if (level === targetLevel) return { ...candidate, level, clues: candidate.givens.filter((d) => d !== 0).length };
    const clues = candidate.givens.filter((d) => d !== 0).length;
    // Closest level wins; at the same level, fewer clues is harder.
    if (level < targetLevel && (!best || level > best.level || (level === best.level && clues < best.clues))) {
      best = { ...candidate, level, clues };
    }
  } while (Date.now() - start < budgetMs || !best);
  return best;
}

function generateCandidatePuzzle(difficulty, targetLevel) {
  const target = Math.max(17, TARGET_CLUES[difficulty] ?? 30);
  const solution = generateSolvedGrid();
  const givens = [...solution];
  const indices = shuffle(Array.from({ length: 81 }, (_, i) => i));
  let remainingClues = 81;

  for (const idx of indices) {
    if (remainingClues <= target) break;

    const backup = givens[idx];
    givens[idx] = 0;

    const distinctDigits = new Set(givens.filter((d) => d !== 0));
    if (distinctDigits.size < 8) {
      givens[idx] = backup;
      continue;
    }

    const { count } = countSolutions(givens, 2);
    if (count !== 1 || ratePuzzle(givens, solution) > targetLevel) {
      givens[idx] = backup;
    } else {
      remainingClues--;
    }
  }

  assertInvariant(remainingClues >= 17, 'Minimum 17 clues invariant violated');
  assertInvariant(countSolutions(givens, 2).count === 1, 'Unique solution invariant violated');

  return {
    puzzleId: 'puz_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
    difficulty,
    givens,
    solution
  };
}
export function getEffectiveBoard(state) {
  return state.givens.map((g, i) => (g !== 0 ? g : state.userEntries[i]));
}

export function computeValidCandidates(board) {
  return board.map((val, idx) => {
    if (val !== 0) return [];
    const blocked = new Set();
    for (const peer of getPeers(idx)) {
      if (board[peer] !== 0) blocked.add(board[peer]);
    }
    return DIGITS.filter((d) => !blocked.has(d));
  });
}

/**
 * The candidates the player is working with: board candidates, narrowed by the
 * cell's notes when it has any. A cell with no notes counts as un-pruned.
 */
export function getWorkingCandidates(state, board = getEffectiveBoard(state)) {
  const base = computeValidCandidates(board);
  return base.map((cands, i) => {
    const notes = state.pencilMarks ? state.pencilMarks[i] : [];
    return notes && notes.length > 0 ? cands.filter((d) => notes.includes(d)) : cands;
  });
}

/**
 * R3: every hint is written for a beginner. Each technique has a plain title
 * for the hint card and the proper name a player can look up later. The name
 * is only given at the end of the last step, after the move is explained.
 * `look` is what the Coach says to look for. It is the same for every puzzle, so
 * it can never give away a number or a place.
 */
export const TECHNIQUES = Object.freeze({
  ERROR_INTERCEPT: { title: 'Mistake to fix' },
  NOTE_ERROR: { title: 'Note to fix' },
  FULL_HOUSE: { title: 'Last empty square', name: 'a Full House',
    look: 'Find a row, column or box with only one empty square, and fill in the missing number.' },
  CROSS_HATCHING_BOX: { title: 'Only spot in a box', name: 'cross-hatching',
    look: 'Take one number at a time, starting with the one you see most. Find a box where it has only one place to go.' },
  HIDDEN_SINGLE_LINE: { title: 'Only spot in a row or column', name: 'a Hidden Single',
    look: 'Go along each row and column. Find a missing number that has only one place to go.' },
  NAKED_SINGLE: { title: 'Only number that fits', name: 'a Naked Single',
    look: 'Find an empty square where only one number fits, because the other 8 are already in its row, column or box.' },
  NAKED_SINGLE_NOTES: { title: 'Only number left in the notes', name: 'a Naked Single',
    look: 'Find a square whose notes show only one number.' },
  HIDDEN_SINGLE_NOTES: { title: 'Only spot left in the notes', name: 'a Hidden Single',
    look: 'Find a number that shows up only once in the notes of a row, column or box.' },
  POINTING_PAIR: { title: 'Numbers lined up in a box', name: 'a Pointing Pair (or Triple)',
    look: 'Find a box where every place a number could go is in the same row or column.' },
  BOX_LINE_REDUCTION: { title: 'Numbers kept inside one box', name: 'Claiming, or a Box-Line Reduction',
    look: 'Find a row or column where every place a number could go is inside one box.' },
  NAKED_PAIR: { title: 'Two squares, two numbers', name: 'a Naked Pair',
    look: 'Find two squares in one row, column or box whose notes show the same two numbers and nothing else.' },
  HIDDEN_PAIR: { title: 'Two numbers, two squares', name: 'a Hidden Pair',
    look: 'Find two numbers that fit in only the same two squares of a row, column or box.' },
  NAKED_TRIPLE: { title: 'Three squares, three numbers', name: 'a Naked Triple',
    look: 'Find three squares in one row, column or box whose notes, taken together, show only three numbers.' },
  HIDDEN_TRIPLE: { title: 'Three numbers, three squares', name: 'a Hidden Triple',
    look: 'Find three numbers that fit in only the same three squares of a row, column or box.' },
  X_WING: { title: 'Numbers in a rectangle', name: 'an X-Wing',
    look: 'Find two rows, or two columns, where a number fits in exactly two places, and those places line up.' },
  Y_WING: { title: 'Three linked squares', name: 'a Y-Wing',
    look: 'Find three squares whose notes show two numbers each: a middle one, and two ends that each share one number with it and one with each other.' },
  SWORDFISH: { title: 'Numbers in three lines', name: 'a Swordfish',
    look: 'Find three rows, or three columns, where a number fits in only two or three places each, and those places line up.' },
  COLORING: { title: 'Either-or chain', name: 'Coloring, or a simple color chain',
    look: 'Find a number that fits in only two squares of several rows, columns or boxes. Follow those pairs from square to square.' },
  REVEAL_ANSWER: { title: 'Revealed answer' }
});

/**
 * R3: the solving order the Coach teaches, in the order findHint tries the
 * steps, so the Coach and the hints always agree.
 */
export const COACH_ROUTINE = Object.freeze([
  { heading: 'Look at the board', steps: ['FULL_HOUSE', 'CROSS_HATCHING_BOX', 'HIDDEN_SINGLE_LINE', 'NAKED_SINGLE'] },
  {
    heading: 'Use your notes',
    steps: ['NAKED_SINGLE_NOTES', 'HIDDEN_SINGLE_NOTES', 'NAKED_PAIR', 'POINTING_PAIR',
      'BOX_LINE_REDUCTION', 'HIDDEN_PAIR', 'NAKED_TRIPLE', 'HIDDEN_TRIPLE']
  },
  { heading: 'Expert patterns', steps: ['X_WING', 'Y_WING', 'SWORDFISH', 'COLORING'] }
]);
const COACH_STEPS = COACH_ROUTINE.flatMap((group) => group.steps);

/**
 * Where a hint sits in the Coach's order, or null when it isn't a solving step
 * (a mistake to fix, or a revealed answer), so the normal hint shows instead.
 */
export function getCoachStep(hint) {
  const at = COACH_STEPS.indexOf(hint.technique);
  if (at < 0) return null;
  const next = COACH_STEPS[at + 1];
  return {
    number: at + 1,
    total: COACH_STEPS.length,
    title: hint.title,
    look: hint.look,
    nextTitle: next ? TECHNIQUES[next].title : null
  };
}

// What a beginner needs to hear before any step that works from notes.
const NOTES_INTRO = 'This step uses notes: the small numbers that show what could still go in each empty square. Tap Auto Notes to fill them in. ';

export function getNextHumanHint(state) {
  const hint = findHint(state);
  if (!hint) return null;
  const info = TECHNIQUES[hint.technique];
  assertInvariant(info, 'Every hint technique needs a plain title in TECHNIQUES: ' + hint.technique);
  const tiers = { ...hint.tiers };
  let look = info.look;
  if (hint.requiresNotes && hint.technique !== 'NOTE_ERROR') {
    // Explain notes when the squares this hint is about have none yet.
    const noNotes = hint.targetCells.some((i) => state.pencilMarks[i].length === 0 &&
      state.givens[i] === 0 && state.userEntries[i] === 0);
    const intro = noNotes ? NOTES_INTRO : 'Use your notes. ';
    tiers.tier1 = intro + tiers.tier1;
    // With no notes yet, filling them in is the Coach's whole step.
    if (look) look = noNotes ? NOTES_INTRO.trim() : intro + look;
  }
  if (info.name) tiers.tier3 = tiers.tier3 + ' This is called ' + info.name + '.';
  return { ...hint, title: info.title, look, tiers };
}

function findHint(state) {
  const board = getEffectiveBoard(state);

  const errors = [];
  for (let i = 0; i < 81; i++) {
    if (state.userEntries[i] !== 0 && state.userEntries[i] !== state.solution[i]) {
      errors.push(i);
    }
  }
  if (errors.length > 0) {
    const firstErr = errors[0];
    const countText = errors.length === 1
      ? 'is 1 incorrect number'
      : 'are ' + errors.length + ' incorrect numbers';
    return createHintPayload({
      technique: 'ERROR_INTERCEPT',
      category: 'error',
      requiresNotes: false,
      targetDigit: state.userEntries[firstErr],
      targetUnit: { type: 'box', index: getBox(firstErr) },
      targetCells: errors,
      action: {
        type: 'CLEAR_ERROR',
        changes: errors.map((index) => ({ index, digit: 0 }))
      },
      tiers: {
        tier1: 'There ' + countText + ' on the board. Fix mistakes before continuing.',
        tier2: 'Look in box ' + (getBox(firstErr) + 1) + ', around row ' + (getRow(firstErr) + 1) + ', for a number that does not belong.',
        tier3: 'The ' + state.userEntries[firstErr] + ' in ' + formatCoord(firstErr) + ' does not belong there.',
        tier4Label: errors.length === 1 ? 'Clear Mistake' : 'Clear All Mistakes'
      }
    });
  }

  if (isBoardComplete(board)) return null;

  // Visual techniques (Full House, cross-hatching, singles) read only the digits on the board.
  let candidates = computeValidCandidates(board);

  // Note-based techniques read the same notes the player sees (R3).
  // Every deduction below is sound as long as each cell's notes still contain
  // its answer, so that is checked first.
  const working = getWorkingCandidates(state, board);
  const badNotes = [];
  for (let i = 0; i < 81; i++) {
    if (board[i] === 0 && !working[i].includes(state.solution[i])) badNotes.push(i);
  }
  if (badNotes.length > 0) {
    const first = badNotes[0];
    const digit = state.solution[first];
    return createHintPayload({
      technique: 'NOTE_ERROR',
      category: 'error',
      requiresNotes: true,
      targetDigit: digit,
      targetUnit: { type: 'box', index: getBox(first) },
      targetCells: badNotes,
      action: {
        type: 'RESTORE_NOTES',
        changes: badNotes.map((index) => ({ index, digit: state.solution[index] }))
      },
      tiers: {
        tier1: badNotes.length === 1
          ? 'The notes in one square leave out a number that square still needs.'
          : badNotes.length + ' squares have notes that leave out a number they still need.',
        tier2: 'Check the notes in box ' + (getBox(first) + 1) + ', around row ' + (getRow(first) + 1) + '.',
        tier3: 'The notes in ' + formatCoord(first) + ' leave out a number that can still go there.',
        tier4Label: badNotes.length === 1 ? 'Fix the Note' : 'Fix the Notes'
      }
    });
  }

  const verifyPlacement = (index, digit, technique) => {
    assertInvariant(
      state.solution[index] === digit,
      'Hint [' + technique + '] deduced ' + digit + ' at ' + formatCoord(index) + ', expected ' + state.solution[index]
    );
  };

  for (const [unitType, unitList] of [
    ['box', UNITS.boxes],
    ['row', UNITS.rows],
    ['col', UNITS.cols]
  ]) {
    for (let uIdx = 0; uIdx < 9; uIdx++) {
      const empty = unitList[uIdx].filter((i) => board[i] === 0);
      if (empty.length === 1) {
        const targetIdx = empty[0];
        const digit = candidates[targetIdx][0];
        verifyPlacement(targetIdx, digit, 'FULL_HOUSE');
        const unitName = unitType === 'box' ? 'Box' : unitType === 'row' ? 'Row' : 'Column';
        const unitLabel = unitName + ' ' + (uIdx + 1);
        return createHintPayload({
          technique: 'FULL_HOUSE',
          category: 'visual',
          requiresNotes: false,
          targetDigit: digit,
          targetUnit: { type: unitType, index: uIdx },
          targetCells: [targetIdx],
          action: { type: 'PLACE_DIGIT', changes: [{ index: targetIdx, digit }] },
          tiers: {
            tier1: 'Look for a row, column or box with only one empty square left.',
            tier2: 'Look at ' + unitLabel.toLowerCase() + ': 8 of its 9 squares are filled.',
            tier3: 'The last empty square in ' + unitLabel.toLowerCase() + ' is ' + formatCoord(targetIdx) + ', and the only number missing there is ' + digit + '.',
            tier4Label: 'Place ' + digit + ' in ' + formatCoord(targetIdx)
          }
        });
      }
    }
  }

  const digitCounts = DIGITS.map((d) => ({
    digit: d,
    count: board.filter((v) => v === d).length
  })).sort((a, b) => b.count - a.count);

  for (const { digit, count } of digitCounts) {
    if (count === 9) continue;
    for (let bIdx = 0; bIdx < 9; bIdx++) {
      const spots = UNITS.boxes[bIdx].filter((i) => board[i] === 0 && candidates[i].includes(digit));
      if (spots.length === 1) {
        const targetIdx = spots[0];
        verifyPlacement(targetIdx, digit, 'CROSS_HATCHING_BOX');
        const countDesc = count === 1 ? 'is 1 ' + digit : 'are ' + count + ' ' + digit + 's';
        return createHintPayload({
          technique: 'CROSS_HATCHING_BOX',
          category: 'visual',
          requiresNotes: false,
          targetDigit: digit,
          targetUnit: { type: 'box', index: bIdx },
          targetCells: [targetIdx],
          action: { type: 'PLACE_DIGIT', changes: [{ index: targetIdx, digit }] },
          tiers: {
            tier1: 'Find a box where a ' + digit + ' has only one place to go. There ' + countDesc + ' on the board already.',
            tier2: 'Look at box ' + (bIdx + 1) + '. Which of its empty squares share a row or column with a ' + digit + '?',
            tier3: 'Every other empty square in box ' + (bIdx + 1) + ' shares a row or column with a ' + digit + ', so the ' + digit + ' goes in ' + formatCoord(targetIdx) + '.',
            tier4Label: 'Place ' + digit + ' in ' + formatCoord(targetIdx)
          }
        });
      }
    }
  }
  for (const [unitType, unitList] of [
    ['row', UNITS.rows],
    ['col', UNITS.cols]
  ]) {
    for (let uIdx = 0; uIdx < 9; uIdx++) {
      for (const digit of DIGITS) {
        const spots = unitList[uIdx].filter((i) => board[i] === 0 && candidates[i].includes(digit));
        if (spots.length === 1) {
          const targetIdx = spots[0];
          verifyPlacement(targetIdx, digit, 'HIDDEN_SINGLE_LINE');
          const unitLabel = (unitType === 'row' ? 'Row ' : 'Column ') + (uIdx + 1);
          return createHintPayload({
            technique: 'HIDDEN_SINGLE_LINE',
            category: 'visual',
            requiresNotes: false,
            targetDigit: digit,
            targetUnit: { type: unitType, index: uIdx },
            targetCells: [targetIdx],
            action: { type: 'PLACE_DIGIT', changes: [{ index: targetIdx, digit }] },
            tiers: {
              tier1: 'Find a row or column where a ' + digit + ' has only one place to go.',
              tier2: 'Look at ' + unitLabel.toLowerCase() + '. Where can a ' + digit + ' go?',
              tier3: 'Every other empty square in ' + unitLabel.toLowerCase() + ' already has a ' + digit + ' in its row, column or box, so the ' + digit + ' goes in ' + formatCoord(targetIdx) + '.',
              tier4Label: 'Place ' + digit + ' in ' + formatCoord(targetIdx)
            }
          });
        }
      }
    }
  }

  for (let i = 0; i < 81; i++) {
    if (board[i] === 0 && candidates[i].length === 1) {
      const digit = candidates[i][0];
      verifyPlacement(i, digit, 'NAKED_SINGLE');
      return createHintPayload({
        technique: 'NAKED_SINGLE',
        category: 'visual',
        requiresNotes: false,
        targetDigit: digit,
        targetUnit: { type: 'box', index: getBox(i) },
        targetCells: [i],
        action: { type: 'PLACE_DIGIT', changes: [{ index: i, digit }] },
        tiers: {
          tier1: 'Find an empty square that can only be one number, because the other 8 numbers already appear in its row, column or box.',
          tier2: 'Look at the empty squares in box ' + (getBox(i) + 1) + ', around row ' + (getRow(i) + 1) + '.',
          tier3: 'Every number except ' + digit + ' already appears in the row, column or box of ' + formatCoord(i) + ', so it must be ' + digit + '.',
          tier4Label: 'Place ' + digit + ' in ' + formatCoord(i)
        }
      });
    }
  }

  // From here on, deductions use the player's notes.
  candidates = working;

  for (let i = 0; i < 81; i++) {
    if (board[i] === 0 && candidates[i].length === 1) {
      const digit = candidates[i][0];
      verifyPlacement(i, digit, 'NAKED_SINGLE_NOTES');
      return createHintPayload({
        technique: 'NAKED_SINGLE_NOTES',
        category: 'notes',
        requiresNotes: true,
        targetDigit: digit,
        targetUnit: { type: 'box', index: getBox(i) },
        targetCells: [i],
        action: { type: 'PLACE_DIGIT', changes: [{ index: i, digit }] },
        tiers: {
          tier1: 'Look for a square whose notes show only one number.',
          tier2: 'Check the notes in box ' + (getBox(i) + 1) + ', around row ' + (getRow(i) + 1) + '.',
          tier3: 'After the notes you have removed, ' + formatCoord(i) + ' can only be ' + digit + '.',
          tier4Label: 'Place ' + digit + ' in ' + formatCoord(i)
        }
      });
    }
  }

  for (const [unitType, unitList] of [
    ['box', UNITS.boxes],
    ['row', UNITS.rows],
    ['col', UNITS.cols]
  ]) {
    for (let uIdx = 0; uIdx < 9; uIdx++) {
      for (const digit of DIGITS) {
        const spots = unitList[uIdx].filter((i) => board[i] === 0 && candidates[i].includes(digit));
        if (spots.length === 1) {
          const targetIdx = spots[0];
          verifyPlacement(targetIdx, digit, 'HIDDEN_SINGLE_NOTES');
          const unitLabel = (unitType === 'box' ? 'Box ' : unitType === 'row' ? 'Row ' : 'Column ') + (uIdx + 1);
          return createHintPayload({
            technique: 'HIDDEN_SINGLE_NOTES',
            category: 'notes',
            requiresNotes: true,
            targetDigit: digit,
            targetUnit: { type: unitType, index: uIdx },
            targetCells: [targetIdx],
            action: { type: 'PLACE_DIGIT', changes: [{ index: targetIdx, digit }] },
            tiers: {
              tier1: 'Look in your notes for a ' + digit + ' that has only one place left in a row, column or box.',
              tier2: 'Look at the notes for ' + digit + ' in ' + unitLabel.toLowerCase() + '.',
              tier3: 'After the notes you have removed, ' + formatCoord(targetIdx) + ' is the only place left for ' + digit + ' in ' + unitLabel.toLowerCase() + '.',
              tier4Label: 'Place ' + digit + ' in ' + formatCoord(targetIdx)
            }
          });
        }
      }
    }
  }

  // Notes steps go easiest to find first (R3): a pair in one row, column or
  // box (two squares showing the same two numbers) before Pointing and
  // Claiming (one number across a box and a line), then hidden pairs, then X-Wing.
  // Naked Pairs
  for (const [unitType, unitList] of [
    ['box', UNITS.boxes],
    ['row', UNITS.rows],
    ['col', UNITS.cols]
  ]) {
    for (let uIdx = 0; uIdx < 9; uIdx++) {
      const unitCells = unitList[uIdx];
      const unitLabel = (unitType === 'box' ? 'Box ' : unitType === 'row' ? 'Row ' : 'Column ') + (uIdx + 1);
      const bivalueCells = unitCells.filter((i) => board[i] === 0 && candidates[i].length === 2);
      for (let a = 0; a < bivalueCells.length; a++) {
        for (let b = a + 1; b < bivalueCells.length; b++) {
          const c1 = bivalueCells[a];
          const c2 = bivalueCells[b];
          const pair = candidates[c1];
          if (pair[0] === candidates[c2][0] && pair[1] === candidates[c2][1]) {
            const changes = [];
            for (const other of unitCells) {
              if (other !== c1 && other !== c2 && board[other] === 0) {
                for (const d of pair) {
                  if (candidates[other].includes(d)) {
                    changes.push({ index: other, digit: d });
                  }
                }
              }
            }
            if (changes.length > 0) {
              const pairStr = pair[0] + ' and ' + pair[1];
              return createHintPayload({
                technique: 'NAKED_PAIR',
                category: 'subset',
                requiresNotes: true,
                targetDigit: pair[0],
                targetUnit: { type: unitType, index: uIdx },
                targetCells: [c1, c2, ...changes.map((ch) => ch.index)],
                action: { type: 'ELIMINATE_NOTES', changes },
                tiers: {
                  tier1: 'Find two squares in the same row, column or box whose notes show the same two numbers and nothing else.',
                  tier2: 'Look in ' + unitLabel.toLowerCase() + ' for two squares that can only be ' + pairStr + '.',
                  tier3: 'The squares at ' + formatCoord(c1) + ' and ' + formatCoord(c2) + ' must hold ' + pairStr + ' between them, so no other square in ' + unitLabel.toLowerCase() + ' can be ' + pairStr + '. Remove them from the other notes there.',
                  tier4Label: 'Remove ' + pairStr + ' from ' + unitLabel.toLowerCase()
                }
              });
            }
          }
        }
      }
    }
  }

  for (let bIdx = 0; bIdx < 9; bIdx++) {
    for (const digit of DIGITS) {
      const spots = UNITS.boxes[bIdx].filter((i) => board[i] === 0 && candidates[i].includes(digit));
      if (spots.length >= 2 && spots.length <= 3) {
        const rows = new Set(spots.map(getRow));
        const cols = new Set(spots.map(getCol));

        if (rows.size === 1) {
          const r = [...rows][0];
          const eliminations = UNITS.rows[r].filter(
            (i) => getBox(i) !== bIdx && board[i] === 0 && candidates[i].includes(digit)
          );
          if (eliminations.length > 0) {
            return createHintPayload({
              technique: 'POINTING_PAIR',
              category: 'subset',
              requiresNotes: true,
              targetDigit: digit,
              targetUnit: { type: 'box', index: bIdx },
              targetCells: [...spots, ...eliminations],
              action: {
                type: 'ELIMINATE_NOTES',
                changes: eliminations.map((index) => ({ index, digit }))
              },
              tiers: {
                tier1: 'Find a box where every place a ' + digit + ' could go is in the same row.',
                tier2: 'Look at box ' + (bIdx + 1) + ': every square that could hold a ' + digit + ' is in row ' + (r + 1) + '.',
                tier3: 'The ' + digit + ' for box ' + (bIdx + 1) + ' has to be somewhere in row ' + (r + 1) + ', so no other square in row ' + (r + 1) + ' can be ' + digit + '. Remove ' + digit + ' from the notes in the rest of row ' + (r + 1) + '.',
                tier4Label: 'Remove ' + digit + ' from row ' + (r + 1)
              }
            });
          }
        }

        if (cols.size === 1) {
          const c = [...cols][0];
          const eliminations = UNITS.cols[c].filter(
            (i) => getBox(i) !== bIdx && board[i] === 0 && candidates[i].includes(digit)
          );
          if (eliminations.length > 0) {
            return createHintPayload({
              technique: 'POINTING_PAIR',
              category: 'subset',
              requiresNotes: true,
              targetDigit: digit,
              targetUnit: { type: 'box', index: bIdx },
              targetCells: [...spots, ...eliminations],
              action: {
                type: 'ELIMINATE_NOTES',
                changes: eliminations.map((index) => ({ index, digit }))
              },
              tiers: {
                tier1: 'Find a box where every place a ' + digit + ' could go is in the same column.',
                tier2: 'Look at box ' + (bIdx + 1) + ': every square that could hold a ' + digit + ' is in column ' + (c + 1) + '.',
                tier3: 'The ' + digit + ' for box ' + (bIdx + 1) + ' has to be somewhere in column ' + (c + 1) + ', so no other square in column ' + (c + 1) + ' can be ' + digit + '. Remove ' + digit + ' from the notes in the rest of column ' + (c + 1) + '.',
                tier4Label: 'Remove ' + digit + ' from column ' + (c + 1)
              }
            });
          }
        }
      }
    }
  }

  // Step 6: Box-Line Reduction / Claiming (R3)
  for (const [unitType, unitList] of [
    ['row', UNITS.rows],
    ['col', UNITS.cols]
  ]) {
    for (let uIdx = 0; uIdx < 9; uIdx++) {
      for (const digit of DIGITS) {
        const spots = unitList[uIdx].filter((i) => board[i] === 0 && candidates[i].includes(digit));
        if (spots.length >= 2 && spots.length <= 3) {
          const boxes = new Set(spots.map(getBox));
          if (boxes.size === 1) {
            const bIdx = [...boxes][0];
            const eliminations = UNITS.boxes[bIdx].filter(
              (i) => !spots.includes(i) && board[i] === 0 && candidates[i].includes(digit)
            );
            if (eliminations.length > 0) {
              const lineLabel = (unitType === 'row' ? 'Row ' : 'Column ') + (uIdx + 1);
              return createHintPayload({
                technique: 'BOX_LINE_REDUCTION',
                category: 'subset',
                requiresNotes: true,
                targetDigit: digit,
                targetUnit: { type: 'box', index: bIdx },
                targetCells: [...spots, ...eliminations],
                action: {
                  type: 'ELIMINATE_NOTES',
                  changes: eliminations.map((index) => ({ index, digit }))
                },
                tiers: {
                  tier1: 'Find a row or column where every place a ' + digit + ' could go is inside one box.',
                  tier2: 'In ' + lineLabel.toLowerCase() + ', a ' + digit + ' can only go inside box ' + (bIdx + 1) + '.',
                  tier3: 'The ' + digit + ' for ' + lineLabel.toLowerCase() + ' has to be inside box ' + (bIdx + 1) + ', so no other square in box ' + (bIdx + 1) + ' can be ' + digit + '. Remove ' + digit + ' from the notes in the rest of box ' + (bIdx + 1) + '.',
                  tier4Label: 'Remove ' + digit + ' from box ' + (bIdx + 1)
                }
              });
            }
          }
        }
      }
    }
  }

  // Hidden Pairs: two numbers that fit only the same two squares (R3)
  for (const [unitType, unitList] of [
    ['box', UNITS.boxes],
    ['row', UNITS.rows],
    ['col', UNITS.cols]
  ]) {
    for (let uIdx = 0; uIdx < 9; uIdx++) {
      const unitCells = unitList[uIdx];
      const unitLabel = (unitType === 'box' ? 'Box ' : unitType === 'row' ? 'Row ' : 'Column ') + (uIdx + 1);

      // Hidden Pairs
      const digitPositions = {};
      for (const d of DIGITS) {
        const pos = unitCells.filter((i) => board[i] === 0 && candidates[i].includes(d));
        if (pos.length === 2) digitPositions[d] = pos;
      }
      const twoSpotDigits = Object.keys(digitPositions).map(Number);
      for (let a = 0; a < twoSpotDigits.length; a++) {
        for (let b = a + 1; b < twoSpotDigits.length; b++) {
          const d1 = twoSpotDigits[a];
          const d2 = twoSpotDigits[b];
          const p1 = digitPositions[d1];
          const p2 = digitPositions[d2];
          if (p1[0] === p2[0] && p1[1] === p2[1]) {
            const changes = [];
            for (const cellIdx of p1) {
              for (const extra of candidates[cellIdx]) {
                if (extra !== d1 && extra !== d2) {
                  changes.push({ index: cellIdx, digit: extra });
                }
              }
            }
            if (changes.length > 0) {
              const pairStr = d1 + ' and ' + d2;
              return createHintPayload({
                technique: 'HIDDEN_PAIR',
                category: 'subset',
                requiresNotes: true,
                targetDigit: d1,
                targetUnit: { type: unitType, index: uIdx },
                targetCells: [...p1],
                action: { type: 'ELIMINATE_NOTES', changes },
                tiers: {
                  tier1: 'Find two numbers that fit in only the same two squares of a row, column or box.',
                  tier2: 'Look at where ' + d1 + ' and ' + d2 + ' can go in ' + unitLabel.toLowerCase() + '.',
                  tier3: 'In ' + unitLabel.toLowerCase() + ', ' + pairStr + ' only fit at ' + formatCoord(p1[0]) + ' and ' + formatCoord(p1[1]) + ', so those two squares must be ' + pairStr + '. Remove every other number from their notes.',
                  tier4Label: 'Keep only ' + pairStr + ' in those two squares'
                }
              });
            }
          }
        }
      }
    }
  }

  // Triples (R3): the same ideas as pairs, with three squares and three numbers.
  // They come after hidden pairs and before X-Wing, easiest to find first.
  const listAnd = (items) => items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  const listOr = (items) => items.slice(0, -1).join(', ') + ' or ' + items[items.length - 1];
  // Squares already contain commas (row 4, column 5), so a list of them uses semicolons.
  const listSquares = (cells) => cells.slice(0, -1).map(formatCoord).join('; ') + '; and ' + formatCoord(cells[cells.length - 1]);
  const threes = (items) => {
    const out = [];
    for (let a = 0; a < items.length; a++)
      for (let b = a + 1; b < items.length; b++)
        for (let c = b + 1; c < items.length; c++) out.push([items[a], items[b], items[c]]);
    return out;
  };
  const tripleUnits = [['box', UNITS.boxes], ['row', UNITS.rows], ['col', UNITS.cols]];

  // Naked Triples: three squares whose notes together hold only three numbers.
  for (const [unitType, unitList] of tripleUnits) {
    for (let uIdx = 0; uIdx < 9; uIdx++) {
      const unitCells = unitList[uIdx];
      const unitLabel = (unitType === 'box' ? 'box ' : unitType === 'row' ? 'row ' : 'column ') + (uIdx + 1);
      const small = unitCells.filter((i) => board[i] === 0 && candidates[i].length >= 2 && candidates[i].length <= 3);
      for (const trio of threes(small)) {
        const digits = [...new Set(trio.flatMap((i) => candidates[i]))].sort((x, y) => x - y);
        if (digits.length !== 3) continue;
        const changes = [];
        for (const other of unitCells) {
          if (trio.includes(other) || board[other] !== 0) continue;
          for (const d of digits) if (candidates[other].includes(d)) changes.push({ index: other, digit: d });
        }
        if (changes.length === 0) continue;
        return createHintPayload({
          technique: 'NAKED_TRIPLE',
          category: 'subset',
          requiresNotes: true,
          targetDigit: digits[0],
          targetUnit: { type: unitType, index: uIdx },
          targetCells: [...trio, ...changes.map((ch) => ch.index)],
          action: { type: 'ELIMINATE_NOTES', changes },
          tiers: {
            tier1: 'Find three squares in the same row, column or box whose notes, taken together, show only the same three numbers.',
            tier2: 'Look in ' + unitLabel + ' for three squares that can only be ' + listAnd(digits) + '.',
            tier3: 'The squares at ' + listSquares(trio) + ' must hold ' + listAnd(digits) + ' between them. So no other square in ' + unitLabel + ' can be ' + listOr(digits) + '. Remove them from the other notes there.',
            tier4Label: 'Remove ' + listAnd(digits) + ' from ' + unitLabel
          }
        });
      }
    }
  }

  // Hidden Triples: three numbers that fit only the same three squares.
  for (const [unitType, unitList] of tripleUnits) {
    for (let uIdx = 0; uIdx < 9; uIdx++) {
      const unitCells = unitList[uIdx];
      const unitLabel = (unitType === 'box' ? 'box ' : unitType === 'row' ? 'row ' : 'column ') + (uIdx + 1);
      const spots = {};
      for (const d of DIGITS) {
        if (unitCells.some((i) => board[i] === d)) continue;
        const pos = unitCells.filter((i) => board[i] === 0 && candidates[i].includes(d));
        if (pos.length >= 2 && pos.length <= 3) spots[d] = pos;
      }
      for (const digits of threes(Object.keys(spots).map(Number))) {
        const cells = [...new Set(digits.flatMap((d) => spots[d]))].sort((x, y) => x - y);
        if (cells.length !== 3) continue;
        const changes = [];
        for (const i of cells) for (const extra of candidates[i]) if (!digits.includes(extra)) changes.push({ index: i, digit: extra });
        if (changes.length === 0) continue;
        return createHintPayload({
          technique: 'HIDDEN_TRIPLE',
          category: 'subset',
          requiresNotes: true,
          targetDigit: digits[0],
          targetUnit: { type: unitType, index: uIdx },
          targetCells: cells,
          action: { type: 'ELIMINATE_NOTES', changes },
          tiers: {
            tier1: 'Find three numbers that fit in only the same three squares of a row, column or box.',
            tier2: 'Look at where ' + listAnd(digits) + ' can go in ' + unitLabel + '.',
            tier3: 'In ' + unitLabel + ', ' + listAnd(digits) + ' only fit at ' + listSquares(cells) + '. So those three squares must be ' + listAnd(digits) + '. Remove every other number from their notes.',
            tier4Label: 'Keep only ' + listAnd(digits) + ' in those three squares'
          }
        });
      }
    }
  }

  // Step 8: X-Wing Pattern (R3), in both directions: a digit confined to the
  // same two columns in two rows, or to the same two rows in two columns.
  // Every step must work the same way whichever way the board is turned.
  const orientations = [
    { base: 'row', Base: 'Row', Cross: 'Column', lines: UNITS.rows, cross: UNITS.cols, lineOf: getRow, crossOf: getCol },
    { base: 'col', Base: 'Column', Cross: 'Row', lines: UNITS.cols, cross: UNITS.rows, lineOf: getCol, crossOf: getRow }
  ];
  for (const o of orientations) {
    for (const digit of DIGITS) {
      const pairs = [];
      for (let l = 0; l < 9; l++) {
        const at = o.lines[l].filter((i) => board[i] === 0 && candidates[i].includes(digit)).map(o.crossOf);
        if (at.length === 2) pairs.push({ l, at });
      }
      for (let a = 0; a < pairs.length; a++) {
        for (let b = a + 1; b < pairs.length; b++) {
          if (pairs[a].at[0] !== pairs[b].at[0] || pairs[a].at[1] !== pairs[b].at[1]) continue;
          const [x1, x2] = pairs[a].at;
          const l1 = pairs[a].l;
          const l2 = pairs[b].l;
          const changes = [];
          for (const x of [x1, x2]) {
            for (const idx of o.cross[x]) {
              const line = o.lineOf(idx);
              if (line !== l1 && line !== l2 && board[idx] === 0 && candidates[idx].includes(digit)) {
                changes.push({ index: idx, digit });
              }
            }
          }
          if (changes.length === 0) continue;
          const corners = [l1, l2].flatMap((l) => o.lines[l].filter((i) => [x1, x2].includes(o.crossOf(i))));
          return createHintPayload({
            technique: 'X_WING',
            category: 'advanced',
            requiresNotes: true,
            targetDigit: digit,
            targetUnit: { type: o.base, index: l1 },
            targetCells: [...corners, ...changes.map((ch) => ch.index)],
            action: { type: 'ELIMINATE_NOTES', changes },
            tiers: {
              tier1: 'Find two rows, or two columns, where a ' + digit + ' fits in exactly two places, and those places line up.',
              tier2: 'Compare where a ' + digit + ' can go in ' + o.Base.toLowerCase() + ' ' + (l1 + 1) + ' and ' + o.Base.toLowerCase() + ' ' + (l2 + 1) + '.',
              tier3: 'In ' + o.Base.toLowerCase() + 's ' + (l1 + 1) + ' and ' + (l2 + 1) + ', the ' + digit + 's must sit in ' + o.Cross.toLowerCase() + 's ' + (x1 + 1) + ' and ' + (x2 + 1) + ', one in each. So no other square in those ' + o.Cross.toLowerCase() + 's can be ' + digit + '. Remove ' + digit + ' from the rest of them.',
              tier4Label: 'Remove ' + digit + ' from ' + o.Cross.toLowerCase() + 's ' + (x1 + 1) + ' and ' + (x2 + 1)
            }
          });
        }
      }
    }
  }

  // Y-Wing (R3): a middle square whose notes are X and Y, and two end squares
  // it shares a row, column or box with, whose notes are X and Z, and Y and Z.
  // Whichever the middle square is, one end is Z, so any square that shares a
  // row, column or box with both ends can't be Z. Easier to find than Swordfish.
  {
    const sees = (a, b) => a !== b && (getRow(a) === getRow(b) || getCol(a) === getCol(b) || getBox(a) === getBox(b));
    const twos = [];
    for (let i = 0; i < 81; i++) if (board[i] === 0 && candidates[i].length === 2) twos.push(i);
    for (const mid of twos) {
      const [x, y] = candidates[mid];
      const ends = twos.filter((i) => sees(mid, i));
      for (const a of ends) {
        if (!candidates[a].includes(x) || candidates[a].includes(y)) continue;
        const z = candidates[a].find((d) => d !== x);
        for (const b of ends) {
          if (b === a || !candidates[b].includes(y) || !candidates[b].includes(z)) continue;
          const changes = [];
          for (let i = 0; i < 81; i++) {
            if (i !== mid && i !== a && i !== b && board[i] === 0 && candidates[i].includes(z) && sees(i, a) && sees(i, b)) {
              changes.push({ index: i, digit: z });
            }
          }
          if (changes.length === 0) continue;
          return createHintPayload({
            technique: 'Y_WING',
            category: 'advanced',
            requiresNotes: true,
            targetDigit: z,
            targetUnit: { type: 'box', index: getBox(mid) },
            targetCells: [mid, a, b, ...changes.map((ch) => ch.index)],
            action: { type: 'ELIMINATE_NOTES', changes },
            tiers: {
              tier1: 'Look for three squares whose notes show two numbers each: a middle one, and two ends that each share one number with it and one number with each other.',
              tier2: 'Look at the square at ' + formatCoord(mid) + ' and the two-number squares it shares a row, column or box with.',
              tier3: 'The square at ' + formatCoord(mid) + ' is either ' + x + ' or ' + y + '. If it is ' + x + ', the square at ' + formatCoord(a) + ' must be ' + z + '. If it is ' + y + ', the square at ' + formatCoord(b) + ' must be ' + z + '. Either way, one of those two squares is ' + z + '. So no square that shares a row, column or box with both of them can be ' + z + '. Remove ' + z + ' from ' + (changes.length === 1 ? 'that square' : 'those squares') + '.',
              tier4Label: 'Remove ' + z + ' from ' + (changes.length === 1 ? 'that square' : changes.length + ' squares')
            }
          });
        }
      }
    }
  }

  // Swordfish (R3): the X-Wing idea across three lines. In three rows (or
  // columns), a digit fits only within the same three columns (or rows), so
  // those three lines take that digit's three places there.
  for (const o of orientations) {
    for (const digit of DIGITS) {
      const lines = [];
      for (let l = 0; l < 9; l++) {
        const at = o.lines[l].filter((i) => board[i] === 0 && candidates[i].includes(digit)).map(o.crossOf);
        if (at.length >= 2 && at.length <= 3) lines.push({ l, at });
      }
      for (let a = 0; a < lines.length; a++) {
        for (let b = a + 1; b < lines.length; b++) {
          for (let c = b + 1; c < lines.length; c++) {
            const trio = [lines[a], lines[b], lines[c]];
            const xs = [...new Set(trio.flatMap((t) => t.at))].sort((x, y) => x - y);
            if (xs.length !== 3) continue;
            const ls = trio.map((t) => t.l);
            const changes = [];
            for (const x of xs) {
              for (const idx of o.cross[x]) {
                if (!ls.includes(o.lineOf(idx)) && board[idx] === 0 && candidates[idx].includes(digit)) {
                  changes.push({ index: idx, digit });
                }
              }
            }
            if (changes.length === 0) continue;
            const spots = ls.flatMap((l) => o.lines[l].filter((i) => xs.includes(o.crossOf(i)) && board[i] === 0 && candidates[i].includes(digit)));
            const base = o.Base.toLowerCase();
            const cross = o.Cross.toLowerCase();
            const nums = (list) => list[0] + 1 + ', ' + (list[1] + 1) + ' and ' + (list[2] + 1);
            return createHintPayload({
              technique: 'SWORDFISH',
              category: 'advanced',
              requiresNotes: true,
              targetDigit: digit,
              targetUnit: { type: o.base, index: ls[0] },
              targetCells: [...spots, ...changes.map((ch) => ch.index)],
              action: { type: 'ELIMINATE_NOTES', changes },
              tiers: {
                tier1: 'Find three rows, or three columns, where a ' + digit + ' fits in only two or three places each, and all those places share the same three columns, or rows.',
                tier2: 'Compare where a ' + digit + ' can go in ' + base + 's ' + nums(ls) + '.',
                tier3: 'In ' + base + 's ' + nums(ls) + ', every place a ' + digit + ' can go is in ' + cross + 's ' + nums(xs) + '. Those three ' + base + 's need three ' + digit + 's, one in each of those ' + cross + 's. So no other square in those ' + cross + 's can be ' + digit + '. Remove ' + digit + ' from the rest of them.',
                tier4Label: 'Remove ' + digit + ' from ' + cross + 's ' + nums(xs)
              }
            });
          }
        }
      }
    }
  }

  // Coloring (R3): follow one number's either-or links. Where a number fits in
  // exactly two squares of a row, column or box, one of them is that number and
  // the other is not. Chained together, the squares take turns. A square that
  // sees both turns can't be the number; two squares on the same turn that see
  // each other mean that whole turn can't be the number.
  {
    const sees = (a, b) => a !== b && (getRow(a) === getRow(b) || getCol(a) === getCol(b) || getBox(a) === getBox(b));
    const allUnits = [...UNITS.rows, ...UNITS.cols, ...UNITS.boxes];
    for (const digit of DIGITS) {
      const has = (i) => board[i] === 0 && candidates[i].includes(digit);
      const links = new Map();
      for (const unit of allUnits) {
        const at = unit.filter(has);
        if (at.length !== 2) continue;
        for (const [p, q] of [[at[0], at[1]], [at[1], at[0]]]) {
          if (!links.has(p)) links.set(p, new Set());
          links.get(p).add(q);
        }
      }
      const turn = new Map();
      for (const start of [...links.keys()].sort((x, y) => x - y)) {
        if (turn.has(start)) continue;
        const chain = [start];
        turn.set(start, 0);
        for (let k = 0; k < chain.length; k++) {
          for (const next of links.get(chain[k])) {
            if (!turn.has(next)) { turn.set(next, 1 - turn.get(chain[k])); chain.push(next); }
          }
        }
        if (chain.length < 3) continue;
        const intro = 'Along that chain of pairs, the squares take turns: one is ' + digit + ', the next is not.';
        // A square outside the chain that sees one square of each turn.
        for (let i = 0; i < 81; i++) {
          if (!has(i) || turn.has(i) && chain.includes(i)) continue;
          const a = chain.find((c) => turn.get(c) === 0 && sees(i, c));
          const b = chain.find((c) => turn.get(c) === 1 && sees(i, c));
          if (a === undefined || b === undefined) continue;
          return createHintPayload({
            technique: 'COLORING',
            category: 'advanced',
            requiresNotes: true,
            targetDigit: digit,
            targetUnit: { type: 'box', index: getBox(start) },
            targetCells: [a, b, i],
            action: { type: 'ELIMINATE_NOTES', changes: [{ index: i, digit }] },
            tiers: {
              tier1: 'Find a number that fits in only two squares of several rows, columns or boxes. Follow those pairs: in each, one square is that number and the other is not.',
              tier2: 'Follow the pairs of ' + digit + 's that link to the square at ' + formatCoord(start) + '.',
              tier3: intro + ' The squares at ' + formatCoord(a) + ' and ' + formatCoord(b) + ' take opposite turns, so one of them is ' + digit + '. The square at ' + formatCoord(i) + ' shares a row, column or box with both, so it can\'t be ' + digit + '. Remove ' + digit + ' from it.',
              tier4Label: 'Remove ' + digit + ' from that square'
            }
          });
        }
        // Two squares on the same turn that see each other: that turn is wrong.
        for (const a of chain) {
          const b = chain.find((c) => c !== a && turn.get(c) === turn.get(a) && sees(a, c));
          if (b === undefined) continue;
          const wrong = chain.filter((c) => turn.get(c) === turn.get(a));
          return createHintPayload({
            technique: 'COLORING',
            category: 'advanced',
            requiresNotes: true,
            targetDigit: digit,
            targetUnit: { type: 'box', index: getBox(start) },
            targetCells: wrong,
            action: { type: 'ELIMINATE_NOTES', changes: wrong.map((index) => ({ index, digit })) },
            tiers: {
              tier1: 'Find a number that fits in only two squares of several rows, columns or boxes. Follow those pairs: in each, one square is that number and the other is not.',
              tier2: 'Follow the pairs of ' + digit + 's that link to the square at ' + formatCoord(start) + '.',
              tier3: intro + ' The squares at ' + formatCoord(a) + ' and ' + formatCoord(b) + ' take the same turn but share a row, column or box, so they can\'t both be ' + digit + '. So no square on that turn is ' + digit + '. Remove ' + digit + ' from ' + (wrong.length === 1 ? 'it' : 'those ' + wrong.length + ' squares') + '.',
              tier4Label: 'Remove ' + digit + ' from ' + (wrong.length === 1 ? 'that square' : wrong.length + ' squares')
            }
          });
        }
      }
    }
  }

  const nextEmpty = board.findIndex((v) => v === 0);
  const digit = state.solution[nextEmpty];
  verifyPlacement(nextEmpty, digit, 'REVEAL_ANSWER');
  return createHintPayload({
    technique: 'REVEAL_ANSWER',
    category: 'advanced',
    requiresNotes: false,
    targetDigit: digit,
    targetUnit: { type: 'box', index: getBox(nextEmpty) },
    targetCells: [nextEmpty],
    action: { type: 'PLACE_DIGIT', changes: [{ index: nextEmpty, digit }] },
    tiers: {
      tier1: 'None of the steps these hints know will work here.',
      tier2: 'The next step shows one answer in box ' + (getBox(nextEmpty) + 1) + '.',
      tier3: 'This answer comes from the solution, not from a step you could see: ' + formatCoord(nextEmpty) + ' is ' + digit + '.',
      tier4Label: 'Place ' + digit + ' in ' + formatCoord(nextEmpty)
    }
  });
}
