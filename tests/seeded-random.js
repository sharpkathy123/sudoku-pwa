// tests/seeded-random.js
// Makes Math.random repeat the same sequence in a test file, so every run
// generates the same puzzles and a failure always shows up again. Import it
// and call useSeed() at the top of any test file that generates puzzles.
export function useSeed(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
}
