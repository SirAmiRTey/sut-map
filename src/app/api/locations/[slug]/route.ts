import { NextRequest, NextResponse } from 'next/server';
import { getPublishedLocationDetailBySlug } from '@/lib/map-data';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const detail = await getPublishedLocationDetailBySlug(slug);
    if (!detail) {
      return NextResponse.json({ error: 'مکان مورد نظر یافت نشد.' }, { status: 404 });
    }
    return NextResponse.json({ location: detail }, { status: 200 });
  } catch (err) {
    console.error('GET /api/locations/[slug] error:', err);
    return NextResponse.json({ error: 'خطا در دریافت اطلاعات مکان' }, { status: 500 });
  }
}
