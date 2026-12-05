import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { categories, locationAliases, locations } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';
import { blipIconKeySchema } from '@/lib/blip-catalog';
import { compactSearchText, normalizeSearchText } from '@/lib/persian-normalize';
import { getAllAdminLocations, getAdminLocationById, inferGridRef } from '@/lib/admin-queries';

export const dynamic = 'force-dynamic';

const createLocationSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'اسلاگ فقط باید شامل حروف انگلیسی کوچک، عدد و خط تیره باشد.'),
  official_name: z.string().trim().min(1, 'نام رسمی الزامی است.').max(200),
  pdf_code: z.string().trim().max(16).nullable().optional(),
  grid_ref: z.string().trim().max(16).nullable().optional(),
  category_id: z.number().int().positive(),
  x_norm: z.number().finite().min(0).max(1),
  y_norm: z.number().finite().min(0).max(1),
  icon_key: blipIconKeySchema.default('mission_letter'),
  blip_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  min_zoom_tier: z.number().int().min(1).max(3).default(1),
  priority: z.number().int().min(0).max(100).default(50),
  description: z.string().max(4000).nullable().optional(),
  is_published: z.boolean().default(true),
  aliases: z.array(z.string().trim().max(120)).max(50).optional(),
});

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const list = await getAllAdminLocations();
  return NextResponse.json({ locations: list }, { status: 200 });
}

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

  const parsed = createLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'اطلاعات مکان نامعتبر است.' },
      { status: 400 },
    );
  }

  const d = parsed.data;

  const [cat] = await db.select().from(categories).where(eq(categories.id, d.category_id)).limit(1);
  if (!cat) {
    return NextResponse.json({ error: 'دسته‌بندی انتخاب‌شده وجود ندارد.' }, { status: 400 });
  }

  const [existingSlug] = await db
    .select({ id: locations.id })
    .from(locations)
    .where(eq(locations.slug, d.slug))
    .limit(1);
  if (existingSlug) {
    return NextResponse.json({ error: 'این شناسه یکتا (slug) قبلاً ثبت شده است.' }, { status: 409 });
  }

  const gridRef = d.grid_ref?.trim() || inferGridRef(d.x_norm, d.y_norm);
  const pdfCode = d.pdf_code?.trim() ? d.pdf_code.trim().toUpperCase() : null;

  const createdId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(locations)
      .values({
        slug: d.slug,
        officialName: d.official_name,
        normalizedOfficialName: normalizeSearchText(d.official_name),
        compactOfficialName: compactSearchText(d.official_name),
        pdfCode,
        gridRef,
        categoryId: d.category_id,
        xNorm: d.x_norm,
        yNorm: d.y_norm,
        iconKey: d.icon_key,
        blipColor: cat.defaultColor.toUpperCase(),
        minZoomTier: d.min_zoom_tier,
        priority: d.priority,
        description: d.description?.trim() || null,
        isPublished: d.is_published,
        updatedByAdminId: admin.id,
        updatedAt: new Date(),
      })
      .returning({ id: locations.id });

    if (d.aliases && d.aliases.length > 0) {
      const seenNorm = new Set<string>();
      for (const rawAlias of d.aliases) {
        const clean = rawAlias.trim();
        const norm = normalizeSearchText(clean);
        const comp = compactSearchText(clean);
        if (!norm || seenNorm.has(norm)) continue;
        seenNorm.add(norm);
        await tx.insert(locationAliases).values({
          locationId: inserted.id,
          alias: clean,
          normalizedAlias: norm,
          compactAlias: comp,
        });
      }
    }

    return inserted.id;
  });

  revalidateTag('map-data');
  const full = await getAdminLocationById(createdId);
  return NextResponse.json({ location: full }, { status: 201 });
}
