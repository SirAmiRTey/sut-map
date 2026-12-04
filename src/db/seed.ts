import fs from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db, sqlClient } from './index';
import { categories, locationAliases, locations } from './schema';
import { compactSearchText, normalizeSearchText } from '../lib/persian-normalize';

try {
  process.loadEnvFile?.(path.resolve(process.cwd(), '.env'));
} catch {
  // .env may not exist in Docker/CI
}

interface SeedFile {
  meta: {
    totalCategories: number;
    totalLocations: number;
  };
  categories: Array<{
    slug: string;
    name_fa: string;
    default_icon_key: string;
    default_color: string;
    sort_order: number;
  }>;
  locations: Array<{
    slug: string;
    official_name: string;
    pdf_code: string | null;
    grid_ref: string | null;
    category_slug: string;
    x_norm: number;
    y_norm: number;
    icon_key: string;
    blip_color: string;
    min_zoom_tier: number;
    priority: number;
    description: string | null;
    is_published: boolean;
    aliases: string[];
  }>;
}

async function seed() {
  const seedPath = path.resolve(process.cwd(), 'data/official-map-seed.json');
  const raw = await fs.readFile(seedPath, 'utf-8');
  const data = JSON.parse(raw) as SeedFile;

  let aliasCount = 0;

  await db.transaction(async (tx) => {
    for (const cat of data.categories) {
      await tx
        .insert(categories)
        .values({
          slug: cat.slug,
          nameFa: cat.name_fa,
          defaultIconKey: cat.default_icon_key,
          defaultColor: cat.default_color,
          sortOrder: cat.sort_order,
        })
        .onConflictDoNothing({ target: categories.slug });
    }

    const allCats = await tx.select().from(categories);
    const catIdBySlug = new Map(allCats.map((c) => [c.slug, c.id]));

    for (const loc of data.locations) {
      const catId = catIdBySlug.get(loc.category_slug);
      if (!catId) {
        throw new Error(`Missing category ${loc.category_slug} for ${loc.slug}`);
      }
      await tx
        .insert(locations)
        .values({
          slug: loc.slug,
          officialName: loc.official_name,
          normalizedOfficialName: normalizeSearchText(loc.official_name),
          compactOfficialName: compactSearchText(loc.official_name),
          pdfCode: loc.pdf_code,
          gridRef: loc.grid_ref,
          categoryId: catId,
          xNorm: loc.x_norm,
          yNorm: loc.y_norm,
          iconKey: loc.icon_key,
          blipColor: loc.blip_color,
          minZoomTier: loc.min_zoom_tier,
          priority: loc.priority,
          description: loc.description,
          isPublished: loc.is_published,
        })
        .onConflictDoNothing({ target: locations.slug });

      if (loc.aliases && loc.aliases.length > 0) {
        const [locRow] = await tx
          .select({ id: locations.id })
          .from(locations)
          .where(eq(locations.slug, loc.slug))
          .limit(1);
        if (locRow) {
          for (const alias of loc.aliases) {
            const clean = alias.trim();
            if (!clean) continue;
            await tx
              .insert(locationAliases)
              .values({
                locationId: locRow.id,
                alias: clean,
                normalizedAlias: normalizeSearchText(clean),
                compactAlias: compactSearchText(clean),
              })
              .onConflictDoNothing();
            aliasCount++;
          }
        }
      }
    }
  });

  console.log(
    `Seed complete (idempotent): ${data.categories.length} categories, ${data.locations.length} locations, ${aliasCount} aliases processed.`,
  );
  await sqlClient.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
