/**
 * Returns a new array with the elements of `items` randomly shuffled using
 * the Fisher–Yates algorithm. Never mutates the input array.
 */
export function shuffleProducts<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
