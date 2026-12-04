import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { admins } from '@/db/schema';
import { assertCsrfOrigin, hashPassword, requireAdminApi } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.-]{3,32}$/, 'نام کاربری باید ۳ تا ۳۲ کاراکتر انگلیسی/عدد باشد.'),
  password: z.string().min(8, 'رمز عبور حداقل ۸ کاراکتر باشد.').max(200),
  role: z.enum(['superadmin', 'editor']).default('editor'),
});

export async function GET() {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;
  if (admin.role !== 'superadmin') {
    return NextResponse.json({ error: 'دسترسی فقط برای مدیر کل مجاز است.' }, { status: 403 });
  }

  const rows = await db
    .select({
      id: admins.id,
      username: admins.username,
      role: admins.role,
      isActive: admins.isActive,
      createdAt: admins.createdAt,
      lastLoginAt: admins.lastLoginAt,
    })
    .from(admins)
    .orderBy(asc(admins.id));

  return NextResponse.json({ users: rows }, { status: 200 });
}

export async function POST(req: NextRequest) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;
  if (admin.role !== 'superadmin') {
    return NextResponse.json({ error: 'دسترسی فقط برای مدیر کل مجاز است.' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'اطلاعات نامعتبر است.' },
      { status: 400 },
    );
  }

  const [existing] = await db
    .select({ id: admins.id })
    .from(admins)
    .where(eq(admins.username, parsed.data.username))
    .limit(1);
  if (existing) {
    return NextResponse.json({ error: 'این نام کاربری قبلاً ثبت شده است.' }, { status: 409 });
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const [created] = await db
    .insert(admins)
    .values({
      username: parsed.data.username,
      passwordHash,
      role: parsed.data.role,
      isActive: true,
    })
    .returning({
      id: admins.id,
      username: admins.username,
      role: admins.role,
      isActive: admins.isActive,
      createdAt: admins.createdAt,
      lastLoginAt: admins.lastLoginAt,
    });

  return NextResponse.json({ user: created }, { status: 201 });
}
