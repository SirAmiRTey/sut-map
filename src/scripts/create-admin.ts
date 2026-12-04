import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { db, sqlClient } from '../db';
import { admins } from '../db/schema';
import { hashPassword } from '../lib/auth';

try {
  process.loadEnvFile?.(path.resolve(process.cwd(), '.env'));
} catch {
  // .env may not exist in Docker/CI
}

function parseArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function main() {
  let username = parseArg('--username') ?? process.env.ADMIN_USERNAME;
  let password = parseArg('--password') ?? process.env.ADMIN_PASSWORD;
  const roleArg = parseArg('--role') ?? process.env.ADMIN_ROLE ?? 'superadmin';
  const inactive = process.argv.includes('--inactive');

  if (!username || !password) {
    const rl = readline.createInterface({ input, output });
    if (!username) {
      username = (await rl.question('Admin username: ')).trim();
    }
    if (!password) {
      password = (await rl.question('Admin password (min 8 chars): ')).trim();
    }
    rl.close();
  }

  username = username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    throw new Error('Username must be 3-32 chars (a-z, 0-9, _, ., -).');
  }
  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  if (roleArg !== 'superadmin' && roleArg !== 'editor') {
    throw new Error('Role must be superadmin or editor.');
  }

  const passwordHash = await hashPassword(password);

  await db
    .insert(admins)
    .values({
      username,
      passwordHash,
      role: roleArg,
      isActive: !inactive,
    })
    .onConflictDoUpdate({
      target: admins.username,
      set: {
        passwordHash,
        role: roleArg,
        isActive: !inactive,
      },
    });

  console.log(`Admin ready: username=${username}, role=${roleArg}, active=${!inactive}`);
  await sqlClient.end();
}

main().catch((err) => {
  console.error('Failed to create admin:', err);
  process.exit(1);
});
