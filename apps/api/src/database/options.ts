import type { DataSourceOptions } from 'typeorm';
import type { Env } from '../config/env.js';
import { ENTITIES } from '../entities/index.js';
import { MIGRATIONS } from './migrations/index.js';

export function dataSourceOptions(
  env: Pick<
    Env,
    | 'DB_HOST'
    | 'DB_PORT'
    | 'DB_USER'
    | 'DB_PASSWORD'
    | 'DB_NAME'
    | 'DB_ALLOW_PUBLIC_KEY_RETRIEVAL'
  >,
): DataSourceOptions {
  return {
    type: 'mysql',
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    charset: 'utf8mb4_unicode_ci',
    timezone: 'Z',
    entities: ENTITIES,
    migrations: MIGRATIONS,
    synchronize: false,
    extra: { allowPublicKeyRetrieval: env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL },
  };
}
