import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { locationPhotos, locations } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';
import { deleteStoredPhotoFiles } from '@/lib/upload';

const updatePhotoSchema = z.object({
  caption: z.string().max(300).nullable().optional(),
  is_cover: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional(),
  move: z.enum(['up', 'down']).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; photoId: string }> },
) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id, photoId } = await context.params;
  const locId = Number(id);
  const pId = Number(photoId);
  if (!Number.isInteger(locId) || locId <= 0 || !Number.isInteger(pId) || pId <= 0) {
    return NextResponse.json({ error: 'شناسه نامعتبر است.' }, { status: 400 });
  }

  const [target] = await db
    .select()
    .from(locationPhotos)
    .where(and(eq(locationPhotos.id, pId), eq(locationPhotos.locationId, locId)))
    .limit(1);

  if (!target) {
    return NextResponse.json({ error: 'تصویر یافت نشد.' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = updatePhotoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'اطلاعات نامعتبر است.' }, { status: 400 });
  }

  const d = parsed.data;

  await db.transaction(async (tx) => {
    if (d.is_cover === true) {
      await tx
        .update(locationPhotos)
        .set({ isCover: false })
        .where(eq(locationPhotos.locationId, locId));
      await tx
        .update(locationPhotos)
        .set({ isCover: true })
        .where(eq(locationPhotos.id, pId));
    }

    if (d.caption !== undefined || d.sort_order !== undefined) {
      await tx
        .update(locationPhotos)
        .set({
          ...(d.caption !== undefined ? { caption: d.caption?.trim() || null } : {}),
          ...(d.sort_order !== undefined ? { sortOrder: d.sort_order } : {}),
        })
        .where(eq(locationPhotos.id, pId));
    }

    if (d.move) {
      const ordered = await tx
        .select()
        .from(locationPhotos)
        .where(eq(locationPhotos.locationId, locId))
        .orderBy(asc(locationPhotos.sortOrder), asc(locationPhotos.id));

      const idx = ordered.findIndex((p) => p.id === pId);
      const swapIdx = d.move === 'up' ? idx - 1 : idx + 1;
      if (idx !== -1 && swapIdx >= 0 && swapIdx < ordered.length) {
        const tmp = ordered[idx];
        ordered[idx] = ordered[swapIdx];
        ordered[swapIdx] = tmp;
        for (let i = 0; i < ordered.length; i++) {
          await tx
            .update(locationPhotos)
            .set({ sortOrder: i })
            .where(eq(locationPhotos.id, ordered[i].id));
        }
      }
    }

    await tx
      .update(locations)
      .set({ updatedByAdminId: admin.id, updatedAt: new Date() })
      .where(eq(locations.id, locId));
  });

  revalidateTag('map-data');

  const updatedRows = await db
    .select()
    .from(locationPhotos)
    .where(eq(locationPhotos.locationId, locId))
    .orderBy(asc(locationPhotos.sortOrder), asc(locationPhotos.id));

  return NextResponse.json(
    {
      photos: updatedRows.map((p) => ({
        id: p.id,
        file_path: p.filePath,
        thumb_path: p.thumbPath,
        url: `/api/uploads/${p.filePath}`,
        thumb_url: `/api/uploads/${p.thumbPath}`,
        width: p.width,
        height: p.height,
        blur_data_url: p.blurDataUrl,
        caption: p.caption,
        sort_order: p.sortOrder,
        is_cover: p.isCover,
      })),
    },
    { status: 200 },
  );
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; photoId: string }> },
) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id, photoId } = await context.params;
  const locId = Number(id);
  const pId = Number(photoId);
  if (!Number.isInteger(locId) || locId <= 0 || !Number.isInteger(pId) || pId <= 0) {
    return NextResponse.json({ error: 'شناسه نامعتبر است.' }, { status: 400 });
  }

  const [target] = await db
    .select()
    .from(locationPhotos)
    .where(and(eq(locationPhotos.id, pId), eq(locationPhotos.locationId, locId)))
    .limit(1);

  if (!target) {
    return NextResponse.json({ error: 'تصویر یافت نشد.' }, { status: 404 });
  }

  await db.transaction(async (tx) => {
    await tx.delete(locationPhotos).where(eq(locationPhotos.id, pId));

    if (target.isCover) {
      const remaining = await tx
        .select()
        .from(locationPhotos)
        .where(eq(locationPhotos.locationId, locId))
        .orderBy(asc(locationPhotos.sortOrder), asc(locationPhotos.id))
        .limit(1);
      if (remaining.length > 0) {
        await tx
          .update(locationPhotos)
          .set({ isCover: true })
          .where(eq(locationPhotos.id, remaining[0].id));
      }
    }

    await tx
      .update(locations)
      .set({ updatedByAdminId: admin.id, updatedAt: new Date() })
      .where(eq(locations.id, locId));
  });

  await deleteStoredPhotoFiles(target.filePath, target.thumbPath);
  revalidateTag('map-data');

  return NextResponse.json({ ok: true }, { status: 200 });
}
