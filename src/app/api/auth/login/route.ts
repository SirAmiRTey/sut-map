import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { admins } from '@/db/schema';
import {
  assertCsrfOrigin,
  createAdminSession,
  getClientIpFromHeaders,
  setSessionCookie,
  verifyPassword,
} from '@/lib/auth';
import {
  checkLoginRateLimit,
  clearLoginPairFailures,
  recordLoginFailure,
} from '@/lib/rate-limit';

// Precomputed dummy Argon2id hash to equalize timing when username does not exist
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(200),
});

export async function POST(req: NextRequest) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'نام کاربری و رمز عبور الزامی است.' }, { status: 400 });
  }

  const normalizedUsername = parsed.data.username.trim().toLowerCase();
  const ip = getClientIpFromHeaders(req.headers);

  const rl = checkLoginRateLimit(ip, normalizedUsername);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error:
          rl.reason === 'ip_burst'
            ? 'تعداد تلاش‌های ناموفق از این آی‌پی بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید.'
            : 'تعداد تلاش‌های ناموفق برای این حساب بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید.',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rl.retryAfterSec) },
      },
    );
  }

  const rows = await db
    .select()
    .from(admins)
    .where(eq(admins.username, normalizedUsername))
    .limit(1);

  if (rows.length === 0) {
    await verifyPassword(DUMMY_PASSWORD_HASH, parsed.data.password);
    recordLoginFailure(ip, normalizedUsername);
    return NextResponse.json({ error: 'نام کاربری یا رمز عبور نادرست است.' }, { status: 401 });
  }

  const admin = rows[0];
  const ok = await verifyPassword(admin.passwordHash, parsed.data.password);
  if (!ok || !admin.isActive) {
    recordLoginFailure(ip, normalizedUsername);
    return NextResponse.json({ error: 'نام کاربری یا رمز عبور نادرست است.' }, { status: 401 });
  }

  clearLoginPairFailures(ip, normalizedUsername);
  const { token, expiresAt } = await createAdminSession(admin.id, req.headers);

  const res = NextResponse.json(
    {
      admin: {
        id: admin.id,
        username: admin.username,
        role: admin.role,
      },
    },
    { status: 200 },
  );
  setSessionCookie(res, token, expiresAt);
  return res;
}
