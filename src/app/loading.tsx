export default function Loading() {
  return (
    <main className="relative flex h-[100dvh] w-full flex-col items-center justify-center gap-4 overflow-hidden bg-[#07090F] text-[#F4F6FB]">
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(255,42,133,0.22), rgba(0,229,255,0.12) 40%, transparent 72%)',
        }}
        aria-hidden="true"
      />
      <div className="relative flex h-16 w-16 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full border border-[#FF4D97]/40" />
        <span className="h-12 w-12 animate-spin rounded-full border-2 border-[#00E5FF]/25 border-t-[#00E5FF] border-e-[#FF4D97]" />
      </div>
      <div className="relative text-center">
        <p className="font-display-fa text-2xl tracking-wide text-[#F4F6FB]">مپ شریف</p>
        <p dir="ltr" className="font-telemetry mt-1 text-[11px] tracking-[0.22em] text-[#38ECFF]">
          SHARIF CAMPUS // LOADING
        </p>
      </div>
    </main>
  );
}
