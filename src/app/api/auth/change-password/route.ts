import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { admins } from '@/db/schema';
import {
  assertCsrfOrigin,
  hashPassword,
  requireAdminApi,
  verifyPassword,
} from '@/lib/auth';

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
    return NextResponse.json({ error: 'رمز عبور فعلی نادرست است.' }, { status: 401 });
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  await db.update(admins).set({ passwordHash: newHash }).where(eq(admins.id, admin.id));

  return NextResponse.json({ ok: true }, { status: 200 });
}
