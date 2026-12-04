import sharp from 'sharp';

export async function makeLandscapeJpegBuffer(): Promise<Buffer> {
  return sharp({
    create: {
      width: 800,
      height: 500,
      channels: 3,
      background: { r: 30, g: 80, b: 160 },
    },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
}

export async function makePortraitPngBuffer(): Promise<Buffer> {
  return sharp({
    create: {
      width: 400,
      height: 900,
      channels: 3,
      background: { r: 184, g: 18, b: 89 },
    },
  })
    .png()
    .toBuffer();
}

export function makeSpoofHtmlBuffer(): Buffer {
  return Buffer.from('<html><body><script>alert(1)</script></body></html>', 'utf-8');
}

export function makeSpoofElfBuffer(): Buffer {
  return Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00, 0x00, 0x00]);
}

export function makeOversizedBuffer(): Buffer {
  return Buffer.alloc(10.5 * 1024 * 1024, 0xff);
}

export function makePngPixelBombBuffer(): Buffer {
  // Valid PNG signature + IHDR declaring 10000 x 10000 (100MP > 40MP limit)
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(10000, 16);
  buf.writeUInt32BE(10000, 20);
  buf[24] = 8; // bit depth
  buf[25] = 2; // RGB
  return buf;
}
