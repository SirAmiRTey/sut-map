'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  TransformComponent,
  TransformWrapper,
  type ReactZoomPanPinchRef,
} from 'react-zoom-pan-pinch';
import { H_CANON, W_CANON } from '@/lib/map-geometry';
import mapMeta from '../../../public/map-assets/map-meta.json';
import { OuterStreetsOverlay } from './OuterStreetsOverlay';
import { TilePyramidCanvas, type TilePyramidCanvasHandle } from './TileLayer';
import { VectorStreetsCanvas, type VectorStreetsCanvasHandle } from './VectorStreetsCanvas';

export interface MapViewportHandle {
  flyToNorm: (
    xNorm: number,
    yNorm: number,
    targetScale?: number,
    opts?: { frameAtYRatio?: number; frameOffsetX?: number; durationMs?: number },
  ) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetFit: () => void;
  getState: () => { scale: number; baseFitScale: number; centerXNorm: number; centerYNorm: number };
}

export interface ViewportSnapshot {
  scale: number;
  baseFitScale: number;
  centerXNorm: number;
  centerYNorm: number;
  viewportRectNorm: { minX: number; maxX: number; minY: number; maxY: number } | null;
}

interface MapViewportProps {
  onViewportChange?: (snapshot: ViewportSnapshot) => void;
  onMapClickNorm?: (xNorm: number, yNorm: number) => void;
  placeMode?: boolean;
  children?: React.ReactNode;
  screenOverlay?: React.ReactNode;
  className?: string;
}

