import { NextRequest, NextResponse } from 'next/server';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { admins, adminSessions } from '@/db/schema';
import {
  assertCsrfOrigin,
  getClientIpFromHeaders,
  hashPassword,
  hashSessionToken,
  requireAdminApi,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from '@/lib/auth';
import {
  checkPasswordChangeRateLimit,
  clearPasswordChangeFailures,
  recordPasswordChangeFailure,
} from '@/lib/rate-limit';

const changePwSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.').max(200),
  confirmPassword: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const ip = getClientIpFromHeaders(req.headers);
  const rlKey = `${admin.id}::${ip}`;
  const rl = checkPasswordChangeRateLimit(rlKey);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'تعداد تلاش‌های ناموفق بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = changePwSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'اطلاعات واردشده نامعتبر است.' },
      { status: 400 },
    );
  }

  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    return NextResponse.json({ error: 'رمز عبور جدید و تکرار آن یکسان نیستند.' }, { status: 400 });
  }

  const [dbAdmin] = await db.select().from(admins).where(eq(admins.id, admin.id)).limit(1);
  if (!dbAdmin) {
    return NextResponse.json({ error: 'حساب یافت نشد.' }, { status: 404 });
  }

  const validCurrent = await verifyPassword(dbAdmin.passwordHash, parsed.data.currentPassword);
  if (!validCurrent) {
    recordPasswordChangeFailure(rlKey);
    return NextResponse.json({ error: 'رمز عبور فعلی نادرست است.' }, { status: 401 });
  }

  clearPasswordChangeFailures(rlKey);
  const newHash = await hashPassword(parsed.data.newPassword);
  await db.update(admins).set({ passwordHash: newHash }).where(eq(admins.id, admin.id));

  // Invalidate all other sessions for this admin
  const currentRawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (currentRawToken) {
    const currentHash = hashSessionToken(currentRawToken);
    await db
      .delete(adminSessions)
      .where(and(eq(adminSessions.adminId, admin.id), ne(adminSessions.id, currentHash)));
  } else {
    await db.delete(adminSessions).where(eq(adminSessions.adminId, admin.id));
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
