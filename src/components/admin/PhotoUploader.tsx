'use client';

import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Star, Trash2 } from 'lucide-react';
import type { AdminPhotoDTO } from '@/lib/admin-queries';

interface PhotoUploaderProps {
  locationId: number | null;
  photos: AdminPhotoDTO[];
  onPhotosChanged: () => void;
}

export function PhotoUploader({ locationId, photos, onPhotosChanged }: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captionEdits, setCaptionEdits] = useState<Record<number, string>>({});

  if (locationId === null) {
    return (
      <div className="rounded-xl border border-dashed border-white/15 bg-[#090B12]/60 p-3 text-center text-xs text-[#94A0BE]">
        برای آپلود تصویر، ابتدا مکان را ذخیره کنید.
      </div>
    );
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      for (const f of Array.from(files)) {
        fd.append('files', f);
      }
      const res = await fetch(`/api/admin/locations/${locationId}/photos`, {
        method: 'POST',
        body: fd,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'خطا در آپلود تصویر.');
        return;
      }
      onPhotosChanged();
    } catch {
      setError('خطای ارتباط هنگام آپلود تصویر.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const patchPhoto = async (photoId: number, payload: Record<string, unknown>) => {
    setError(null);
    const res = await fetch(`/api/admin/locations/${locationId}/photos/${photoId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(j.error || 'خطا در ویرایش تصویر.');
      return;
    }
    onPhotosChanged();
  };

  const deletePhoto = async (photoId: number) => {
    setError(null);
    const res = await fetch(`/api/admin/locations/${locationId}/photos/${photoId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      setError('خطا در حذف تصویر.');
      return;
    }
    onPhotosChanged();
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#090B12]/80 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[#F4F6FB]">
          گالری تصاویر ({photos.length})
        </span>
        <label className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#191F33] px-2.5 py-1.5 text-xs font-semibold text-[#38ECFF] hover:bg-[#232B42]">
          <ImagePlus className="h-3.5 w-3.5" />
          <span>{uploading ? 'در حال آپلود...' : 'افزودن عکس'}</span>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            onChange={(e) => void handleFiles(e.target.files)}
            className="sr-only"
          />
        </label>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#FF6B6B]/40 bg-[#FF6B6B]/10 px-2.5 py-1.5 text-xs text-[#FF6B6B]"
        >
          {error}
        </div>
      )}

      {photos.length > 0 && (
        <ul className="space-y-2">
          {photos.map((p, idx) => {
            const captionVal = captionEdits[p.id] ?? p.caption ?? '';
            return (
              <li
                key={p.id}
                data-testid="admin-photo-item"
                className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-[#111522] p-2"
              >
                <img
                  src={p.thumb_url}
                  alt={p.caption || 'تصویر مکان'}
                  className="h-16 w-20 shrink-0 rounded object-cover"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={captionVal}
                      onChange={(e) =>
                        setCaptionEdits((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                      placeholder="توضیح (کپشن) تصویر..."
                      className="min-w-0 flex-1 rounded border border-white/10 bg-[#090B12] px-2 py-1 text-[11px] text-[#F4F6FB] focus:border-[#00E5FF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void patchPhoto(p.id, { caption: captionVal })}
                      className="rounded bg-[#191F33] px-2 py-1 text-[10px] font-semibold text-[#38ECFF] hover:bg-[#232B42]"
                    >
                      ثبت کپشن
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void patchPhoto(p.id, { is_cover: true })}
                      aria-label="انتخاب به عنوان کاور"
                      className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
                        p.is_cover
                          ? 'bg-[#FFD166] text-[#07090F]'
                          : 'bg-[#191F33] text-[#C4CEE3] hover:text-white'
                      }`}
                    >
                      <Star className="h-3 w-3" />
                      <span>{p.is_cover ? 'کاور اصلی' : 'انتخاب به عنوان کاور'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label="انتقال به بالا"
                      onClick={() => void patchPhoto(p.id, { move: 'up' })}
                      className="rounded bg-[#191F33] p-1 text-[#C4CEE3] hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === photos.length - 1}
                      aria-label="انتقال به پایین"
                      onClick={() => void patchPhoto(p.id, { move: 'down' })}
                      className="rounded bg-[#191F33] p-1 text-[#C4CEE3] hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="حذف تصویر"
                      onClick={() => void deletePhoto(p.id)}
                      className="ms-auto rounded bg-[#FF6B6B]/15 p-1 text-[#FF6B6B] hover:bg-[#FF6B6B]/30"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
