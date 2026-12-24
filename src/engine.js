// src/engine.js
import { DIGITS, assertInvariant, createHintPayload } from './schemas.js';
import { EXPERT_BANK } from './expert-bank.js';

export const getRow = (index) => Math.floor(index / 9);
export const getCol = (index) => index % 9;
export const getBox = (index) => Math.floor(getRow(index) / 3) * 3 + Math.floor(getCol(index) / 3);
export const formatCoord = (index) => 'R' + (getRow(index) + 1) + 'C' + (getCol(index) + 1);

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
  X_WING: 4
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

export function getNextHumanHint(state) {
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
        tier2: 'Check Box ' + (getBox(firstErr) + 1) + ' (Row ' + (getRow(firstErr) + 1) + ') for an entry that conflicts with the puzzle solution.',
        tier3: 'The digit ' + state.userEntries[firstErr] + ' in ' + formatCoord(firstErr) + ' does not belong there.',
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
          ? 'One of your notes removes a number that cell still needs.'
          : badNotes.length + ' cells have notes that remove a number they still need.',
        tier2: 'Check the notes in Box ' + (getBox(first) + 1) + ' (Row ' + (getRow(first) + 1) + ').',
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
            tier1: 'Look for a ' + unitType + ' that is missing only a single digit (Full House).',
            tier2: 'Focus on ' + unitLabel + ' - it has 8 of its 9 cells already filled.',
            tier3: formatCoord(targetIdx) + ' is the only remaining empty cell in ' + unitLabel + ', so it must be ' + digit + '.',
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
            tier1: 'Use cross-hatching to place a ' + digit + '. There ' + countDesc + ' already on the board.',
            tier2: 'Scan Box ' + (bIdx + 1) + ' to see where the digit ' + digit + ' can fit.',
            tier3: 'Intersecting rows and columns block every other empty cell in Box ' + (bIdx + 1) + ', leaving only ' + formatCoord(targetIdx) + ' for ' + digit + '.',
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
              tier1: 'Scan along rows and columns for a Hidden Single ' + digit + '.',
              tier2: 'Look closely at ' + unitLabel + ' - where can the digit ' + digit + ' go?',
              tier3: 'All other open cells in ' + unitLabel + ' already see a ' + digit + ' in their column, row, or box, forcing ' + digit + ' into ' + formatCoord(targetIdx) + '.',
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
          tier1: 'Look for a Naked Single - an empty cell where 8 different digits are already visible in its row, column, and box.',
          tier2: 'Examine the empty cells inside Box ' + (getBox(i) + 1) + ' (along Row ' + (getRow(i) + 1) + ').',
          tier3: 'Every digit except ' + digit + ' already appears in ' + formatCoord(i) + ' row, column, or box, leaving ' + digit + ' as the sole candidate.',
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
          tier1: 'Look at your notes for a cell with only one number left.',
          tier2: 'Check the notes in Box ' + (getBox(i) + 1) + ' (Row ' + (getRow(i) + 1) + ').',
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
              tier1: 'Look at your notes for a ' + digit + ' that has only one place left in a box, row, or column.',
              tier2: 'Look at the notes for ' + digit + ' in ' + unitLabel + '.',
              tier3: 'After the notes you have removed, ' + formatCoord(targetIdx) + ' is the only place left for ' + digit + ' in ' + unitLabel + '.',
              tier4Label: 'Place ' + digit + ' in ' + formatCoord(targetIdx)
            }
          });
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
                tier1: 'Simple scanning has stalled. Look for a Pointing Pair or Triple of ' + digit + 's confined to a single line inside a box.',
                tier2: 'Check where ' + digit + ' can go inside Box ' + (bIdx + 1) + ' - all possibilities align on Row ' + (r + 1) + '.',
                tier3: 'Because ' + digit + ' in Box ' + (bIdx + 1) + ' must lie on Row ' + (r + 1) + ', you can eliminate ' + digit + ' as a candidate from all other cells in Row ' + (r + 1) + '.',
                tier4Label: 'Remove candidate ' + digit + ' from Row ' + (r + 1)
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
                tier1: 'Simple scanning has stalled. Look for a Pointing Pair or Triple of ' + digit + 's aligned vertically inside a box.',
                tier2: 'Check where ' + digit + ' can go inside Box ' + (bIdx + 1) + ' - all possibilities align on Column ' + (c + 1) + '.',
                tier3: 'Because ' + digit + ' in Box ' + (bIdx + 1) + ' must lie in Column ' + (c + 1) + ', eliminate ' + digit + ' from all other cells in Column ' + (c + 1) + '.',
                tier4Label: 'Remove candidate ' + digit + ' from Column ' + (c + 1)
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
                  tier1: 'Look for a Box-Line Reduction where all candidates for ' + digit + ' in a line fall inside one box.',
                  tier2: 'In ' + lineLabel + ', the digit ' + digit + ' can only go inside Box ' + (bIdx + 1) + '.',
                  tier3: 'Because ' + lineLabel + ' needs a ' + digit + ' inside Box ' + (bIdx + 1) + ', remove ' + digit + ' from all other cells in Box ' + (bIdx + 1) + '.',
                  tier4Label: 'Remove candidate ' + digit + ' from Box ' + (bIdx + 1)
                }
              });
            }
          }
        }
      }
    }
  }

  // Step 7: Naked Pairs & Hidden Pairs (R3)
  for (const [unitType, unitList] of [
    ['box', UNITS.boxes],
    ['row', UNITS.rows],
    ['col', UNITS.cols]
  ]) {
    for (let uIdx = 0; uIdx < 9; uIdx++) {
      const unitCells = unitList[uIdx];
      const unitLabel = (unitType === 'box' ? 'Box ' : unitType === 'row' ? 'Row ' : 'Column ') + (uIdx + 1);

      // Naked Pairs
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
              const pairStr = '{' + pair[0] + ', ' + pair[1] + '}';
              return createHintPayload({
                technique: 'NAKED_PAIR',
                category: 'subset',
                requiresNotes: true,
                targetDigit: pair[0],
                targetUnit: { type: unitType, index: uIdx },
                targetCells: [c1, c2, ...changes.map((ch) => ch.index)],
                action: { type: 'ELIMINATE_NOTES', changes },
                tiers: {
                  tier1: 'Fill in notes and scan for a Naked Pair - two cells sharing the exact same two candidates.',
                  tier2: 'Look inside ' + unitLabel + ' for two cells restricted to ' + pairStr + '.',
                  tier3: formatCoord(c1) + ' and ' + formatCoord(c2) + ' form a Naked Pair ' + pairStr + ' in ' + unitLabel + ', eliminating those digits from other cells in ' + unitLabel + '.',
                  tier4Label: 'Eliminate ' + pairStr + ' from peers in ' + unitLabel
                }
              });
            }
          }
        }
      }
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
              const pairStr = '{' + d1 + ', ' + d2 + '}';
              return createHintPayload({
                technique: 'HIDDEN_PAIR',
                category: 'subset',
                requiresNotes: true,
                targetDigit: d1,
                targetUnit: { type: unitType, index: uIdx },
                targetCells: [...p1],
                action: { type: 'ELIMINATE_NOTES', changes },
                tiers: {
                  tier1: 'Look for a Hidden Pair - two digits that can only appear in the same two cells of a unit.',
                  tier2: 'Examine ' + unitLabel + ' to see where ' + d1 + ' and ' + d2 + ' can fit.',
                  tier3: 'In ' + unitLabel + ', ' + pairStr + ' only appear in ' + formatCoord(p1[0]) + ' and ' + formatCoord(p1[1]) + ', stripping all other candidates from those two cells.',
                  tier4Label: 'Lock ' + pairStr + ' in ' + formatCoord(p1[0]) + ' & ' + formatCoord(p1[1])
                }
              });
            }
          }
        }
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
              tier1: 'Look for an X-Wing pattern on the digit ' + digit + ' across two parallel rows or columns.',
              tier2: 'Compare the candidate positions for ' + digit + ' in ' + o.Base + ' ' + (l1 + 1) + ' and ' + o.Base + ' ' + (l2 + 1) + '.',
              tier3: 'Digit ' + digit + ' forms an X-Wing in ' + o.Base + 's ' + (l1 + 1) + ' & ' + (l2 + 1) + ' on ' + o.Cross + 's ' + (x1 + 1) + ' & ' + (x2 + 1) + ', eliminating ' + digit + ' from the rest of those ' + o.Cross.toLowerCase() + 's.',
              tier4Label: 'Eliminate ' + digit + ' along ' + o.Cross + 's ' + (x1 + 1) + ' & ' + (x2 + 1)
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
      tier1: 'None of the solving steps this hint system knows applies here.',
      tier2: 'The next hint reveals one answer in Box ' + (getBox(nextEmpty) + 1) + '.',
      tier3: 'This is the answer from the solution, not a step you could see: ' + formatCoord(nextEmpty) + ' is ' + digit + '.',
      tier4Label: 'Place ' + digit + ' in ' + formatCoord(nextEmpty)
    }
  });
}
