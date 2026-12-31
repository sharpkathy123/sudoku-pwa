// src/state.js
import { SCHEMA_VERSION, DIGITS, assertInvariant } from './schemas.js';
import {
  getPeers,
  getRow,
  getCol,
  getBox,
  getEffectiveBoard,
  computeValidCandidates,
  isBoardComplete
} from './engine.js';

function cloneState(state) {
  return {
    ...state,
    givens: [...state.givens],
    userEntries: [...state.userEntries],
    pencilMarks: state.pencilMarks.map((marks) => [...marks]),
    history: state.history.slice(0, state.historyIndex + 1)
  };
}

export function applyMove(state, action, now = Date.now()) {
  if (state.status === 'won' || state.status === 'failed') return state;

  const next = cloneState(state);
  const diff = [];

  const recordCellChange = (index, newValue, newNotes) => {
    if (next.givens[index] !== 0) return;
    const prevValue = next.userEntries[index];
    const prevNotes = [...next.pencilMarks[index]];
    const sortedNotes = [...new Set(newNotes)]
      .filter((d) => DIGITS.includes(d))
      .sort((a, b) => a - b);

    if (prevValue === newValue && JSON.stringify(prevNotes) === JSON.stringify(sortedNotes)) {
      return;
    }

    diff.push({
      index,
      prevValue,
      nextValue: newValue,
      prevNotes,
      nextNotes: sortedNotes
    });

    next.userEntries[index] = newValue;
    next.pencilMarks[index] = sortedNotes;
  };

  if (action.type === 'SET_DIGIT') {
    const { index, digit } = action;
    if (next.givens[index] !== 0) return state;
    // R2: a correct number stays; it can be erased, but not replaced by a wrong one.
    if (next.userEntries[index] === next.solution[index] && digit !== next.solution[index]) return state;

    recordCellChange(index, digit, []);

    if (digit !== 0) {
      for (const peer of getPeers(index)) {
        if (next.pencilMarks[peer].includes(digit)) {
          recordCellChange(
            peer,
            next.userEntries[peer],
            next.pencilMarks[peer].filter((d) => d !== digit)
          );
        }
      }

      if (next.validationMode === 'strict' && next.solution[index] !== digit) {
        next.mistakeCount += 1;
      }
    }
  } else if (action.type === 'TOGGLE_NOTE') {
    const { index, digit } = action;
    if (next.givens[index] !== 0 || next.userEntries[index] !== 0) return state;

    const existing = next.pencilMarks[index];
    const updated = existing.includes(digit)
      ? existing.filter((d) => d !== digit)
      : [...existing, digit];
    recordCellChange(index, 0, updated);
  } else if (action.type === 'ERASE') {
    const { index } = action;
    if (next.givens[index] !== 0) return state;
    recordCellChange(index, 0, []);
  }
  else if (action.type === 'APPLY_HINT') {
    const { hint } = action;
    next.hintCount += 1;
    next.maxHintTierUsed = Math.max(next.maxHintTierUsed, 4);

    if (hint.action.type === 'PLACE_DIGIT') {
      const { index, digit } = hint.action.changes[0];
      recordCellChange(index, digit, []);
      for (const peer of getPeers(index)) {
        if (next.pencilMarks[peer].includes(digit)) {
          recordCellChange(
            peer,
            next.userEntries[peer],
            next.pencilMarks[peer].filter((d) => d !== digit)
          );
        }
      }
    } else if (hint.action.type === 'ELIMINATE_NOTES') {
      // A cell with no notes counts as holding every board candidate, so the
      // elimination always leaves a visible, lasting change (R3).
      const board = getEffectiveBoard(next);
      const boardCandidates = computeValidCandidates(board);
      for (const { index, digit } of hint.action.changes) {
        const current = next.pencilMarks[index].length > 0
          ? next.pencilMarks[index]
          : boardCandidates[index];
        recordCellChange(
          index,
          next.userEntries[index],
          current.filter((d) => d !== digit)
        );
      }
    } else if (hint.action.type === 'RESTORE_NOTES') {
      for (const { index, digit } of hint.action.changes) {
        recordCellChange(index, next.userEntries[index], [...next.pencilMarks[index], digit]);
      }
    } else if (hint.action.type === 'CLEAR_ERROR') {
      for (const { index } of hint.action.changes) {
        recordCellChange(index, 0, next.pencilMarks[index]);
      }
    }
  } else if (action.type === 'FILL_UNIT_NOTES' || action.type === 'AUTO_FILL_NOTES') {
    const board = getEffectiveBoard(next);
    const validCandidates = computeValidCandidates(board);
    const scope = action.scope || 'unit';

    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;

      // R4: Preserve manual prunings on cells that already have notes
      if (scope === 'board' && next.pencilMarks[i].length > 0) continue;

      const inScope =
        scope === 'board' ||
        (scope === 'cell' && i === action.index) ||
        (action.unitType === 'box' && getBox(i) === action.unitIndex) ||
        (action.unitType === 'row' && getRow(i) === action.unitIndex) ||
        (action.unitType === 'col' && getCol(i) === action.unitIndex);

      if (inScope) {
        recordCellChange(i, 0, validCandidates[i]);
      }
    }
  } else if (action.type === 'CLEAR_ALL_NOTES') {
    for (let i = 0; i < 81; i++) {
      if (next.pencilMarks[i].length > 0) {
        recordCellChange(i, next.userEntries[i], []);
      }
    }
  }

  if (diff.length === 0) return state;

  next.history.push(diff);
  next.historyIndex = next.history.length - 1;
  next.lastModified = now;

  const effectiveBoard = getEffectiveBoard(next);
  if (isBoardComplete(effectiveBoard)) {
    next.status = 'won';
  }

  return next;
}


