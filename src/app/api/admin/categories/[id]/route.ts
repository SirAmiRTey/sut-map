import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { and, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { categories, locations } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';
import { blipIconKeySchema } from '@/lib/blip-catalog';

const updateCategorySchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  name_fa: z.string().trim().min(1).max(120).optional(),
  default_icon_key: blipIconKeySchema.optional(),
  default_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const catId = Number(id);
  if (!Number.isInteger(catId) || catId <= 0) {
    return NextResponse.json({ error: 'شناسه نامعتبر است.' }, { status: 400 });
  }

  const [existing] = await db.select().from(categories).where(eq(categories.id, catId)).limit(1);
  if (!existing) {
    return NextResponse.json({ error: 'دسته‌بندی یافت نشد.' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = updateCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'اطلاعات ویرایش نامعتبر است.' }, { status: 400 });
  }

  const d = parsed.data;
  if (d.slug && d.slug !== existing.slug) {
    const [dup] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.slug, d.slug), ne(categories.id, catId)))
      .limit(1);
    if (dup) {
      return NextResponse.json({ error: 'اسلاگ تکراری است.' }, { status: 409 });
    }
  }

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(categories)
      .set({
        ...(d.slug !== undefined ? { slug: d.slug } : {}),
        ...(d.name_fa !== undefined ? { nameFa: d.name_fa } : {}),
        ...(d.default_icon_key !== undefined ? { defaultIconKey: d.default_icon_key } : {}),
        ...(d.default_color !== undefined ? { defaultColor: d.default_color.toUpperCase() } : {}),
        ...(d.sort_order !== undefined ? { sortOrder: d.sort_order } : {}),
        updatedAt: new Date(),
      })
      .where(eq(categories.id, catId))
      .returning();

    // Enforce category color lock on all locations in this category
    await tx
      .update(locations)
      .set({
        blipColor: row.defaultColor.toUpperCase(),
        updatedAt: new Date(),
      })
      .where(eq(locations.categoryId, catId));

    return row;
  });

  revalidateTag('map-data');

  return NextResponse.json(
    {
      category: {
        id: updated.id,
        slug: updated.slug,
        name_fa: updated.nameFa,
        default_icon_key: updated.defaultIconKey,
        default_color: updated.defaultColor,
        sort_order: updated.sortOrder,
      },
    },
    { status: 200 },
  );
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const catId = Number(id);
  if (!Number.isInteger(catId) || catId <= 0) {
    return NextResponse.json({ error: 'شناسه نامعتبر است.' }, { status: 400 });
  }

  const [existing] = await db.select().from(categories).where(eq(categories.id, catId)).limit(1);
  if (!existing) {
    return NextResponse.json({ error: 'دسته‌بندی یافت نشد.' }, { status: 404 });
  }

  const [cntRow] = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(locations)
    .where(eq(locations.categoryId, catId));

  const count = cntRow?.cnt ?? 0;
  if (count > 0) {
    return NextResponse.json(
      {
        error: 'این دسته‌بندی دارای مکان ثبت‌شده است. ابتدا مکان‌ها را به دسته‌بندی دیگری منتقل کنید.',
        locationCount: count,
      },
      { status: 409 },
    );
  }

  await db.delete(categories).where(eq(categories.id, catId));
  revalidateTag('map-data');

  return NextResponse.json({ ok: true }, { status: 200 });
}
