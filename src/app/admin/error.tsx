'use client';

import React from 'react';
import Link from 'next/link';

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[#090B12] p-4 text-center text-[#F4F6FB]">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#FF6B6B]/40 bg-[#111522] p-6">
        <h1 className="text-lg font-bold text-[#FF6B6B]">خطا در بارگذاری پنل مدیریت</h1>
        <p className="text-xs text-[#C4CEE3]">
          ارتباط با دیتابیس یا نشست کاربری دچار مشکل شد. دوباره تلاش کنید.
        </p>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#07090F]"
          >
            تلاش مجدد
          </button>
          <Link
            href="/admin/login"
            className="rounded-lg bg-[#191F33] px-4 py-2 text-xs text-[#C4CEE3]"
          >
            ورود مجدد
          </Link>
        </div>
      </div>
    </main>
  );
}
