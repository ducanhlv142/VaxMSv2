// DataSource for the TypeORM CLI (runs on the compiled file in dist/).
import { DataSource } from 'typeorm';
import { validateEnv } from '../config/env.js';
import { dataSourceOptions } from './options.js';

export default new DataSource(dataSourceOptions(validateEnv(process.env)));
