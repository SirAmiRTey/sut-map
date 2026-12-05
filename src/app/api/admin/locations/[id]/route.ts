import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { categories, locationPhotos, locations } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';
import { blipIconKeySchema } from '@/lib/blip-catalog';
import { compactSearchText, normalizeSearchText } from '@/lib/persian-normalize';
import { getAdminLocationById, inferGridRef } from '@/lib/admin-queries';
import { deleteStoredPhotoFiles, getUploadsRoot } from '@/lib/upload';

export const dynamic = 'force-dynamic';

const updateLocationSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'اسلاگ نامعتبر است.')
    .optional(),
  official_name: z.string().trim().min(1).max(200).optional(),
  pdf_code: z.string().trim().max(16).nullable().optional(),
  grid_ref: z.string().trim().max(16).nullable().optional(),
  category_id: z.number().int().positive().optional(),
  x_norm: z.number().finite().min(0).max(1).optional(),
  y_norm: z.number().finite().min(0).max(1).optional(),
  icon_key: blipIconKeySchema.optional(),
  blip_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  min_zoom_tier: z.number().int().min(1).max(3).optional(),
  priority: z.number().int().min(0).max(100).optional(),
  description: z.string().max(4000).nullable().optional(),
  is_published: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const locId = Number(id);
  if (!Number.isInteger(locId) || locId <= 0) {
    return NextResponse.json({ error: 'شناسه نامعتبر است.' }, { status: 400 });
  }

  const loc = await getAdminLocationById(locId);
  if (!loc) {
    return NextResponse.json({ error: 'مکان یافت نشد.' }, { status: 404 });
  }
  return NextResponse.json({ location: loc }, { status: 200 });
}

export async function PATCH(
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

  const [existing] = await db.select().from(locations).where(eq(locations.id, locId)).limit(1);
  if (!existing) {
    return NextResponse.json({ error: 'مکان یافت نشد.' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = updateLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'اطلاعات ویرایش نامعتبر است.' },
      { status: 400 },
    );
  }

  const d = parsed.data;

  if (d.slug && d.slug !== existing.slug) {
    const [dup] = await db
      .select({ id: locations.id })
      .from(locations)
      .where(and(eq(locations.slug, d.slug), ne(locations.id, locId)))
      .limit(1);
    if (dup) {
      return NextResponse.json({ error: 'این شناسه یکتا قبلاً استفاده شده است.' }, { status: 409 });
    }
  }

  const targetCategoryId = d.category_id ?? existing.categoryId;
  const [targetCat] = await db
    .select({ id: categories.id, defaultColor: categories.defaultColor })
    .from(categories)
    .where(eq(categories.id, targetCategoryId))
    .limit(1);
  if (!targetCat) {
    return NextResponse.json({ error: 'دسته‌بندی نامعتبر است.' }, { status: 400 });
  }

  const nextX = d.x_norm ?? existing.xNorm;
  const nextY = d.y_norm ?? existing.yNorm;
  const coordsChanged = d.x_norm !== undefined || d.y_norm !== undefined;

  const updateValues: Partial<typeof locations.$inferInsert> = {
    updatedByAdminId: admin.id,
    updatedAt: new Date(),
  };

  if (d.slug !== undefined) updateValues.slug = d.slug;
  if (d.official_name !== undefined) {
    updateValues.officialName = d.official_name;
    updateValues.normalizedOfficialName = normalizeSearchText(d.official_name);
    updateValues.compactOfficialName = compactSearchText(d.official_name);
  }
  if (d.pdf_code !== undefined) {
    updateValues.pdfCode = d.pdf_code?.trim() ? d.pdf_code.trim().toUpperCase() : null;
  }
  if (d.grid_ref !== undefined) {
    updateValues.gridRef = d.grid_ref?.trim() || null;
  } else if (coordsChanged) {
    updateValues.gridRef = inferGridRef(nextX, nextY);
  }
  if (d.category_id !== undefined) updateValues.categoryId = d.category_id;
  if (d.x_norm !== undefined) updateValues.xNorm = d.x_norm;
  if (d.y_norm !== undefined) updateValues.yNorm = d.y_norm;
  if (d.icon_key !== undefined) updateValues.iconKey = d.icon_key;
  updateValues.blipColor = targetCat.defaultColor.toUpperCase();
  if (d.min_zoom_tier !== undefined) updateValues.minZoomTier = d.min_zoom_tier;
  if (d.priority !== undefined) updateValues.priority = d.priority;
  if (d.description !== undefined) updateValues.description = d.description?.trim() || null;
  if (d.is_published !== undefined) updateValues.isPublished = d.is_published;

  await db.update(locations).set(updateValues).where(eq(locations.id, locId));

  revalidateTag('map-data');
  const full = await getAdminLocationById(locId);
  return NextResponse.json({ location: full }, { status: 200 });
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
  const locId = Number(id);
  if (!Number.isInteger(locId) || locId <= 0) {
    return NextResponse.json({ error: 'شناسه نامعتبر است.' }, { status: 400 });
  }

  const [existing] = await db.select().from(locations).where(eq(locations.id, locId)).limit(1);
  if (!existing) {
    return NextResponse.json({ error: 'مکان یافت نشد.' }, { status: 404 });
  }

  const photos = await db
    .select()
    .from(locationPhotos)
    .where(eq(locationPhotos.locationId, locId));

  await db.delete(locations).where(eq(locations.id, locId));

  for (const p of photos) {
    await deleteStoredPhotoFiles(p.filePath, p.thumbPath);
  }
  await fs.rmdir(path.join(getUploadsRoot(), 'locations', String(locId))).catch(() => {});

  revalidateTag('map-data');
  return NextResponse.json({ ok: true }, { status: 200 });
}
