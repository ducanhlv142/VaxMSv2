// DataSource for the TypeORM CLI (runs on the compiled file in dist/).
import { DataSource } from 'typeorm';
import { validateEnv } from '../config/env.js';
import { dataSourceOptions } from './options.js';

// The CLI doesn't go through ConfigModule: read .env here (variables already set win).
try {
  process.loadEnvFile();
} catch {
  // no .env: use the environment as is
}

export default new DataSource(dataSourceOptions(validateEnv(process.env)));
