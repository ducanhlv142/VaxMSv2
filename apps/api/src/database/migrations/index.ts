// Every migration, in order. Listed explicitly (no glob) so the same code runs from src/ and dist/.
import { Init1796809596500 } from './1796809596500-Init.js';
import { Booking1796810326371 } from './1796810326371-Booking.js';

export const MIGRATIONS = [Init1796809596500, Booking1796810326371];
