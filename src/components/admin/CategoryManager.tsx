'use client';

import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { BLIP_ICONS, LEONIDA_SWATCHES } from '@/lib/blip-catalog';
import { BlipIcon } from '@/components/blips/BlipIcon';

export interface AdminCategoryItem {
  id: number;
  slug: string;
  name_fa: string;
  default_icon_key: string;
  default_color: string;
  sort_order: number;
  location_count: number;
}

interface CategoryManagerProps {
  open: boolean;
  categories: AdminCategoryItem[];
  onClose: () => void;
  onChanged: () => void;
}

export function CategoryManager({ open, categories, onClose, onChanged }: CategoryManagerProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [slug, setSlug] = useState('');
  const [nameFa, setNameFa] = useState('');
  const [iconKey, setIconKey] = useState<string>('mission_letter');
  const [color, setColor] = useState<string>('#FFD166');
  const [sortOrder, setSortOrder] = useState(10);

  const [reassignSource, setReassignSource] = useState<AdminCategoryItem | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setSlug('');
    setNameFa('');
    setIconKey('mission_letter');
    setColor('#FFD166');
    setSortOrder(10);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const url =
        editingId === null ? '/api/admin/categories' : `/api/admin/categories/${editingId}`;
      const method = editingId === null ? 'POST' : 'PATCH';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: slug.trim(),
          name_fa: nameFa.trim(),
          default_icon_key: iconKey,
          default_color: color,
          sort_order: Number(sortOrder) || 0,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'خطا در ذخیره دسته‌بندی.');
        return;
      }
      resetForm();
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (cat: AdminCategoryItem) => {
    setError(null);
    const res = await fetch(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
    if (res.status === 409) {
      const fallback = categories.find((c) => c.id !== cat.id);
      setReassignSource(cat);
      setReassignTargetId(fallback?.id ?? 0);
      return;
    }
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(j.error || 'خطا در حذف دسته‌بندی.');
      return;
    }
    onChanged();
  };

  const handleReassignAndDelete = async () => {
    if (!reassignSource || !reassignTargetId) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/categories/${reassignSource.id}/reassign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetCategoryId: reassignTargetId,
          deleteSource: true,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error || 'خطا در انتقال مکان‌ها.');
        return;
      }
      setReassignSource(null);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="مدیریت دسته‌بندی‌ها"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-2xl border border-[#38ECFF]/30 bg-[#111522] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h2 className="text-base font-bold text-[#F4F6FB]">مدیریت دسته‌بندی‌ها</h2>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#191F33] text-[#C4CEE3] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-lg border border-[#FF6B6B]/40 bg-[#FF6B6B]/10 px-3 py-2 text-xs text-[#FF6B6B]">
              {error}
            </div>
          )}

          {reassignSource && (
            <div className="space-y-2.5 rounded-xl border border-[#FF9E44]/50 bg-[#FF9E44]/10 p-3.5">
              <p className="text-xs font-bold text-[#FFB36B]">
                دسته‌بندی «{reassignSource.name_fa}» دارای {reassignSource.location_count} مکان است.
                ابتدا دسته‌بندی مقصد را برای انتقال انتخاب کنید:
              </p>
              <div className="flex items-center gap-2">
                <select
                  aria-label="دسته‌بندی مقصد"
                  value={reassignTargetId}
                  onChange={(e) => setReassignTargetId(Number(e.target.value))}
                  className="flex-1 rounded-lg border border-white/15 bg-[#090B12] px-3 py-1.5 text-xs text-[#F4F6FB]"
                >
                  {categories
                    .filter((c) => c.id !== reassignSource.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name_fa}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !reassignTargetId}
                  onClick={() => void handleReassignAndDelete()}
                  className="rounded-lg bg-[#B81259] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#d11767]"
                >
                  انتقال مکان‌ها و حذف
                </button>
                <button
                  type="button"
                  onClick={() => setReassignSource(null)}
                  className="rounded-lg bg-[#191F33] px-3 py-1.5 text-xs text-[#C4CEE3]"
                >
                  انصراف
                </button>
              </div>
            </div>
          )}

          {/* Create / Edit Form */}
          <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#090B12] p-3.5">
            <div>
              <label className="mb-1 block text-[11px] text-[#94A0BE]">نام فارسی دسته‌بندی</label>
              <input
                type="text"
                required
                value={nameFa}
                onChange={(e) => setNameFa(e.target.value)}
                placeholder="مثال: خدمات دیجیتال"
                className="w-full rounded-lg border border-white/15 bg-[#111522] px-2.5 py-1.5 text-xs text-[#F4F6FB]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#94A0BE]">اسلاگ انگلیسی (Slug)</label>
              <input
                type="text"
                dir="ltr"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                placeholder="digital-services"
                className="font-telemetry w-full rounded-lg border border-white/15 bg-[#111522] px-2.5 py-1.5 text-xs text-[#F4F6FB]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#94A0BE]">آیکون پیش‌فرض</label>
              <select
                value={iconKey}
                onChange={(e) => setIconKey(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#111522] px-2.5 py-1.5 text-xs text-[#F4F6FB]"
              >
                {BLIP_ICONS.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.labelFa} ({b.key})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#94A0BE]">ترتیب نمایش</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="font-telemetry w-full rounded-lg border border-white/15 bg-[#111522] px-2.5 py-1.5 text-xs text-[#F4F6FB]"
              />
            </div>
            <div className="col-span-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] text-[#94A0BE]">رنگ پیش‌فرض دسته‌بندی</label>
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-3 w-3 rounded-full border border-white/30"
                    style={{ backgroundColor: color }}
                  />
                  <span dir="ltr" className="font-telemetry text-[11px] text-[#F4F6FB]">
                    {color.toUpperCase()}
                  </span>
                </div>
              </div>
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="انتخاب رنگ دسته‌بندی"
              >
                {LEONIDA_SWATCHES.map((hex) => {
                  const active = color.toUpperCase() === hex.toUpperCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`رنگ دسته ${hex}`}
                      aria-pressed={active}
                      onClick={() => setColor(hex)}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        active
                          ? 'scale-110 border-white ring-2 ring-[#00E5FF]'
                          : 'border-[#07090F] hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
              <p className="text-[11px] text-[#94A0BE]">
                تغییر رنگ این دسته روی تمام مکان‌هایش اعمال می‌شود
              </p>
            </div>

            <div className="col-span-2 flex items-center justify-end gap-2">
              {editingId !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg bg-[#191F33] px-3 py-1.5 text-xs text-[#C4CEE3]"
                >
                  لغو ویرایش
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="flex items-center gap-1 rounded-lg bg-[#00E5FF] px-3.5 py-1.5 text-xs font-bold text-[#07090F] hover:bg-[#38ECFF]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{editingId === null ? 'افزودن دسته‌بندی' : 'ذخیره تغییرات'}</span>
              </button>
            </div>
          </form>

          {/* Existing Categories List */}
          <ul className="space-y-2">
            {categories.map((cat) => (
              <li
                key={cat.id}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#191F33]/60 px-3 py-2"
              >
                <BlipIcon
                  iconKey={cat.default_icon_key}
                  color={cat.default_color}
                  size={28}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#F4F6FB]">{cat.name_fa}</p>
                  <p className="font-telemetry text-[11px] text-[#94A0BE]" dir="ltr">
                    {cat.slug} • {cat.location_count} مکان
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`ویرایش ${cat.name_fa}`}
                  onClick={() => {
                    setEditingId(cat.id);
                    setSlug(cat.slug);
                    setNameFa(cat.name_fa);
                    setIconKey(cat.default_icon_key);
                    setColor(cat.default_color);
                    setSortOrder(cat.sort_order);
                  }}
                  className="rounded-lg bg-[#111522] p-2 text-[#38ECFF] hover:bg-white/10"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`حذف ${cat.name_fa}`}
                  onClick={() => void handleDelete(cat)}
                  className="rounded-lg bg-[#111522] p-2 text-[#FF6B6B] hover:bg-[#FF6B6B]/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
