import type { Metadata } from 'next';
import Link from 'next/link';
import { getCachedPublicMapData } from '@/lib/map-data';
import { scoreLocationMatch } from '@/lib/persian-normalize';
import { BRAND_NAME, getSiteUrl, safeJsonLd } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'راهنمای کامل مکان‌های نقشه شریف (مپ شریف)',
  description:
    'فهرست کامل و دسته‌بندی‌شده دانشکده‌ها، آزمایشگاه‌ها، سالن‌ها، ورودی‌ها و نقاط مهم دانشگاه صنعتی شریف همراه با نام‌های دانشجویی روی مپ شریف.',
  alternates: { canonical: '/directory' },
};

interface DirectoryPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function DirectoryPage({ searchParams }: DirectoryPageProps) {
  const { q = '' } = await searchParams;
  const trimmedQ = q.trim();
  const mapData = await getCachedPublicMapData();
  const siteUrl = getSiteUrl();

  const visibleLocations = trimmedQ
    ? mapData.locations.filter((loc) => scoreLocationMatch(trimmedQ, loc) !== null)
    : mapData.locations;

  const grouped = mapData.categories
    .map((cat) => ({
      category: cat,
      items: visibleLocations.filter((l) => l.category_slug === cat.slug),
    }))
    .filter((g) => g.items.length > 0);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `راهنمای کامل مکان‌ها — ${BRAND_NAME}`,
    url: `${siteUrl}/directory`,
    inLanguage: 'fa-IR',
    numberOfItems: visibleLocations.length,
  };

  return (
    <main className="min-h-[100dvh] bg-[#090B12] px-4 py-8 text-[#F4F6FB] sm:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#38ECFF]/30 bg-[#111522] p-5">
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-[#F4F6FB] sm:text-2xl">
              راهنمای کامل مکان‌های نقشه شریف (مپ شریف)
            </h1>
            <p className="text-sm text-[#C4CEE3]">
              همه {mapData.locations.length} دانشکده، آزمایشگاه، سلف و پاتوق دانشگاه صنعتی شریف به
              همراه اسم‌های خودمونیشون بین بچه‌ها
            </p>
          </div>
          <Link
            href="/"
            className="hud-focus rounded-xl bg-[#00E5FF] px-4 py-2.5 text-sm font-bold text-[#07090F] transition-colors hover:bg-[#38ECFF]"
          >
            بازگشت به نقشه تعاملی
          </Link>
        </header>

        <form action="/directory" method="get" className="flex gap-2">
          <input
            type="search"
            name="q"
            defaultValue={trimmedQ}
            placeholder="جست‌وجوی نام مکان، کد (CMP) یا نام مستعار..."
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#111522] px-4 py-2.5 text-sm text-[#F4F6FB] placeholder:text-[#94A0BE] focus:border-[#00E5FF] focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#FF4D97] px-5 py-2.5 text-sm font-bold text-[#07090F] hover:bg-[#ff6ca9]"
          >
            جست‌وجو
          </button>
          {trimmedQ && (
            <Link
              href="/directory"
              className="rounded-xl border border-white/15 bg-[#191F33] px-4 py-2.5 text-sm text-[#C4CEE3] hover:text-white"
            >
              همه
            </Link>
          )}
        </form>

        {grouped.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#111522] p-8 text-center text-sm text-[#C4CEE3]">
            مکانی مطابق با جست‌وجوی شما پیدا نشد.
          </div>
        ) : (
          <div className="space-y-6">
            {grouped.map(({ category, items }) => (
              <section
                key={category.slug}
                className="rounded-2xl border border-white/10 bg-[#111522] p-5"
              >
                <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-2.5">
                  <h2 className="text-base font-bold text-[#38ECFF]">{category.name_fa}</h2>
                  <span dir="ltr" className="font-telemetry text-xs text-[#94A0BE]">
                    {items.length}
                  </span>
                </div>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((loc) => (
                    <li
                      key={loc.slug}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-white/10 bg-[#191F33]/65 p-3.5 transition-colors hover:border-[#00E5FF]/50"
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/location/${encodeURIComponent(loc.slug)}`}
                            className="text-sm font-bold text-[#F4F6FB] hover:text-[#38ECFF]"
                          >
                            {loc.official_name}
                          </Link>
                          {loc.pdf_code && (
                            <span
                              dir="ltr"
                              className="font-telemetry shrink-0 rounded bg-[#07090F] px-1.5 py-0.5 text-[11px] font-bold text-[#FFD166]"
                            >
                              {loc.pdf_code}
                            </span>
                          )}
                        </div>
                        {loc.aliases.length > 0 && (
                          <p className="text-xs text-[#FF85B8]">
                            معروف به: {loc.aliases.join('، ')}
                          </p>
                        )}
                        {loc.description && (
                          <p className="line-clamp-2 text-xs text-[#94A0BE]">{loc.description}</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                        <Link
                          href={`/location/${encodeURIComponent(loc.slug)}`}
                          className="text-[#C4CEE3] hover:text-white"
                        >
                          جزئیات صفحه
                        </Link>
                        <Link
                          href={`/?loc=${encodeURIComponent(loc.slug)}`}
                          className="font-semibold text-[#38ECFF] hover:underline"
                        >
                          مشاهده روی نقشه ←
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
