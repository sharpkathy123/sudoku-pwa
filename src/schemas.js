// src/schemas.js
export const SCHEMA_VERSION = 1;
export const DIGITS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9]);

/**
 * Throws an InvariantError if a provable mathematical condition fails.
 */
export function assertInvariant(condition, message) {
  if (!condition) {
    throw new Error(`[INVARIANT VIOLATION] ${message}`);
  }
}

/**
 * Canonical Game State JSON Contract (REQ-ONLINE-01, REQ-ONLINE-05)
 */
export function createInitialGameState({
  puzzleId,
  difficulty = 'medium',
  givens,
  solution,
  validationMode = 'strict',
  now = Date.now()
}) {
  assertInvariant(Array.isArray(givens) && givens.length === 81, 'Givens must be an 81-element array');
  assertInvariant(Array.isArray(solution) && solution.length === 81, 'Solution must be an 81-element array');

  return {
    schemaVersion: SCHEMA_VERSION,
    puzzleId,
    difficulty,
    validationMode, // 'strict' | 'rule-based' | 'none'
    status: 'playing', // 'playing' | 'paused' | 'won' | 'failed'
    givens: [...givens],           // 0 for empty, 1..9 for read-only clues
    solution: [...solution],
    userEntries: Array(81).fill(0),// 0 for empty, 1..9 for player entries
    pencilMarks: Array.from({ length: 81 }, () => []), // Sorted arrays of 1..9
    history: [],                   // Linear stack of committed actions (REQ-ONLINE-03)
    historyIndex: -1,              // Pointer for Undo/Redo
    elapsedMs: 0,
    mistakeCount: 0,
    hintCount: 0,
    maxHintTierUsed: 0,
    lastModified: now
  };
}

/**
 * Canonical 4-Tier Hint Payload Contract (REQ-HINT-02)
 */
export function createHintPayload({
  technique,       // e.g., 'CROSS_HATCHING_BOX', 'NAKED_SINGLE', 'POINTING_PAIR', 'ERROR_INTERCEPT'
  category,        // 'visual' | 'subset' | 'advanced' | 'error'
  requiresNotes,   // boolean
  targetDigit,     // 1..9 or null
  targetUnit,      // { type: 'box' | 'row' | 'col', index: 0..8 } or null
  targetCells,     // Array of cell indices 0..80
  action,          // { type: 'PLACE_DIGIT' | 'ELIMINATE_NOTES' | 'CLEAR_ERROR', changes: Array<{ index, digit }> }
  tiers            // { tier1: string, tier2: string, tier3: string, tier4Label: string }
}) {
  return Object.freeze({
    technique,
    category,
    requiresNotes,
    targetDigit,
    targetUnit,
    targetCells: Object.freeze([...targetCells]),
    action: Object.freeze(action),
    tiers: Object.freeze(tiers)
  });
}
