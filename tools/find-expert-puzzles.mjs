// tools/find-expert-puzzles.mjs
// Finds puzzles whose hardest needed step is an Expert one (level 4) and prints
// one per line as 81 digits (0 = empty). Used to build src/expert-bank.js:
//   node tools/find-expert-puzzles.mjs <minutes> > found.txt
// Slow by design (about 2 puzzles a minute per process), so it runs ahead of
// time rather than in the app.
import { generateRatedPuzzle, ratePuzzle, countSolutions } from '../src/engine.js';

const minutes = Number(process.argv[2] || 1);
const stop = Date.now() + minutes * 60000;
while (Date.now() < stop) {
  const p = generateRatedPuzzle('expert', 0);
  if (p.level !== 4) continue;
  if (countSolutions(p.givens, 2).count !== 1 || ratePuzzle(p.givens, p.solution) !== 4) continue;
  process.stdout.write(p.givens.join('') + '\n');
}
