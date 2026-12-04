import fs from 'node:fs/promises';
import path from 'node:path';
import { sqlClient } from './index';

try {
  process.loadEnvFile?.(path.resolve(process.cwd(), '.env'));
} catch {
  // .env may not exist in Docker/CI
}

async function runMigrations() {
  const migrationsDir = path.resolve(process.cwd(), 'src/db/migrations');
  const files = (await fs.readdir(migrationsDir))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  await sqlClient.unsafe(`
    CREATE TABLE IF NOT EXISTS _mapche_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  for (const file of files) {
    const existing = await sqlClient<{ filename: string }[]>`
      SELECT filename FROM _mapche_migrations WHERE filename = ${file}
    `;
    if (existing.length > 0) {
      continue;
    }
    const content = await fs.readFile(path.join(migrationsDir, file), 'utf-8');
    await sqlClient.begin(async (tx) => {
      await tx.unsafe(content);
      await tx`INSERT INTO _mapche_migrations (filename) VALUES (${file}) ON CONFLICT DO NOTHING`;
    });
    console.log(`Applied migration: ${file}`);
  }

  console.log('Database migrations up to date.');
  await sqlClient.end();
}

runMigrations().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
