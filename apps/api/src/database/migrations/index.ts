// Every migration, in order. Listed explicitly (no glob) so the same code runs from src/ and dist/.
import { Init1796809596500 } from './1796809596500-Init.js';

export const MIGRATIONS = [Init1796809596500];
