'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Maximize2, Minus, Music2, Plus, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import type { PublicCategoryDTO, PublicLocationDTO, PublicPhotoDTO } from '@/lib/map-data';
import {
  computeDeclutteredNodes,
  getSectorForNorm,
  type RenderedClusterNode,
} from '@/lib/map-geometry';
import { playGtaMenuClick, playGtaWaypointChime, triggerHaptic } from '@/lib/audio-sfx';
import {
  isRadioMuted,
  isRadioPlaying,
  subscribeRadio,
  toggleRadio,
  unlockAndStartRadio,
} from '@/lib/bg-radio';
import { BlipIcon, LockOnReticle, RadarPulse } from '@/components/blips/BlipIcon';
import {
  MapViewport,
  type MapViewportHandle,
  type ViewportSnapshot,
} from '@/components/map/MapViewport';
import { SectorTelemetryHud } from '@/components/map/SectorTelemetryHud';
import { SearchHud, type SearchResultItem } from './SearchHud';
import { PauseIndexDrawer } from './PauseIndexDrawer';
import { BottomSheet, type SheetSnap } from './BottomSheet';
import { PhotoLightbox } from './PhotoLightbox';
import { LeonidaSplash } from './LeonidaSplash';

interface StudentMapShellProps {
  categories: PublicCategoryDTO[];
  locations: PublicLocationDTO[];
  initialSelectedSlug?: string | null;
}

