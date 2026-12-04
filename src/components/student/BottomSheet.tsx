'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { CameraOff, Check, ChevronLeft, ChevronRight, Copy, Expand, ExternalLink, X } from 'lucide-react';
import type { PublicLocationDTO, PublicPhotoDTO } from '@/lib/map-data';
import { BlipIcon } from '@/components/blips/BlipIcon';

export type SheetSnap = 'peek' | 'half' | 'expanded';

interface BottomSheetProps {
  location: PublicLocationDTO;
  detailPhotos: PublicPhotoDTO[];
  detailDescription: string | null;
  loadingDetail: boolean;
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  onClose: () => void;
  onOpenLightbox: (index: number) => void;
}

export async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function BottomSheet({
  location,
  detailPhotos,
  detailDescription,
  loadingDetail,
  snap,
  onSnapChange,
  onClose,
  onOpenLightbox,
}: BottomSheetProps) {
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  const handleDragStartY = useRef<number | null>(null);
  const didDragRef = useRef(false);
  const carouselSwipeStart = useRef<{ x: number; y: number } | null>(null);
  const didCarouselSwipeRef = useRef(false);

  useEffect(() => {
    setCarouselIdx(0);
    setCopied(false);
  }, [location.slug]);

  const descriptionText = detailDescription ?? location.description;

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/?loc=${encodeURIComponent(location.slug)}`;
    const ok = await copyTextWithFallback(url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  // Drag handle swipe between peek / half / expanded
  const onHandlePointerDown = (e: React.PointerEvent) => {
    handleDragStartY.current = e.clientY;
    didDragRef.current = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onHandlePointerUp = (e: React.PointerEvent) => {
    if (handleDragStartY.current === null) return;
    const dy = e.clientY - handleDragStartY.current;
    handleDragStartY.current = null;
    if (Math.abs(dy) > 8) {
      didDragRef.current = true;
    }
    if (dy < -40) {
      onSnapChange(snap === 'peek' ? 'half' : 'expanded');
    } else if (dy > 40) {
      if (snap === 'expanded') onSnapChange('half');
      else if (snap === 'half') onSnapChange('peek');
      else onClose();
    }
  };

  // Directional-locked horizontal swipe on photo carousel
  const onCarouselTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    didCarouselSwipeRef.current = false;
    carouselSwipeStart.current = { x: t.clientX, y: t.clientY };
  };

  const onCarouselTouchEnd = (e: React.TouchEvent) => {
    if (!carouselSwipeStart.current || detailPhotos.length <= 1) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - carouselSwipeStart.current.x;
    const dy = t.clientY - carouselSwipeStart.current.y;
    carouselSwipeStart.current = null;
    if (Math.abs(dx) > Math.abs(dy) * 1.2 && Math.abs(dx) > 30) {
      didCarouselSwipeRef.current = true;
      e.stopPropagation();
      if (dx < 0) {
        setCarouselIdx((prev) => (prev + 1) % detailPhotos.length);
      } else {
        setCarouselIdx((prev) => (prev - 1 + detailPhotos.length) % detailPhotos.length);
      }
    }
  };

  const snapHeightClass =
    snap === 'peek'
      ? 'h-[144px]'
      : snap === 'expanded'
        ? 'h-[90dvh]'
        : 'h-[52dvh]';

  const currentPhoto = detailPhotos[carouselIdx] ?? null;

  return (
    <motion.aside
      data-testid="bottom-sheet"
      data-snap={snap}
      role="dialog"
      aria-label={`جزئیات ${location.official_name}`}
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className={`fixed z-40 flex flex-col overflow-hidden border-t border-[#38ECFF]/30 bg-[#111522] shadow-[0_-12px_36px_rgba(0,0,0,0.65)] transition-[height] duration-200 md:top-24 md:bottom-4 md:start-4 md:z-30 md:h-auto md:w-[400px] md:rounded-xl md:border ${snapHeightClass} inset-x-0 bottom-0 rounded-t-2xl md:inset-x-auto`}
    >
      {/* Leonida Sunset animated accent horizon bar */}
      <div className="leonida-horizon-bar h-[3px] w-full shrink-0" aria-hidden="true" />
      {/* Mobile Drag Handle */}
      <div
        data-testid="bottom-sheet-handle"
        onPointerDown={onHandlePointerDown}
        onPointerUp={onHandlePointerUp}
        onClick={() => {
          if (didDragRef.current) {
            didDragRef.current = false;
            return;
          }
          if (snap === 'peek') onSnapChange('half');
        }}
        style={{ touchAction: 'none' }}
        className="flex shrink-0 cursor-grab items-center justify-center py-2.5 md:hidden"
        aria-label="تغییر ارتفاع پنل اطلاعات"
      >
        <span className="h-1.5 w-12 rounded-full bg-white/25" />
      </div>

      {/* Header */}
      <div className="flex shrink-0 items-start justify-between gap-2.5 border-b border-white/10 px-4 pb-3 md:pt-3.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 shrink-0">
            <BlipIcon
              iconKey={location.icon_key}
              color={location.blip_color}
              pdfCode={location.pdf_code}
              size={36}
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-base leading-snug font-bold text-[#F4F6FB]">
              {location.official_name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded-full bg-[#191F33] px-2 py-0.5 text-[#38ECFF]">
                {location.category_name_fa}
              </span>
              {location.pdf_code && (
                <span
                  dir="ltr"
                  className="font-telemetry rounded bg-[#07090F] px-1.5 py-0.5 text-[11px] font-bold text-[#FFD166]"
                >
                  {location.pdf_code}
                </span>
              )}
              {location.grid_ref && (
                <span
                  dir="ltr"
                  className="font-telemetry rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-[#C4CEE3]"
                >
                  {location.grid_ref}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          aria-label="بستن کارت مکان"
          onClick={onClose}
          className="hud-focus flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#191F33] text-[#C4CEE3] hover:border-[#00E5FF] hover:text-[#F4F6FB]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3 pb-6"
        style={{ touchAction: 'pan-y' }}
      >
        {/* Student Aliases (omitted cleanly when empty) */}
        {location.aliases.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[#94A0BE]">
              بین بچه‌ها معروفه به:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {location.aliases.map((alias, idx) => (
                <motion.span
                  key={alias}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.16, delay: idx * 0.035 }}
                  className="rounded-md border border-[#FF4D97]/35 bg-[#FF4D97]/15 px-2.5 py-1 text-xs font-medium text-[#FF85B8]"
                >
                  {alias}
                </motion.span>
              ))}
            </div>
          </div>
        )}

        {/* Photo Carousel with GTA Postcard reveal */}
        {detailPhotos.length > 0 && currentPhoto && (
          <motion.div
            key={`card-${location.slug}`}
            initial={{ opacity: 0, scale: 0.96, rotate: -0.8 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 340, damping: 26 }}
            data-testid="photo-carousel"
            onTouchStart={onCarouselTouchStart}
            onTouchEnd={onCarouselTouchEnd}
            style={{ touchAction: 'pan-x' }}
            className="relative overflow-hidden rounded-xl border border-[#38ECFF]/25 bg-[#07090F]"
          >
            <button
              type="button"
              onClick={() => {
                if (didCarouselSwipeRef.current) {
                  didCarouselSwipeRef.current = false;
                  return;
                }
                onOpenLightbox(carouselIdx);
              }}
              aria-label="بزرگ‌نمایی تصویر"
              className="hud-focus relative block aspect-[16/10] w-full overflow-hidden"
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={currentPhoto.url}
                  src={currentPhoto.url}
                  alt={currentPhoto.caption || location.official_name}
                  loading="lazy"
                  initial={{ opacity: 0.35, scale: 1.03 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0.35 }}
                  transition={{ duration: 0.2 }}
                  className="h-full w-full object-cover"
                />
              </AnimatePresence>
              <span className="pointer-events-none absolute top-2 start-2 h-2.5 w-2.5 border-t border-s border-[#FF4D97]/80" aria-hidden="true" />
              <span className="pointer-events-none absolute top-2 end-2 h-2.5 w-2.5 border-t border-e border-[#00E5FF]/80" aria-hidden="true" />
              <span className="absolute end-2.5 bottom-2.5 flex items-center gap-1 rounded-md bg-[#07090F]/85 px-2 py-1 text-[11px] font-medium text-[#F4F6FB]">
                <Expand className="h-3.5 w-3.5 text-[#38ECFF]" />
                <span>نمایش کامل</span>
              </span>
            </button>

            {detailPhotos.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="عکس قبلی"
                  onClick={() =>
                    setCarouselIdx((prev) => (prev - 1 + detailPhotos.length) % detailPhotos.length)
                  }
                  className="hud-focus absolute start-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-[#07090F]/80 text-[#F4F6FB] hover:bg-[#191F33]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="عکس بعدی"
                  onClick={() => setCarouselIdx((prev) => (prev + 1) % detailPhotos.length)}
                  className="hud-focus absolute end-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-[#07090F]/80 text-[#F4F6FB] hover:bg-[#191F33]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="flex items-center justify-center gap-1.5 bg-[#090B12] py-1.5">
                  {detailPhotos.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-label={`تصویر ${idx + 1}`}
                      onClick={() => setCarouselIdx(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === carouselIdx ? 'w-5 bg-[#00E5FF]' : 'w-1.5 bg-white/30'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}

            {currentPhoto.caption && (
              <p className="border-t border-white/10 px-3 py-1.5 text-xs text-[#C4CEE3]">
                {currentPhoto.caption}
              </p>
            )}
          </motion.div>
        )}

        {/* GTA Empty-Photo Placeholder Banner when location has no photos yet */}
        {!loadingDetail && detailPhotos.length === 0 && (
          <div
            data-testid="empty-photo-card"
            className="relative overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#191F33] via-[#111522] to-[#090B12] p-4"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#38ECFF]/30 bg-[#07090F]">
                <CameraOff className="h-5 w-5 text-[#38ECFF]/80" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p dir="ltr" className="font-telemetry text-[10px] font-bold tracking-wider text-[#FF85B8]">
                  SHARIF ARCHIVE {'//'} NO PHOTO
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#C4CEE3]">
                  هنوز عکسی از اینجا نداریم!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Description */}
        {loadingDetail && detailPhotos.length === 0 ? (
          <div className="h-12 animate-pulse rounded-lg bg-[#191F33]" />
        ) : descriptionText ? (
          <div className="rounded-lg border border-white/10 bg-[#191F33]/65 p-3">
            <p className="text-sm leading-relaxed whitespace-pre-line text-[#C4CEE3]">
              {descriptionText}
            </p>
          </div>
        ) : null}

        {/* Share / Copy Direct Link + Dedicated SEO Location Page */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="hud-focus flex w-full items-center justify-center gap-2 rounded-lg border border-[#FF4D97]/40 bg-[#B81259] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#d11767] active:scale-[0.99]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#34E89E]" />
                <span>لینک کپی شد؛ بفرست بره!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>کپی لینک اینجا برای دوستات</span>
              </>
            )}
          </button>
          <Link
            href={`/location/${encodeURIComponent(location.slug)}`}
            className="hud-focus flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#191F33]/60 px-3 py-2 text-xs font-medium text-[#C4CEE3] hover:border-[#38ECFF]/50 hover:text-[#38ECFF]"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>دیدن صفحه کامل این مکان</span>
          </Link>
        </div>
      </div>
    </motion.aside>
  );
}
