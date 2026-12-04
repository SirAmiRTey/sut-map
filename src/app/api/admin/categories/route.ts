import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { categories, locations } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';
import { blipIconKeySchema } from '@/lib/blip-catalog';

export const dynamic = 'force-dynamic';

const createCategorySchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'اسلاگ دسته‌بندی نامعتبر است.'),
  name_fa: z.string().trim().min(1, 'نام فارسی دسته‌بندی الزامی است.').max(120),
  default_icon_key: blipIconKeySchema.default('mission_letter'),
  default_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#FFD166'),
  sort_order: z.number().int().min(0).max(999).default(10),
});

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const catRows = await db
    .select()
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.id));

  const counts = await db
    .select({
      categoryId: locations.categoryId,
      cnt: sql<number>`count(*)::int`,
    })
    .from(locations)
    .groupBy(locations.categoryId);

  const countMap = new Map(counts.map((c) => [c.categoryId, c.cnt]));

  return NextResponse.json(
    {
      categories: catRows.map((c) => ({
        id: c.id,
        slug: c.slug,
        name_fa: c.nameFa,
        default_icon_key: c.defaultIconKey,
        default_color: c.defaultColor,
        sort_order: c.sortOrder,
        location_count: countMap.get(c.id) ?? 0,
      })),
    },
    { status: 200 },
  );
}

export async function POST(req: NextRequest) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'اطلاعات دسته‌بندی نامعتبر است.' },
      { status: 400 },
    );
  }

  const d = parsed.data;
  const [dup] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, d.slug))
    .limit(1);
  if (dup) {
    return NextResponse.json({ error: 'این اسلاگ قبلاً ثبت شده است.' }, { status: 409 });
  }

  const [inserted] = await db
    .insert(categories)
    .values({
      slug: d.slug,
      nameFa: d.name_fa,
      defaultIconKey: d.default_icon_key,
      defaultColor: d.default_color.toUpperCase(),
      sortOrder: d.sort_order,
    })
    .returning();

  revalidateTag('map-data');

  return NextResponse.json(
    {
      category: {
        id: inserted.id,
        slug: inserted.slug,
        name_fa: inserted.nameFa,
        default_icon_key: inserted.defaultIconKey,
        default_color: inserted.defaultColor,
        sort_order: inserted.sortOrder,
        location_count: 0,
      },
    },
    { status: 201 },
  );
}
