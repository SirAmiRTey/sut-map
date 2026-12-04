import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://mapche:mapche_dev_pass@127.0.0.1:5433/mapche';

declare global {
  var __mapcheSqlClient: postgres.Sql | undefined;
}

export const sqlClient =
  globalThis.__mapcheSqlClient ??
  postgres(connectionString, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__mapcheSqlClient = sqlClient;
}

export const db = drizzle(sqlClient, { schema });
