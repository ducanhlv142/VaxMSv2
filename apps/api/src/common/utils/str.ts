/** A callback field as a string: strings and numbers as they are, anything else (objects, arrays, missing) as ''. */
export function str(v: unknown): string {
  return typeof v === 'string'
    ? v
    : typeof v === 'number' || typeof v === 'bigint'
      ? String(v)
      : '';
}
