import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { categories, locations } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';

const reassignSchema = z.object({
  targetCategoryId: z.number().int().positive(),
  deleteSource: z.boolean().optional().default(false),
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
  const sourceId = Number(id);
  if (!Number.isInteger(sourceId) || sourceId <= 0) {
    return NextResponse.json({ error: 'شناسه دسته‌بندی نامعتبر است.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const parsed = reassignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'دسته‌بندی مقصد نامعتبر است.' }, { status: 400 });
  }

  const { targetCategoryId, deleteSource } = parsed.data;
  if (targetCategoryId === sourceId) {
    return NextResponse.json(
      { error: 'دسته‌بندی مقصد نمی‌تواند با دسته‌بندی مبدا یکسان باشد.' },
      { status: 400 },
    );
  }

  const [source] = await db.select().from(categories).where(eq(categories.id, sourceId)).limit(1);
  const [target] = await db
    .select()
    .from(categories)
    .where(eq(categories.id, targetCategoryId))
    .limit(1);

  if (!source || !target) {
    return NextResponse.json({ error: 'دسته‌بندی مبدا یا مقصد یافت نشد.' }, { status: 404 });
  }

  await db.transaction(async (tx) => {
    await tx
      .update(locations)
      .set({
        categoryId: targetCategoryId,
        blipColor: target.defaultColor.toUpperCase(),
        updatedByAdminId: admin.id,
        updatedAt: new Date(),
      })
      .where(eq(locations.categoryId, sourceId));

    if (deleteSource) {
      await tx.delete(categories).where(eq(categories.id, sourceId));
    }
  });

  revalidateTag('map-data');
  return NextResponse.json({ ok: true }, { status: 200 });
}
