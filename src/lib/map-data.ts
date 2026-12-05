import { unstable_cache } from 'next/cache';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { categories, locationAliases, locationPhotos, locations } from '@/db/schema';

export interface PublicCategoryDTO {
  id: number;
  slug: string;
  name_fa: string;
  default_icon_key: string;
  default_color: string;
  sort_order: number;
}

export interface PublicPhotoDTO {
  id: number;
  url: string;
  thumb_url: string;
  width: number;
  height: number;
  blur_data_url: string;
  caption: string | null;
  sort_order: number;
  is_cover: boolean;
}

export interface PublicLocationDTO {
  id: number;
  slug: string;
  official_name: string;
  pdf_code: string | null;
  grid_ref: string | null;
  category_id: number;
  category_slug: string;
  category_name_fa: string;
  x_norm: number;
  y_norm: number;
  icon_key: string;
  blip_color: string;
  min_zoom_tier: number;
  priority: number;
  description: string | null;
  is_published: boolean;
  aliases: string[];
  cover_thumb_url: string | null;
  photo_count: number;
}

export interface PublicMapDataDTO {
  categories: PublicCategoryDTO[];
  locations: PublicLocationDTO[];
}

async function queryPublicMapData(): Promise<PublicMapDataDTO> {
  const catRows = await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id));
  const catMap = new Map(catRows.map((c) => [c.id, c]));

  const locRows = await db
    .select()
    .from(locations)
    .where(eq(locations.isPublished, true))
    .orderBy(asc(locations.id));

  const aliasRows = await db.select().from(locationAliases).orderBy(asc(locationAliases.id));
  const aliasesByLoc = new Map<number, string[]>();
  for (const a of aliasRows) {
    const arr = aliasesByLoc.get(a.locationId) ?? [];
    arr.push(a.alias);
    aliasesByLoc.set(a.locationId, arr);
  }

  const photoRows = await db
    .select()
    .from(locationPhotos)
    .orderBy(asc(locationPhotos.sortOrder), asc(locationPhotos.id));
  const coverByLoc = new Map<number, string>();
  const countByLoc = new Map<number, number>();
  for (const p of photoRows) {
    countByLoc.set(p.locationId, (countByLoc.get(p.locationId) ?? 0) + 1);
    if (p.isCover || !coverByLoc.has(p.locationId)) {
      coverByLoc.set(p.locationId, `/api/uploads/${p.thumbPath}`);
    }
  }

  return {
    categories: catRows.map((c) => ({
      id: c.id,
      slug: c.slug,
      name_fa: c.nameFa,
      default_icon_key: c.defaultIconKey,
      default_color: c.defaultColor,
      sort_order: c.sortOrder,
    })),
    locations: locRows.map((l) => {
      const cat = catMap.get(l.categoryId);
      return {
        id: l.id,
        slug: l.slug,
        official_name: l.officialName,
        pdf_code: l.pdfCode,
        grid_ref: l.gridRef,
        category_id: l.categoryId,
        category_slug: cat?.slug ?? '',
        category_name_fa: cat?.nameFa ?? '',
        x_norm: l.xNorm,
        y_norm: l.yNorm,
        icon_key: l.iconKey,
        blip_color: cat?.defaultColor ?? l.blipColor,
        min_zoom_tier: l.minZoomTier,
        priority: l.priority,
        description: l.description,
        is_published: l.isPublished,
        aliases: aliasesByLoc.get(l.id) ?? [],
        cover_thumb_url: coverByLoc.get(l.id) ?? null,
        photo_count: countByLoc.get(l.id) ?? 0,
      };
    }),
  };
}

export const getCachedPublicMapData = unstable_cache(queryPublicMapData, ['map-data'], {
  tags: ['map-data'],
});

export async function getPublishedLocationDetailBySlug(slug: string): Promise<
  (PublicLocationDTO & { photos: PublicPhotoDTO[] }) | null
> {
  const rows = await db
    .select()
    .from(locations)
    .where(eq(locations.slug, slug))
    .limit(1);

  if (rows.length === 0 || !rows[0].isPublished) return null;
  const loc = rows[0];

  const [cat] = await db.select().from(categories).where(eq(categories.id, loc.categoryId)).limit(1);
  const aliasRows = await db
    .select()
    .from(locationAliases)
    .where(eq(locationAliases.locationId, loc.id))
    .orderBy(asc(locationAliases.id));
  const photoRows = await db
    .select()
    .from(locationPhotos)
    .where(eq(locationPhotos.locationId, loc.id))
    .orderBy(asc(locationPhotos.sortOrder), asc(locationPhotos.id));

  const cover = photoRows.find((p) => p.isCover) ?? photoRows[0] ?? null;

  return {
    id: loc.id,
    slug: loc.slug,
    official_name: loc.officialName,
    pdf_code: loc.pdfCode,
    grid_ref: loc.gridRef,
    category_id: loc.categoryId,
    category_slug: cat?.slug ?? '',
    category_name_fa: cat?.nameFa ?? '',
    x_norm: loc.xNorm,
    y_norm: loc.yNorm,
    icon_key: loc.iconKey,
    blip_color: cat?.defaultColor ?? loc.blipColor,
    min_zoom_tier: loc.minZoomTier,
    priority: loc.priority,
    description: loc.description,
    is_published: loc.isPublished,
    aliases: aliasRows.map((a) => a.alias),
    cover_thumb_url: cover ? `/api/uploads/${cover.thumbPath}` : null,
    photo_count: photoRows.length,
    photos: photoRows.map((p) => ({
      id: p.id,
      url: `/api/uploads/${p.filePath}`,
      thumb_url: `/api/uploads/${p.thumbPath}`,
      width: p.width,
      height: p.height,
      blur_data_url: p.blurDataUrl,
      caption: p.caption,
      sort_order: p.sortOrder,
      is_cover: p.isCover,
    })),
  };
}
