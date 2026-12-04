import type { Metadata } from 'next';
import Link from 'next/link';
import { getCachedPublicMapData, getPublishedLocationDetailBySlug } from '@/lib/map-data';
import { StudentMapShell } from '@/components/student/StudentMapShell';
import {
  BRAND_NAME,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  getSiteUrl,
  safeJsonLd,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams: Promise<{ loc?: string }>;
}

export async function generateMetadata({ searchParams }: HomePageProps): Promise<Metadata> {
  const params = await searchParams;
  const slug = params.loc?.trim();
  if (!slug) {
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      alternates: { canonical: '/' },
      openGraph: {
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        url: '/',
        images: ['/og-sharif-map.png'],
      },
    };
  }

  const detail = await getPublishedLocationDetailBySlug(slug);
  if (!detail) {
    return {
      title: DEFAULT_TITLE,
      alternates: { canonical: '/' },
    };
  }

  const aliasText = detail.aliases.length > 0 ? ` (${detail.aliases.join('، ')})` : '';
  const desc = detail.description
    ? `${detail.description.slice(0, 140)} — نقشه شریف`
    : `${detail.official_name}${aliasText} در ${detail.category_name_fa} روی مپ شریف (نقشه تعاملی دانشگاه صنعتی شریف)`;

  return {
    title: `${detail.official_name}${detail.pdf_code ? ` (${detail.pdf_code})` : ''} | ${BRAND_NAME}`,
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

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const mapData = await getCachedPublicMapData();
  const initialSelectedSlug = params.loc?.trim() ?? null;
  const siteUrl = getSiteUrl();

  const selectedDetail = initialSelectedSlug
    ? await getPublishedLocationDetailBySlug(initialSelectedSlug)
    : null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        name: 'مپ شریف | نقشه شریف',
        alternateName: ['نقشه شریف', 'مپ شریف', 'نقشه دانشگاه صنعتی شریف'],
        url: siteUrl,
        inLanguage: 'fa-IR',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${siteUrl}/directory?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'WebApplication',
        '@id': `${siteUrl}/#app`,
        name: 'مپ شریف — نقشه تعاملی دانشگاه صنعتی شریف',
        applicationCategory: 'MapApplication',
        operatingSystem: 'Web',
        inLanguage: 'fa-IR',
        url: siteUrl,
        description: DEFAULT_DESCRIPTION,
        about: {
          '@type': 'CollegeOrUniversity',
          name: 'دانشگاه صنعتی شریف',
          alternateName: 'Sharif University of Technology',
        },
      },
      ...(selectedDetail
        ? [
            {
              '@type': 'Place',
              name: selectedDetail.official_name,
              alternateName: selectedDetail.aliases,
              description:
                selectedDetail.description ??
                `${selectedDetail.official_name} در پردیس دانشگاه صنعتی شریف`,
              url: `${siteUrl}/location/${encodeURIComponent(selectedDetail.slug)}`,
              containedInPlace: {
                '@type': 'CollegeOrUniversity',
                name: 'دانشگاه صنعتی شریف',
              },
            },
          ]
        : []),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <header className="sr-only">
        <h1>مپ شریف — نقشه تعاملی دانشگاه صنعتی شریف (نقشه شریف)</h1>
        <p>{DEFAULT_DESCRIPTION}</p>
        <nav aria-label="پیوندهای راهنمای نقشه شریف">
          <Link href="/directory">راهنمای متنی کامل ساختمان‌ها و نقاط دانشگاه صنعتی شریف</Link>
        </nav>
      </header>
      <StudentMapShell
        categories={mapData.categories}
        locations={mapData.locations}
        initialSelectedSlug={initialSelectedSlug}
      />
    </>
  );
}
