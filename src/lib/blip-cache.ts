const imagePromiseCache = new Map<string, Promise<HTMLImageElement>>();
const compositeUrlCache = new Map<string, string>();
const compositePromiseCache = new Map<string, Promise<string>>();

let sharedScratchCanvas: HTMLCanvasElement | null = null;

function getScratchCanvas(size: number): HTMLCanvasElement {
  if (!sharedScratchCanvas) {
    sharedScratchCanvas = document.createElement('canvas');
  }
  if (sharedScratchCanvas.width !== size || sharedScratchCanvas.height !== size) {
    sharedScratchCanvas.width = size;
    sharedScratchCanvas.height = size;
  }
  return sharedScratchCanvas;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  const existing = imagePromiseCache.get(url);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => {
      imagePromiseCache.delete(url);
      reject(new Error(`Failed to load blip image: ${url}`));
    };
    img.src = url;
  });

  imagePromiseCache.set(url, promise);
  return promise;
}

export function getCachedBlipUrl(resolvedKey: string, color: string): string | null {
  return compositeUrlCache.get(`${resolvedKey}:${color}`) ?? null;
}

export function loadCompositedBlipUrl(resolvedKey: string, color: string): Promise<string> {
  const cacheKey = `${resolvedKey}:${color}`;
  const cached = compositeUrlCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const inFlight = compositePromiseCache.get(cacheKey);
  if (inFlight) return inFlight;

  const promise = Promise.all([
    loadImage(`/blips/outline/${resolvedKey}.png`),
    loadImage(`/blips/fill/${resolvedKey}.png`),
  ])
    .then(([outlineImg, fillImg]) => {
      const size = 64;
      // 1. Tint fill sprite on scratch canvas
      const scratch = getScratchCanvas(size);
      const sctx = scratch.getContext('2d');
      if (!sctx) return `/blips/outline/${resolvedKey}.png`;

      sctx.globalCompositeOperation = 'source-over';
      sctx.clearRect(0, 0, size, size);
      sctx.drawImage(fillImg, 0, 0, size, size);
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = color;
      sctx.fillRect(0, 0, size, size);

      // 2. Composite solid dark outline UNDERNEATH, then colored fill ON TOP
      const out = document.createElement('canvas');
      out.width = size;
      out.height = size;
      const octx = out.getContext('2d');
      if (!octx) return `/blips/outline/${resolvedKey}.png`;

      octx.clearRect(0, 0, size, size);
      octx.drawImage(outlineImg, 0, 0, size, size);
      octx.drawImage(scratch, 0, 0, size, size);

      const dataUrl = out.toDataURL('image/png');
      compositeUrlCache.set(cacheKey, dataUrl);
      return dataUrl;
    })
    .catch(() => `/blips/outline/${resolvedKey}.png`)
    .finally(() => {
      compositePromiseCache.delete(cacheKey);
    });

  compositePromiseCache.set(cacheKey, promise);
  return promise;
}