export function StudentMapShell({
  categories,
  locations,
  initialSelectedSlug = null,
}: StudentMapShellProps) {
  const mapRef = useRef<MapViewportHandle | null>(null);

  const [viewport, setViewport] = useState<ViewportSnapshot>({
    scale: 1,
    baseFitScale: 0.25,
    centerXNorm: 0.5,
    centerYNorm: 0.5,
    viewportRectNorm: null,
  });

  const [activeCategorySlug, setActiveCategorySlug] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(() => {
    if (!initialSelectedSlug) return null;
    return locations.some((l) => l.slug === initialSelectedSlug) ? initialSelectedSlug : null;
  });
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('half');
  const [pauseIndexOpen, setPauseIndexOpen] = useState(false);

  const [detailPhotos, setDetailPhotos] = useState<PublicPhotoDTO[]>([]);
  const [detailDescription, setDetailDescription] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [coLocatedList, setCoLocatedList] = useState<PublicLocationDTO[] | null>(null);
  const [overviewHintDismissed, setOverviewHintDismissed] = useState(false);
  const coLocatedCloseRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (coLocatedList) {
      coLocatedCloseRef.current?.focus();
    }
  }, [coLocatedList]);

  // Tier B Vibe controls: SFX strictly muted by default
  const [sfxEnabled, setSfxEnabled] = useState(false);
  const [retroMode, setRetroMode] = useState(false);
  const [radioPlaying, setRadioPlaying] = useState(false);
  const [showRadioToast, setShowRadioToast] = useState(false);
  const radioToastShownRef = useRef(false);

  // Unlock Vice Radio softly on first user gesture (unless previously muted)
  useEffect(() => {
    setRadioPlaying(isRadioPlaying());

    let cleanedUp = false;
    const handleFirstGesture = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-testid="radio-toggle"]')) {
        return;
      }
      if (isRadioMuted() || isRadioPlaying()) {
        cleanupListeners();
        return;
      }
      unlockAndStartRadio();
    };

    const cleanupListeners = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      window.removeEventListener('pointerdown', handleFirstGesture, { capture: true });
      window.removeEventListener('click', handleFirstGesture, { capture: true });
      window.removeEventListener('keydown', handleFirstGesture, { capture: true });
    };

    const unsub = subscribeRadio(() => {
      const playing = isRadioPlaying();
      setRadioPlaying(playing);
      if (playing && !radioToastShownRef.current) {
        radioToastShownRef.current = true;
        setShowRadioToast(true);
      }
      if (playing || isRadioMuted()) {
        cleanupListeners();
      }
    });

    if (!isRadioMuted() && !isRadioPlaying()) {
      window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
      window.addEventListener('click', handleFirstGesture, { capture: true, passive: true });
      window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
    }

    return () => {
      unsub();
      cleanupListeners();
    };
  }, []);

  useEffect(() => {
    if (!showRadioToast) return;
    const timer = window.setTimeout(() => setShowRadioToast(false), 3500);
    return () => window.clearTimeout(timer);
  }, [showRadioToast]);

  const selectedLocation = useMemo(
    () => locations.find((l) => l.slug === selectedSlug) ?? null,
    [locations, selectedSlug],
  );

  // Load full location detail (photos + description) when selectedSlug changes
  useEffect(() => {
    if (!selectedSlug) {
      setDetailPhotos([]);
      setDetailDescription(null);
      setLoadingDetail(false);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    fetch(`/api/locations/${encodeURIComponent(selectedSlug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.location) return;
        setDetailPhotos(data.location.photos ?? []);
        setDetailDescription(data.location.description ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSlug]);

  const flyToLocation = useCallback((loc: Pick<PublicLocationDTO, 'x_norm' | 'y_norm' | 'min_zoom_tier'>) => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const targetScale =
      loc.min_zoom_tier === 3 ? 3.1 : loc.min_zoom_tier === 2 ? 2.45 : isMobile ? 2.35 : 1.95;
    mapRef.current?.flyToNorm(loc.x_norm, loc.y_norm, targetScale, {
      frameAtYRatio: isMobile ? 0.32 : 0.5,
      frameOffsetX: isMobile ? 0 : -180,
    });
  }, []);

  // Center on initial ?loc= slug after mount
  useEffect(() => {
    if (!initialSelectedSlug) return;
    const loc = locations.find((l) => l.slug === initialSelectedSlug);
    if (!loc) return;
    const timer = setTimeout(() => {
      flyToLocation(loc);
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Browser Back/Forward sync for ?loc= and Lightbox
  useEffect(() => {
    const onPopState = () => {
      if (lightboxIndex !== null) {
        setLightboxIndex(null);
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const locParam = params.get('loc');
      if (locParam && locations.some((l) => l.slug === locParam)) {
        setSelectedSlug(locParam);
        setSheetSnap('half');
      } else {
        setSelectedSlug(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [lightboxIndex, locations]);

  const selectLocation = useCallback(
    (loc: Pick<PublicLocationDTO, 'slug' | 'x_norm' | 'y_norm' | 'min_zoom_tier' | 'category_slug'>, clearConflictingFilter = false) => {
      if (clearConflictingFilter && activeCategorySlug && activeCategorySlug !== loc.category_slug) {
        setActiveCategorySlug(null);
      }
      setCoLocatedList(null);
      setPauseIndexOpen(false);
      setLightboxIndex(null);
      setSelectedSlug(loc.slug);
      setSheetSnap('half');

      playGtaWaypointChime(sfxEnabled);
      triggerHaptic(10);

      const url = new URL(window.location.href);
      if (url.searchParams.get('loc') !== loc.slug) {
        url.searchParams.set('loc', loc.slug);
        window.history.pushState({ loc: loc.slug }, '', url.toString());
      }

      flyToLocation(loc);
    },
    [activeCategorySlug, flyToLocation, sfxEnabled],
  );

  const closeSheet = useCallback(() => {
    setSelectedSlug(null);
    setLightboxIndex(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has('loc')) {
      url.searchParams.delete('loc');
      window.history.pushState({}, '', url.toString());
    }
  }, []);

  const openLightbox = useCallback((idx: number) => {
    setLightboxIndex(idx);
    window.history.pushState({ lightbox: true, loc: selectedSlug }, '', window.location.href);
  }, [selectedSlug]);

  const closeLightbox = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.state?.lightbox) {
      window.history.back();
    } else {
      setLightboxIndex(null);
    }
  }, []);

  // Centralized Escape hierarchy: Lightbox -> Co-located chooser -> Pause Index -> BottomSheet
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxIndex !== null) {
        closeLightbox();
      } else if (coLocatedList) {
        setCoLocatedList(null);
      } else if (pauseIndexOpen) {
        setPauseIndexOpen(false);
      } else if (selectedSlug) {
        closeSheet();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeLightbox, closeSheet, coLocatedList, lightboxIndex, pauseIndexOpen, selectedSlug]);

  const handleClusterTap = useCallback(
    (cluster: RenderedClusterNode) => {
      playGtaMenuClick(sfxEnabled);
      triggerHaptic(10);
      if ((cluster.isCoLocated && viewport.scale >= 1.6) || viewport.scale >= 4.6) {
        setCoLocatedList(cluster.locations);
        return;
      }
      const nextScale = Math.min(5.2, Math.max(viewport.scale * 1.9, 2.2));
      mapRef.current?.flyToNorm(cluster.x_norm, cluster.y_norm, nextScale);
    },
    [sfxEnabled, viewport.scale],
  );

  const handleSelectCategory = useCallback(
    (slug: string | null) => {
      playGtaMenuClick(sfxEnabled);
      setActiveCategorySlug(slug);
      if (!slug) return;
      const matches = locations.filter((l) => l.category_slug === slug);
      if (matches.length === 0) return;

      let minX = 1;
      let maxX = 0;
      let minY = 1;
      let maxY = 0;
      let sumX = 0;
      let sumY = 0;
      for (const m of matches) {
        if (m.x_norm < minX) minX = m.x_norm;
        if (m.x_norm > maxX) maxX = m.x_norm;
        if (m.y_norm < minY) minY = m.y_norm;
        if (m.y_norm > maxY) maxY = m.y_norm;
        sumX += m.x_norm;
        sumY += m.y_norm;
      }
      const span = Math.max(maxX - minX, maxY - minY);
      const targetScale =
        matches.length === 1 ? 2.3 : span < 0.22 ? 2.15 : span < 0.48 ? 1.55 : 1.05;
      mapRef.current?.flyToNorm(sumX / matches.length, sumY / matches.length, targetScale);
    },
    [locations, sfxEnabled],
  );

  const renderNodes = useMemo(
    () =>
      computeDeclutteredNodes({
        locations,
        scale: viewport.scale,
        stageScreenScale: viewport.baseFitScale * viewport.scale,
        viewportRectNorm: viewport.viewportRectNorm,
        activeCategorySlug,
        selectedSlug,
      }),
    [activeCategorySlug, locations, selectedSlug, viewport],
  );

  const activeCategoryMatchCount = useMemo(
    () =>
      activeCategorySlug
        ? locations.filter((l) => l.category_slug === activeCategorySlug).length
        : locations.length,
    [activeCategorySlug, locations],
  );

  const liveSector = useMemo(
    () => getSectorForNorm(viewport.centerXNorm, viewport.centerYNorm),
    [viewport.centerXNorm, viewport.centerYNorm],
  );

  const hideThumbHudOnSheet = selectedLocation !== null && sheetSnap !== 'peek';
  const isZoomedOut = viewport.scale <= 1.2;

  const getBlipVisualSize = (tier: number, isSelected: boolean): number => {
    if (isSelected) return viewport.scale <= 1.25 ? 28 : viewport.scale < 2.2 ? 32 : 34;
    if (viewport.scale <= 1.25) return tier === 1 ? 21 : 17;
    if (viewport.scale < 2.2) return tier === 1 ? 25 : 21;
    return tier === 1 ? 29 : 24;
  };

  return (
    <MotionConfig reducedMotion="user">
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#090B12]">
      <LeonidaSplash skipByDefault={Boolean(initialSelectedSlug)} />

      {/* Map Viewport with GPU screen-space pin overlay (zero mid-drag re-renders) */}
      <MapViewport
        ref={mapRef}
        onViewportChange={setViewport}
        screenOverlay={renderNodes.map((node) => {
          if (node.kind === 'cluster') {
            const leadLoc = node.locations[0];
            const dotColors = Array.from(new Set(node.locations.map((l) => l.blip_color))).slice(0, 3);
            return (
              <button
                key={node.id}
                type="button"
                data-testid="map-cluster"
                data-count={node.count}
                data-norm-x={node.x_norm}
                data-norm-y={node.y_norm}
                aria-label={`${node.count} مکان توی این محدوده`}
                title={`${node.count} مکان توی این محدوده — کلیک کن تا باز بشه`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleClusterTap(node);
                }}
                className="hud-focus no-map-pan pointer-events-auto absolute top-0 left-0 flex h-11 w-11 items-center justify-center rounded-full"
              >
                {node.isCoLocated ? (
                  <>
                    <BlipIcon
                      iconKey={leadLoc.icon_key}
                      color={leadLoc.blip_color}
                      pdfCode={leadLoc.pdf_code}
                      size={isZoomedOut ? 22 : 26}
                    />
                    <span
                      dir="ltr"
                      className="font-telemetry absolute top-0.5 left-0.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-[#07090F] bg-[#FF4D97] px-1 text-[10px] font-extrabold text-[#07090F]"
                    >
                      {node.count}
                    </span>
                  </>
                ) : (
                  <span className="inline-flex h-7 items-center gap-1 rounded-full border border-[#00E5FF]/85 bg-[#090B12]/95 px-2">
                    <span className="flex items-center -space-x-1" aria-hidden="true">
                      {dotColors.map((c) => (
                        <span
                          key={c}
                          className="h-2 w-2 rounded-full ring-1 ring-[#090B12]"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </span>
                    <span dir="ltr" className="font-telemetry text-[11px] font-extrabold text-[#F4F6FB]">
                      {node.count}
                    </span>
                  </span>
                )}
              </button>
            );
          }

          const loc = node.location;
          const isSelected = loc.slug === selectedSlug;
          const visualSize = getBlipVisualSize(loc.min_zoom_tier, isSelected);
          const isLetterBlip = loc.icon_key === 'mission_letter';
          return (
            <div
              key={loc.slug}
              data-norm-x={loc.x_norm}
              data-norm-y={loc.y_norm}
              style={{
                zIndex: isSelected ? 25 : loc.min_zoom_tier === 1 ? 12 : 10,
              }}
              className="pointer-events-none absolute top-0 left-0"
            >
              {isSelected && <RadarPulse color={loc.blip_color} />}

              <button
                type="button"
                data-testid="map-pin"
                data-slug={loc.slug}
                data-tier={loc.min_zoom_tier}
                data-selected={isSelected ? 'true' : 'false'}
                aria-label={loc.official_name}
                onClick={(e) => {
                  e.stopPropagation();
                  selectLocation(loc, false);
                }}
                className="hud-focus no-map-pan pointer-events-auto relative flex h-11 w-11 items-center justify-center rounded-full active:scale-95"
              >
                {isSelected && <LockOnReticle />}
                {isLetterBlip ? (
                  <BlipIcon
                    iconKey={loc.icon_key}
                    color={loc.blip_color}
                    pdfCode={loc.pdf_code}
                    size={visualSize}
                  />
                ) : (
                  <span
                    className={`flex items-center justify-center rounded-full bg-[#090B12]/88 p-[3px] border ${
                      isSelected ? 'border-[#00E5FF]' : 'border-white/25'
                    }`}
                  >
                    <BlipIcon
                      iconKey={loc.icon_key}
                      color={loc.blip_color}
                      pdfCode={loc.pdf_code}
                      size={visualSize}
                    />
                  </span>
                )}
              </button>

              {node.showLabel && (
                <div
                  data-testid="map-pin-label"
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 truncate font-semibold whitespace-nowrap ${
                    isZoomedOut
                      ? 'top-[calc(50%+15px)] max-w-[118px] rounded-full px-1.5 py-[1px] text-[9.5px] sm:max-w-[168px] sm:text-[10.5px]'
                      : 'top-[calc(50%+19px)] max-w-[196px] rounded px-2 py-0.5 text-[11px]'
                  } ${
                    isSelected
                      ? 'border border-[#00E5FF] bg-[#07090F] text-[#38ECFF]'
                      : 'border border-white/15 bg-[#090B12]/90 text-[#F4F6FB]'
                  }`}
                >
                  {loc.official_name}
                </div>
              )}
            </div>
          );
        })}
      />

      {/* Static Leonida Dusk Vignette */}
      <div className="leonida-dusk-vignette absolute inset-0 z-10" aria-hidden="true" />

      {/* Opt-in Retro Scanline Overlay + VHS Tracking Beam */}
      {retroMode && (
        <>
          <div
            data-testid="retro-overlay"
            className="leonida-retro-scanlines absolute inset-0 z-10"
            aria-hidden="true"
          />
          <div
            className="leonida-vhs-beam fixed inset-x-0 top-0 z-10"
            aria-hidden="true"
          />
        </>
      )}

      {/* Search + Category Chips + Pause Index Trigger */}
      <SearchHud
        categories={categories}
        locations={locations}
        activeCategorySlug={activeCategorySlug}
        onSelectCategory={handleSelectCategory}
        onSelectLocation={(item: SearchResultItem) => selectLocation(item, true)}
        onSearchFocus={() => {
          if (typeof window !== 'undefined' && window.innerWidth < 768 && selectedSlug) {
            closeSheet();
          }
        }}
        pauseIndexOpen={pauseIndexOpen}
        onTogglePauseIndex={() => {
          playGtaMenuClick(sfxEnabled);
          setPauseIndexOpen((prev) => !prev);
        }}
      />

      {/* Empty Category Feedback Pill */}
      {activeCategorySlug && activeCategoryMatchCount === 0 && (
        <div className="fixed top-28 left-1/2 z-20 -translate-x-1/2">
          <button
            type="button"
            onClick={() => handleSelectCategory(null)}
            className="hud-focus flex items-center gap-2 rounded-full border border-[#FF4D97]/50 bg-[#111522]/95 px-4 py-1.5 text-xs font-semibold text-[#F4F6FB] shadow-xl hover:border-[#00E5FF]"
          >
            <span>اینجا فعلاً خالیه!</span>
            <span className="text-[#38ECFF]">• نمایش همه</span>
          </button>
        </div>
      )}

      {/* Subtle Zoom-Out / Overview Hint Pill */}
      {isZoomedOut && !selectedLocation && !activeCategorySlug && !overviewHintDismissed && (
        <div
          data-testid="zoom-out-hint"
          className="fixed bottom-4 start-3 z-20 flex max-w-[235px] items-center gap-2 rounded-full border border-[#38ECFF]/30 bg-[#111522]/95 px-3 py-1.5 text-[11px] font-medium text-[#C4CEE3] shadow-lg sm:max-w-none md:bottom-16"
        >
          <span className="truncate">برای دیدن همه نقاط زوم کن یا دسته انتخاب کن</span>
          <button
            type="button"
            aria-label="بستن راهنما"
            onClick={() => setOverviewHintDismissed(true)}
            className="hud-focus flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#94A0BE] hover:bg-white/10 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Corner Compass + Live Sector Telemetry HUD (single responsive instance) */}
      <div className="pointer-events-none fixed top-[112px] end-3 z-20 sm:top-[108px] md:top-auto md:bottom-4 md:start-3 md:end-auto">
        <SectorTelemetryHud sector={liveSector} zoom={viewport.scale} />
      </div>

      {/* Vice Radio Now-Playing Neon Mini Toast */}
      {showRadioToast && (
        <div
          data-testid="radio-now-playing-toast"
          aria-live="polite"
          dir="ltr"
          className="pointer-events-none fixed top-[112px] start-3 z-20 flex max-w-[225px] items-center gap-2 rounded-full border border-[#FF4D97]/65 bg-[#0D111D]/95 px-3 py-1.5 text-[11px] font-semibold text-[#F4F6FB] shadow-[0_0_18px_rgba(255,42,133,0.28)] sm:top-[108px] sm:max-w-xs md:top-auto md:bottom-4 md:end-16 md:start-auto"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#38ECFF] shadow-[0_0_8px_#38ECFF]" aria-hidden="true" />
          <span className="font-telemetry truncate tracking-wide text-[#FF85B8]">
            ♫ Vice Radio · Love Is a Long Road
          </span>
        </div>
      )}

      {/* Thumb-Zone Zoom + Vibe Controls */}
      <div
        className={`fixed end-3 z-20 flex flex-col items-center gap-2 transition-all duration-200 ${
          selectedLocation && sheetSnap === 'peek' ? 'bottom-[156px]' : 'bottom-4'
        } ${hideThumbHudOnSheet ? 'pointer-events-none opacity-0 md:pointer-events-auto md:opacity-100' : 'opacity-100'}`}
      >
        <div className="hud-chamfer-box flex flex-col overflow-hidden p-1">
          <div className="hud-chamfer-bg" />
          <div className="relative z-10 flex flex-col gap-1">
            <button
              type="button"
              aria-label="بزرگ‌نمایی (+)"
              onClick={() => {
                playGtaMenuClick(sfxEnabled);
                mapRef.current?.zoomIn();
              }}
              className="hud-focus flex h-10 w-10 items-center justify-center rounded text-[#F4F6FB] hover:bg-white/10"
            >
              <Plus className="h-4 w-4 text-[#38ECFF]" />
            </button>
            <button
              type="button"
              aria-label="کوچک‌نمایی (-)"
              onClick={() => {
                playGtaMenuClick(sfxEnabled);
                mapRef.current?.zoomOut();
              }}
              className="hud-focus flex h-10 w-10 items-center justify-center rounded text-[#F4F6FB] hover:bg-white/10"
            >
              <Minus className="h-4 w-4 text-[#38ECFF]" />
            </button>
            <button
              type="button"
              aria-label="نمای کلی (Fit)"
              onClick={() => {
                playGtaMenuClick(sfxEnabled);
                mapRef.current?.resetFit();
              }}
              className="hud-focus flex h-10 w-10 items-center justify-center rounded text-[#FFD166] hover:bg-white/10"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Vibe Controls: Retro Mode, Vice Radio & SFX Audio Toggle */}
        <div className="hud-chamfer-box flex flex-col gap-1 p-1">
          <div className="hud-chamfer-bg hud-chamfer-bg-magenta" />
          <div className="relative z-10 flex flex-col gap-1">
            <button
              type="button"
              aria-label="حالت رترو"
              aria-pressed={retroMode}
              onClick={() => {
                playGtaMenuClick(sfxEnabled);
                setRetroMode((prev) => !prev);
              }}
              className={`hud-focus flex h-10 w-10 items-center justify-center rounded transition-colors ${
                retroMode ? 'bg-[#FF4D97] text-[#07090F]' : 'text-[#FF85B8] hover:bg-white/10'
              }`}
              title="حالت رترو"
            >
              <Sparkles className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="radio-toggle"
              aria-label={radioPlaying ? 'قطع موسیقی پس‌زمینه' : 'پخش موسیقی پس‌زمینه'}
              aria-pressed={radioPlaying}
              onClick={() => {
                playGtaMenuClick(sfxEnabled);
                toggleRadio();
              }}
              className={`hud-focus relative flex min-h-10 min-w-10 h-10 w-10 items-center justify-center rounded transition-colors ${
                radioPlaying
                  ? 'bg-[#FF4D97] text-[#07090F] shadow-[0_0_12px_rgba(255,77,151,0.55)]'
                  : 'text-[#FF85B8] hover:bg-white/10'
              }`}
              title={radioPlaying ? 'قطع موسیقی پس‌زمینه' : 'پخش موسیقی پس‌زمینه'}
            >
              {radioPlaying && (
                <span
                  className="pointer-events-none absolute inset-0 rounded border border-[#38ECFF]/80 opacity-45 animate-ping motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              <Music2 className="relative z-10 h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={sfxEnabled ? 'قطع صدای افکت' : 'فعال‌سازی صدای منو'}
              aria-pressed={sfxEnabled}
              onClick={() => {
                const next = !sfxEnabled;
                setSfxEnabled(next);
                if (next) playGtaMenuClick(true);
              }}
              className={`hud-focus flex h-10 w-10 items-center justify-center rounded transition-colors ${
                sfxEnabled ? 'bg-[#00E5FF] text-[#07090F]' : 'text-[#C4CEE3] hover:bg-white/10'
              }`}
              title="صدای منو"
            >
              {sfxEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Co-Located Pins Chooser at Max Zoom */}
      {coLocatedList && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setCoLocatedList(null)}
        >
          <div
            data-testid="colocated-chooser"
            role="dialog"
            aria-modal="true"
            aria-label="انتخاب مکان در این نقطه"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl border border-[#00E5FF]/40 bg-[#111522] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F4F6FB]">
                {coLocatedList.length} مکان در این نقطه
              </h3>
              <button
                ref={coLocatedCloseRef}
                type="button"
                aria-label="بستن"
                onClick={() => setCoLocatedList(null)}
                className="hud-focus flex h-8 w-8 items-center justify-center rounded-md bg-[#191F33] text-[#C4CEE3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="max-h-64 space-y-1.5 overflow-y-auto">
              {coLocatedList.map((loc) => (
                <li key={loc.slug}>
                  <button
                    type="button"
                    onClick={() => selectLocation(loc, false)}
                    className="hud-focus flex w-full items-center gap-2.5 rounded-lg border border-white/10 bg-[#191F33] px-3 py-2 text-start hover:border-[#00E5FF]"
                  >
                    <BlipIcon
                      iconKey={loc.icon_key}
                      color={loc.blip_color}
                      pdfCode={loc.pdf_code}
                      size={28}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#F4F6FB]">
                        {loc.official_name}
                      </p>
                      <p className="text-xs text-[#94A0BE]">{loc.category_name_fa}</p>
                    </div>
                    {loc.pdf_code && (
                      <span
                        dir="ltr"
                        className="font-telemetry rounded bg-[#07090F] px-1.5 py-0.5 text-xs font-bold text-[#FFD166]"
                      >
                        {loc.pdf_code}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* GTA Pause Index Drawer */}
      <PauseIndexDrawer
        open={pauseIndexOpen}
        categories={categories}
        locations={locations}
        selectedSlug={selectedSlug}
        onSelectLocation={(loc) => selectLocation(loc, true)}
        onClose={() => setPauseIndexOpen(false)}
      />

      {/* 3-Snap Bottom Sheet / Desktop Side Drawer */}
      {selectedLocation && (
        <BottomSheet
          location={selectedLocation}
          detailPhotos={detailPhotos}
          detailDescription={detailDescription}
          loadingDetail={loadingDetail}
          snap={sheetSnap}
          onSnapChange={setSheetSnap}
          onClose={closeSheet}
          onOpenLightbox={openLightbox}
        />
      )}

      {/* Fullscreen Lightbox */}
      {selectedLocation && lightboxIndex !== null && detailPhotos.length > 0 && (
        <PhotoLightbox
          photos={detailPhotos}
          index={lightboxIndex}
          locationName={selectedLocation.official_name}
          onChangeIndex={setLightboxIndex}
          onClose={closeLightbox}
        />
      )}
    </main>
    </MotionConfig>
  );
}
