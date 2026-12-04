import mapMeta from '../../public/map-assets/map-meta.json';
import type { PublicLocationDTO } from './map-data';

export const W_CANON = mapMeta.canonicalWidth; // 1814
export const H_CANON = mapMeta.canonicalHeight; // 2871
export const CLUSTER_RADIUS_PX = 20;
export const MAX_DOM_PINS = 60;

export function getClusterRadiusForScale(scale: number): number {
  if (scale < 1.15) return 26;
  if (scale >= 1.8) return 17;
  return 21;
}

export function getSectorForNorm(xNorm: number, yNorm: number): string {
  const { cols, rows } = mapMeta.sectorGrid;
  const x = Math.min(1, Math.max(0, Number.isFinite(xNorm) ? xNorm : 0.5));
  const y = Math.min(1, Math.max(0, Number.isFinite(yNorm) ? yNorm : 0.5));

  let colLabel = cols[cols.length - 1].label;
  for (const c of cols) {
    if (x <= c.x1Norm) {
      colLabel = c.label;
      break;
    }
  }
  if (x < cols[0].x0Norm) colLabel = cols[0].label;

  let rowLabel = rows[rows.length - 1].label;
  for (const r of rows) {
    if (y <= r.y1Norm) {
      rowLabel = r.label;
      break;
    }
  }
  if (y < rows[0].y0Norm) rowLabel = rows[0].label;

  return `${rowLabel}${colLabel}`;
}

export interface RenderedPinNode {
  kind: 'pin';
  location: PublicLocationDTO;
  showLabel: boolean;
}

export interface RenderedClusterNode {
  kind: 'cluster';
  id: string;
  x_norm: number;
  y_norm: number;
  count: number;
  locations: PublicLocationDTO[];
  isCoLocated: boolean;
}

export type MapRenderNode = RenderedPinNode | RenderedClusterNode;

