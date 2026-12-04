import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { asc, sql } from 'drizzle-orm';
import { db } from '@/db';
import { categories, locations } from '@/db/schema';
import { getCurrentAdmin } from '@/lib/auth';
import { getAllAdminLocations } from '@/lib/admin-queries';
import { AdminWorkbench } from '@/components/admin/AdminWorkbench';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'میزکار مدیریت',
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect('/admin/login');
  }

  const allLocations = await getAllAdminLocations();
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

  const allCategories = catRows.map((c) => ({
    id: c.id,
    slug: c.slug,
    name_fa: c.nameFa,
    default_icon_key: c.defaultIconKey,
    default_color: c.defaultColor,
    sort_order: c.sortOrder,
    location_count: countMap.get(c.id) ?? 0,
  }));

  return (
    <AdminWorkbench
      admin={admin}
      initialLocations={allLocations}
      initialCategories={allCategories}
    />
  );
}
