export const BRAND_NAME = 'مپ شریف | نقشه شریف';
export const DEFAULT_TITLE = 'مپ شریف — نقشه تعاملی دانشگاه صنعتی شریف | نقشه شریف';
export const DEFAULT_DESCRIPTION =
  'مپ شریف (نقشه شریف): نقشه تعاملی و کامل پردیس دانشگاه صنعتی شریف با جست‌وجوی سریع دانشکده‌ها، آزمایشگاه‌ها، سلف‌ها و نام‌های دانشجویی روی نقشه باکیفیت و زوم‌بالا.';

export const SEO_KEYWORDS = [
  'مپ شریف',
  'نقشه شریف',
  'نقشه دانشگاه شریف',
  'نقشه پردیس دانشگاه صنعتی شریف',
  'دانشکده های دانشگاه شریف',
  'سلف دانشگاه شریف',
  'Sharif University Map',
];

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      // fall back below
    }
  }
  return 'http://localhost:3010';
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
