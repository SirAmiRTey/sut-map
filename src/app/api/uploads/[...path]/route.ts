import fs from 'node:fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { resolveSafeUploadPath } from '@/lib/upload';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path: segments } = await context.params;
  const resolved = resolveSafeUploadPath(segments);
  if (!resolved) {
    return NextResponse.json({ error: 'مسیر فایل نامعتبر است.' }, { status: 400 });
  }

  try {
    const stat = await fs.stat(resolved);
    const etag = `"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
    const commonHeaders = {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
      ETag: etag,
    };

    if (req.headers.get('if-none-match') === etag) {
      return new NextResponse(null, { status: 304, headers: commonHeaders });
    }

    const data = await fs.readFile(resolved);
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: commonHeaders,
    });
  } catch {
    return NextResponse.json({ error: 'تصویر یافت نشد.' }, { status: 404 });
  }
}
