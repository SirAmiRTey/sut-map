'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Application error:', error);
  }, [error]);

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#090B12] p-4 text-center text-[#F4F6FB]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#FF6B6B]/40 bg-[#111522] shadow-2xl">
        <div className="leonida-horizon-bar h-[3px] w-full" aria-hidden="true" />
        <div className="space-y-4 p-6">
          <p dir="ltr" className="font-telemetry text-xs font-bold tracking-widest text-[#FF6B6B]">
            SIGNAL LOST {'//'} SYSTEM ERROR
          </p>
          <h1 className="text-lg font-extrabold">یه لحظه ارتباط با نقشه شریف قطع شد!</h1>
          <p className="text-xs leading-relaxed text-[#C4CEE3]">
            یه بار دیگه امتحان کن یا برگرد به صفحه اصلی نقشه.
          </p>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={reset}
              className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#07090F] hover:bg-[#38ECFF]"
            >
              تلاش مجدد
            </button>
            <Link
              href="/"
              className="rounded-xl border border-white/15 bg-[#191F33] px-4 py-2 text-xs text-[#C4CEE3] hover:text-white"
            >
              صفحه اصلی
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