export function undoMove(state, now = Date.now()) {
  if (state.historyIndex < 0) return state;

  const next = {
    ...state,
    userEntries: [...state.userEntries],
    pencilMarks: state.pencilMarks.map((m) => [...m])
  };

  const diff = next.history[next.historyIndex];
  for (let i = diff.length - 1; i >= 0; i--) {
    const { index, prevValue, prevNotes } = diff[i];
    next.userEntries[index] = prevValue;
    next.pencilMarks[index] = [...prevNotes];
  }

  next.historyIndex -= 1;
  next.lastModified = now;
  return next;
}

export function redoMove(state, now = Date.now()) {
  if (state.historyIndex >= state.history.length - 1) return state;

  const next = {
    ...state,
    userEntries: [...state.userEntries],
    pencilMarks: state.pencilMarks.map((m) => [...m])
  };

  next.historyIndex += 1;
  const diff = next.history[next.historyIndex];
  for (const { index, nextValue, nextNotes } of diff) {
    next.userEntries[index] = nextValue;
    next.pencilMarks[index] = [...nextNotes];
  }

  next.lastModified = now;
  return next;
}

/**
 * R7: true only when starting over would throw away something the player did:
 * a game that isn't finished and has entries, notes or moves. New and Reset
 * ask first only in that case.
 */
export function hasProgressToLose(state) {
  if (!state || state.status === 'won' || state.status === 'failed') return false;
  return state.history.length > 0 ||
    state.userEntries.some((d) => d !== 0) ||
    state.pencilMarks.some((notes) => notes.length > 0);
}

/**
 * R7: true when Fill Unit Notes would add notes to at least one empty cell of
 * the unit, so the button is offered only when it would do something.
 */
export function unitHasCellsWithoutNotes(state, unit) {
  const board = getEffectiveBoard(state);
  for (let i = 0; i < 81; i++) {
    const inUnit = (unit.type === 'box' && getBox(i) === unit.index) ||
      (unit.type === 'row' && getRow(i) === unit.index) ||
      (unit.type === 'col' && getCol(i) === unit.index);
    if (inUnit && board[i] === 0 && state.pencilMarks[i].length === 0) return true;
  }
  return false;
}

export function serializeState(state) {
  return JSON.stringify(state);
}

export function hydrateState(jsonString) {
  if (!jsonString || typeof jsonString !== 'string') return null;
  try {
    const parsed = JSON.parse(jsonString);
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      return null;
    }
    assertInvariant(Array.isArray(parsed.givens) && parsed.givens.length === 81, 'Corrupt givens');
    assertInvariant(Array.isArray(parsed.userEntries) && parsed.userEntries.length === 81, 'Corrupt entries');
    assertInvariant(Array.isArray(parsed.pencilMarks) && parsed.pencilMarks.length === 81, 'Corrupt notes');
    return parsed;
  } catch {
    return null;
  }
}
