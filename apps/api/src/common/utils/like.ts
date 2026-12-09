/** A LIKE pattern matching `s` anywhere, with LIKE's wildcards escaped. */
export function containsPattern(s: string): string {
  return `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
