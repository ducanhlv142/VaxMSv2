/** How emails are stored and compared: trimmed, lowercased, Unicode NFC. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase().normalize('NFC');
}
