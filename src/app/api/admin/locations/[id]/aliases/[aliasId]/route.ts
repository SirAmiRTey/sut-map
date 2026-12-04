import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { locationAliases, locations } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; aliasId: string }> },
) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id, aliasId } = await context.params;
  const locId = Number(id);
  const aId = Number(aliasId);
  if (!Number.isInteger(locId) || locId <= 0 || !Number.isInteger(aId) || aId <= 0) {
    return NextResponse.json({ error: 'شناسه نامعتبر است.' }, { status: 400 });
  }

  const deleted = await db
    .delete(locationAliases)
    .where(and(eq(locationAliases.id, aId), eq(locationAliases.locationId, locId)))
    .returning();

  if (deleted.length === 0) {
    return NextResponse.json({ error: 'نام مستعار یافت نشد.' }, { status: 404 });
  }

  await db
    .update(locations)
    .set({ updatedByAdminId: admin.id, updatedAt: new Date() })
    .where(eq(locations.id, locId));

  revalidateTag('map-data');
  return NextResponse.json({ ok: true }, { status: 200 });
}
