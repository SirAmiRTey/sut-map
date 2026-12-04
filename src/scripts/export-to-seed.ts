import fs from 'node:fs/promises';
import path from 'node:path';
import { asc } from 'drizzle-orm';
import { db, sqlClient } from '../db';
import { categories, locationAliases, locations } from '../db/schema';

try {
  process.loadEnvFile?.(path.resolve(process.cwd(), '.env'));
} catch {
  // ignore
}

async function main() {
  const catRows = await db
    .select()
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.id));
  const catSlugById = new Map(catRows.map((c) => [c.id, c.slug]));

  const locRows = await db.select().from(locations).orderBy(asc(locations.id));
  const aliasRows = await db.select().from(locationAliases).orderBy(asc(locationAliases.id));

  const aliasesByLocId = new Map<number, string[]>();
  for (const a of aliasRows) {
    const arr = aliasesByLocId.get(a.locationId) ?? [];
    arr.push(a.alias);
    aliasesByLocId.set(a.locationId, arr);
  }

  const out = {
    meta: {
      source: 'curated-db-snapshot',
      totalCategories: catRows.length,
      totalLocations: locRows.length,
      totalAliases: aliasRows.length,
    },
    categories: catRows.map((c) => ({
      slug: c.slug,
      name_fa: c.nameFa,
      default_icon_key: c.defaultIconKey,
      default_color: c.defaultColor,
      sort_order: c.sortOrder,
    })),
    locations: locRows.map((l) => ({
      slug: l.slug,
      official_name: l.officialName,
      pdf_code: l.pdfCode,
      grid_ref: l.gridRef,
      category_slug: catSlugById.get(l.categoryId) ?? 'academic',
      x_norm: l.xNorm,
      y_norm: l.yNorm,
      icon_key: l.iconKey,
      blip_color: l.blipColor,
      min_zoom_tier: l.minZoomTier,
      priority: l.priority,
      description: l.description,
      is_published: l.isPublished,
      aliases: aliasesByLocId.get(l.id) ?? [],
    })),
  };

  const outPath = path.resolve(process.cwd(), 'data/official-map-seed.json');
  await fs.writeFile(outPath, `${JSON.stringify(out, null, 2)}\n`, 'utf-8');
  console.log(
    `Exported ${out.categories.length} categories, ${out.locations.length} locations, ${aliasRows.length} aliases -> data/official-map-seed.json`,
  );
  await sqlClient.end();
}

main().catch((err) => {
  console.error('db:sync-seed failed:', err);
  process.exit(1);
});
