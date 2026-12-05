'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';
import mapMeta from '../../../public/map-assets/map-meta.json';

export interface TilePyramidCanvasHandle {
  syncTransform: (posX: number, posY: number, scale: number) => void;
}

export interface TilePyramidCanvasProps {
  viewportW: number;
  viewportH: number;
  baseFitScale: number;
  className?: string;
}

interface RawTileMeta {
  row: number;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  src: string;
}

interface CanonTile {
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
}

const W_CANON = mapMeta.canonicalWidth;
const H_CANON = mapMeta.canonicalHeight;

const LOD1_MIN_SCALE = 1.25;
const LOD2_MIN_SCALE = 2.4;
const VIEWPORT_PREFETCH_MARGIN = 0.12;
const MAX_CACHE_ENTRIES = 120;
const MAX_CONCURRENT_LOADS = 8;
const FAILED_RETRY_COOLDOWN_MS = 5000;

function toCanonTiles(raw: RawTileMeta[], divisor: number): CanonTile[] {
  const result: CanonTile[] = [];
  for (const t of raw) {
    const x = t.x / divisor;
    const y = t.y / divisor;
    if (x >= W_CANON || y >= H_CANON) continue;
    const w = t.w / divisor;
    const h = t.h / divisor;
    result.push({
      src: t.src,
      x,
      y,
      w,
      h,
      right: x + w,
      bottom: y + h,
      cx: x + w * 0.5,
      cy: y + h * 0.5,
    });
  }
  return result;
}

const TILES_2X: CanonTile[] = toCanonTiles((mapMeta.tiles ?? []) as RawTileMeta[], 2);
const TILES_4X: CanonTile[] = toCanonTiles(
  ((mapMeta as { tiles4x?: RawTileMeta[] }).tiles4x ?? []) as RawTileMeta[],
  4,
);

function getCachedImage(
  cache: Map<string, HTMLImageElement>,
  src: string,
): HTMLImageElement | undefined {
  const img = cache.get(src);
  if (img !== undefined) {
    cache.delete(src);
    cache.set(src, img);
  }
  return img;
}

