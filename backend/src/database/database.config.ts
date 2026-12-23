import { join } from 'path';
import { DataSourceOptions } from 'typeorm';

export function buildDatabaseOptions(
  env: NodeJS.ProcessEnv = process.env,
): DataSourceOptions {
  return {
    type: 'mysql',
    host: env.DB_HOST,
    port: Number(env.DB_PORT ?? 3306),
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    synchronize: false,
    // caching_sha2_password (default in MySQL 8.4 and 9) needs the server's RSA key for a
    // full login on a connection without TLS; mysql2 only fetches it when this is enabled.
    extra: { allowPublicKeyRetrieval: true },
    entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
  };
}
