import React, { useMemo, useRef } from 'react';
import mapMeta from '../../../public/map-assets/map-meta.json';

interface TileLayerProps {
  active: boolean;
  viewportRectNorm: { minX: number; maxX: number; minY: number; maxY: number } | null;
}

const W_CANON = mapMeta.canonicalWidth;
const H_CANON = mapMeta.canonicalHeight;

export function TileLayer({ active, viewportRectNorm }: TileLayerProps) {
  const seenKeysRef = useRef<Set<string>>(new Set());

  const mountedTiles = useMemo(() => {
    if (!active && seenKeysRef.current.size === 0) return [];
    if (active) {
      const rect = viewportRectNorm ?? { minX: 0, maxX: 1, minY: 0, maxY: 1 };
      const minPxX = (rect.minX - 0.15) * W_CANON;
      const maxPxX = (rect.maxX + 0.15) * W_CANON;
      const minPxY = (rect.minY - 0.15) * H_CANON;
      const maxPxY = (rect.maxY + 0.15) * H_CANON;

      for (const t of mapMeta.tiles) {
        const left = t.x / 2;
        const top = t.y / 2;
        const right = left + t.w / 2;
        const bottom = top + t.h / 2;
        if (left >= W_CANON || top >= H_CANON) continue;
        if (!(right < minPxX || left > maxPxX || bottom < minPxY || top > maxPxY)) {
          seenKeysRef.current.add(`${t.row}-${t.col}`);
        }
      }
    }

    return mapMeta.tiles.filter((t) => seenKeysRef.current.has(`${t.row}-${t.col}`));
  }, [active, viewportRectNorm]);

  if (mountedTiles.length === 0) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
      style={{ display: active ? 'block' : 'none' }}
      aria-hidden="true"
    >
      {mountedTiles.map((tile) => (
        <img
          key={`${tile.row}-${tile.col}`}
          src={tile.src}
          alt=""
          width={tile.w}
          height={tile.h}
          decoding="async"
          draggable={false}
          className="pointer-events-none absolute select-none"
          style={{
            left: `${tile.x / 2}px`,
            top: `${tile.y / 2}px`,
            width: `${tile.w / 2}px`,
            height: `${tile.h / 2}px`,
          }}
        />
      ))}
    </div>
  );
}
