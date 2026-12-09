// Every migration, in order. Listed explicitly (no glob) so the same code runs from src/ and dist/.
// Regenerate with: node scripts/register-migrations.mjs
import { Init1796809596500 } from './1796809596500-Init.js';
import { Booking1796810326371 } from './1796810326371-Booking.js';
import { Chat1796811562459 } from './1796811562459-Chat.js';
import { RecordsReminders1796819899101 } from './1796819899101-RecordsReminders.js';

export const MIGRATIONS = [
  Init1796809596500,
  Booking1796810326371,
  Chat1796811562459,
  RecordsReminders1796819899101,
];