function setCachedImage(
  cache: Map<string, HTMLImageElement>,
  src: string,
  img: HTMLImageElement,
): void {
  if (cache.has(src)) {
    cache.delete(src);
  }
  cache.set(src, img);
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

function tilesOverlap(a: CanonTile, b: CanonTile): boolean {
  return !(a.right <= b.x || a.x >= b.right || a.bottom <= b.y || a.y >= b.bottom);
}

export const TilePyramidCanvas = forwardRef<TilePyramidCanvasHandle, TilePyramidCanvasProps>(
  function TilePyramidCanvas({ viewportW, viewportH, baseFitScale, className = '' }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const propsRef = useRef({ viewportW, viewportH, baseFitScale });
    propsRef.current = { viewportW, viewportH, baseFitScale };

    const transformRef = useRef({ posX: 0, posY: 0, scale: 1 });
    const cacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
    const inFlightRef = useRef<Map<string, HTMLImageElement>>(new Map());
    const failedRef = useRef<Map<string, number>>(new Map());
    const baseImgRef = useRef<HTMLImageElement | null>(null);
    const redrawRafRef = useRef<number | null>(null);
    const pumpRafRef = useRef<number | null>(null);

    const drawAndFetchRef = useRef<() => void>(() => {});

    const scheduleRedraw = useCallback(() => {
      if (redrawRafRef.current !== null) return;
      redrawRafRef.current = requestAnimationFrame(() => {
        redrawRafRef.current = null;
        drawAndFetchRef.current();
      });
    }, []);

    const schedulePump = useCallback(() => {
      if (pumpRafRef.current !== null) return;
      pumpRafRef.current = requestAnimationFrame(() => {
        pumpRafRef.current = null;
        drawAndFetchRef.current();
      });
    }, []);

    const startImageLoad = useCallback(
      (src: string) => {
        if (
          inFlightRef.current.size >= MAX_CONCURRENT_LOADS ||
          inFlightRef.current.has(src) ||
          cacheRef.current.has(src)
        ) {
          return;
        }
        const failedAt = failedRef.current.get(src);
        if (failedAt !== undefined && performance.now() - failedAt < FAILED_RETRY_COOLDOWN_MS) {
          return;
        }

        const img = new Image();
        img.decoding = 'async';
        inFlightRef.current.set(src, img);

        const finishSuccess = () => {
          inFlightRef.current.delete(src);
          failedRef.current.delete(src);
          setCachedImage(cacheRef.current, src, img);
          scheduleRedraw();
        };

        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().then(finishSuccess, finishSuccess);
          } else {
            finishSuccess();
          }
        };

        img.onerror = () => {
          inFlightRef.current.delete(src);
          failedRef.current.set(src, performance.now());
          schedulePump();
        };

        img.src = src;
      },
      [schedulePump, scheduleRedraw],
    );

    const drawAndFetch = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { viewportW: vw, viewportH: vh, baseFitScale: bfs } = propsRef.current;
      const { posX, posY, scale } = transformRef.current;

      const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 3) : 1;
      const targetW = Math.max(1, Math.round(vw * dpr));
      const targetH = Math.max(1, Math.round(vh * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (scale < LOD1_MIN_SCALE || bfs <= 0 || vw <= 0 || vh <= 0) {
        return;
      }

      const s = bfs * scale;
      const stageW = W_CANON * s;
      const stageH = H_CANON * s;

      const minCanonX = (-vw * VIEWPORT_PREFETCH_MARGIN - posX) / s;
      const maxCanonX = (vw * (1 + VIEWPORT_PREFETCH_MARGIN) - posX) / s;
      const minCanonY = (-vh * VIEWPORT_PREFETCH_MARGIN - posY) / s;
      const maxCanonY = (vh * (1 + VIEWPORT_PREFETCH_MARGIN) - posY) / s;
      const centerCanonX = (vw * 0.5 - posX) / s;
      const centerCanonY = (vh * 0.5 - posY) / s;

      const use4x = scale >= LOD2_MIN_SCALE && TILES_4X.length > 0;
      const cache = cacheRef.current;

      const vis2x: CanonTile[] = [];
      for (const t of TILES_2X) {
        if (
          t.right >= minCanonX &&
          t.x <= maxCanonX &&
          t.bottom >= minCanonY &&
          t.y <= maxCanonY
        ) {
          vis2x.push(t);
        }
      }

      const vis4x: CanonTile[] = [];
      if (use4x) {
        for (const t of TILES_4X) {
          if (
            t.right >= minCanonX &&
            t.x <= maxCanonX &&
            t.bottom >= minCanonY &&
            t.y <= maxCanonY
          ) {
            vis4x.push(t);
          }
        }
      }

      const missing2x: CanonTile[] = [];
      const missing4x: CanonTile[] = [];

      let needsBaseFallback = false;
      if (use4x) {
        for (const t4 of vis4x) {
          if (!cache.has(t4.src)) {
            missing4x.push(t4);
          }
        }
        for (const t2 of vis2x) {
          const hasMissingChild = missing4x.some((t4) => tilesOverlap(t2, t4));
          if (hasMissingChild && !cache.has(t2.src)) {
            missing2x.push(t2);
            needsBaseFallback = true;
          }
        }
      } else {
        for (const t2 of vis2x) {
          if (!cache.has(t2.src)) {
            missing2x.push(t2);
            needsBaseFallback = true;
          }
        }
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.beginPath();
      ctx.rect(posX, posY, stageW, stageH);
      ctx.clip();

      // 1) Base-1024 fallback underneath if any higher-LOD tiles are still loading
      const baseImg = baseImgRef.current;
      if (needsBaseFallback && baseImg && baseImg.complete && baseImg.naturalWidth > 0) {
        ctx.drawImage(baseImg, posX, posY, stageW, stageH);
      }

      // 2) Draw 2x tiles (always when in LOD1, or underneath loading 4x tiles in LOD2)
      for (const t2 of vis2x) {
        const img = getCachedImage(cache, t2.src);
        if (img) {
          ctx.drawImage(img, posX + t2.x * s, posY + t2.y * s, t2.w * s, t2.h * s);
        }
      }

      // 3) Draw 4x tiles on top when in LOD2
      if (use4x) {
        for (const t4 of vis4x) {
          const img = getCachedImage(cache, t4.src);
          if (img) {
            ctx.drawImage(img, posX + t4.x * s, posY + t4.y * s, t4.w * s, t4.h * s);
          }
        }
      }

      ctx.restore();

      // 4) Queue visible missing tiles closest to viewport center (2x fallback first, then 4x)
      if (inFlightRef.current.size < MAX_CONCURRENT_LOADS) {
        const distSq = (t: CanonTile) => {
          const dx = t.cx - centerCanonX;
          const dy = t.cy - centerCanonY;
          return dx * dx + dy * dy;
        };

        if (missing2x.length > 0) {
          missing2x.sort((a, b) => distSq(a) - distSq(b));
          for (const t2 of missing2x) {
            if (inFlightRef.current.size >= MAX_CONCURRENT_LOADS) break;
            startImageLoad(t2.src);
          }
        }

        if (missing4x.length > 0 && inFlightRef.current.size < MAX_CONCURRENT_LOADS) {
          missing4x.sort((a, b) => distSq(a) - distSq(b));
          for (const t4 of missing4x) {
            if (inFlightRef.current.size >= MAX_CONCURRENT_LOADS) break;
            startImageLoad(t4.src);
          }
        }
      }
    }, [startImageLoad]);

    drawAndFetchRef.current = drawAndFetch;

    // Preload base-1024 once on mount so fallback draws instantaneously on zoom
    useEffect(() => {
      const base = new Image();
      base.decoding = 'async';
      const markReady = () => {
        baseImgRef.current = base;
        if (transformRef.current.scale >= LOD1_MIN_SCALE) {
          scheduleRedraw();
        }
      };
      base.onload = () => {
        if (typeof base.decode === 'function') {
          base.decode().then(markReady, markReady);
        } else {
          markReady();
        }
      };
      base.src = mapMeta.baseImage?.src ?? '/map-assets/base-1024.webp';

      const inFlight = inFlightRef.current;
      return () => {
        if (redrawRafRef.current !== null) cancelAnimationFrame(redrawRafRef.current);
        if (pumpRafRef.current !== null) cancelAnimationFrame(pumpRafRef.current);
        inFlight.clear();
      };
    }, [scheduleRedraw]);

    useLayoutEffect(() => {
      drawAndFetch();
    }, [viewportW, viewportH, baseFitScale, drawAndFetch]);

    useImperativeHandle(
      ref,
      () => ({
        syncTransform: (posX: number, posY: number, scale: number) => {
          transformRef.current = { posX, posY, scale };
          drawAndFetchRef.current();
        },
      }),
      [],
    );

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-[1] h-full w-full ${className}`}
      />
    );
  },
);

export const TileLayer = TilePyramidCanvas;
