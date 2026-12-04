import { NextResponse } from 'next/server';
import { getCachedPublicMapData } from '@/lib/map-data';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await getCachedPublicMapData();
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    console.error('GET /api/map-data error:', err);
    return NextResponse.json({ error: 'خطا در دریافت اطلاعات نقشه' }, { status: 500 });
  }
}
