'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Download,
  Eye,
  FolderKanban,
  KeyRound,
  LogOut,
  MapPinPlus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { AdminLocationDTO } from '@/lib/admin-queries';
import type { AuthenticatedAdmin } from '@/lib/auth';
import type { PublicLocationDTO } from '@/lib/map-data';
import { normalizeSearchText } from '@/lib/persian-normalize';
import { getSectorForNorm } from '@/lib/map-geometry';
import { BlipIcon, LockOnReticle } from '@/components/blips/BlipIcon';
import {
  MapViewport,
  type MapViewportHandle,
  type ViewportSnapshot,
} from '@/components/map/MapViewport';
import { SectorTelemetryHud } from '@/components/map/SectorTelemetryHud';
import { StudentMapShell } from '@/components/student/StudentMapShell';
import { BlipPicker } from './BlipPicker';
import { AliasEditor } from './AliasEditor';
import { PhotoUploader } from './PhotoUploader';
import { CategoryManager, type AdminCategoryItem } from './CategoryManager';
import { PasswordModal } from './PasswordModal';
import { AdminUsersModal } from './AdminUsersModal';

type CompletionFilter = 'all' | 'draft' | 'no_photo' | 'no_alias';

interface AdminWorkbenchProps {
  admin: AuthenticatedAdmin;
  initialLocations: AdminLocationDTO[];
  initialCategories: AdminCategoryItem[];
}

interface PendingDragMove {
  locId: number;
  officialName: string;
  origX: number;
  origY: number;
  currX: number;
  currY: number;
}

interface UndoToastState {
  locId: number;
  officialName: string;
  origX: number;
  origY: number;
}

