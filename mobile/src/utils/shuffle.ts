/**
 * Random display order for catalog rails (mirrors the web `shuffleProducts`
 * helper). Never mutates the input array and never invents items — it only
 * reorders the real products the API returned.
 */
export function shuffleProducts<T>(items: T[]): T[] {
  const output = [...items];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [output[index], output[swap]] = [output[swap], output[index]];
  }
  return output;
}
