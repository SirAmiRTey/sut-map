import { NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { db } from '@/db';
import { categories } from '@/db/schema';
import { requireAdminApi } from '@/lib/auth';
import { getAllAdminLocations } from '@/lib/admin-queries';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  if (admin.role !== 'superadmin') {
    return NextResponse.json(
      { error: 'فقط مدیر کل (superadmin) مجاز به دریافت خروجی کامل است.' },
      { status: 403 },
    );
  }

  const catRows = await db
    .select()
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.id));
  const locList = await getAllAdminLocations();

  const payload = {
    exportedAt: new Date().toISOString(),
    exportedBy: admin.username,
    categories: catRows.map((c) => ({
      id: c.id,
      slug: c.slug,
      name_fa: c.nameFa,
      default_icon_key: c.defaultIconKey,
      default_color: c.defaultColor,
      sort_order: c.sortOrder,
    })),
    locations: locList,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="mapche-export-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
