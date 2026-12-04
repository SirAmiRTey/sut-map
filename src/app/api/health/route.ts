import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { ensureUploadsDirWritable } from '@/lib/upload';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);
    await ensureUploadsDirWritable();
    return NextResponse.json({
      ok: true,
      db: 'ok',
      uploads: 'ok',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Healthcheck error:', err);
    return NextResponse.json(
      { ok: false, error: 'Service unhealthy' },
      { status: 500 },
    );
  }
}
