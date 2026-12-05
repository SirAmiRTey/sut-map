import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { NextRequest, NextResponse } from 'next/server';
import { resolveSafeUploadPath, verifyUploadRealPath } from '@/lib/upload';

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
    const realPath = await verifyUploadRealPath(resolved);
    if (!realPath) {
      return NextResponse.json({ error: 'مسیر فایل نامعتبر است.' }, { status: 403 });
    }

    const stat = await fs.stat(realPath);
    if (!stat.isFile()) {
      return NextResponse.json({ error: 'تصویر یافت نشد.' }, { status: 404 });
    }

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

    const nodeStream = createReadStream(realPath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
    return new NextResponse(webStream, {
      status: 200,
      headers: {
        ...commonHeaders,
        'Content-Length': String(stat.size),
      },
    });
  } catch {
    return NextResponse.json({ error: 'تصویر یافت نشد.' }, { status: 404 });
  }
}
