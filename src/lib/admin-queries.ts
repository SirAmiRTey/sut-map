import { asc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { categories, locationAliases, locationPhotos, locations } from '@/db/schema';
import mapMeta from '../../public/map-assets/map-meta.json';

export function inferGridRef(xNorm: number, yNorm: number): string {
  const { cols, rows } = mapMeta.sectorGrid;
  let colLabel = cols[cols.length - 1].label;
  for (const c of cols) {
    if (xNorm <= c.x1Norm) {
      colLabel = c.label;
      break;
    }
  }
  if (xNorm < cols[0].x0Norm) colLabel = cols[0].label;

  let rowLabel = rows[rows.length - 1].label;
  for (const r of rows) {
    if (yNorm <= r.y1Norm) {
      rowLabel = r.label;
      break;
    }
  }
  if (yNorm < rows[0].y0Norm) rowLabel = rows[0].label;

  return `${rowLabel}${colLabel}`;
}

export interface AdminAliasDTO {
  id: number;
  alias: string;
  normalized_alias: string;
}

export interface AdminPhotoDTO {
  id: number;
  file_path: string;
  thumb_path: string;
  url: string;
  thumb_url: string;
  width: number;
  height: number;
  blur_data_url: string;
  caption: string | null;
  sort_order: number;
  is_cover: boolean;
}

export interface AdminLocationDTO {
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
  updated_by_admin_id: number | null;
  updated_at: string;
  aliases: AdminAliasDTO[];
  photos: AdminPhotoDTO[];
}

export async function getAllAdminLocations(): Promise<AdminLocationDTO[]> {
  const catRows = await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id));
  const catMap = new Map(catRows.map((c) => [c.id, c]));

  const locRows = await db.select().from(locations).orderBy(asc(locations.id));
  const aliasRows = await db.select().from(locationAliases).orderBy(asc(locationAliases.id));
  const photoRows = await db
    .select()
    .from(locationPhotos)
    .orderBy(asc(locationPhotos.sortOrder), asc(locationPhotos.id));

  const aliasesByLoc = new Map<number, AdminAliasDTO[]>();
  for (const a of aliasRows) {
    const arr = aliasesByLoc.get(a.locationId) ?? [];
    arr.push({ id: a.id, alias: a.alias, normalized_alias: a.normalizedAlias });
    aliasesByLoc.set(a.locationId, arr);
  }

  const photosByLoc = new Map<number, AdminPhotoDTO[]>();
  for (const p of photoRows) {
    const arr = photosByLoc.get(p.locationId) ?? [];
    arr.push({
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
    });
    photosByLoc.set(p.locationId, arr);
  }

  return locRows.map((l) => {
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
      updated_by_admin_id: l.updatedByAdminId,
      updated_at: l.updatedAt.toISOString(),
      aliases: aliasesByLoc.get(l.id) ?? [],
      photos: photosByLoc.get(l.id) ?? [],
    };
  });
}

export async function getAdminLocationById(id: number): Promise<AdminLocationDTO | null> {
  const rows = await db.select().from(locations).where(eq(locations.id, id)).limit(1);
  if (rows.length === 0) return null;
  const l = rows[0];

  const [cat] = await db.select().from(categories).where(eq(categories.id, l.categoryId)).limit(1);
  const aliasRows = await db
    .select()
    .from(locationAliases)
    .where(eq(locationAliases.locationId, l.id))
    .orderBy(asc(locationAliases.id));
  const photoRows = await db
    .select()
    .from(locationPhotos)
    .where(eq(locationPhotos.locationId, l.id))
    .orderBy(asc(locationPhotos.sortOrder), asc(locationPhotos.id));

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
    updated_by_admin_id: l.updatedByAdminId,
    updated_at: l.updatedAt.toISOString(),
    aliases: aliasRows.map((a) => ({
      id: a.id,
      alias: a.alias,
      normalized_alias: a.normalizedAlias,
    })),
    photos: photoRows.map((p) => ({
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
  };
}