export function AdminWorkbench({
  admin,
  initialLocations,
  initialCategories,
}: AdminWorkbenchProps) {
  const router = useRouter();
  const mapRef = useRef<MapViewportHandle | null>(null);

  const [locations, setLocations] = useState<AdminLocationDTO[]>(initialLocations);
  const [categories, setCategories] = useState<AdminCategoryItem[]>(initialCategories);
  const [viewport, setViewport] = useState<ViewportSnapshot>({
    scale: 1,
    baseFitScale: 0.25,
    centerXNorm: 0.5,
    centerYNorm: 0.5,
    viewportRectNorm: null,
  });

  // Modes & Modals
  const [placeMode, setPlaceMode] = useState(false);
  const [previewStudent, setPreviewStudent] = useState(false);
  const [catManagerOpen, setCatManagerOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [usersModalOpen, setUsersModalOpen] = useState(false);

  // List & Selection
  const [filterTab, setFilterTab] = useState<CompletionFilter>('all');
  const [filterCategoryId, setFilterCategoryId] = useState<number | 'all'>('all');
  const [listSearch, setListSearch] = useState('');
  const [selectedLocId, setSelectedLocId] = useState<number | null>(null);
  const [creatingMode, setCreatingMode] = useState(false);
  const [manualIconTouched, setManualIconTouched] = useState(false);

  const inspectorScrollRef = useRef<HTMLDivElement | null>(null);
  const secInfoRef = useRef<HTMLDivElement | null>(null);
  const secAliasRef = useRef<HTMLDivElement | null>(null);
  const secIconRef = useRef<HTMLDivElement | null>(null);
  const secPhotoRef = useRef<HTMLDivElement | null>(null);

  // Form fields (used both for creating new pin and editing selected pin)
  const [formOfficialName, setFormOfficialName] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formPdfCode, setFormPdfCode] = useState('');
  const [formGridRef, setFormGridRef] = useState('');
  const [formCategoryId, setFormCategoryId] = useState<number>(initialCategories[0]?.id ?? 1);
  const [formXNorm, setFormXNorm] = useState(0.5);
  const [formYNorm, setFormYNorm] = useState(0.5);
  const [formIconKey, setFormIconKey] = useState('mission_letter');
  const [formColor, setFormColor] = useState('#FFD166');
  const [formZoomTier, setFormZoomTier] = useState(1);
  const [formPriority, setFormPriority] = useState(60);
  const [formDescription, setFormDescription] = useState('');
  const [formPublished, setFormPublished] = useState(true);
  const [stagedAliases, setStagedAliases] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<AdminLocationDTO | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');

  // 6px-guarded drag state
  const dragSessionRef = useRef<{
    locId: number;
    officialName: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    exceededThreshold: boolean;
    currX: number;
    currY: number;
  } | null>(null);
  const [pendingMove, setPendingMove] = useState<PendingDragMove | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === selectedLocId) ?? null,
    [locations, selectedLocId],
  );

  const isDirty = useMemo(() => {
    if (creatingMode) {
      return Boolean(formOfficialName.trim() || formDescription.trim() || stagedAliases.length > 0);
    }
    if (!selectedLocation) return false;
    return (
      formOfficialName !== selectedLocation.official_name ||
      formSlug !== selectedLocation.slug ||
      (formPdfCode || '') !== (selectedLocation.pdf_code ?? '') ||
      Number(formCategoryId) !== selectedLocation.category_id ||
      formIconKey !== selectedLocation.icon_key ||
      formColor !== selectedLocation.blip_color ||
      Number(formZoomTier) !== selectedLocation.min_zoom_tier ||
      Number(formPriority) !== selectedLocation.priority ||
      (formDescription || '') !== (selectedLocation.description ?? '') ||
      formPublished !== selectedLocation.is_published
    );
  }, [
    creatingMode,
    formCategoryId,
    formColor,
    formDescription,
    formIconKey,
    formOfficialName,
    formPdfCode,
    formPriority,
    formPublished,
    formSlug,
    formZoomTier,
    selectedLocation,
    stagedAliases.length,
  ]);

  const confirmLeaveDirty = useCallback(() => {
    if (!isDirty) return true;
    return window.confirm('تغییرات ذخیره نشده‌ای دارید. بدون ذخیره خارج می‌شوید؟');
  }, [isDirty]);

  const refreshData = useCallback(async () => {
    const [locRes, catRes] = await Promise.all([
      fetch('/api/admin/locations'),
      fetch('/api/admin/categories'),
    ]);
    if (
      locRes.status === 401 ||
      locRes.status === 403 ||
      catRes.status === 401 ||
      catRes.status === 403
    ) {
      router.push('/admin/login');
      return;
    }
    if (locRes.ok) {
      const lj = (await locRes.json()) as { locations: AdminLocationDTO[] };
      setLocations(lj.locations);
    }
    if (catRes.ok) {
      const cj = (await catRes.json()) as { categories: AdminCategoryItem[] };
      setCategories(cj.categories);
    }
  }, [router]);

  const populateFormFromLoc = useCallback((loc: AdminLocationDTO) => {
    setCreatingMode(false);
    setSelectedLocId(loc.id);
    setFormOfficialName(loc.official_name);
    setFormSlug(loc.slug);
    setFormPdfCode(loc.pdf_code ?? '');
    setFormGridRef(loc.grid_ref ?? '');
    setFormCategoryId(loc.category_id);
    setFormXNorm(loc.x_norm);
    setFormYNorm(loc.y_norm);
    setFormIconKey(loc.icon_key);
    setFormColor(loc.blip_color);
    setFormZoomTier(loc.min_zoom_tier);
    setFormPriority(loc.priority);
    setFormDescription(loc.description ?? '');
    setFormPublished(loc.is_published);
    setStagedAliases([]);
    setFormError(null);
  }, []);

  // Keyboard shortcut [P] to toggle Place mode, [Escape] to cancel, [Ctrl/Cmd+S] to save
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (creatingMode || selectedLocId !== null) {
          e.preventDefault();
          const form = document.getElementById('admin-location-form') as HTMLFormElement | null;
          form?.requestSubmit();
        }
        return;
      }
      if (e.key === 'Escape' && placeMode) {
        setPlaceMode(false);
        return;
      }
      if (e.key !== 'p' && e.key !== 'P') return;
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      setPlaceMode((prev) => !prev);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [creatingMode, placeMode, selectedLocId]);

  useEffect(() => {
    const cat = categories.find((c) => c.id === Number(formCategoryId));
    if (cat) {
      setFormColor(cat.default_color);
    }
  }, [categories, formCategoryId]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const handleMapClickPlace = useCallback(
    (xNorm: number, yNorm: number) => {
      if (!placeMode) return;
      const defaultCat = categories[0];
      setPlaceMode(false);
      setCreatingMode(true);
      setManualIconTouched(false);
      setSelectedLocId(null);
      setPendingMove(null);
      setFormOfficialName('');
      setFormSlug(`pin-${Date.now().toString(36)}`);
      setFormPdfCode('');
      setFormGridRef(getSectorForNorm(xNorm, yNorm));
      setFormCategoryId(defaultCat?.id ?? 1);
      setFormXNorm(Number(xNorm.toFixed(6)));
      setFormYNorm(Number(yNorm.toFixed(6)));
      setFormIconKey(defaultCat?.default_icon_key ?? 'mission_letter');
      setFormColor(defaultCat?.default_color ?? '#FFD166');
      setFormZoomTier(1);
      setFormPriority(70);
      setFormDescription('');
      setFormPublished(true);
      setStagedAliases([]);
      setFormError(null);
    },
    [categories, placeMode],
  );

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        official_name: formOfficialName.trim(),
        slug: formSlug.trim(),
        pdf_code: formPdfCode.trim() || null,
        grid_ref: formGridRef.trim() || null,
        category_id: Number(formCategoryId),
        x_norm: Number(formXNorm),
        y_norm: Number(formYNorm),
        icon_key: formIconKey,
        blip_color: formColor,
        min_zoom_tier: Number(formZoomTier),
        priority: Number(formPriority),
        description: formDescription.trim() || null,
        is_published: formPublished,
        ...(creatingMode ? { aliases: stagedAliases } : {}),
      };

      const url = creatingMode
        ? '/api/admin/locations'
        : `/api/admin/locations/${selectedLocId}`;
      const method = creatingMode ? 'POST' : 'PATCH';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        location?: AdminLocationDTO;
      };
      if (!res.ok) {
        setFormError(json.error || 'خطا در ذخیره مکان.');
        return;
      }

      await refreshData();
      if (json.location) {
        populateFormFromLoc(json.location);
      }
      setStatusBanner(creatingMode ? 'مکان جدید ثبت شد.' : 'تغییرات مکان ذخیره شد.');
      setTimeout(() => setStatusBanner(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  // Drag-to-reposition pointer handlers
  const handlePinPointerDown = (e: React.PointerEvent, loc: AdminLocationDTO) => {
    if (placeMode || e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragSessionRef.current = {
      locId: loc.id,
      officialName: loc.official_name,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: loc.x_norm,
      origY: loc.y_norm,
      exceededThreshold: false,
      currX: loc.x_norm,
      currY: loc.y_norm,
    };
  };

  const handlePinPointerMove = (e: React.PointerEvent) => {
    const sess = dragSessionRef.current;
    if (!sess) return;
    const dist = Math.hypot(e.clientX - sess.startClientX, e.clientY - sess.startClientY);
    if (!sess.exceededThreshold && dist < 6) {
      return;
    }
    sess.exceededThreshold = true;
    const stageEl = document.querySelector('[data-testid="map-stage"]');
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Number(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)).toFixed(6));
    const ny = Number(Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)).toFixed(6));
    sess.currX = nx;
    sess.currY = ny;
    setPendingMove({
      locId: sess.locId,
      officialName: sess.officialName,
      origX: sess.origX,
      origY: sess.origY,
      currX: nx,
      currY: ny,
    });
  };

  const handlePinPointerUp = (e: React.PointerEvent, loc: AdminLocationDTO) => {
    const sess = dragSessionRef.current;
    dragSessionRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!sess || !sess.exceededThreshold) {
      // Below 6px threshold -> select pin only
      if (loc.id !== selectedLocId && !confirmLeaveDirty()) return;
      populateFormFromLoc(loc);
    }
  };

  const handleConfirmPendingMove = async () => {
    if (!pendingMove) return;
    const move = pendingMove;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/locations/${move.locId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ x_norm: move.currX, y_norm: move.currY }),
      });
      if (res.ok) {
        await refreshData();
        if (selectedLocId === move.locId) {
          setFormXNorm(move.currX);
          setFormYNorm(move.currY);
        }
        setPendingMove(null);

        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        setUndoToast({
          locId: move.locId,
          officialName: move.officialName,
          origX: move.origX,
          origY: move.origY,
        });
        undoTimerRef.current = setTimeout(() => {
          setUndoToast(null);
        }, 5000);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUndoMove = async () => {
    if (!undoToast) return;
    const u = undoToast;
    setUndoToast(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const res = await fetch(`/api/admin/locations/${u.locId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ x_norm: u.origX, y_norm: u.origY }),
    });
    if (res.ok) {
      await refreshData();
      if (selectedLocId === u.locId) {
        setFormXNorm(u.origX);
        setFormYNorm(u.origY);
      }
    }
  };

  const handleDeleteLocation = async () => {
    if (!deleteTarget) return;
    if (deleteConfirmInput.trim() !== deleteTarget.official_name.trim()) return;
    const res = await fetch(`/api/admin/locations/${deleteTarget.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setDeleteTarget(null);
      setDeleteConfirmInput('');
      setSelectedLocId(null);
      setCreatingMode(false);
      await refreshData();
    }
  };

  const handleLogout = async () => {
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) {
        setFormError('خروج از حساب با خطا مواجه شد. لطفاً دوباره تلاش کنید.');
        return;
      }
      router.push('/admin/login');
      router.refresh();
    } catch {
      setFormError('خطای ارتباط هنگام خروج از حساب.');
    }
  };

  const filteredLocations = useMemo(() => {
    const q = normalizeSearchText(listSearch);
    return locations.filter((loc) => {
      if (filterCategoryId !== 'all' && loc.category_id !== filterCategoryId) return false;
      if (filterTab === 'draft' && loc.is_published) return false;
      if (filterTab === 'no_photo' && loc.photos.length > 0) return false;
      if (filterTab === 'no_alias' && loc.aliases.length > 0) return false;
      if (!q) return true;
      const codeMatch = loc.pdf_code && normalizeSearchText(loc.pdf_code).includes(q);
      const nameMatch = normalizeSearchText(loc.official_name).includes(q);
      const aliasMatch = loc.aliases.some((a) => normalizeSearchText(a.alias).includes(q));
      return Boolean(codeMatch || nameMatch || aliasMatch);
    });
  }, [filterCategoryId, filterTab, listSearch, locations]);

  const studentPreviewData = useMemo<PublicLocationDTO[]>(() => {
    return locations
      .filter((l) => l.is_published)
      .map((l) => {
        const cover = l.photos.find((p) => p.is_cover) ?? l.photos[0] ?? null;
        return {
          id: l.id,
          slug: l.slug,
          official_name: l.official_name,
          pdf_code: l.pdf_code,
          grid_ref: l.grid_ref,
          category_id: l.category_id,
          category_slug: l.category_slug,
          category_name_fa: l.category_name_fa,
          x_norm: l.x_norm,
          y_norm: l.y_norm,
          icon_key: l.icon_key,
          blip_color: l.blip_color,
          min_zoom_tier: l.min_zoom_tier,
          priority: l.priority,
          description: l.description,
          is_published: l.is_published,
          aliases: l.aliases.map((a) => a.alias),
          cover_thumb_url: cover ? cover.thumb_url : null,
          photo_count: l.photos.length,
        };
      });
  }, [locations]);

  const liveSector = useMemo(
    () => getSectorForNorm(viewport.centerXNorm, viewport.centerYNorm),
    [viewport.centerXNorm, viewport.centerYNorm],
  );

  // Full Student Preview overlay
  if (previewStudent) {
    return (
      <div className="relative h-[100dvh] w-full overflow-hidden">
        <StudentMapShell
          categories={categories.map((c) => ({
            id: c.id,
            slug: c.slug,
            name_fa: c.name_fa,
            default_icon_key: c.default_icon_key,
            default_color: c.default_color,
            sort_order: c.sort_order,
          }))}
          locations={studentPreviewData}
        />
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2">
          <button
            type="button"
            onClick={() => {
              setPreviewStudent(false);
              if (typeof window !== 'undefined' && window.location.search) {
                window.history.replaceState({}, '', '/admin');
              }
            }}
            className="flex items-center gap-2 rounded-full border border-[#00E5FF] bg-[#07090F]/95 px-5 py-2.5 text-xs font-bold text-[#38ECFF] shadow-2xl hover:bg-[#191F33]"
          >
            <X className="h-4 w-4" />
            <span>بازگشت به میزکار مدیر</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#090B12] text-[#F4F6FB]">
      {/* Mobile / Narrow Screen Guard (< 1024px) */}
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center lg:hidden">
        <div className="max-w-sm rounded-2xl border border-[#FF4D97]/40 bg-[#111522] p-5">
          <h1 className="mb-2 text-base font-bold text-[#F4F6FB]">
            میزکار مدیریت ویژه دسکتاپ
          </h1>
          <p className="mb-4 text-xs leading-relaxed text-[#C4CEE3]">
            برای ثبت دقیق پین‌ها، جابه‌جایی با ماوس و مدیریت تصاویر، لطفاً از لپ‌تاپ یا
            نمایشگر دسکتاپ (حداقل عرض ۱۰۲۴ پیکسل) وارد شوید.
          </p>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full rounded-lg bg-[#B81259] py-2 text-xs font-bold text-white"
          >
            خروج از حساب
          </button>
        </div>
      </div>

      {/* Desktop Top Toolbar (56px) */}
      <header className="hidden h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#111522] px-4 lg:flex">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-[#F4F6FB]">
            میزکار مدیریت نقشه شریف
          </span>
          <span
            dir="ltr"
            className="font-telemetry rounded bg-[#07090F] px-2 py-0.5 text-[11px] text-[#38ECFF]"
          >
            {admin.username} ({admin.role})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={placeMode}
            onClick={() => setPlaceMode((prev) => !prev)}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
              placeMode
                ? 'border-[#00E5FF] bg-[#00E5FF] text-[#07090F]'
                : 'border-white/15 bg-[#191F33] text-[#F4F6FB] hover:border-[#00E5FF]'
            }`}
          >
            <MapPinPlus className="h-4 w-4" />
            <span>حالت ثبت روی نقشه [P]</span>
          </button>

          <button
            type="button"
            onClick={() => setPreviewStudent(true)}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#191F33] px-3 py-1.5 text-xs font-semibold text-[#C4CEE3] hover:border-[#FF4D97] hover:text-white"
          >
            <Eye className="h-4 w-4 text-[#FF85B8]" />
            <span>پیش‌نمایش مثل دانشجو</span>
          </button>

          <button
            type="button"
            onClick={() => setCatManagerOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#191F33] px-3 py-1.5 text-xs font-semibold text-[#C4CEE3] hover:border-[#38ECFF] hover:text-white"
          >
            <FolderKanban className="h-4 w-4 text-[#FFD166]" />
            <span>مدیریت دسته‌بندی‌ها</span>
          </button>

          <button
            type="button"
            onClick={() => setPasswordModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#191F33] px-3 py-1.5 text-xs font-semibold text-[#C4CEE3] hover:border-[#38ECFF] hover:text-white"
          >
            <KeyRound className="h-4 w-4 text-[#38ECFF]" />
            <span>تغییر رمز عبور</span>
          </button>

          {admin.role === 'superadmin' && (
            <>
              <button
                type="button"
                onClick={() => setUsersModalOpen(true)}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#191F33] px-3 py-1.5 text-xs font-semibold text-[#C4CEE3] hover:border-[#38ECFF] hover:text-white"
              >
                <ShieldCheck className="h-4 w-4 text-[#B678FF]" />
                <span>همکاران ادمین</span>
              </button>
              <a
                href="/api/admin/export"
                download
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#191F33] px-3 py-1.5 text-xs font-semibold text-[#34E89E] hover:border-[#34E89E]"
              >
                <Download className="h-4 w-4" />
                <span>خروجی</span>
              </a>
            </>
          )}

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex items-center gap-1.5 rounded-lg border border-[#FF6B6B]/40 bg-[#FF6B6B]/10 px-3 py-1.5 text-xs font-semibold text-[#FF6B6B] hover:bg-[#FF6B6B]/20"
          >
            <LogOut className="h-4 w-4" />
            <span>خروج</span>
          </button>
        </div>
      </header>

      {/* Desktop Split Workbench (32% Inspector + 68% Map) */}
      <div className="hidden min-h-0 flex-1 lg:flex">
        {/* 32% RTL Inline-Start Inspector / List Drawer */}
        <aside className="flex w-[32%] min-w-[360px] max-w-[480px] flex-col border-e border-white/10 bg-[#111522]">
          {creatingMode || selectedLocation ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <BlipIcon
                    iconKey={formIconKey}
                    color={formColor}
                    pdfCode={formPdfCode || 'NEW'}
                    size={26}
                  />
                  <h2 className="truncate text-sm font-bold text-[#F4F6FB]">
                    {creatingMode ? 'ثبت مکان جدید روی نقشه' : `ویرایش: ${selectedLocation?.official_name}`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmLeaveDirty()) return;
                    setCreatingMode(false);
                    setSelectedLocId(null);
                  }}
                  className="shrink-0 rounded-md bg-[#191F33] px-2.5 py-1 text-xs text-[#C4CEE3] hover:text-white"
                >
                  بازگشت به لیست
                </button>
              </div>

              {/* Quick Section Jump Bar */}
              <div className="flex shrink-0 items-center gap-1 border-b border-white/10 bg-[#090B12]/70 px-3 py-1.5 text-[11px]">
                {[
                  { label: 'مشخصات', ref: secInfoRef },
                  {
                    label: `مستعار (${creatingMode ? stagedAliases.length : selectedLocation?.aliases.length ?? 0})`,
                    ref: secAliasRef,
                  },
                  {
                    label: `عکس (${creatingMode ? 0 : selectedLocation?.photos.length ?? 0})`,
                    ref: secPhotoRef,
                  },
                  { label: 'آیکون GTA', ref: secIconRef },
                ].map((jump) => (
                  <button
                    key={jump.label}
                    type="button"
                    onClick={() =>
                      jump.ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="rounded-md bg-[#191F33] px-2 py-1 font-medium text-[#C4CEE3] transition-colors hover:bg-[#232B42] hover:text-[#38ECFF]"
                  >
                    {jump.label}
                  </button>
                ))}
              </div>

              <div ref={inspectorScrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                {formError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#FF6B6B]/40 bg-[#FF6B6B]/10 px-3 py-2 text-xs text-[#FF6B6B]"
                  >
                    {formError}
                  </div>
                )}
                {statusBanner && (
                  <div className="rounded-lg border border-[#34E89E]/40 bg-[#34E89E]/10 px-3 py-2 text-xs text-[#34E89E]">
                    {statusBanner}
                  </div>
                )}

                <form id="admin-location-form" onSubmit={handleSaveLocation} className="space-y-3">
                  <div ref={secInfoRef} className="space-y-3 scroll-mt-2">
                    <div>
                      <label className="mb-1 block text-xs text-[#C4CEE3]">نام رسمی مکان</label>
                      <input
                        type="text"
                        required
                        value={formOfficialName}
                        onChange={(e) => setFormOfficialName(e.target.value)}
                        placeholder="مثال: مرکز چاپ و تکثیر"
                        className="w-full rounded-lg border border-white/15 bg-[#090B12] px-3 py-2 text-xs text-[#F4F6FB] focus:border-[#00E5FF] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs text-[#C4CEE3]">اسلاگ یکتا (Slug)</label>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={formSlug}
                          onChange={(e) =>
                            setFormSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                          }
                          className="font-telemetry w-full rounded-lg border border-white/15 bg-[#090B12] px-2.5 py-1.5 text-xs text-[#F4F6FB]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#C4CEE3]">کد نقشه (اختیاری)</label>
                        <input
                          type="text"
                          dir="ltr"
                          value={formPdfCode}
                          onChange={(e) => setFormPdfCode(e.target.value.toUpperCase())}
                          placeholder="CMP"
                          className="font-telemetry w-full rounded-lg border border-white/15 bg-[#090B12] px-2.5 py-1.5 text-xs text-[#FFD166]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs text-[#C4CEE3]">دسته‌بندی</label>
                        <select
                          value={formCategoryId}
                          onChange={(e) => {
                            const nextId = Number(e.target.value);
                            setFormCategoryId(nextId);
                            const cat = categories.find((c) => c.id === nextId);
                            if (cat) {
                              setFormColor(cat.default_color);
                              if (creatingMode && !manualIconTouched) {
                                setFormIconKey(cat.default_icon_key);
                              }
                            }
                          }}
                          className="w-full rounded-lg border border-white/15 bg-[#090B12] px-2.5 py-1.5 text-xs text-[#F4F6FB]"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name_fa}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#C4CEE3]">سطح زوم و اولویت</label>
                        <div className="flex gap-1.5">
                          <select
                            aria-label="سطح زوم"
                            value={formZoomTier}
                            onChange={(e) => setFormZoomTier(Number(e.target.value))}
                            className="w-1/2 rounded-lg border border-white/15 bg-[#090B12] px-2 py-1.5 text-xs text-[#F4F6FB]"
                          >
                            <option value={1}>سطح ۱ (کلی)</option>
                            <option value={2}>سطح ۲ (میانی)</option>
                            <option value={3}>سطح ۳ (جزئی)</option>
                          </select>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            aria-label="اولویت"
                            value={formPriority}
                            onChange={(e) => setFormPriority(Number(e.target.value))}
                            className="font-telemetry w-1/2 rounded-lg border border-white/15 bg-[#090B12] px-2 py-1.5 text-xs text-[#F4F6FB]"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs text-[#C4CEE3]">توضیحات مکان</label>
                      <textarea
                        rows={2}
                        value={formDescription}
                        onChange={(e) => setFormDescription(e.target.value)}
                        placeholder="اطلاعات کاربردی برای دانشجویان..."
                        className="w-full rounded-lg border border-white/15 bg-[#090B12] px-3 py-2 text-xs text-[#F4F6FB] focus:border-[#00E5FF] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#090B12] px-3 py-2">
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formPublished}
                          onChange={(e) => setFormPublished(e.target.checked)}
                          className="h-4 w-4 accent-[#00E5FF]"
                        />
                        <span className="text-xs font-semibold text-[#F4F6FB]">
                          انتشار عمومی در نقشه دانشجویان
                        </span>
                      </label>
                      <span dir="ltr" className="font-telemetry text-[10px] text-[#38ECFF]">
                        {formGridRef || '—'} • {formXNorm.toFixed(3)},{formYNorm.toFixed(3)}
                      </span>
                    </div>
                  </div>

                  <div ref={secIconRef} className="scroll-mt-2">
                    <BlipPicker
                      iconKey={formIconKey}
                      color={formColor}
                      pdfCode={formPdfCode}
                      colorLockedByCategory={true}
                      onChangeIcon={(k) => {
                        setManualIconTouched(true);
                        setFormIconKey(k);
                      }}
                      onChangeColor={(c) => {
                        setFormColor(c);
                      }}
                    />
                  </div>
                </form>

                {/* Aliases & Photos */}
                <div ref={secAliasRef} className="scroll-mt-2">
                  <AliasEditor
                    locationId={creatingMode ? null : selectedLocation?.id ?? null}
                    aliases={selectedLocation?.aliases ?? []}
                    stagedAliases={stagedAliases}
                    onAddStagedAlias={(a) => setStagedAliases((prev) => [...prev, a])}
                    onRemoveStagedAlias={(a) =>
                      setStagedAliases((prev) => prev.filter((item) => item !== a))
                    }
                    onAliasesChanged={() => void refreshData()}
                  />
                </div>

                <div ref={secPhotoRef} className="scroll-mt-2">
                  <PhotoUploader
                    locationId={creatingMode ? null : selectedLocation?.id ?? null}
                    photos={selectedLocation?.photos ?? []}
                    onPhotosChanged={() => void refreshData()}
                  />
                </div>
              </div>

              {/* Sticky Bottom Save / Delete Bar */}
              <div className="flex shrink-0 items-center gap-2 border-t border-white/10 bg-[#111522] px-4 py-2.5">
                <button
                  type="submit"
                  form="admin-location-form"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#00E5FF] py-2.5 text-xs font-bold text-[#07090F] hover:bg-[#38ECFF] disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  <span>
                    {saving
                      ? 'در حال ذخیره...'
                      : creatingMode
                        ? 'ثبت مکان جدید'
                        : isDirty
                          ? 'ذخیره تغییرات * (Ctrl+S)'
                          : 'ذخیره تغییرات'}
                  </span>
                </button>

                {!creatingMode && selectedLocation && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(selectedLocation);
                      setDeleteConfirmInput('');
                    }}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#FF6B6B]/40 bg-[#FF6B6B]/10 px-3 py-2.5 text-xs font-bold text-[#FF6B6B] hover:bg-[#FF6B6B]/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف این مکان</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Completion Filter Tabs + Quick Add CTA + Category Filter */}
              <div className="space-y-2.5 border-b border-white/10 p-3">
                <button
                  type="button"
                  onClick={() => setPlaceMode(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#00E5FF]/50 bg-[#00E5FF]/15 py-2 text-xs font-bold text-[#38ECFF] transition-colors hover:bg-[#00E5FF] hover:text-[#07090F]"
                >
                  <MapPinPlus className="h-4 w-4" />
                  <span>افزودن مکان جدید با کلیک روی نقشه</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/15 bg-[#090B12] px-2.5 py-1.5">
                    <Search className="h-4 w-4 shrink-0 text-[#38ECFF]" />
                    <input
                      type="search"
                      value={listSearch}
                      onChange={(e) => setListSearch(e.target.value)}
                      placeholder="جست‌وجو در نام، کد یا مستعار..."
                      className="w-full bg-transparent text-xs text-[#F4F6FB] placeholder:text-[#94A0BE] focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="فیلتر دسته‌بندی لیست"
                    value={filterCategoryId}
                    onChange={(e) =>
                      setFilterCategoryId(e.target.value === 'all' ? 'all' : Number(e.target.value))
                    }
                    className="max-w-[130px] rounded-lg border border-white/15 bg-[#090B12] px-2 py-1.5 text-[11px] text-[#C4CEE3]"
                  >
                    <option value="all">همه دسته‌ها</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name_fa}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-4 gap-1" role="tablist">
                  {(
                    [
                      ['all', 'همه'],
                      ['draft', 'پیش‌نویس'],
                      ['no_photo', 'بدون عکس'],
                      ['no_alias', 'بدون نام مستعار'],
                    ] as const
                  ).map(([key, label]) => {
                    const active = filterTab === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilterTab(key)}
                        className={`rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-[#FF4D97] text-[#07090F]'
                            : 'bg-[#191F33] text-[#C4CEE3] hover:bg-[#232B42]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                <p className="px-2 pb-1.5 text-[11px] text-[#94A0BE]">
                  نمایش {filteredLocations.length} مورد — برای ویرایش، روی نام مکان یا آیکون آن روی نقشه کلیک کنید.
                </p>
                <ul className="space-y-1">
                  {filteredLocations.map((loc) => (
                    <li key={loc.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (loc.id !== selectedLocId && !confirmLeaveDirty()) return;
                          populateFormFromLoc(loc);
                          mapRef.current?.flyToNorm(loc.x_norm, loc.y_norm, 2.2);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-start transition-colors ${
                          loc.id === selectedLocId
                            ? 'border-[#00E5FF] bg-[#191F33]'
                            : 'border-transparent bg-[#191F33]/50 hover:border-[#00E5FF]/50 hover:bg-[#191F33]'
                        }`}
                      >
                        <BlipIcon
                          iconKey={loc.icon_key}
                          color={loc.blip_color}
                          pdfCode={loc.pdf_code}
                          size={28}
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-[#F4F6FB]">
                              {loc.official_name}
                            </span>
                            {!loc.is_published && (
                              <span className="shrink-0 rounded bg-[#FF9E44]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#FFB36B]">
                                پیش‌نویس
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#94A0BE]">
                            <span>{loc.category_name_fa}</span>
                            <span>• {loc.photos.length} عکس</span>
                            <span>• {loc.aliases.length} مستعار</span>
                          </div>
                        </div>
                        {loc.pdf_code && (
                          <span
                            dir="ltr"
                            className="font-telemetry shrink-0 rounded bg-[#07090F] px-1.5 py-0.5 text-[10px] font-bold text-[#FFD166]"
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
        </aside>

        {/* 68% Interactive Map Stage */}
        <section className="relative min-w-0 flex-1 bg-[#0E131F]">
          <MapViewport
            ref={mapRef}
            placeMode={placeMode}
            onViewportChange={setViewport}
            onMapClickNorm={handleMapClickPlace}
            screenOverlay={
              <>
                {locations.map((loc) => {
                  const isDraggingThis = pendingMove?.locId === loc.id;
                  const x = isDraggingThis ? pendingMove.currX : loc.x_norm;
                  const y = isDraggingThis ? pendingMove.currY : loc.y_norm;
                  const isSelected = loc.id === selectedLocId;

                  return (
                    <div
                      key={loc.id}
                      data-norm-x={x}
                      data-norm-y={y}
                      style={{
                        zIndex: isSelected || isDraggingThis ? 30 : 10,
                      }}
                      className="pointer-events-none absolute top-0 left-0"
                    >
                      <button
                        type="button"
                        data-testid="admin-map-pin"
                        data-slug={loc.slug}
                        aria-label={loc.official_name}
                        onPointerDown={(e) => handlePinPointerDown(e, loc)}
                        onPointerMove={handlePinPointerMove}
                        onPointerUp={(e) => handlePinPointerUp(e, loc)}
                        className={`admin-pin-draggable relative flex h-10 w-10 cursor-move items-center justify-center rounded-full ${
                          placeMode ? 'pointer-events-none' : 'pointer-events-auto'
                        } ${!loc.is_published ? 'opacity-65 ring-2 ring-[#FF9E44]' : ''}`}
                      >
                        {isSelected && <LockOnReticle />}
                        <BlipIcon
                          iconKey={loc.icon_key}
                          color={loc.blip_color}
                          pdfCode={loc.pdf_code}
                          size={isSelected ? 34 : 28}
                        />
                      </button>
                    </div>
                  );
                })}

                {/* Temporary Pin Preview while creating new location */}
                {creatingMode && (
                  <div
                    data-norm-x={formXNorm}
                    data-norm-y={formYNorm}
                    style={{
                      zIndex: 35,
                    }}
                    className="pointer-events-none absolute top-0 left-0"
                  >
                    <div className="relative flex h-10 w-10 items-center justify-center">
                      <LockOnReticle />
                      <BlipIcon
                        iconKey={formIconKey}
                        color={formColor}
                        pdfCode={formPdfCode || 'NEW'}
                        size={34}
                      />
                    </div>
                  </div>
                )}
              </>
            }
          />

          {/* Place Mode Banner */}
          {placeMode && (
            <div className="fixed top-16 end-6 z-30 flex items-center gap-3 rounded-lg border border-[#00E5FF] bg-[#111522] px-4 py-2 text-xs font-bold text-[#38ECFF] shadow-xl">
              <span>روی نقطه دلخواه در نقشه کلیک کنید تا مکان جدید ثبت شود</span>
              <button
                type="button"
                onClick={() => setPlaceMode(false)}
                className="rounded bg-[#191F33] px-2 py-0.5 text-[11px] text-[#C4CEE3] hover:text-white"
              >
                لغو (Esc)
              </button>
            </div>
          )}

          {/* Sector Telemetry HUD */}
          <div className="pointer-events-none fixed bottom-4 end-4 z-20">
            <SectorTelemetryHud sector={liveSector} zoom={viewport.scale} />
          </div>

          {/* Pending Drag Confirmation Bar */}
          {pendingMove && (
            <div
              data-testid="drag-confirm-bar"
              className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[#00E5FF] bg-[#111522] px-4 py-2.5 shadow-2xl"
            >
              <div className="text-xs">
                <p className="font-bold text-[#F4F6FB]">موقعیت جدید: {pendingMove.officialName}</p>
                <p dir="ltr" className="font-telemetry text-[11px] text-[#38ECFF]">
                  X: {pendingMove.currX.toFixed(4)} {'//'} Y: {pendingMove.currY.toFixed(4)}
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmPendingMove()}
                className="rounded-lg bg-[#00E5FF] px-3 py-1.5 text-xs font-bold text-[#07090F] hover:bg-[#38ECFF]"
              >
                ذخیره موقعیت
              </button>
              <button
                type="button"
                onClick={() => setPendingMove(null)}
                className="rounded-lg bg-[#191F33] px-3 py-1.5 text-xs font-semibold text-[#C4CEE3] hover:text-white"
              >
                لغو و بازگشت
              </button>
            </div>
          )}

          {/* 5-Second Undo Toast after saving drag */}
          {undoToast && (
            <div
              data-testid="admin-undo-toast"
              className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[#FFD166]/60 bg-[#111522] px-4 py-2.5 shadow-2xl"
            >
              <span className="text-xs font-medium text-[#F4F6FB]">
                موقعیت «{undoToast.officialName}» ذخیره شد.
              </span>
              <button
                type="button"
                onClick={() => void handleUndoMove()}
                className="flex items-center gap-1 rounded-lg bg-[#FFD166] px-3 py-1 text-xs font-bold text-[#07090F] hover:bg-[#ffe08c]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>بازگردانی (Undo)</span>
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Name-Match Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تایید حذف مکان"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#FF6B6B]/40 bg-[#111522] p-5 shadow-2xl"
          >
            <h3 className="mb-2 text-base font-bold text-[#FF6B6B]">حذف مکان</h3>
            <p className="mb-3 text-xs leading-relaxed text-[#C4CEE3]">
              برای تایید حذف دائمی، نام دقیق مکان یعنی{' '}
              <strong className="text-[#F4F6FB]">{deleteTarget.official_name}</strong> را وارد
              کنید:
            </p>
            <input
              type="text"
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              placeholder={deleteTarget.official_name}
              className="mb-4 w-full rounded-lg border border-white/15 bg-[#090B12] px-3 py-2 text-xs text-[#F4F6FB]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg bg-[#191F33] px-3.5 py-2 text-xs text-[#C4CEE3]"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={deleteConfirmInput.trim() !== deleteTarget.official_name.trim()}
                onClick={() => void handleDeleteLocation()}
                className="rounded-lg bg-[#FF6B6B] px-4 py-2 text-xs font-bold text-[#07090F] disabled:opacity-40"
              >
                تایید حذف نهایی
              </button>
            </div>
          </div>
        </div>
      )}

      <CategoryManager
        open={catManagerOpen}
        categories={categories}
        onClose={() => setCatManagerOpen(false)}
        onChanged={() => void refreshData()}
      />

      <PasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />

      <AdminUsersModal
        open={usersModalOpen}
        currentAdminId={admin.id}
        onClose={() => setUsersModalOpen(false)}
      />
    </div>
  );
}
