'use client';

import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, X } from 'lucide-react';
import {
  TransformComponent,
  TransformWrapper,
  type ReactZoomPanPinchRef,
} from 'react-zoom-pan-pinch';
import type { PublicPhotoDTO } from '@/lib/map-data';

interface PhotoLightboxProps {
  photos: PublicPhotoDTO[];
  index: number;
  locationName: string;
  onChangeIndex: (idx: number) => void;
  onClose: () => void;
}

export function PhotoLightbox({
  photos,
  index,
  locationName,
  onChangeIndex,
  onClose,
}: PhotoLightboxProps) {
  const photo = photos[index];
  const zoomRef = useRef<ReactZoomPanPinchRef | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && photos.length > 1) {
        onChangeIndex((index + 1) % photos.length);
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        onChangeIndex((index - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [index, onChangeIndex, photos.length]);

  useEffect(() => {
    zoomRef.current?.resetTransform(0);
  }, [index]);

  if (!photo) return null;

  return (
    <div
      data-testid="photo-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`گالری تصویر ${locationName}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#07090F]/96"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between px-4 py-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-[#F4F6FB]">{locationName}</p>
          <p className="font-telemetry text-xs text-[#94A0BE]" dir="ltr">
            {index + 1} / {photos.length}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="بزرگ‌نمایی تصویر در گالری"
            onClick={() => zoomRef.current?.zoomIn(0.6, 180)}
            className="hud-focus flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#191F33] text-[#38ECFF] hover:border-[#00E5FF]"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="کوچک‌نمایی تصویر در گالری"
            onClick={() => zoomRef.current?.zoomOut(0.6, 180)}
            className="hud-focus flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#191F33] text-[#38ECFF] hover:border-[#00E5FF]"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="بازنشانی بزرگ‌نمایی تصویر"
            onClick={() => zoomRef.current?.resetTransform(180)}
            className="hud-focus flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#191F33] text-[#FFD166] hover:border-[#00E5FF]"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="بستن گالری"
            onClick={onClose}
            className="hud-focus flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#191F33] text-[#F4F6FB] hover:border-[#00E5FF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Image Area - strict object-contain + pinch/wheel/double-tap zoom */}
      <div
        dir="ltr"
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <TransformWrapper
          key={photo.id}
          ref={zoomRef}
          initialScale={1}
          minScale={1}
          maxScale={4}
          centerOnInit
          doubleClick={{ mode: 'toggle', step: 1.2 }}
          wheel={{ step: 0.2 }}
          pinch={{ step: 5 }}
        >
          <TransformComponent
            wrapperStyle={{ width: '100%', height: '100%' }}
            contentStyle={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src={photo.url}
              alt={photo.caption || locationName}
              draggable={false}
              className="max-h-full max-w-full object-contain select-none"
              style={{ objectFit: 'contain' }}
            />
          </TransformComponent>
        </TransformWrapper>

        {photos.length > 1 && (
          <>
            <button
              type="button"
              aria-label="تصویر قبلی"
              onClick={() => onChangeIndex((index - 1 + photos.length) % photos.length)}
              className="hud-focus absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#111522]/90 text-[#F4F6FB] hover:border-[#00E5FF]"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="تصویر بعدی"
              onClick={() => onChangeIndex((index + 1) % photos.length)}
              className="hud-focus absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#111522]/90 text-[#F4F6FB] hover:border-[#00E5FF]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {photo.caption && (
        <div
          className="border-t border-white/10 bg-[#111522] px-4 py-3 text-center text-sm text-[#C4CEE3]"
          onClick={(e) => e.stopPropagation()}
        >
          {photo.caption}
        </div>
      )}
    </div>
  );
}
