import { execFileSync } from 'node:child_process';

export default async function globalTeardown() {
  execFileSync('pnpm', ['exec', 'tsx', 'e2e/teardown-db.ts'], { stdio: 'inherit' });
}
