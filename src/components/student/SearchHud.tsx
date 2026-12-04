'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, LayoutList, Search, X } from 'lucide-react';
import type { PublicCategoryDTO, PublicLocationDTO } from '@/lib/map-data';
import { scoreLocationMatch } from '@/lib/persian-normalize';
import { BlipIcon } from '@/components/blips/BlipIcon';

export interface SearchResultItem {
  id: number;
  slug: string;
  official_name: string;
  pdf_code: string | null;
  grid_ref: string | null;
  category_slug: string;
  category_name_fa: string;
  x_norm: number;
  y_norm: number;
  icon_key: string;
  blip_color: string;
  min_zoom_tier: number;
  aliases: string[];
  matchedAlias: string | null;
}

interface SearchHudProps {
  categories: PublicCategoryDTO[];
  locations: PublicLocationDTO[];
  activeCategorySlug: string | null;
  onSelectCategory: (slug: string | null) => void;
  onSelectLocation: (loc: SearchResultItem) => void;
  onSearchFocus?: () => void;
  pauseIndexOpen: boolean;
  onTogglePauseIndex: () => void;
}

export function SearchHud({
  categories,
  locations,
  activeCategorySlug,
  onSelectCategory,
  onSelectLocation,
  onSearchFocus,
  pauseIndexOpen,
  onTogglePauseIndex,
}: SearchHudProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [remoteState, setRemoteState] = useState<{
    query: string;
    items: SearchResultItem[];
  } | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const [railOverflow, setRailOverflow] = useState<{ canPrev: boolean; canNext: boolean }>({
    canPrev: false,
    canNext: false,
  });

  const updateRailOverflow = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (maxScroll <= 4) {
      setRailOverflow({ canPrev: false, canNext: false });
      return;
    }
    // In RTL, scrollLeft starts at 0 (right/start) and becomes negative as you scroll toward left/end
    const scrolled = Math.abs(el.scrollLeft);
    setRailOverflow({
      canPrev: scrolled > 4,
      canNext: scrolled < maxScroll - 4,
    });
  }, []);

  useEffect(() => {
    updateRailOverflow();
    const el = railRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateRailOverflow);
    ro.observe(el);
    return () => ro.disconnect();
  }, [categories.length, updateRailOverflow]);

  const scrollRailBy = (direction: 'prev' | 'next') => {
    const el = railRef.current;
    if (!el) return;
    // In RTL: 'prev' scrolls toward right (+180), 'next' scrolls toward left (-180)
    const delta = direction === 'prev' ? 190 : -190;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  // Sync mobile visualViewport height for virtual keyboard safe dropdown height
  useEffect(() => {
    const updateVv = () => {
      const h = window.visualViewport?.height ?? window.innerHeight;
      document.documentElement.style.setProperty('--vv-height', `${Math.round(h)}px`);
    };
    updateVv();
    window.visualViewport?.addEventListener('resize', updateVv);
    window.addEventListener('resize', updateVv);
    return () => {
      window.visualViewport?.removeEventListener('resize', updateVv);
      window.removeEventListener('resize', updateVv);
    };
  }, []);

  // Click outside closes dropdown
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Immediate client-side scored matches
  const localResults = useMemo<SearchResultItem[]>(() => {
    const q = query.trim();
    if (!q) return [];
    const scored: Array<{ item: SearchResultItem; score: number }> = [];
    for (const loc of locations) {
      const m = scoreLocationMatch(q, loc);
      if (m) {
        scored.push({
          item: {
            id: loc.id,
            slug: loc.slug,
            official_name: loc.official_name,
            pdf_code: loc.pdf_code,
            grid_ref: loc.grid_ref,
            category_slug: loc.category_slug,
            category_name_fa: loc.category_name_fa,
            x_norm: loc.x_norm,
            y_norm: loc.y_norm,
            icon_key: loc.icon_key,
            blip_color: loc.blip_color,
            min_zoom_tier: loc.min_zoom_tier,
            aliases: loc.aliases,
            matchedAlias: m.matchedAlias,
          },
          score: m.score + loc.priority * 0.1,
        });
      }
    }
    scored.sort((a, b) => b.score - a.score || a.item.id - b.item.id);
    return scored.slice(0, 20).map((s) => s.item);
  }, [locations, query]);

  // Background API sync for pg_trgm fallback parity
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setRemoteState(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/locations?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as { locations?: SearchResultItem[] };
        if (Array.isArray(json.locations)) {
          setRemoteState({ query: q, items: json.locations });
        }
      } catch {
        // ignore aborts/network errors; localResults remain responsive
      }
    }, 110);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  const trimmedQuery = query.trim();
  const results =
    remoteState && trimmedQuery && remoteState.query === trimmedQuery
      ? remoteState.items
      : localResults;
  const showDropdown = open && trimmedQuery.length > 0;

  const handleSelect = (item: SearchResultItem) => {
    setOpen(false);
    inputRef.current?.blur();
    onSelectLocation(item);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (results.length > 0 ? (prev - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[activeIdx]) {
      e.preventDefault();
      handleSelect(results[activeIdx]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const pauseButton = (
    <button
      type="button"
      data-testid="pause-index-toggle"
      aria-expanded={pauseIndexOpen}
      onClick={onTogglePauseIndex}
      className="hud-chamfer-box hud-focus relative shrink-0 px-3 py-2 text-xs font-bold text-[#F4F6FB] transition-transform hover:scale-[1.02] active:scale-95 sm:py-2.5"
    >
      <div
        className={`hud-chamfer-bg ${pauseIndexOpen ? 'hud-chamfer-bg-magenta' : ''}`}
      />
      <span className="relative z-10 flex items-center gap-1.5 whitespace-nowrap">
        <span
          className={`h-2 w-2 rounded-full ${
            pauseIndexOpen ? 'bg-[#FF4D97]' : 'bg-[#00E5FF]'
          }`}
        />
        <LayoutList className="h-3.5 w-3.5 text-[#38ECFF]" aria-hidden="true" />
        <span>فهرست مکان‌ها</span>
      </span>
    </button>
  );

  return (
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col gap-2 px-3 pt-3 sm:px-4 md:max-w-[740px] lg:max-w-[860px]"
    >
      {/* Row 1: Full-width Search Box on mobile; Search + Pause Index side-by-side on >= sm */}
      <div className="pointer-events-auto flex w-full items-center gap-2">
        <div className="hud-chamfer-box relative min-w-0 flex-1">
          <div className="hud-chamfer-bg" />
          {/* Boot-in neon laser sweep */}
          <div className="pointer-events-none absolute inset-x-3 top-0 z-20 h-[2px] overflow-hidden">
            <div className="animate-hud-laser-sweep h-full w-1/2 bg-gradient-to-r from-transparent via-[#00E5FF] to-[#FF2A85]" />
          </div>
          <div className="relative z-10 flex items-center gap-2 px-3 py-1.5">
            <Search className="h-4 w-4 shrink-0 text-[#38ECFF]" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              role="searchbox"
              aria-label="جست‌وجوی مکان، کد نقشه یا نام مستعار"
              placeholder="دنبال کجایی؟ اسم، کد (CMP) یا اسم خودمونی..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
                setOpen(true);
              }}
              onFocus={() => {
                setOpen(true);
                onSearchFocus?.();
              }}
              onKeyDown={handleKeyDown}
              className="hud-focus min-w-0 flex-1 bg-transparent py-1 text-base text-[#F4F6FB] placeholder:text-xs sm:placeholder:text-sm placeholder:text-[#94A0BE] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="پاک کردن جست‌وجو"
                onClick={() => {
                  setQuery('');
                  setRemoteState(null);
                  setOpen(false);
                  inputRef.current?.focus();
                }}
                className="hud-focus flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#C4CEE3] hover:bg-white/10 hover:text-[#F4F6FB]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Search Results Dropdown */}
          {showDropdown && (
            <div
              role="listbox"
              aria-label="نتایج جست‌وجو"
              className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-y-auto rounded-lg border border-[#38ECFF]/30 bg-[#111522] shadow-2xl"
              style={{
                maxHeight: 'calc(var(--vv-height, 100dvh) - 136px)',
              }}
            >
              {results.length === 0 ? (
                <div className="px-4 py-5 text-center text-sm text-[#C4CEE3]">
                  اینجا همچین جایی پیدا نشد! اسم دیگه یا کدش رو بزن.
                </div>
              ) : (
                <ul className="divide-y divide-white/5 py-1">
                  {results.map((item, idx) => {
                    const isActive = idx === activeIdx;
                    return (
                      <li key={item.slug}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setActiveIdx(idx)}
                          onClick={() => handleSelect(item)}
                          className={`hud-focus flex w-full items-center gap-3 border-s-[3px] px-3 py-2.5 text-start transition-colors ${
                            isActive
                              ? 'border-[#00E5FF] bg-[#191F33]'
                              : 'border-transparent hover:border-[#FF4D97] hover:bg-[#191F33]/80'
                          }`}
                        >
                          <div className="shrink-0">
                            <BlipIcon
                              iconKey={item.icon_key}
                              color={item.blip_color}
                              pdfCode={item.pdf_code}
                              size={30}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-semibold text-[#F4F6FB]">
                                {item.official_name}
                              </span>
                              {item.pdf_code && (
                                <span
                                  dir="ltr"
                                  className="font-telemetry shrink-0 rounded bg-[#07090F] px-1.5 py-0.5 text-[11px] font-bold text-[#FFD166]"
                                >
                                  {item.pdf_code}
                                </span>
                              )}
                              {item.grid_ref && (
                                <span
                                  dir="ltr"
                                  className="font-telemetry shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-[#38ECFF]"
                                >
                                  {item.grid_ref}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#94A0BE]">
                              <span>{item.category_name_fa}</span>
                              {item.matchedAlias && (
                                <span className="rounded bg-[#FF4D97]/15 px-1.5 py-0.5 text-[11px] text-[#FF85B8]">
                                  معروف به: {item.matchedAlias}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Desktop/Tablet inline Pause Index Toggle (>= sm) */}
        <div className="hidden sm:block">{pauseButton}</div>
      </div>

      {/* Row 2: On mobile (< sm), pinned Pause Index button + scrollable category chips rail (with desktop wheel & arrows) */}
      <div className="pointer-events-auto flex w-full items-center gap-1.5">
        <div className="shrink-0 sm:hidden">{pauseButton}</div>
        {railOverflow.canPrev && (
          <button
            type="button"
            aria-label="اسکرول دسته‌بندی‌ها به راست"
            onClick={() => scrollRailBy('prev')}
            className="hud-focus hidden h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#38ECFF]/35 bg-[#111522]/95 text-[#38ECFF] shadow-md transition-colors hover:border-[#00E5FF] hover:bg-[#191F33] sm:flex"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
        <div
          ref={railRef}
          onScroll={updateRailOverflow}
          onWheel={(e) => {
            const el = railRef.current;
            if (!el || el.scrollWidth <= el.clientWidth + 2) return;
            if (Math.abs(e.deltaY) >= Math.abs(e.deltaX) && e.deltaY !== 0) {
              el.scrollBy({ left: -e.deltaY, behavior: 'auto' });
            }
          }}
          className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 pe-4"
          style={{
            WebkitMaskImage: railOverflow.canNext
              ? 'linear-gradient(to left, transparent 0px, black 18px, black 100%)'
              : undefined,
            maskImage: railOverflow.canNext
              ? 'linear-gradient(to left, transparent 0px, black 18px, black 100%)'
              : undefined,
          }}
          role="group"
          aria-label="فیلتر دسته‌بندی مکان‌ها"
        >
          <button
            type="button"
            aria-pressed={activeCategorySlug === null}
            onClick={() => onSelectCategory(null)}
            className={`hud-focus shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              activeCategorySlug === null
                ? 'border-[#00E5FF] bg-[#00E5FF] text-[#07090F]'
                : 'border-white/15 bg-[#111522]/95 text-[#C4CEE3] hover:border-[#38ECFF]/50'
            }`}
          >
            همه
          </button>
          {categories.map((cat) => {
            const active = activeCategorySlug === cat.slug;
            return (
              <button
                key={cat.slug}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectCategory(active ? null : cat.slug)}
                className={`hud-focus shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#FF4D97] bg-[#FF4D97] text-[#07090F]'
                    : 'border-white/15 bg-[#111522]/95 text-[#C4CEE3] hover:border-[#FF85B8]/60'
                }`}
              >
                {cat.name_fa}
              </button>
            );
          })}
        </div>
        {railOverflow.canNext && (
          <button
            type="button"
            aria-label="اسکرول دسته‌بندی‌ها به چپ"
            onClick={() => scrollRailBy('next')}
            className="hud-focus hidden h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#38ECFF]/35 bg-[#111522]/95 text-[#38ECFF] shadow-md transition-colors hover:border-[#00E5FF] hover:bg-[#191F33] sm:flex"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
      </div>
    </motion.div>
  );
}
