import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#090B12] p-4 text-center text-[#F4F6FB]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#FF4D97]/40 bg-[#111522] shadow-2xl">
        <div className="leonida-horizon-bar h-[3px] w-full" aria-hidden="true" />
        <div className="space-y-4 p-6">
          <p dir="ltr" className="font-telemetry text-xs font-bold tracking-widest text-[#FF85B8]">
            SECTOR NOT FOUND {'//'} 404
          </p>
          <h1 className="text-xl font-extrabold">این نقطه روی نقشه شریف پیدا نشد!</h1>
          <p className="text-sm leading-relaxed text-[#C4CEE3]">
            شاید آدرس رو اشتباه زدی رفیق، یا هنوز این مکان رو روی نقشه نذاشتیم.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Link
              href="/"
              className="rounded-xl bg-[#00E5FF] px-5 py-2.5 text-sm font-bold text-[#07090F] hover:bg-[#38ECFF]"
            >
              بازگشت به مپ شریف
            </Link>
            <Link
              href="/directory"
              className="rounded-xl border border-white/15 bg-[#191F33] px-4 py-2.5 text-sm text-[#C4CEE3] hover:text-white"
            >
              راهنمای مکان‌ها
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
