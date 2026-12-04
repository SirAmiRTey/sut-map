import { describe, expect, it } from 'vitest';
import type { PublicLocationDTO } from '../map-data';
import { computeDeclutteredNodes, getClusterRadiusForScale } from '../map-geometry';

function makeLoc(overrides: Partial<PublicLocationDTO> & { id: number; slug: string }): PublicLocationDTO {
  return {
    official_name: overrides.official_name ?? `مکان ${overrides.id}`,
    pdf_code: overrides.pdf_code ?? null,
    grid_ref: overrides.grid_ref ?? 'D3',
    category_id: overrides.category_id ?? 1,
    category_slug: overrides.category_slug ?? 'academic',
    category_name_fa: overrides.category_name_fa ?? 'دانشکده‌ها',
    x_norm: overrides.x_norm ?? 0.5,
    y_norm: overrides.y_norm ?? 0.5,
    icon_key: overrides.icon_key ?? 'mission_letter',
    blip_color: overrides.blip_color ?? '#FFD166',
    min_zoom_tier: overrides.min_zoom_tier ?? 1,
    priority: overrides.priority ?? 85,
    description: null,
    is_published: true,
    aliases: [],
    cover_thumb_url: null,
    photo_count: 0,
    ...overrides,
  };
}

describe('map-geometry zoom-out & decluttering', () => {
  it('uses wider cluster radius when zoomed out and tighter radius when zoomed in', () => {
    expect(getClusterRadiusForScale(0.95)).toBeGreaterThan(getClusterRadiusForScale(1.5));
    expect(getClusterRadiusForScale(1.5)).toBeGreaterThan(getClusterRadiusForScale(2.2));
  });

  it('shows up to 7 spaced flagship landmark labels at overview zoom (1.0x)', () => {
    const locations = Array.from({ length: 12 }, (_, idx) =>
      makeLoc({
        id: idx + 1,
        slug: `loc-${idx + 1}`,
        official_name: `ساختمان شماره ${idx + 1}`,
        x_norm: 0.12 + (idx % 3) * 0.34,
        y_norm: 0.1 + Math.floor(idx / 3) * 0.24,
        priority: 95 - idx,
      }),
    );

    const nodes = computeDeclutteredNodes({
      locations,
      scale: 1.0,
      stageScreenScale: 0.32,
      viewportRectNorm: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
      activeCategorySlug: null,
      selectedSlug: null,
    });

    const labeled = nodes.filter((n) => n.kind === 'pin' && n.showLabel);
    expect(labeled.length).toBeGreaterThan(0);
    expect(labeled.length).toBeLessThanOrEqual(7);
  });

  it('clusters adjacent zoomed-out pins cleanly', () => {
    const locations = [
      makeLoc({ id: 1, slug: 'a', x_norm: 0.5, y_norm: 0.5, priority: 90 }),
      makeLoc({ id: 2, slug: 'b', x_norm: 0.505, y_norm: 0.505, priority: 85 }),
    ];

    const nodes = computeDeclutteredNodes({
      locations,
      scale: 1.0,
      stageScreenScale: 0.25,
      viewportRectNorm: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
      activeCategorySlug: null,
      selectedSlug: null,
    });

    expect(nodes).toHaveLength(1);
    expect(nodes[0].kind).toBe('cluster');
    if (nodes[0].kind === 'cluster') {
      expect(nodes[0].count).toBe(2);
    }
  });

  it('includes Tier 2 and Tier 3 locations at 1.0x overview so no marked POI is hidden', () => {
    const locations = [
      makeLoc({ id: 1, slug: 'landmark', min_zoom_tier: 1, x_norm: 0.2, y_norm: 0.2 }),
      makeLoc({ id: 2, slug: 'cafe', min_zoom_tier: 2, x_norm: 0.5, y_norm: 0.5 }),
      makeLoc({ id: 3, slug: 'atm', min_zoom_tier: 3, x_norm: 0.8, y_norm: 0.8 }),
    ];

    const nodes = computeDeclutteredNodes({
      locations,
      scale: 1.0,
      stageScreenScale: 0.3,
      viewportRectNorm: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
      activeCategorySlug: null,
      selectedSlug: null,
    });

    expect(nodes).toHaveLength(3);
  });
});