export interface DeclutterParams {
  locations: PublicLocationDTO[];
  scale: number;
  stageScreenScale: number; // total px per canonical unit = baseFitScale * scale
  viewportRectNorm: { minX: number; maxX: number; minY: number; maxY: number } | null;
  activeCategorySlug: string | null;
  selectedSlug: string | null;
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function boxesOverlap(a: Box, b: Box): boolean {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

export function computeDeclutteredNodes({
  locations,
  scale,
  stageScreenScale,
  viewportRectNorm,
  activeCategorySlug,
  selectedSlug,
}: DeclutterParams): MapRenderNode[] {
  // 1. All published locations participate at all zoom levels (landmarks prioritized in clustering)
  //    so zoomed-out users immediately see full campus coverage instead of hidden blind spots.
  const eligible = activeCategorySlug
    ? locations.filter((loc) => loc.slug === selectedSlug || loc.category_slug === activeCategorySlug)
    : locations;

  // 2. Viewport Culling (with generous margin so pins near edges don't pop)
  const inView = viewportRectNorm
    ? eligible.filter((loc) => {
        if (loc.slug === selectedSlug) return true;
        return (
          loc.x_norm >= viewportRectNorm.minX - 0.12 &&
          loc.x_norm <= viewportRectNorm.maxX + 0.12 &&
          loc.y_norm >= viewportRectNorm.minY - 0.12 &&
          loc.y_norm <= viewportRectNorm.maxY + 0.12
        );
      })
    : eligible;

  // Sort by selection + tier asc (Tier 1 anchors first) + priority desc + id asc
  const sorted = [...inView].sort((a, b) => {
    if (a.slug === selectedSlug) return -1;
    if (b.slug === selectedSlug) return 1;
    return a.min_zoom_tier - b.min_zoom_tier || b.priority - a.priority || a.id - b.id;
  });

  const pxPerNormX = W_CANON * stageScreenScale;
  const pxPerNormY = H_CANON * stageScreenScale;

  // 3. Screen-Space Greedy Clustering (adaptive radius by zoom scale)
  // Keep selected pin separate so it always displays its lock-on reticle & pulse
  const selectedLoc = sorted.find((l) => l.slug === selectedSlug) ?? null;
  const toCluster = sorted.filter((l) => l.slug !== selectedSlug);
  const clusterRadius = getClusterRadiusForScale(scale);

  const clusters: Array<{
    sumX: number;
    sumY: number;
    cx: number;
    cy: number;
    items: PublicLocationDTO[];
  }> = [];

  for (const loc of toCluster) {
    const sx = loc.x_norm * pxPerNormX;
    const sy = loc.y_norm * pxPerNormY;

    let bestCluster: (typeof clusters)[number] | null = null;
    let bestDistSq = clusterRadius * clusterRadius;

    for (const c of clusters) {
      const dx = sx - c.cx;
      const dy = sy - c.cy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestDistSq) {
        bestDistSq = d2;
        bestCluster = c;
      }
    }

    if (bestCluster) {
      bestCluster.items.push(loc);
      bestCluster.sumX += loc.x_norm;
      bestCluster.sumY += loc.y_norm;
      const n = bestCluster.items.length;
      const avgX = bestCluster.sumX / n;
      const avgY = bestCluster.sumY / n;
      bestCluster.cx = avgX * pxPerNormX;
      bestCluster.cy = avgY * pxPerNormY;
    } else {
      clusters.push({
        sumX: loc.x_norm,
        sumY: loc.y_norm,
        cx: sx,
        cy: sy,
        items: [loc],
      });
    }
  }

  // Convert to render nodes & enforce <= 60 DOM nodes cap
  const rawNodes: MapRenderNode[] = [];
  if (selectedLoc) {
    rawNodes.push({ kind: 'pin', location: selectedLoc, showLabel: true });
  }

  for (const c of clusters) {
    if (c.items.length === 1) {
      rawNodes.push({ kind: 'pin', location: c.items[0], showLabel: false });
    } else {
      const n = c.items.length;
      const avgX = c.sumX / n;
      const avgY = c.sumY / n;
      // Co-located if all items are within ~0.004 norm distance (~7px canonical)
      let maxCanonDistSq = 0;
      for (let i = 1; i < n; i++) {
        const dx = (c.items[i].x_norm - c.items[0].x_norm) * W_CANON;
        const dy = (c.items[i].y_norm - c.items[0].y_norm) * H_CANON;
        maxCanonDistSq = Math.max(maxCanonDistSq, dx * dx + dy * dy);
      }
      rawNodes.push({
        kind: 'cluster',
        id: `cluster-${c.items[0].slug}-${n}`,
        x_norm: avgX,
        y_norm: avgY,
        count: n,
        locations: c.items,
        isCoLocated: maxCanonDistSq <= 144, // <= 12 canonical px
      });
    }
  }

  const capped = rawNodes.slice(0, MAX_DOM_PINS);

  const estimateLabelBox = (
    sx: number,
    sy: number,
    officialName: string,
    padX = 6,
    padY = 4,
  ): Box => {
    const labelW = Math.min(206, Math.max(70, officialName.length * 8.2 + 24));
    return {
      left: sx - labelW / 2 - padX,
      right: sx + labelW / 2 + padX,
      top: sy + 13 - padY,
      bottom: sy + 42 + padY,
    };
  };

  // 4. AABB Label Culling:
  //    - Selected pin always displays label
  //    - Zoomed in (scale >= 1.5): fill non-colliding labels across viewport
  //    - Overview / Zoomed out (scale < 1.5): show up to 7 spaced flagship landmark labels (priority >= 80) or 10 in active category
  const placedBoxes: Box[] = [];
  if (selectedLoc) {
    const sx = selectedLoc.x_norm * pxPerNormX;
    const sy = selectedLoc.y_norm * pxPerNormY;
    placedBoxes.push(estimateLabelBox(sx, sy, selectedLoc.official_name));
  }

  const isOverview = scale < 1.5;
  const overviewLimit = activeCategorySlug ? 10 : 7;
  let overviewPlaced = 0;

  for (const node of capped) {
    if (node.kind !== 'pin') continue;
    if (node.location.slug === selectedSlug) {
      node.showLabel = true;
      continue;
    }
    if (isOverview) {
      if (overviewPlaced >= overviewLimit) continue;
      if (!activeCategorySlug && node.location.priority < 80) continue;
    }
    const sx = node.location.x_norm * pxPerNormX;
    const sy = node.location.y_norm * pxPerNormY;
    const box = estimateLabelBox(
      sx,
      sy,
      node.location.official_name,
      isOverview ? 12 : 6,
      isOverview ? 8 : 4,
    );
    const collides = placedBoxes.some((b) => boxesOverlap(box, b));
    if (!collides) {
      node.showLabel = true;
      placedBoxes.push(box);
      if (isOverview) overviewPlaced += 1;
    }
  }

  return capped;
}
