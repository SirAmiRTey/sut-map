import { execFileSync } from 'node:child_process';

export default async function globalSetup() {
  execFileSync(
    'pnpm',
    ['admin:create', '--username', 'e2e_superadmin', '--password', 'E2eSuperPass!2026', '--role', 'superadmin'],
    { stdio: 'inherit' },
  );
  execFileSync(
    'pnpm',
    ['admin:create', '--username', 'e2e_editor', '--password', 'E2eEditorPass!2026', '--role', 'editor'],
    { stdio: 'inherit' },
  );
  execFileSync(
    'pnpm',
    ['admin:create', '--username', 'e2e_inactive', '--password', 'E2eInactivePass!2026', '--role', 'editor', '--inactive'],
    { stdio: 'inherit' },
  );
}
