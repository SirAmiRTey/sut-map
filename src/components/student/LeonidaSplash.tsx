'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import mapMeta from '../../../public/map-assets/map-meta.json';

interface LeonidaSplashProps {
  skipByDefault?: boolean;
}

interface AssetReadiness {
  map: boolean;
  blips: boolean;
  radar: boolean;
}

const BOOT_PHRASES = [
  'بارگذاری نقشه پایه پردیس...',
  'چیدن دانشکده‌ها، سلف و کافه‌ها...',
  'همگام‌سازی فونت‌ها و رادار بخش‌ها...',
  'نقشه آماده گشت‌زنیه!',
];

const CORE_BLIPS = [
  'gate_checkpoint',
  'print_copy',
  'subway_metro',
  'food_burger',
  'park_palm',
  'auditorium',
  'shoe_store',
  'trophy_award',
] as const;

const BLIP_VERSION = '20261205b';
const MIN_DISPLAY_MS = 1950;
const MAX_SAFETY_MS = 3400;
const EXIT_DURATION_MS = 300;

function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const done = () => resolve();
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(done, done);
      } else {
        done();
      }
    };
    img.onerror = done;
    img.src = src;
  });
}

export function LeonidaSplash({ skipByDefault = false }: LeonidaSplashProps) {
  const [visible, setVisible] = useState(!skipByDefault);
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(6);
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [readiness, setReadiness] = useState<AssetReadiness>({
    map: false,
    blips: false,
    radar: false,
  });

  const dismissedRef = useRef(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = React.useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    try {
      sessionStorage.setItem('sharif_map_booted', '1');
    } catch {
      // ignore storage errors
    }
    setExiting(true);
    dismissTimerRef.current = setTimeout(() => setVisible(false), EXIT_DURATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    };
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

    let cancelled = false;
    const readyState: AssetReadiness = { map: false, blips: false, radar: false };

    const markReady = (key: keyof AssetReadiness) => {
      if (cancelled || readyState[key]) return;
      readyState[key] = true;
      setReadiness({ ...readyState });
    };

    // 1. Base campus map image
    const baseSrc = mapMeta.baseImage?.src ?? '/map-assets/base-1024.webp';
    void preloadImage(baseSrc).then(() => markReady('map'));

    // 2. Core radar blip sprites
    void Promise.all(
      CORE_BLIPS.map((key) => preloadImage(`/blips/outline/${key}.png?v=${BLIP_VERSION}`)),
    ).then(() => markReady('blips'));

    // 3. Fonts & document load readiness
    const fontsReady =
      typeof document !== 'undefined' && document.fonts?.ready
        ? document.fonts.ready.then(() => undefined).catch(() => undefined)
        : Promise.resolve();

    const docReady =
      typeof document !== 'undefined' && document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            if (typeof window === 'undefined') {
              resolve();
              return;
            }
            window.addEventListener('load', () => resolve(), { once: true });
          });

    void Promise.all([fontsReady, docReady]).then(() => markReady('radar'));

    const start = performance.now();
    let rafId = 0;
    let holdTimer: ReturnType<typeof setTimeout> | null = null;
    let currentProgress = 6;
    let finishing = false;

    const tick = (now: number) => {
      if (cancelled || dismissedRef.current) return;

      const elapsed = now - start;
      const timeRatio = Math.min(1, elapsed / MIN_DISPLAY_MS);
      // Smooth, even progression across the minimum display window (no early 75% spike)
      const timeCap =
        elapsed <= MIN_DISPLAY_MS
          ? 6 + (timeRatio * 0.85 + Math.pow(timeRatio, 1.4) * 0.15) * 86
          : Math.min(97, 92 + ((elapsed - MIN_DISPLAY_MS) / (MAX_SAFETY_MS - MIN_DISPLAY_MS)) * 5);

      const assetScore =
        (readyState.map ? 34 : 12) +
        (readyState.blips ? 33 : 8) +
        (readyState.radar ? 33 : 8);

      const allReady = readyState.map && readyState.blips && readyState.radar;
      const canComplete = elapsed >= MIN_DISPLAY_MS && (allReady || elapsed >= MAX_SAFETY_MS);

      if (canComplete) {
        if (!finishing) {
          finishing = true;
          setProgress(100);
          setPhraseIdx(3);
          setReadiness({ map: true, blips: true, radar: true });
          holdTimer = setTimeout(dismiss, 220);
        }
        return;
      }

      const target = Math.min(timeCap, assetScore);
      currentProgress = Math.max(
        currentProgress,
        currentProgress + (target - currentProgress) * 0.18,
      );
      const rounded = Math.min(98, Math.round(currentProgress));
      setProgress(rounded);
      setPhraseIdx(rounded < 32 ? 0 : rounded < 65 ? 1 : 2);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (holdTimer) clearTimeout(holdTimer);
    };
  }, [dismiss, skipByDefault]);

  if (!visible) return null;

  const stageChips: Array<{ key: keyof AssetReadiness; label: string }> = [
    { key: 'map', label: 'نقشه پایه' },
    { key: 'blips', label: 'آیکون‌ها و مکان‌ها' },
    { key: 'radar', label: 'فونت و رادار' },
  ];

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          data-testid="leonida-splash"
          initial={{ opacity: 1, scale: 1 }}
          animate={exiting ? { opacity: 0, scale: 1.03 } : { opacity: 1, scale: 1 }}
          transition={{ duration: EXIT_DURATION_MS / 1000, ease: 'easeOut' }}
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

          {/* Subtle Rotating Radar Ring */}
          <div
            className="pointer-events-none absolute h-72 w-72 rounded-full border border-[#38ECFF]/15 sm:h-96 sm:w-96"
            aria-hidden="true"
          >
            <div
              className="h-full w-full animate-spin rounded-full"
              style={{
                animationDuration: '4.5s',
                background:
                  'conic-gradient(from 0deg, rgba(0,229,255,0.18) 0deg, rgba(0,229,255,0) 65deg, transparent 360deg)',
              }}
            />
          </div>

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
            <div className="mt-7 w-full max-w-xs space-y-2.5">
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

              {/* Real Asset Readiness Indicators */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                {stageChips.map((chip) => {
                  const done = readiness[chip.key];
                  return (
                    <span
                      key={chip.key}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                        done
                          ? 'border-[#34E89E]/45 bg-[#34E89E]/12 text-[#8EF5C9]'
                          : 'border-white/10 bg-[#111522]/75 text-[#8E9BB8]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          done ? 'bg-[#34E89E]' : 'animate-pulse bg-[#38ECFF]'
                        }`}
                      />
                      <span>{chip.label}</span>
                      {done && <span aria-hidden="true">✓</span>}
                    </span>
                  );
                })}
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
