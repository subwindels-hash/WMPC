/**
 * Tiny class-name helper: joins truthy values, drops duplicates.
 * No external dependency (the package stays zero-dependency).
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    for (const token of part.split(/\s+/)) {
      if (token && !seen.has(token)) {
        seen.add(token);
        out.push(token);
      }
    }
  }
  return out.join(' ');
}
