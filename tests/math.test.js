// tests/math.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPeers,
  getRow,
  getCol,
  getBox,
  countSolutions,
  isBoardValid,
  isBoardComplete,
  generatePuzzle
} from '../src/engine.js';

// Sample known valid puzzle (24 givens, unique solution)
const SAMPLE_GIVENS = [
  0,0,3, 0,2,0, 6,0,0,
  9,0,0, 3,0,5, 0,0,1,
  0,0,1, 8,0,6, 4,0,0,
  0,0,8, 1,0,2, 9,0,0,
  7,0,0, 0,0,0, 0,0,8,
  0,0,6, 7,0,8, 2,0,0,
  0,0,2, 6,0,9, 5,0,0,
  8,0,0, 2,0,3, 0,0,9,
  0,0,5, 0,1,0, 3,0,0
];

test('REQ-MATH-01 & REQ-MATH-02: Grid has 81 cells partitioned into 9 rows, cols, and boxes', () => {
  for (let i = 0; i < 81; i++) {
    const r = getRow(i);
    const c = getCol(i);
    const b = getBox(i);
    assert.ok(r >= 0 && r <= 8, `Row out of bounds for cell ${i}`);
    assert.ok(c >= 0 && c <= 8, `Col out of bounds for cell ${i}`);
    assert.ok(b >= 0 && b <= 8, `Box out of bounds for cell ${i}`);
  }
});

test('REQ-MATH-05: Every cell has exactly 20 distinct peers', () => {
  for (let i = 0; i < 81; i++) {
    const peers = getPeers(i);
    assert.equal(peers.size, 20, `Cell ${i} must have exactly 20 peers`);
    assert.equal(peers.has(i), false, `Cell ${i} cannot be its own peer`);
  }
});

test('REQ-MATH-07: Exact-Cover solver proves unique solution (count === 1) and catches multi-solution grids', () => {
  const result = countSolutions(SAMPLE_GIVENS, 2);
  assert.equal(result.count, 1, 'Valid puzzle must have exactly 1 solution');
  assert.equal(result.solution.length, 81);

  // Removing clues from a valid puzzle should eventually yield >= 2 solutions
  const ambiguous = [...SAMPLE_GIVENS];
  ambiguous[2] = 0;
  ambiguous[4] = 0;
  ambiguous[6] = 0;
  ambiguous[9] = 0;
  const multiResult = countSolutions(ambiguous, 2);
  assert.equal(multiResult.count, 2, 'Under-constrained board must report multiple solutions');
});

test('REQ-MATH-08 & REQ-MATH-09: Generated puzzles have >= 17 clues, >= 8 distinct digits, and 1 unique solution', () => {
  const puzzle = generatePuzzle('medium');
  const nonZeroClues = puzzle.givens.filter((d) => d !== 0);
  const distinctDigits = new Set(nonZeroClues);

  assert.ok(nonZeroClues.length >= 17, `Expected >= 17 givens, got ${nonZeroClues.length}`);
  assert.ok(distinctDigits.size >= 8, `Expected >= 8 distinct digits, got ${distinctDigits.size}`);
  assert.equal(countSolutions(puzzle.givens, 2).count, 1, 'Generated puzzle must have a unique solution');
});

test('REQ-MATH-10 & REQ-MATH-12: Peer conflict detection and win condition', () => {
  const { solution } = countSolutions(SAMPLE_GIVENS, 2);
  assert.equal(isBoardValid(solution), true);
  assert.equal(isBoardComplete(solution), true);

  // Introduce a duplicate in Row 0
  const broken = [...solution];
  broken[0] = broken[1];
  assert.equal(isBoardValid(broken), false, 'Duplicate in row must fail validation');
  assert.equal(isBoardComplete(broken), false, 'Invalid board cannot satisfy win condition');
});
