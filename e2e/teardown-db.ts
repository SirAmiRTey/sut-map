import path from 'node:path';
import { like, inArray } from 'drizzle-orm';
import { db, sqlClient } from '../src/db';
import { admins, categories, locations } from '../src/db/schema';

try {
  process.loadEnvFile?.(path.resolve(process.cwd(), '.env'));
} catch {
  // ignore
}

async function teardown() {
  await db.delete(locations).where(like(locations.slug, 'e2e-%'));
  await db.delete(categories).where(like(categories.slug, 'e2e-%'));
  await db
    .delete(admins)
    .where(inArray(admins.username, ['e2e_superadmin', 'e2e_editor', 'e2e_inactive']));
  await sqlClient.end();
}

teardown().catch((err) => {
  console.error('E2E DB teardown error:', err);
  process.exit(1);
});
