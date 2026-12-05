'use client';

import React, { useState } from 'react';
import {
  BLIP_CATEGORIES,
  BLIP_ICONS,
  LEONIDA_SWATCHES,
  type BlipCategoryId,
  type BlipIconKey,
} from '@/lib/blip-catalog';
import { BlipIcon } from '@/components/blips/BlipIcon';

interface BlipPickerProps {
  iconKey: string;
  color: string;
  pdfCode?: string | null;
  colorLockedByCategory?: boolean;
  onChangeIcon: (key: BlipIconKey) => void;
  onChangeColor: (hex: string) => void;
}

export function BlipPicker({
  iconKey,
  color,
  pdfCode,
  colorLockedByCategory = false,
  onChangeIcon,
  onChangeColor,
}: BlipPickerProps) {
  const [groupFilter, setGroupFilter] = useState<'all' | BlipCategoryId>('all');

  const visibleIcons =
    groupFilter === 'all'
      ? BLIP_ICONS
      : BLIP_ICONS.filter((b) => b.category === groupFilter);

  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-[#090B12]/80 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[#F4F6FB]">آیکون نقشه GTA و رنگ نشانگر</span>
        <div className="flex items-center gap-2">
          <BlipIcon iconKey={iconKey} color={color} pdfCode={pdfCode} size={30} />
          <span className="font-telemetry text-[11px] text-[#38ECFF]" dir="ltr">
            {iconKey}
          </span>
        </div>
      </div>

      {/* Color Section: Inherited Category Lock or 8 Leonida Swatches */}
      {colorLockedByCategory ? (
        <div
          data-testid="category-color-lock-notice"
          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111522] px-2.5 py-1.5"
        >
          <div className="flex items-center gap-2">
            <span
              className="h-4 w-4 shrink-0 rounded-full border border-white/30"
              style={{ backgroundColor: color }}
            />
            <span className="text-[11px] font-medium text-[#C4CEE3]">
              رنگ از دسته‌بندی به ارث می‌برد
            </span>
          </div>
          <span dir="ltr" className="font-telemetry text-[11px] text-[#94A0BE]">
            {color.toUpperCase()}
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="انتخاب رنگ نشانگر">
          {LEONIDA_SWATCHES.map((hex) => {
            const active = color.toUpperCase() === hex.toUpperCase();
            return (
              <button
                key={hex}
                type="button"
                aria-label={`رنگ ${hex}`}
                aria-pressed={active}
                onClick={() => onChangeColor(hex)}
                className={`h-6 w-6 rounded-full border-2 transition-transform ${
                  active ? 'scale-110 border-white ring-2 ring-[#00E5FF]' : 'border-[#07090F]'
                }`}
                style={{ backgroundColor: hex }}
              />
            );
          })}
        </div>
      )}

      {/* 6 Blip Category Tabs */}
      <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-1" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={groupFilter === 'all'}
          onClick={() => setGroupFilter('all')}
          className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold ${
            groupFilter === 'all'
              ? 'bg-[#00E5FF] text-[#07090F]'
              : 'bg-[#191F33] text-[#C4CEE3] hover:bg-[#232B42]'
          }`}
        >
          همه ({BLIP_ICONS.length.toLocaleString('fa-IR')})
        </button>
        {BLIP_CATEGORIES.map((grp) => {
          const active = groupFilter === grp.id;
          return (
            <button
              key={grp.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setGroupFilter(grp.id)}
              className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold ${
                active
                  ? 'bg-[#FF4D97] text-[#07090F]'
                  : 'bg-[#191F33] text-[#C4CEE3] hover:bg-[#232B42]'
              }`}
            >
              {grp.labelFa}
            </button>
          );
        })}
      </div>

      {/* Blip Grid */}
      <div
        data-testid="blip-picker-grid"
        className="grid max-h-44 grid-cols-7 gap-1.5 overflow-y-auto p-0.5"
      >
        {visibleIcons.map((def) => {
          const active = iconKey === def.key;
          return (
            <button
              key={def.key}
              type="button"
              data-blip-key={def.key}
              aria-label={def.labelFa}
              aria-pressed={active}
              title={def.labelFa}
              onClick={() => onChangeIcon(def.key)}
              className={`hud-focus flex flex-col items-center justify-center rounded-lg border p-1.5 transition-colors ${
                active
                  ? 'border-[#00E5FF] bg-[#191F33]'
                  : 'border-white/10 bg-[#111522] hover:border-white/30'
              }`}
            >
              <BlipIcon
                iconKey={def.key}
                color={active ? color : def.defaultColor}
                pdfCode={pdfCode}
                size={28}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
