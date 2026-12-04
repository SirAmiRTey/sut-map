import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { adminSessions, admins } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const patchUserSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(['superadmin', 'editor']).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;
  if (admin.role !== 'superadmin') {
    return NextResponse.json({ error: 'دسترسی فقط برای مدیر کل مجاز است.' }, { status: 403 });
  }

  const { id: rawId } = await context.params;
  const userId = Number(rawId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: 'شناسه کاربر نامعتبر است.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'مقادیر ارسالی نامعتبر است.' }, { status: 400 });
  }

  // Self-deactivation / self-demotion guard
  if (userId === admin.id) {
    if (parsed.data.isActive === false || parsed.data.role === 'editor') {
      return NextResponse.json(
        { error: 'امکان غیرفعال‌سازی یا کاهش سطح دسترسی حساب فعلی خودتان وجود ندارد.' },
        { status: 400 },
      );
    }
  }

  const [updated] = await db
    .update(admins)
    .set({
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
    })
    .where(eq(admins.id, userId))
    .returning({
      id: admins.id,
      username: admins.username,
      role: admins.role,
      isActive: admins.isActive,
      createdAt: admins.createdAt,
      lastLoginAt: admins.lastLoginAt,
    });

  if (!updated) {
    return NextResponse.json({ error: 'کاربر یافت نشد.' }, { status: 404 });
  }

  if (parsed.data.isActive === false) {
    await db.delete(adminSessions).where(eq(adminSessions.adminId, userId));
  }

  return NextResponse.json({ user: updated }, { status: 200 });
}
