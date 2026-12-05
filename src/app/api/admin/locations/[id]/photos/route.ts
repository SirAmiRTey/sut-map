import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { locationPhotos, locations } from '@/db/schema';
import { assertCsrfOrigin, requireAdminApi } from '@/lib/auth';
import {
  deleteStoredPhotoFiles,
  MAX_FILES_PER_REQUEST,
  MAX_REQUEST_BYTES,
  processAndStorePhoto,
  UploadValidationError,
} from '@/lib/upload';

async function readBodyWithLimit(req: NextRequest, maxBytes: number): Promise<Buffer | null> {
  if (!req.body) return Buffer.alloc(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks, total);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const locId = Number(id);
  if (!Number.isInteger(locId) || locId <= 0) {
    return NextResponse.json({ error: 'شناسه مکان نامعتبر است.' }, { status: 400 });
  }

  const [loc] = await db.select().from(locations).where(eq(locations.id, locId)).limit(1);
  if (!loc) {
    return NextResponse.json({ error: 'مکان یافت نشد.' }, { status: 404 });
  }

  const contentLength = Number(req.headers.get('content-length') ?? 0);
  if (contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: 'حجم کل درخواست بیش از ۲۵ مگابایت است.' }, { status: 413 });
  }

  const rawBody = await readBodyWithLimit(req, MAX_REQUEST_BYTES);
  if (rawBody === null) {
    return NextResponse.json({ error: 'حجم کل درخواست بیش از ۲۵ مگابایت است.' }, { status: 413 });
  }

  let formData: FormData;
  try {
    const contentType = req.headers.get('content-type') || '';
    const boundedReq = new Request(req.url, {
      method: 'POST',
      headers: { 'content-type': contentType },
      body: new Uint8Array(rawBody),
    });
    formData = await boundedReq.formData();
  } catch {
    return NextResponse.json({ error: 'فرمت فایل ارسالی نامعتبر است.' }, { status: 400 });
  }

  const entries = formData.getAll('files');
  const legacySingle = formData.get('file');
  const allEntries = [...entries, ...(legacySingle ? [legacySingle] : [])];

  const fileItems: File[] = [];
  for (const item of allEntries) {
    if (item instanceof File) {
      fileItems.push(item);
    }
  }

  if (fileItems.length === 0) {
    return NextResponse.json({ error: 'هیچ فایلی انتخاب نشده است.' }, { status: 400 });
  }
  if (fileItems.length > MAX_FILES_PER_REQUEST) {
    return NextResponse.json(
      { error: `حداکثر ${MAX_FILES_PER_REQUEST} فایل در هر درخواست مجاز است.` },
      { status: 400 },
    );
  }

  const existingPhotos = await db
    .select()
    .from(locationPhotos)
    .where(eq(locationPhotos.locationId, locId))
    .orderBy(asc(locationPhotos.sortOrder), asc(locationPhotos.id));

  let hasCover = existingPhotos.some((p) => p.isCover);
  let nextSort =
    existingPhotos.length > 0
      ? Math.max(...existingPhotos.map((p) => p.sortOrder)) + 1
      : 0;

  const storedFiles: Array<{ filePath: string; thumbPath: string }> = [];
  const createdPhotos = [];

  try {
    for (const file of fileItems) {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const processed = await processAndStorePhoto(locId, buffer);
      storedFiles.push({ filePath: processed.filePath, thumbPath: processed.thumbPath });

      const isCover = !hasCover;
      if (isCover) hasCover = true;

      const [inserted] = await db
        .insert(locationPhotos)
        .values({
          locationId: locId,
          filePath: processed.filePath,
          thumbPath: processed.thumbPath,
          width: processed.width,
          height: processed.height,
          blurDataUrl: processed.blurDataUrl,
          caption: null,
          sortOrder: nextSort++,
          isCover,
        })
        .returning();

      createdPhotos.push({
        id: inserted.id,
        file_path: inserted.filePath,
        thumb_path: inserted.thumbPath,
        url: `/api/uploads/${inserted.filePath}`,
        thumb_url: `/api/uploads/${inserted.thumbPath}`,
        width: inserted.width,
        height: inserted.height,
        blur_data_url: inserted.blurDataUrl,
        caption: inserted.caption,
        sort_order: inserted.sortOrder,
        is_cover: inserted.isCover,
      });
    }
  } catch (err) {
    // Cleanup files written in this request if an error occurred mid-batch
    for (const sf of storedFiles) {
      await deleteStoredPhotoFiles(sf.filePath, sf.thumbPath);
    }
    if (err instanceof UploadValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('Photo upload error:', err);
    return NextResponse.json({ error: 'خطا در آپلود تصویر.' }, { status: 500 });
  }

  await db
    .update(locations)
    .set({ updatedByAdminId: admin.id, updatedAt: new Date() })
    .where(eq(locations.id, locId));

  revalidateTag('map-data');
  return NextResponse.json({ photos: createdPhotos }, { status: 201 });
}
