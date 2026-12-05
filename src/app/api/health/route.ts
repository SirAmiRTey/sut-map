import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { ensureUploadsDirWritable } from '@/lib/upload';

export const dynamic = 'force-dynamic';

const HEALTH_CACHE_TTL_MS = 5_000;
let cachedHealth: { body: { ok: true; db: string; uploads: string; timestamp: string }; expiresAt: number } | null =
  null;

export async function GET() {
  const now = Date.now();
  if (cachedHealth && now < cachedHealth.expiresAt) {
    return NextResponse.json(cachedHealth.body);
  }

  try {
    await db.execute(sql`SELECT 1`);
    await ensureUploadsDirWritable();
    const body = {
      ok: true as const,
      db: 'ok',
      uploads: 'ok',
      timestamp: new Date().toISOString(),
    };
    cachedHealth = { body, expiresAt: now + HEALTH_CACHE_TTL_MS };
    return NextResponse.json(body);
  } catch (err) {
    cachedHealth = null;
    console.error('Healthcheck error:', err);
    return NextResponse.json(
      { ok: false, error: 'Service unhealthy' },
      { status: 500 },
    );
  }
}
