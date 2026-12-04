import { NextResponse } from 'next/server';
import { getCachedPublicMapData } from '@/lib/map-data';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await getCachedPublicMapData();
    return NextResponse.json({ categories: data.categories }, { status: 200 });
  } catch (err) {
    console.error('GET /api/categories error:', err);
    return NextResponse.json({ error: 'خطا در دریافت دسته‌بندی‌ها' }, { status: 500 });
  }
}
