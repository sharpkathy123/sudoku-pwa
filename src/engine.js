// src/engine.js
import { DIGITS, assertInvariant, createHintPayload } from './schemas.js';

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

export function generatePuzzle(difficulty = 'medium') {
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
    if (count !== 1) {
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

  const candidates = computeValidCandidates(board);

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

  const nextEmpty = board.findIndex((v) => v === 0);
  const digit = state.solution[nextEmpty];
  verifyPlacement(nextEmpty, digit, 'ADVANCED_DEDUCTION');
  return createHintPayload({
    technique: 'ADVANCED_DEDUCTION',
    category: 'advanced',
    requiresNotes: true,
    targetDigit: digit,
    targetUnit: { type: 'box', index: getBox(nextEmpty) },
    targetCells: [nextEmpty],
    action: { type: 'PLACE_DIGIT', changes: [{ index: nextEmpty, digit }] },
    tiers: {
      tier1: 'All basic and intermediate patterns are exhausted. Fill in pencil marks to look for advanced chains or wings.',
      tier2: 'Focus your candidate elimination around Box ' + (getBox(nextEmpty) + 1) + ' and Row ' + (getRow(nextEmpty) + 1) + '.',
      tier3: 'Through candidate chaining across intersecting units, ' + formatCoord(nextEmpty) + ' resolves to ' + digit + '.',
      tier4Label: 'Place ' + digit + ' in ' + formatCoord(nextEmpty)
    }
  });
}
