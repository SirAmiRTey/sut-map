import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { locationAliases, locations } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';
import { compactSearchText, normalizeSearchText } from '@/lib/persian-normalize';

const addAliasSchema = z.object({
  alias: z.string().trim().min(1, 'نام مستعار نمی‌تواند خالی باشد.').max(120),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const locId = Number(id);
  if (!Number.isInteger(locId) || locId <= 0) {
    return NextResponse.json({ error: 'شناسه نامعتبر است.' }, { status: 400 });
  }

  const [loc] = await db.select().from(locations).where(eq(locations.id, locId)).limit(1);
  if (!loc) {
    return NextResponse.json({ error: 'مکان یافت نشد.' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = addAliasSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'نام مستعار نامعتبر است.' },
      { status: 400 },
    );
  }

  const rawAlias = parsed.data.alias.trim();
  const normalizedAlias = normalizeSearchText(rawAlias);
  const compactAlias = compactSearchText(rawAlias);

  if (!normalizedAlias) {
    return NextResponse.json({ error: 'نام مستعار معتبر نیست.' }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(locationAliases)
    .where(
      and(
        eq(locationAliases.locationId, locId),
        eq(locationAliases.normalizedAlias, normalizedAlias),
      ),
    )
    .limit(1);

  if (existing) {
    return NextResponse.json(
      { error: 'این نام مستعار (یا معادل نرمال‌شده آن) قبلاً ثبت شده است.' },
      { status: 409 },
    );
  }

  const [inserted] = await db
    .insert(locationAliases)
    .values({
      locationId: locId,
      alias: rawAlias,
      normalizedAlias,
      compactAlias,
    })
    .returning();

  await db
    .update(locations)
    .set({ updatedByAdminId: admin.id, updatedAt: new Date() })
    .where(eq(locations.id, locId));

  revalidateTag('map-data');

  return NextResponse.json(
    {
      alias: {
        id: inserted.id,
        alias: inserted.alias,
        normalized_alias: inserted.normalizedAlias,
      },
    },
    { status: 201 },
  );
}
