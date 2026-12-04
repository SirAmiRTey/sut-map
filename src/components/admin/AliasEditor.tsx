'use client';

import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { AdminAliasDTO } from '@/lib/admin-queries';
import { normalizeSearchText } from '@/lib/persian-normalize';

interface AliasEditorProps {
  locationId: number | null;
  aliases: AdminAliasDTO[];
  stagedAliases: string[];
  onAddStagedAlias: (alias: string) => void;
  onRemoveStagedAlias: (alias: string) => void;
  onAliasesChanged: () => void;
}

export function AliasEditor({
  locationId,
  aliases,
  stagedAliases,
  onAddStagedAlias,
  onRemoveStagedAlias,
  onAliasesChanged,
}: AliasEditorProps) {
  const [inputVal, setInputVal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    setError(null);
    const clean = inputVal.trim();
    const norm = normalizeSearchText(clean);
    if (!norm) {
      setError('نام مستعار معتبر وارد کنید.');
      return;
    }

    if (locationId === null) {
      if (stagedAliases.some((a) => normalizeSearchText(a) === norm)) {
        setError('این نام مستعار (یا معادل نرمال‌شده آن) قبلاً اضافه شده است.');
        return;
      }
      onAddStagedAlias(clean);
      setInputVal('');
      return;
    }

    if (aliases.some((a) => a.normalized_alias === norm || normalizeSearchText(a.alias) === norm)) {
      setError('این نام مستعار (یا معادل نرمال‌شده آن) قبلاً ثبت شده است.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/admin/locations/${locationId}/aliases`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alias: clean }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'خطا در افزودن نام مستعار.');
        return;
      }
      setInputVal('');
      onAliasesChanged();
    } catch {
      setError('خطای ارتباط با سرور.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (aliasId: number) => {
    if (locationId === null) return;
    setError(null);
    try {
      const res = await fetch(`/api/admin/locations/${locationId}/aliases/${aliasId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onAliasesChanged();
      }
    } catch {
      setError('خطا در حذف نام مستعار.');
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-white/10 bg-[#090B12]/80 p-3">
      <label className="block text-xs font-bold text-[#F4F6FB]">
        نام‌های مستعار دانشجویی
      </label>

      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleAdd();
            }
          }}
          placeholder="مثال: سلف مرکزی، ساختمان جدید..."
          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#111522] px-2.5 py-1.5 text-xs text-[#F4F6FB] placeholder:text-[#94A0BE] focus:border-[#00E5FF] focus:outline-none"
        />
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleAdd()}
          aria-label="افزودن نام مستعار"
          className="flex shrink-0 items-center gap-1 rounded-lg bg-[#00E5FF] px-2.5 py-1.5 text-xs font-bold text-[#07090F] hover:bg-[#38ECFF] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>افزودن</span>
        </button>
      </div>

      {error && <p className="text-[11px] font-medium text-[#FF6B6B]">{error}</p>}

      {locationId === null ? (
        stagedAliases.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {stagedAliases.map((a) => (
              <span
                key={a}
                className="inline-flex items-center gap-1 rounded-md border border-[#FF4D97]/40 bg-[#FF4D97]/15 px-2 py-0.5 text-xs text-[#FF85B8]"
              >
                <span>{a}</span>
                <button
                  type="button"
                  aria-label={`حذف نام مستعار ${a}`}
                  onClick={() => onRemoveStagedAlias(a)}
                  className="text-[#FF85B8] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )
      ) : (
        aliases.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {aliases.map((a) => (
              <span
                key={a.id}
                className="inline-flex items-center gap-1 rounded-md border border-[#FF4D97]/40 bg-[#FF4D97]/15 px-2 py-0.5 text-xs text-[#FF85B8]"
              >
                <span>{a.alias}</span>
                <button
                  type="button"
                  aria-label={`حذف نام مستعار ${a.alias}`}
                  onClick={() => void handleDelete(a.id)}
                  className="text-[#FF85B8] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )
      )}
    </div>
  );
}
