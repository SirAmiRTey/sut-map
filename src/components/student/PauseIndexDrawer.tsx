'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { BookOpen, X } from 'lucide-react';
import type { PublicCategoryDTO, PublicLocationDTO } from '@/lib/map-data';
import { BlipIcon } from '@/components/blips/BlipIcon';

interface PauseIndexDrawerProps {
  open: boolean;
  categories: PublicCategoryDTO[];
  locations: PublicLocationDTO[];
  selectedSlug: string | null;
  onSelectLocation: (loc: PublicLocationDTO) => void;
  onClose: () => void;
}

export function PauseIndexDrawer({
  open,
  categories,
  locations,
  selectedSlug,
  onSelectLocation,
  onClose,
}: PauseIndexDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      closeBtnRef.current?.focus();
    }
  }, [open]);

  const grouped = useMemo(() => {
    const byCat = new Map<string, PublicLocationDTO[]>();
    for (const loc of locations) {
      const arr = byCat.get(loc.category_slug) ?? [];
      arr.push(loc);
      byCat.set(loc.category_slug, arr);
    }
    return categories
      .map((c) => ({
        category: c,
        items: (byCat.get(c.slug) ?? []).sort((a, b) =>
          a.official_name.localeCompare(b.official_name, 'fa'),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [categories, locations]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-start bg-black/55"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="فهرست مکان‌ها"
        initial={{ x: 32, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[380px] flex-col border-e border-[#38ECFF]/25 bg-[#111522] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
          <div>
            <h2 className="text-base font-bold text-[#F4F6FB]">فهرست مکان‌ها</h2>
            <p className="text-xs text-[#94A0BE]">
              همه دانشکده‌ها، سلف‌ها و پاتوق‌های شریف یه جا
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="بستن فهرست مکان‌ها"
            onClick={onClose}
            className="hud-focus flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#191F33] text-[#F4F6FB] hover:border-[#00E5FF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 pb-6">
          {grouped.map(({ category, items }) => (
            <section key={category.slug} className="mb-4">
              <div className="sticky top-0 z-10 mb-1.5 flex items-center justify-between rounded bg-[#191F33] px-2.5 py-1.5">
                <h3 className="text-xs font-bold text-[#38ECFF]">{category.name_fa}</h3>
                <span className="font-telemetry text-[11px] text-[#94A0BE]" dir="ltr">
                  {items.length}
                </span>
              </div>
              <ul className="space-y-1">
                {items.map((loc) => {
                  const active = loc.slug === selectedSlug;
                  return (
                    <li key={loc.slug}>
                      <button
                        type="button"
                        onClick={() => onSelectLocation(loc)}
                        className={`hud-focus flex w-full items-center gap-2.5 rounded-md border-s-[3px] px-2.5 py-2 text-start transition-colors ${
                          active
                            ? 'border-[#00E5FF] bg-[#191F33] text-[#F4F6FB]'
                            : 'border-transparent text-[#C4CEE3] hover:border-[#FF4D97] hover:bg-[#191F33]/70'
                        }`}
                      >
                        <BlipIcon
                          iconKey={loc.icon_key}
                          color={loc.blip_color}
                          pdfCode={loc.pdf_code}
                          size={26}
                          className="shrink-0"
                        />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {loc.official_name}
                        </span>
                        {loc.grid_ref && (
                          <span
                            dir="ltr"
                            className="font-telemetry shrink-0 text-[10px] text-[#94A0BE]"
                          >
                            {loc.grid_ref}
                          </span>
                        )}
                        {loc.pdf_code && (
                          <span
                            dir="ltr"
                            className="font-telemetry shrink-0 rounded bg-[#07090F] px-1.5 py-0.5 text-[11px] font-bold text-[#FFD166]"
                          >
                            {loc.pdf_code}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <div className="shrink-0 border-t border-white/10 bg-[#090B12]/90 px-4 py-3">
          <Link
            href="/directory"
            className="hud-focus flex items-center justify-center gap-2 rounded-lg border border-[#38ECFF]/30 bg-[#191F33] px-3 py-2 text-xs font-semibold text-[#38ECFF] hover:bg-[#232B42]"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>نسخه متنی کل مکان‌ها (مرور سریع)</span>
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
