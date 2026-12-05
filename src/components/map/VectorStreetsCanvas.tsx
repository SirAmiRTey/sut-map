'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';
import { H_CANON, W_CANON } from '@/lib/map-geometry';
import {
  NORTH_COMPASS_VECTOR,
  OUTER_STREET_LABELS,
  OUTER_STREET_PATHS,
  OUTER_STREETS_STYLE,
} from '@/lib/outer-streets-vectors';

export interface VectorStreetsCanvasHandle {
  syncTransform: (posX: number, posY: number, scale: number) => void;
}

export interface VectorStreetsCanvasProps {
  viewportW: number;
  viewportH: number;
  baseFitScale: number;
  className?: string;
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
  fill: string,
  stroke: string,
  lineWidth: number,
): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

export const VectorStreetsCanvas = forwardRef<
  VectorStreetsCanvasHandle,
  VectorStreetsCanvasProps
>(function VectorStreetsCanvas({ viewportW, viewportH, baseFitScale, className = '' }, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ viewportW, viewportH, baseFitScale });
  propsRef.current = { viewportW, viewportH, baseFitScale };

  const transformRef = useRef({ posX: 0, posY: 0, scale: 1 });
  const path2dsRef = useRef<Path2D[] | null>(null);
  const drawRef = useRef<() => void>(() => {});

  const draw = useCallback(() => {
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

    if (bfs <= 0 || vw <= 0 || vh <= 0) return;

    if (path2dsRef.current === null && typeof Path2D !== 'undefined') {
      path2dsRef.current = OUTER_STREET_PATHS.map((d) => new Path2D(d));
    }

    const s = bfs * scale;
    const stageW = W_CANON * s;
    const stageH = H_CANON * s;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath();
    ctx.rect(posX, posY, stageW, stageH);
    ctx.clip();

    // 1) Vector street polylines & North compass geometry in canonical space
    ctx.save();
    ctx.translate(posX, posY);
    ctx.scale(s, s);

    if (path2dsRef.current) {
      ctx.globalAlpha = OUTER_STREETS_STYLE.roadOpacity;
      ctx.strokeStyle = OUTER_STREETS_STYLE.roadStroke;
      ctx.lineWidth = OUTER_STREETS_STYLE.roadStrokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const path of path2dsRef.current) {
        ctx.stroke(path);
      }
      ctx.globalAlpha = 1;
    }

    // North compass geometry
    const nc = NORTH_COMPASS_VECTOR;
    ctx.save();
    ctx.translate(nc.cx, nc.cy);

    ctx.beginPath();
    ctx.arc(0, 0, nc.outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = nc.outerFill;
    ctx.fill();
    ctx.strokeStyle = nc.outerStroke;
    ctx.lineWidth = nc.outerStrokeWidth;
    ctx.stroke();

    ctx.beginPath();
    ctx.setLineDash([nc.innerDash[0], nc.innerDash[1]]);
    ctx.arc(0, 0, nc.innerRadius, 0, Math.PI * 2);
    ctx.strokeStyle = nc.innerStroke;
    ctx.lineWidth = nc.innerStrokeWidth;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.lineJoin = 'miter';
    drawPolygon(ctx, nc.northPoints, nc.northFill, nc.arrowStroke, nc.arrowStrokeWidth);
    drawPolygon(ctx, nc.southPoints, nc.southFill, nc.arrowStroke, nc.arrowStrokeWidth);
    ctx.restore();
    ctx.restore();

    // 2) Crisp vector Persian street labels in device-pixel screen space
    const labelFontPx = OUTER_STREETS_STYLE.labelFontSize * s;
    ctx.font = `600 ${labelFontPx}px 'Vazirmatn Variable', 'Vazirmatn', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = OUTER_STREETS_STYLE.labelHaloStroke;
    ctx.fillStyle = OUTER_STREETS_STYLE.labelFill;
    ctx.lineWidth = OUTER_STREETS_STYLE.labelHaloWidth * s;

    const cullMargin = 160;
    for (const label of OUTER_STREET_LABELS) {
      const sx = posX + label.x * s;
      const sy = posY + label.y * s;
      if (
        sx < -cullMargin ||
        sx > vw + cullMargin ||
        sy < -cullMargin ||
        sy > vh + cullMargin
      ) {
        continue;
      }

      ctx.save();
      ctx.translate(sx, sy);
      if (label.angleDeg !== 0) {
        ctx.rotate((label.angleDeg * Math.PI) / 180);
      }
      ctx.strokeText(label.text, 0, 0);
      ctx.fillText(label.text, 0, 0);
      ctx.restore();
    }

    // 3) Compass 'N' label
    const compassLabelX = posX + nc.cx * s;
    const compassLabelY = posY + (nc.cy + nc.labelOffsetY) * s;
    if (
      compassLabelX >= -cullMargin &&
      compassLabelX <= vw + cullMargin &&
      compassLabelY >= -cullMargin &&
      compassLabelY <= vh + cullMargin
    ) {
      ctx.font = `700 ${nc.labelFontSize * s}px 'Chakra Petch', ui-monospace, monospace`;
      ctx.direction = 'ltr';
      ctx.strokeStyle = nc.labelHaloStroke;
      ctx.fillStyle = nc.labelFill;
      ctx.lineWidth = nc.labelHaloWidth * s;
      ctx.strokeText('N', compassLabelX, compassLabelY);
      ctx.fillText('N', compassLabelX, compassLabelY);
    }

    ctx.restore();
  }, []);

  drawRef.current = draw;

  useEffect(() => {
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) drawRef.current();
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useLayoutEffect(() => {
    draw();
  }, [viewportW, viewportH, baseFitScale, draw]);

  useImperativeHandle(
    ref,
    () => ({
      syncTransform: (posX: number, posY: number, scale: number) => {
        transformRef.current = { posX, posY, scale };
        drawRef.current();
      },
    }),
    [],
  );

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[3] h-full w-full ${className}`}
    />
  );
});
