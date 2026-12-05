import fs from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { fileTypeFromBuffer } from 'file-type';

sharp.cache(false);
sharp.concurrency(2);

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per file
export const MAX_REQUEST_BYTES = 25 * 1024 * 1024; // 25 MB request
export const MAX_FILES_PER_REQUEST = 10;
export const MAX_INPUT_PIXELS = 25_000_000; // 25 MP decompression bomb guard

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function getDataDir(): string {
  return path.resolve(process.cwd(), process.env.DATA_DIR || './data');
}

export function getUploadsRoot(): string {
  return path.join(getDataDir(), 'uploads');
}

export async function ensureUploadsDirWritable(): Promise<void> {
  const root = getUploadsRoot();
  await fs.mkdir(root, { recursive: true });
  await fs.access(root, fsConstants.W_OK);
}

export class UploadValidationError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface ProcessedUploadResult {
  filePath: string; // relative key: locations/<id>/<uuid>-display.webp
  thumbPath: string; // relative key: locations/<id>/<uuid>-thumb.webp
  width: number;
  height: number;
  blurDataUrl: string;
}

export async function processAndStorePhoto(
  locationId: number,
  buffer: Buffer,
): Promise<ProcessedUploadResult> {
  if (buffer.byteLength === 0) {
    throw new UploadValidationError('فایل تصویر خالی است.', 400);
  }
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new UploadValidationError('حجم فایل نباید بیش از ۱۰ مگابایت باشد.', 413);
  }

  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ALLOWED_MIME.has(detected.mime)) {
    throw new UploadValidationError('فرمت واقعی فایل مجاز نیست (فقط JPEG، PNG یا WebP).', 415);
  }

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('pixel limit') || msg.toLowerCase().includes('exceeds')) {
      throw new UploadValidationError('ابعاد تصویر بیش از حد مجاز (۲۵ مگاپیکسل) است.', 422);
    }
    throw new UploadValidationError('فایل تصویر خراب یا نامعتبر است.', 415);
  }

  if (!metadata.width || !metadata.height) {
    throw new UploadValidationError('ابعاد تصویر قابل خواندن نیست.', 415);
  }
  if (metadata.width * metadata.height > MAX_INPUT_PIXELS) {
    throw new UploadValidationError('ابعاد تصویر بیش از حد مجاز (۲۵ مگاپیکسل) است.', 422);
  }

  const id = crypto.randomUUID();
  const relDir = path.posix.join('locations', String(locationId));
  const displayKey = path.posix.join(relDir, `${id}-display.webp`);
  const thumbKey = path.posix.join(relDir, `${id}-thumb.webp`);

  const uploadsRoot = getUploadsRoot();
  const absDir = path.join(uploadsRoot, relDir);
  await fs.mkdir(absDir, { recursive: true });

  const displayAbs = path.join(uploadsRoot, displayKey);
  const thumbAbs = path.join(uploadsRoot, thumbKey);

  try {
    const pipeline = sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();

    const displayInfo = await pipeline
      .clone()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toFile(displayAbs);

    await pipeline
      .clone()
      .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(thumbAbs);

    const blurBuf = await pipeline
      .clone()
      .resize({ width: 20, height: 20, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 60 })
      .toBuffer();

    const blurDataUrl = `data:image/webp;base64,${blurBuf.toString('base64')}`;

    return {
      filePath: displayKey,
      thumbPath: thumbKey,
      width: displayInfo.width,
      height: displayInfo.height,
      blurDataUrl,
    };
  } catch (err) {
    await fs.unlink(displayAbs).catch(() => {});
    await fs.unlink(thumbAbs).catch(() => {});
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('pixel limit') || msg.toLowerCase().includes('exceeds')) {
      throw new UploadValidationError('ابعاد تصویر بیش از حد مجاز است.', 422);
    }
    throw new UploadValidationError('پردازش تصویر ناموفق بود؛ فایل احتمالاً آسیب‌دیده است.', 415);
  }
}

export async function deleteStoredPhotoFiles(filePath: string, thumbPath: string): Promise<void> {
  const root = getUploadsRoot();
  for (const rel of [filePath, thumbPath]) {
    if (!rel) continue;
    const resolved = path.resolve(root, rel);
    if (resolved.startsWith(root + path.sep)) {
      await fs.unlink(resolved).catch(() => {});
    }
  }
}

export function resolveSafeUploadPath(segments: string[]): string | null {
  if (!segments || segments.length === 0) return null;
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.includes('..') || seg.includes('\\') || seg.includes('\0')) {
      return null;
    }
  }
  const joined = path.posix.join(...segments);
  if (!joined.toLowerCase().endsWith('.webp')) {
    return null;
  }
  const root = getUploadsRoot();
  const resolved = path.resolve(root, joined);
  if (!resolved.startsWith(root + path.sep)) {
    return null;
  }
  return resolved;
}

export async function verifyUploadRealPath(resolvedPath: string): Promise<string | null> {
  const realRoot = await fs.realpath(getUploadsRoot());
  const realTarget = await fs.realpath(resolvedPath);
  if (!realTarget.startsWith(realRoot + path.sep)) {
    return null;
  }
  return realTarget;
}
