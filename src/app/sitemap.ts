import type { MetadataRoute } from 'next';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { locations } from '@/db/schema';
import { getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const rows = await db
    .select({
      slug: locations.slug,
      updatedAt: locations.updatedAt,
    })
    .from(locations)
    .where(eq(locations.isPublished, true))
    .orderBy(asc(locations.id));

  const latestUpdate =
    rows.reduce<Date>((acc, r) => (r.updatedAt > acc ? r.updatedAt : acc), new Date()) ||
    new Date();

  return [
    {
      url: `${siteUrl}/`,
      lastModified: latestUpdate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${siteUrl}/directory`,
      lastModified: latestUpdate,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    ...rows.map((loc) => ({
      url: `${siteUrl}/location/${encodeURIComponent(loc.slug)}`,
      lastModified: loc.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    })),
  ];
}
