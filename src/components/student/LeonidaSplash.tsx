'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface LeonidaSplashProps {
  skipByDefault?: boolean;
}

const BOOT_PHRASES = [
  'روشن کردن رادار پردیس...',
  'چیدن دانشکده‌ها، سلف و کافه‌ها...',
  'علامت‌گذاری پاتوق‌های باحال شریف...',
  'نقشه آماده گشت‌زنیه!',
];

export function LeonidaSplash({ skipByDefault = false }: LeonidaSplashProps) {
  const [visible, setVisible] = useState(!skipByDefault);
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(14);
  const [phraseIdx, setPhraseIdx] = useState(0);

  const dismiss = React.useCallback(() => {
    try {
      sessionStorage.setItem('sharif_map_booted', '1');
    } catch {
      // ignore storage errors
    }
    setExiting(true);
    setTimeout(() => setVisible(false), 240);
  }, []);

  useEffect(() => {
    if (skipByDefault) {
      setVisible(false);
      return;
    }

    try {
      if (sessionStorage.getItem('sharif_map_booted') === '1') {
        setVisible(false);
        return;
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        sessionStorage.setItem('sharif_map_booted', '1');
        setVisible(false);
        return;
      }
    } catch {
      // ignore
    }

    const start = performance.now();
    const durationMs = 950;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      setProgress(Math.round(14 + eased * 86));
      setPhraseIdx(
        ratio < 0.28 ? 0 : ratio < 0.58 ? 1 : ratio < 0.85 ? 2 : 3,
      );
      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setTimeout(dismiss, 140);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [dismiss, skipByDefault]);

  if (!visible) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          data-testid="leonida-splash"
          initial={{ opacity: 1 }}
          animate={{ opacity: exiting ? 0 : 1 }}
          transition={{ duration: 0.24, ease: 'easeOut' }}
          onClick={dismiss}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#07090F] px-6 select-none ${
            exiting ? 'pointer-events-none' : 'cursor-pointer'
          }`}
        >
          {/* Leonida Vice Sunset Glow Backdrop */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 42%, rgba(255,42,133,0.28) 0%, rgba(255,158,68,0.14) 24%, rgba(0,229,255,0.12) 48%, rgba(7,9,15,0.96) 76%)',
            }}
            aria-hidden="true"
          />

          {/* Subtle Neon Perspective Grid */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[38vh] opacity-25"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(56,236,255,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,77,151,0.35) 1px, transparent 1px)',
              backgroundSize: '38px 26px',
              maskImage: 'linear-gradient(to top, black 15%, transparent 95%)',
              WebkitMaskImage: 'linear-gradient(to top, black 15%, transparent 95%)',
            }}
            aria-hidden="true"
          />

          {/* Campus Gate + Vice Palms Silhouette */}
          <svg
            viewBox="0 0 800 180"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full opacity-30 sm:h-44"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
          >
            <path
              d="M0 180 L0 148 L95 148 L110 120 L132 120 L145 148 L240 148 L240 112 L278 96 L316 112 L316 148 L360 148 L372 86 L400 72 L428 86 L440 148 L510 148 L525 118 L575 118 L590 148 L680 148 L705 124 L745 124 L765 148 L800 148 L800 180 Z"
              fill="#0B1020"
            />
            <path
              d="M170 155 Q162 110 148 88 M148 88 Q128 82 116 95 M148 88 Q138 68 152 62 M148 88 Q166 72 174 86 M645 155 Q654 108 670 84 M670 84 Q690 80 702 92 M670 84 Q678 64 664 58 M670 84 Q650 68 644 82"
              stroke="#FF4D97"
              strokeWidth="2.5"
              fill="none"
              strokeLinecap="round"
            />
          </svg>

          {/* Center Emblem */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="relative z-10 flex w-full max-w-md flex-col items-center text-center"
          >
            <span
              dir="ltr"
              className="font-telemetry rounded-full border border-[#38ECFF]/35 bg-[#111522]/85 px-3 py-1 text-[10px] font-bold tracking-[0.26em] text-[#38ECFF]"
            >
              SHARIF UNIVERSITY {'//'} LEONIDA MAP
            </span>

            <h2
              className="font-display-fa mt-4 bg-gradient-to-l from-[#38ECFF] via-[#F4F6FB] to-[#FF4D97] bg-clip-text text-5xl tracking-wide text-transparent drop-shadow-[0_4px_24px_rgba(255,42,133,0.45)] sm:text-6xl"
            >
              مپ شریف
            </h2>

            <p className="mt-2 text-sm font-medium text-[#C4CEE3]">
              نقشه خودمونی و تعاملی پردیس دانشگاه صنعتی شریف
            </p>

            {/* Chamfered Progress Bar */}
            <div className="mt-7 w-full max-w-xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#FF85B8]">{BOOT_PHRASES[phraseIdx]}</span>
                <span dir="ltr" className="font-telemetry font-bold text-[#38ECFF]">
                  {progress}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#38ECFF]/35 bg-[#111522] p-0.5">
                <div
                  className="leonida-horizon-bar h-full rounded-full transition-[width] duration-75"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismiss();
              }}
              className="hud-focus mt-6 rounded-full border border-white/15 bg-[#191F33]/85 px-4 py-1.5 text-xs font-semibold text-[#C4CEE3] transition-colors hover:border-[#00E5FF] hover:text-white"
            >
              بزن بریم روی نقشه
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