export const MapViewport = forwardRef<MapViewportHandle, MapViewportProps>(function MapViewport(
  { onViewportChange, onMapClickNorm, placeMode = false, children, screenOverlay, className = '' },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const screenOverlayRef = useRef<HTMLDivElement | null>(null);
  const tileCanvasRef = useRef<TilePyramidCanvasHandle | null>(null);
  const vectorStreetsRef = useRef<VectorStreetsCanvasHandle | null>(null);
  const transformRef = useRef<ReactZoomPanPinchRef | null>(null);

  const [containerSize, setContainerSize] = useState<{ w: number; h: number }>({ w: 375, h: 812 });
  const [lodActive, setLodActive] = useState(false);
  const lodActiveRef = useRef(false);

  const flyRafRef = useRef<number | null>(null);
  const hasInitializedRef = useRef(false);
  const measuredOnceRef = useRef(false);
  const prevDimsRef = useRef<{ cw: number; ch: number; sw: number; sh: number } | null>(null);
  const throttleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentStateRef = useRef<{ scale: number; positionX: number; positionY: number }>({
    scale: 1,
    positionX: 0,
    positionY: 0,
  });

  // Base scale that fits canonical 1814x2871 cleanly inside container
  const baseFitScale = Math.min(
    Math.max(containerSize.w, 320) / W_CANON,
    Math.max(containerSize.h, 320) / H_CANON,
  );
  const stageDisplayW = W_CANON * baseFitScale;
  const stageDisplayH = H_CANON * baseFitScale;

  const cancelFlyTo = useCallback(() => {
    if (flyRafRef.current !== null) {
      cancelAnimationFrame(flyRafRef.current);
      flyRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        measuredOnceRef.current = true;
        setContainerSize((prev) =>
          Math.abs(prev.w - rect.width) < 0.5 && Math.abs(prev.h - rect.height) < 0.5
            ? prev
            : { w: rect.width, h: rect.height },
        );
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Cleanup RAF & timers
  useEffect(() => {
    return () => {
      cancelFlyTo();
      if (throttleTimerRef.current) clearTimeout(throttleTimerRef.current);
    };
  }, [cancelFlyTo]);

  const computeSnapshot = useCallback(
    (scale: number, posX: number, posY: number): ViewportSnapshot => {
      const cw = containerSize.w || 375;
      const ch = containerSize.h || 812;
      const sw = stageDisplayW * scale;
      const sh = stageDisplayH * scale;
      const minX = Math.max(0, Math.min(1, -posX / sw));
      const maxX = Math.max(0, Math.min(1, (cw - posX) / sw));
      const minY = Math.max(0, Math.min(1, -posY / sh));
      const maxY = Math.max(0, Math.min(1, (ch - posY) / sh));
      const centerXNorm = Math.max(0, Math.min(1, (cw / 2 - posX) / sw));
      const centerYNorm = Math.max(0, Math.min(1, (ch / 2 - posY) / sh));
      return {
        scale,
        baseFitScale,
        centerXNorm,
        centerYNorm,
        viewportRectNorm: { minX, maxX, minY, maxY },
      };
    },
    [baseFitScale, containerSize.h, containerSize.w, stageDisplayH, stageDisplayW],
  );

  const syncOverlayPins = useCallback(
    (scale: number, posX: number, posY: number) => {
      tileCanvasRef.current?.syncTransform(posX, posY, scale);
      vectorStreetsRef.current?.syncTransform(posX, posY, scale);
      const overlay = screenOverlayRef.current;
      if (!overlay) return;
      const sw = stageDisplayW * scale;
      const sh = stageDisplayH * scale;
      const nodes = overlay.children;
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i] as HTMLElement;
        const xn = Number(el.dataset.normX);
        const yn = Number(el.dataset.normY);
        if (!Number.isFinite(xn) || !Number.isFinite(yn)) continue;
        const x = posX + xn * sw;
        const y = posY + yn * sh;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    },
    [stageDisplayH, stageDisplayW],
  );

  useLayoutEffect(() => {
    const s = currentStateRef.current;
    syncOverlayPins(s.scale, s.positionX, s.positionY);
  });

  const emitSnapshot = useCallback(
    (scale: number, posX: number, posY: number, immediate = false) => {
      syncOverlayPins(scale, posX, posY);

      const syncLod = (sc: number) => {
        const nextLod = sc >= 1.25;
        if (lodActiveRef.current !== nextLod) {
          lodActiveRef.current = nextLod;
          setLodActive(nextLod);
        }
      };

      syncLod(scale);

      const apply = () => {
        const snap = computeSnapshot(scale, posX, posY);
        syncLod(scale);
        onViewportChange?.(snap);
      };

      if (immediate) {
        if (throttleTimerRef.current) {
          clearTimeout(throttleTimerRef.current);
          throttleTimerRef.current = null;
        }
        apply();
        return;
      }

      // Defer React clustering updates until gesture settles (trailing 130ms fallback)
      if (throttleTimerRef.current) {
        clearTimeout(throttleTimerRef.current);
      }
      throttleTimerRef.current = setTimeout(() => {
        throttleTimerRef.current = null;
        const latest = currentStateRef.current;
        const snap = computeSnapshot(latest.scale, latest.positionX, latest.positionY);
        syncLod(latest.scale);
        onViewportChange?.(snap);
      }, 130);
    },
    [computeSnapshot, onViewportChange, syncOverlayPins],
  );

  const syncStageCssScale = useCallback((scale: number) => {
    if (stageRef.current) {
      stageRef.current.style.setProperty('--map-scale', String(scale));
    }
  }, []);

  const clampPosition = useCallback(
    (posX: number, posY: number, scale: number) => {
      const cw = containerSize.w;
      const ch = containerSize.h;
      const sw = stageDisplayW * scale;
      const sh = stageDisplayH * scale;
      let cx = posX;
      let cy = posY;
      if (sw <= cw) {
        cx = (cw - sw) / 2;
      } else {
        cx = Math.min(0, Math.max(cw - sw, cx));
      }
      if (sh <= ch) {
        cy = (ch - sh) / 2;
      } else {
        cy = Math.min(0, Math.max(ch - sh, cy));
      }
      return { x: cx, y: cy };
    },
    [containerSize.h, containerSize.w, stageDisplayH, stageDisplayW],
  );

  const flyToNorm = useCallback<MapViewportHandle['flyToNorm']>(
    (xNorm, yNorm, targetScale = 2.1, opts) => {
      const api = transformRef.current;
      if (!api) return;
      cancelFlyTo();

      const cw = containerSize.w;
      const ch = containerSize.h;
      const clampedScale = Math.max(0.85, Math.min(7.5, targetScale));
      const frameY = opts?.frameAtYRatio ?? 0.5;
      const frameOffsetX = opts?.frameOffsetX ?? 0;

      const rawTargetX = cw * 0.5 + frameOffsetX - xNorm * stageDisplayW * clampedScale;
      const rawTargetY = ch * frameY - yNorm * stageDisplayH * clampedScale;
      const targetPos = clampPosition(rawTargetX, rawTargetY, clampedScale);

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (reducedMotion || opts?.durationMs === 0) {
        api.setTransform(targetPos.x, targetPos.y, clampedScale, 0);
        currentStateRef.current = {
          scale: clampedScale,
          positionX: targetPos.x,
          positionY: targetPos.y,
        };
        syncStageCssScale(clampedScale);
        emitSnapshot(clampedScale, targetPos.x, targetPos.y, true);
        return;
      }

      const start = { ...currentStateRef.current };
      const dist = Math.hypot(
        targetPos.x - start.positionX,
        targetPos.y - start.positionY,
      );
      const duration = opts?.durationMs ?? (dist > 300 ? 440 : 340);
      const startTime = performance.now();

      // Parabolic dip on long jumps
      const minStartEnd = Math.min(start.scale, clampedScale);
      const dipScale = dist > 260 ? Math.max(0.95, minStartEnd * 0.84) : null;

      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration);
        // Cubic ease-in-out
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        let curScale = start.scale + (clampedScale - start.scale) * ease;
        if (dipScale !== null) {
          const quad = 4 * t * (1 - t); // peaks at 1.0 when t=0.5
          curScale = curScale * (1 - 0.14 * quad) + dipScale * (0.14 * quad);
        }

        // Interpolate focus norm so zoom-dip doesn't drift off-center
        const startFocusX =
          (cw * 0.5 + frameOffsetX - start.positionX) / (stageDisplayW * start.scale || 1);
        const startFocusY =
          (ch * frameY - start.positionY) / (stageDisplayH * start.scale || 1);
        const fx = startFocusX + (xNorm - startFocusX) * ease;
        const fy = startFocusY + (yNorm - startFocusY) * ease;

        const rawX = cw * 0.5 + frameOffsetX - fx * stageDisplayW * curScale;
        const rawY = ch * frameY - fy * stageDisplayH * curScale;
        const clamped = clampPosition(rawX, rawY, curScale);

        api.setTransform(clamped.x, clamped.y, curScale, 0);
        currentStateRef.current = {
          scale: curScale,
          positionX: clamped.x,
          positionY: clamped.y,
        };
        syncStageCssScale(curScale);
        emitSnapshot(curScale, clamped.x, clamped.y, t >= 1);

        if (t < 1) {
          flyRafRef.current = requestAnimationFrame(step);
        } else {
          flyRafRef.current = null;
        }
      };

      flyRafRef.current = requestAnimationFrame(step);
    },
    [
      cancelFlyTo,
      clampPosition,
      containerSize.h,
      containerSize.w,
      emitSnapshot,
      stageDisplayH,
      stageDisplayW,
      syncStageCssScale,
    ],
  );

  useImperativeHandle(
    ref,
    () => ({
      flyToNorm,
      zoomIn: () => {
        cancelFlyTo();
        transformRef.current?.zoomIn(0.45, 220);
      },
      zoomOut: () => {
        cancelFlyTo();
        transformRef.current?.zoomOut(0.45, 220);
      },
      resetFit: () => {
        cancelFlyTo();
        const api = transformRef.current;
        if (!api) return;
        const pos = clampPosition(0, 0, 1);
        api.setTransform(pos.x, pos.y, 1, 220);
      },
      getState: () => {
        const s = currentStateRef.current;
        const snap = computeSnapshot(s.scale, s.positionX, s.positionY);
        return {
          scale: snap.scale,
          baseFitScale: snap.baseFitScale,
          centerXNorm: snap.centerXNorm,
          centerYNorm: snap.centerYNorm,
        };
      },
    }),
    [cancelFlyTo, clampPosition, computeSnapshot, flyToNorm],
  );

  // Center map cleanly on initial layout, and preserve zoom + center across viewport resizes
  useEffect(() => {
    const api = transformRef.current;
    if (!api || !measuredOnceRef.current) return;

    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      const pos = clampPosition(0, 0, 1);
      api.setTransform(pos.x, pos.y, 1, 0);
      currentStateRef.current = { scale: 1, positionX: pos.x, positionY: pos.y };
      prevDimsRef.current = {
        cw: containerSize.w,
        ch: containerSize.h,
        sw: stageDisplayW,
        sh: stageDisplayH,
      };
      syncStageCssScale(1);
      emitSnapshot(1, pos.x, pos.y, true);
      return;
    }

    if (flyRafRef.current !== null) {
      prevDimsRef.current = {
        cw: containerSize.w,
        ch: containerSize.h,
        sw: stageDisplayW,
        sh: stageDisplayH,
      };
      return;
    }

    const s = currentStateRef.current;
    const prev = prevDimsRef.current ?? {
      cw: containerSize.w,
      ch: containerSize.h,
      sw: stageDisplayW,
      sh: stageDisplayH,
    };
    const centerXNorm = (prev.cw / 2 - s.positionX) / (prev.sw * s.scale || 1);
    const centerYNorm = (prev.ch / 2 - s.positionY) / (prev.sh * s.scale || 1);
    const rawX = containerSize.w / 2 - centerXNorm * stageDisplayW * s.scale;
    const rawY = containerSize.h / 2 - centerYNorm * stageDisplayH * s.scale;
    const clamped = clampPosition(rawX, rawY, s.scale);

    api.setTransform(clamped.x, clamped.y, s.scale, 0);
    currentStateRef.current = { scale: s.scale, positionX: clamped.x, positionY: clamped.y };
    prevDimsRef.current = {
      cw: containerSize.w,
      ch: containerSize.h,
      sw: stageDisplayW,
      sh: stageDisplayH,
    };
    syncStageCssScale(s.scale);
    emitSnapshot(s.scale, clamped.x, clamped.y, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerSize.w, containerSize.h]);

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onMapClickNorm || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xNorm = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const yNorm = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    onMapClickNorm(xNorm, yNorm);
  };

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className={`relative h-full w-full overflow-hidden bg-[radial-gradient(ellipse_at_center,_#121A2D_0%,_#090B12_76%)] select-none ${
        placeMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      } ${className}`}
      onWheel={(e) => {
        if (!screenOverlayRef.current?.contains(e.target as Node)) cancelFlyTo();
      }}
      onTouchStart={(e) => {
        if (!screenOverlayRef.current?.contains(e.target as Node)) cancelFlyTo();
      }}
    >
      {/* Layer z-1: Viewport-sized HiDPI progressive multi-LOD tile canvas (2x -> 4x) */}
      <TilePyramidCanvas
        ref={tileCanvasRef}
        viewportW={containerSize.w}
        viewportH={containerSize.h}
        baseFitScale={baseFitScale}
      />

      {/* Layer z-2: Interactive pan/zoom stage with base overview, vector streets & admin pins */}
      <div className="relative z-[2] h-full w-full">
        <TransformWrapper
        ref={transformRef}
        initialScale={1}
        minScale={0.95}
        maxScale={7.5}
        centerOnInit
        centerZoomedOut
        limitToBounds
        wheel={{ step: 0.14 }}
        pinch={{ step: 5 }}
        doubleClick={{ disabled: false, step: 0.7 }}
        panning={{ excluded: ['admin-pin-draggable', 'no-map-pan'] }}
        onPanningStart={() => cancelFlyTo()}
        onZoomStart={() => cancelFlyTo()}
        onTransformed={(_ref, state) => {
          currentStateRef.current = {
            scale: state.scale,
            positionX: state.positionX,
            positionY: state.positionY,
          };
          syncStageCssScale(state.scale);
          emitSnapshot(state.scale, state.positionX, state.positionY, false);
        }}
        onPanningStop={(rzpp) => {
          const st = rzpp.instance.transformState;
          emitSnapshot(st.scale, st.positionX, st.positionY, true);
        }}
        onZoomStop={(rzpp) => {
          const st = rzpp.instance.transformState;
          emitSnapshot(st.scale, st.positionX, st.positionY, true);
        }}
      >
        <TransformComponent
          wrapperStyle={{ width: '100%', height: '100%' }}
          contentStyle={{ width: `${stageDisplayW}px`, height: `${stageDisplayH}px` }}
        >
          <div
            ref={stageRef}
            data-testid="map-stage"
            onClick={handleStageClick}
            className="relative overflow-hidden bg-transparent ring-1 ring-[#38ECFF]/25 shadow-[0_0_70px_rgba(0,229,255,0.14)]"
            style={
              {
                width: `${stageDisplayW}px`,
                height: `${stageDisplayH}px`,
                aspectRatio: `${W_CANON} / ${H_CANON}`,
                transform: 'translateZ(0)',
                willChange: 'transform',
              } as React.CSSProperties
            }
          >
            {/* Layer z-0: Permanently mounted base raster (faded out when LOD canvas is active) */}
            <img
              data-testid="map-base-image"
              src={mapMeta.baseImage?.src ?? '/map-assets/base-1024.webp'}
              alt="نقشه پایه دانشگاه صنعتی شریف"
              width={1024}
              height={1620}
              draggable={false}
              className={`pointer-events-none absolute inset-0 z-0 h-full w-full object-fill select-none ${
                lodActive ? 'opacity-0' : 'opacity-100'
              }`}
            />

            {/* Layer z-2: Accessible vector street labels for E2E/screen-reader parity */}
            <div className="pointer-events-none absolute inset-0 z-[2]">
              <OuterStreetsOverlay />
            </div>

            {/* Layer z-3: Interactive Blip Markers & Clusters (admin stage-space mode only) */}
            {children && <div className="absolute inset-0 z-[3]">{children}</div>}
          </div>
        </TransformComponent>
        </TransformWrapper>
      </div>

      {/* Layer z-3: Crisp DPR-aware Canvas2D outer streets, Persian labels & North compass */}
      <VectorStreetsCanvas
        ref={vectorStreetsRef}
        viewportW={containerSize.w}
        viewportH={containerSize.h}
        baseFitScale={baseFitScale}
      />

      {screenOverlay !== undefined && (
        <div
          ref={screenOverlayRef}
          data-testid="screen-pin-overlay"
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        >
          {screenOverlay}
        </div>
      )}
    </div>
  );
});
