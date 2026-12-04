import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCachedPublicMapData, getPublishedLocationDetailBySlug } from '@/lib/map-data';
import { BRAND_NAME, getSiteUrl, safeJsonLd } from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface LocationPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: LocationPageProps): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getPublishedLocationDetailBySlug(slug);
  if (!detail) {
    return {
      title: 'مکان یافت نشد',
      robots: { index: false, follow: false },
    };
  }

  const aliases = detail.aliases.length > 0 ? ` (${detail.aliases.join('، ')})` : '';
  const desc = detail.description
    ? `${detail.description} — مشاهده موقعیت دقیق روی نقشه شریف (مپ شریف).`
    : `${detail.official_name}${aliases} در ${detail.category_name_fa}؛ مشاهده موقعیت روی مپ شریف (نقشه تعاملی دانشگاه صنعتی شریف).`;

  return {
    title: `${detail.official_name}${detail.pdf_code ? ` (${detail.pdf_code})` : ''} — نقشه شریف`,
    description: desc,
    alternates: {
      canonical: `/location/${encodeURIComponent(detail.slug)}`,
    },
    openGraph: {
      title: `${detail.official_name} | ${BRAND_NAME}`,
      description: desc,
      url: `/location/${encodeURIComponent(detail.slug)}`,
      images: detail.cover_thumb_url ? [detail.cover_thumb_url] : ['/og-sharif-map.png'],
    },
  };
}

export default async function LocationDetailPage({ params }: LocationPageProps) {
  const { slug } = await params;
  const detail = await getPublishedLocationDetailBySlug(slug);
  if (!detail) {
    notFound();
  }

  const mapData = await getCachedPublicMapData();
  const related = mapData.locations
    .filter((l) => l.category_slug === detail.category_slug && l.slug !== detail.slug)
    .slice(0, 8);

  const siteUrl = getSiteUrl();
  const pageUrl = `${siteUrl}/location/${encodeURIComponent(detail.slug)}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Place',
        name: detail.official_name,
        alternateName: detail.aliases,
        description:
          detail.description ??
          `${detail.official_name} در پردیس دانشگاه صنعتی شریف (${detail.category_name_fa})`,
        url: pageUrl,
        image: detail.photos.map((p) => `${siteUrl}${p.url}`),
        containedInPlace: {
          '@type': 'CollegeOrUniversity',
          name: 'دانشگاه صنعتی شریف',
          alternateName: 'Sharif University of Technology',
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'نقشه شریف (مپ شریف)',
            item: siteUrl,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'راهنمای مکان‌ها',
            item: `${siteUrl}/directory`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: detail.official_name,
            item: pageUrl,
          },
        ],
      },
    ],
  };

  return (
    <main className="min-h-[100dvh] bg-[#090B12] px-4 py-8 text-[#F4F6FB] sm:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <article className="mx-auto max-w-3xl space-y-6">
        <nav aria-label="مسیر صفحه" className="flex flex-wrap items-center gap-2 text-xs text-[#94A0BE]">
          <Link href="/" className="hover:text-[#38ECFF]">
            مپ شریف
          </Link>
          <span>/</span>
          <Link href="/directory" className="hover:text-[#38ECFF]">
            راهنمای مکان‌ها
          </Link>
          <span>/</span>
          <span className="text-[#F4F6FB]">{detail.official_name}</span>
        </nav>

        <div className="overflow-hidden rounded-2xl border border-[#38ECFF]/30 bg-[#111522] shadow-2xl">
          <div className="leonida-horizon-bar h-[3px] w-full" aria-hidden="true" />
          <div className="space-y-5 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <h1 className="text-2xl font-extrabold text-[#F4F6FB]">{detail.official_name}</h1>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-[#191F33] px-3 py-1 font-semibold text-[#38ECFF]">
                    {detail.category_name_fa}
                  </span>
                  {detail.pdf_code && (
                    <span
                      dir="ltr"
                      className="font-telemetry rounded bg-[#07090F] px-2 py-1 font-bold text-[#FFD166]"
                    >
                      {detail.pdf_code}
                    </span>
                  )}
                  {detail.grid_ref && (
                    <span
                      dir="ltr"
                      className="font-telemetry rounded bg-white/5 px-2 py-1 text-[#C4CEE3]"
                    >
                      SECTOR {detail.grid_ref}
                    </span>
                  )}
                </div>
              </div>

              <Link
                href={`/?loc=${encodeURIComponent(detail.slug)}`}
                className="hud-focus rounded-xl bg-[#00E5FF] px-5 py-2.5 text-sm font-extrabold text-[#07090F] transition-colors hover:bg-[#38ECFF]"
              >
                ببینش روی نقشه شریف
              </Link>
            </div>

            {detail.aliases.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-bold text-[#94A0BE]">بین بچه‌ها معروفه به:</h2>
                <div className="flex flex-wrap gap-2">
                  {detail.aliases.map((alias) => (
                    <span
                      key={alias}
                      className="rounded-lg border border-[#FF4D97]/35 bg-[#FF4D97]/15 px-3 py-1 text-xs font-medium text-[#FF85B8]"
                    >
                      {alias}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {detail.description && (
              <section className="rounded-xl border border-white/10 bg-[#191F33]/65 p-4">
                <h2 className="mb-1.5 text-xs font-bold text-[#94A0BE]">توضیحات</h2>
                <p className="text-sm leading-relaxed whitespace-pre-line text-[#C4CEE3]">
                  {detail.description}
                </p>
              </section>
            )}

            {detail.photos.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-bold text-[#94A0BE]">تصاویر</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {detail.photos.map((photo) => (
                    <figure
                      key={photo.id}
                      className="overflow-hidden rounded-xl border border-white/15 bg-[#07090F]"
                    >
                      <img
                        src={photo.url}
                        alt={photo.caption || detail.official_name}
                        className="aspect-[16/10] w-full object-cover"
                        loading="lazy"
                      />
                      {photo.caption && (
                        <figcaption className="px-3 py-2 text-xs text-[#C4CEE3]">
                          {photo.caption}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {related.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-[#111522] p-5">
            <h2 className="mb-3 text-sm font-bold text-[#38ECFF]">
              سایر مکان‌ها در دسته «{detail.category_name_fa}»
            </h2>
            <div className="flex flex-wrap gap-2">
              {related.map((item) => (
                <Link
                  key={item.slug}
                  href={`/location/${encodeURIComponent(item.slug)}`}
                  className="rounded-lg border border-white/10 bg-[#191F33] px-3 py-1.5 text-xs text-[#C4CEE3] hover:border-[#00E5FF] hover:text-white"
                >
                  {item.official_name}
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>
    </main>
  );
}
