import { NextRequest, NextResponse } from 'next/server';
import { eq, ilike, sql } from 'drizzle-orm';
import { db } from '@/db';
import { categories, locationAliases, locations } from '@/db/schema';
import {
  compactSearchText,
  normalizeSearchText,
  scoreLocationMatch,
} from '@/lib/persian-normalize';

export const dynamic = 'force-dynamic';

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function GET(req: NextRequest) {
  try {
    const rawQ = req.nextUrl.searchParams.get('q') ?? '';
    const trimmed = rawQ.slice(0, 120).trim();
    if (!trimmed) {
      return NextResponse.json({ locations: [] }, { status: 200 });
    }

    const qNorm = normalizeSearchText(trimmed);
    const qCompact = compactSearchText(trimmed);
    if (!qNorm && !qCompact) {
      return NextResponse.json({ locations: [] }, { status: 200 });
    }

    const escapedNorm = escapeLikePattern(qNorm);
    const escapedCompact = escapeLikePattern(qCompact);
    const likePattern = `%${escapedNorm}%`;
    const compactLike = `%${escapedCompact}%`;
    const useTrgm = qCompact.length >= 3;

    // Fetch candidate published locations matching via ILIKE/prefix or pg_trgm similarity
    const candidateRows = await db
      .select({
        id: locations.id,
        slug: locations.slug,
        officialName: locations.officialName,
        pdfCode: locations.pdfCode,
        gridRef: locations.gridRef,
        categoryId: locations.categoryId,
        xNorm: locations.xNorm,
        yNorm: locations.yNorm,
        iconKey: locations.iconKey,
        blipColor: locations.blipColor,
        minZoomTier: locations.minZoomTier,
        priority: locations.priority,
        categoryNameFa: categories.nameFa,
        categorySlug: categories.slug,
        categoryDefaultColor: categories.defaultColor,
      })
      .from(locations)
      .innerJoin(categories, eq(locations.categoryId, categories.id))
      .leftJoin(locationAliases, eq(locationAliases.locationId, locations.id))
      .where(
        sql`${locations.isPublished} = TRUE AND (
          ${ilike(locations.pdfCode, `${escapedCompact}%`)}
          OR ${ilike(locations.pdfCode, `%${escapedCompact}%`)}
          OR ${ilike(locations.normalizedOfficialName, likePattern)}
          OR ${ilike(locations.compactOfficialName, compactLike)}
          OR ${ilike(locationAliases.normalizedAlias, likePattern)}
          OR ${ilike(locationAliases.compactAlias, compactLike)}
          ${
            useTrgm
              ? sql`OR similarity(${locations.compactOfficialName}, ${qCompact}) > 0.18
                    OR similarity(${locationAliases.compactAlias}, ${qCompact}) > 0.18`
              : sql``
          }
        )`,
      )
      .limit(120);

    // Deduplicate candidate IDs
    const uniqueCandidates = new Map<number, (typeof candidateRows)[number]>();
    for (const r of candidateRows) {
      if (!uniqueCandidates.has(r.id)) {
        uniqueCandidates.set(r.id, r);
      }
    }

    const candidateIds = Array.from(uniqueCandidates.keys());
    const aliasesMap = new Map<number, string[]>();
    if (candidateIds.length > 0) {
      const aliasRows = await db
        .select()
        .from(locationAliases)
        .where(sql`${locationAliases.locationId} IN (${sql.join(candidateIds.map((id) => sql`${id}`), sql`, `)})`);
      for (const a of aliasRows) {
        const list = aliasesMap.get(a.locationId) ?? [];
        list.push(a.alias);
        aliasesMap.set(a.locationId, list);
      }
    }

    const scored = [];
    for (const row of uniqueCandidates.values()) {
      const aliases = aliasesMap.get(row.id) ?? [];
      const match = scoreLocationMatch(trimmed, {
        id: row.id,
        slug: row.slug,
        official_name: row.officialName,
        pdf_code: row.pdfCode,
        grid_ref: row.gridRef,
        aliases,
      });

      const finalScore = match ? match.score + row.priority * 0.1 : 100 + row.priority * 0.1;
      scored.push({
        id: row.id,
        slug: row.slug,
        official_name: row.officialName,
        pdf_code: row.pdfCode,
        grid_ref: row.gridRef,
        category_id: row.categoryId,
        category_slug: row.categorySlug,
        category_name_fa: row.categoryNameFa,
        x_norm: row.xNorm,
        y_norm: row.yNorm,
        icon_key: row.iconKey,
        blip_color: row.categoryDefaultColor ?? row.blipColor,
        min_zoom_tier: row.minZoomTier,
        priority: row.priority,
        aliases,
        matchedAlias: match?.matchedAlias ?? null,
        matchType: match?.matchType ?? 'fuzzy',
        _score: finalScore,
      });
    }

    // Fallback: if pg_trgm returned 0 because of multi-word tokens or subtle typos,
    // score across published locations in memory (capped to avoid unbounded DB/CPU DoS)
    if (scored.length === 0 && qCompact.length >= 2) {
      const allPub = await db
        .select({
          id: locations.id,
          slug: locations.slug,
          officialName: locations.officialName,
          pdfCode: locations.pdfCode,
          gridRef: locations.gridRef,
          categoryId: locations.categoryId,
          xNorm: locations.xNorm,
          yNorm: locations.yNorm,
          iconKey: locations.iconKey,
          blipColor: locations.blipColor,
          minZoomTier: locations.minZoomTier,
          priority: locations.priority,
          categoryNameFa: categories.nameFa,
          categorySlug: categories.slug,
          categoryDefaultColor: categories.defaultColor,
        })
        .from(locations)
        .innerJoin(categories, eq(locations.categoryId, categories.id))
        .where(eq(locations.isPublished, true))
        .limit(300);

      const allAliasesMap = new Map<number, string[]>();
      if (allPub.length > 0) {
        const pubIds = allPub.map((r) => r.id);
        const allAliases = await db
          .select()
          .from(locationAliases)
          .where(sql`${locationAliases.locationId} IN (${sql.join(pubIds.map((id) => sql`${id}`), sql`, `)})`);
        for (const a of allAliases) {
          const list = allAliasesMap.get(a.locationId) ?? [];
          list.push(a.alias);
          allAliasesMap.set(a.locationId, list);
        }
      }

      for (const row of allPub) {
        const aliases = allAliasesMap.get(row.id) ?? [];
        const match = scoreLocationMatch(trimmed, {
          id: row.id,
          slug: row.slug,
          official_name: row.officialName,
          pdf_code: row.pdfCode,
          grid_ref: row.gridRef,
          aliases,
        });
        if (match) {
          scored.push({
            id: row.id,
            slug: row.slug,
            official_name: row.officialName,
            pdf_code: row.pdfCode,
            grid_ref: row.gridRef,
            category_id: row.categoryId,
            category_slug: row.categorySlug,
            category_name_fa: row.categoryNameFa,
            x_norm: row.xNorm,
            y_norm: row.yNorm,
            icon_key: row.iconKey,
            blip_color: row.categoryDefaultColor ?? row.blipColor,
            min_zoom_tier: row.minZoomTier,
            priority: row.priority,
            aliases,
            matchedAlias: match.matchedAlias,
            matchType: match.matchType,
            _score: match.score + row.priority * 0.1,
          });
        }
      }
    }

    scored.sort((a, b) => b._score - a._score || b.priority - a.priority || a.id - b.id);
    const results = scored.slice(0, 30).map(({ _score, ...rest }) => {
      void _score;
      return rest;
    });

    return NextResponse.json({ locations: results }, { status: 200 });
  } catch (err) {
    console.error('GET /api/locations error:', err);
    return NextResponse.json({ error: 'خطا در جست‌وجو' }, { status: 500 });
  }
}
