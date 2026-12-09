/** MySQL deadlock (1213) or lock wait timeout (1205): the statement can be retried or, for housekeeping, skipped. */
export function isLockConflict(err: unknown): boolean {
  const errno =
    (err as { errno?: number; driverError?: { errno?: number } })?.driverError
      ?.errno ?? (err as { errno?: number })?.errno;
  return errno === 1213 || errno === 1205;
}
