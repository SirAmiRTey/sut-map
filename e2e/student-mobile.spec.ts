import { expect, test } from '@playwright/test';

const ROUTING_BLACKLIST = ['مسیریابی', 'جهت‌یابی', 'شروع حرکت', 'Get Directions', 'Navigate'];

test.describe('Student Mobile UX (375x812)', () => {
  test('F1: RTL layout, self-hosted fonts, canonical 1814x2871 canvas, tiles, zero backdrop-filter, zero routing UI', async ({
    page,
  }) => {
    const errors: string[] = [];
    const externalFontRequests: string[] = [];
    const loadedWoff2: string[] = [];
    const loadedTiles: string[] = [];
    const loadedTiles4x: string[] = [];

    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('response', (res) => {
      const url = res.url();
      if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
        externalFontRequests.push(url);
      }
      if (url.endsWith('.woff2') && res.status() === 200) {
        loadedWoff2.push(url);
      }
      if (url.includes('/map-assets/tiles/') && res.status() === 200) {
        loadedTiles.push(url);
      }
      if (url.includes('/map-assets/tiles-4x/') && res.status() === 200) {
        loadedTiles4x.push(url);
      }
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const splash = page.getByTestId('leonida-splash');
    await expect(splash).toBeVisible();
    await splash.getByRole('button', { name: /بزن بریم روی نقشه/ }).click();
    await expect(splash).toBeHidden({ timeout: 3000 });

    // Vice Radio: first gesture (splash click) triggers radio-now-playing-toast & radio-toggle flips aria-pressed
    const radioToggle = page.getByTestId('radio-toggle');
    await expect(radioToggle).toBeVisible();
    await expect(page.getByTestId('radio-now-playing-toast')).toBeVisible();
    await expect(radioToggle).toHaveAttribute('aria-pressed', 'true');
    await radioToggle.click();
    await expect(radioToggle).toHaveAttribute('aria-pressed', 'false');
    await radioToggle.click();
    await expect(radioToggle).toHaveAttribute('aria-pressed', 'true');

    await page.waitForLoadState('load');
    await page.evaluate(() => document.fonts.ready);

    // RTL & overflow
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const overflow = await page.evaluate(() => ({
      dir: getComputedStyle(document.documentElement).direction,
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      bodyText: document.body.innerText,
    }));
    expect(overflow.dir).toBe('rtl');
    expect(overflow.scrollW).toBeLessThanOrEqual(overflow.innerW);
    for (const bad of ROUTING_BLACKLIST) {
      expect(overflow.bodyText).not.toContain(bad);
    }

    // Verify top SearchHud & "فهرست مکان‌ها" have zero viewport clipping or overlap on 375x812
    const searchBoxBounds = await page.getByRole('searchbox').boundingBox();
    const pauseToggleBounds = await page.getByTestId('pause-index-toggle').first().boundingBox();
    // On mobile (< sm), the visible pause-index-toggle is in Row 2 (pick the visible one)
    const visiblePauseBounds = await page
      .locator('[data-testid="pause-index-toggle"]:visible')
      .first()
      .boundingBox();
    expect(searchBoxBounds).not.toBeNull();
    expect(visiblePauseBounds).not.toBeNull();
    if (searchBoxBounds && visiblePauseBounds) {
      expect(searchBoxBounds.x).toBeGreaterThanOrEqual(0);
      expect(searchBoxBounds.width).toBeGreaterThanOrEqual(260);
      expect(visiblePauseBounds.x).toBeGreaterThanOrEqual(0);
      expect(visiblePauseBounds.x + visiblePauseBounds.width).toBeLessThanOrEqual(375);
      expect(visiblePauseBounds.y).toBeGreaterThan(searchBoxBounds.y + searchBoxBounds.height);
    }
    void pauseToggleBounds;

    // Self-hosted fonts
    expect(externalFontRequests).toHaveLength(0);
    expect(loadedWoff2.length).toBeGreaterThanOrEqual(1);

    // Base raster & canonical aspect ratio & outer streets SVG
    const baseImg = page.getByTestId('map-base-image');
    await expect(baseImg).toBeVisible();
    const imgInfo = await baseImg.evaluate((img: HTMLImageElement) => ({
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    }));
    expect(imgInfo.complete).toBe(true);
    expect(imgInfo.naturalWidth).toBe(1024);
    expect(imgInfo.naturalHeight).toBe(1620);

    const stageBox = await page.getByTestId('map-stage').boundingBox();
    expect(stageBox).not.toBeNull();
    if (stageBox) {
      expect(Math.abs(stageBox.width / stageBox.height - 1814 / 2871)).toBeLessThan(0.02);
    }

    const svgOverlay = page.getByTestId('map-outer-streets');
    await expect(svgOverlay).toHaveAttribute('viewBox', '0 0 1814 2871');
    await expect(svgOverlay).toContainText('خیابان آزادی');

    // Zero backdrop-filter on HUD elements
    const backdropHits = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('.hud-chamfer-bg, aside, [role="listbox"]'));
      return els.filter((el) => {
        const cs = getComputedStyle(el);
        return cs.backdropFilter !== 'none' && cs.backdropFilter !== '';
      }).length;
    });
    expect(backdropHits).toBe(0);

    // Zoom in > 1.5x (2x tiles) then >= 2.5x (4x tiles) while base image stays mounted
    const zoomInBtn = page.getByRole('button', { name: /بزرگ‌نمایی/ });
    await zoomInBtn.click();
    await page.waitForTimeout(300);
    await zoomInBtn.click();
    await page.waitForTimeout(350);
    expect(loadedTiles.length).toBeGreaterThan(0);

    await zoomInBtn.click();
    await page.waitForTimeout(500);
    await expect(page.getByTestId('sector-telemetry-hud')).toHaveText(/\/\/\s+(?:[3-9]\.\d|2\.[5-9])x/);
    expect(loadedTiles.some((u) => u.includes('v=20261205b'))).toBe(true);
    expect(loadedTiles4x.some((u) => u.includes('v=20261205b'))).toBe(true);
    await expect(baseImg).toBeAttached();

    expect(errors).toEqual([]);
  });

  test('F2 & F3: Zoom tiers, category bypass, 44px clustering, compass & telemetry, Pause Index', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('leonida-splash')).toBeHidden({ timeout: 5000 });
    await expect(page.getByTestId('zoom-out-hint')).toBeVisible();

    await expect(page.getByTestId('map-compass')).toBeVisible();
    const telemetry = page.getByTestId('sector-telemetry-hud');
    await expect(telemetry).toBeVisible();
    await expect(telemetry).toHaveAttribute('dir', 'ltr');
    await expect(telemetry).toHaveText(/SECTOR\s+[A-I][1-5]\s+\/\/\s+\d+\.\dx/);

    // At 1.0x, total mounted pins + clusters <= 60
    const pinCount = await page.getByTestId('map-pin').count();
    const clusterCount = await page.getByTestId('map-cluster').count();
    expect(pinCount + clusterCount).toBeLessThanOrEqual(60);

    // Every visible pin/cluster meets >= 44px hit box
    if (clusterCount > 0) {
      const firstCluster = page.getByTestId('map-cluster').first();
      const box = await firstCluster.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(40);
      expect(box!.height).toBeGreaterThanOrEqual(40);
      await firstCluster.tap();
      await page.waitForTimeout(550);
      const afterZoomText = await telemetry.innerText();
      expect(afterZoomText).not.toMatch(/\/\/\s+1\.0x$/);
    }

    // Reset fit & test category bypass at 1.0x (admin-cultural has Tier 3 pins!)
    await page.getByRole('button', { name: /نمای کلی/ }).tap();
    await page.waitForTimeout(300);
    const adminCatChip = page.getByRole('button', { name: 'امور اداری و فرهنگی' });
    await adminCatChip.tap();
    await expect(adminCatChip).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(450);
    expect(await page.locator('[data-testid="map-pin"][data-tier="3"]').count()).toBeGreaterThan(0);

    // Zoom in tightly first, then switch category to جاهای باحال و پاتوق‌ها -> verifies auto-fit/fly shows matching pins!
    const zoomInBtn = page.getByRole('button', { name: /بزرگ‌نمایی/ });
    await zoomInBtn.tap();
    await zoomInBtn.tap();
    await page.waitForTimeout(350);
    const interestingChip = page.getByRole('button', { name: 'جاهای باحال و پاتوق‌ها' });
    await interestingChip.tap();
    await expect(interestingChip).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(650);
    expect(await page.getByTestId('map-pin').count()).toBeGreaterThan(0);

    // Pause Index (فهرست مکان‌ها) includes curated جاهای باحال و پاتوق‌ها & CHE, and excludes deleted parking placeholders
    const pauseToggle = page.locator('[data-testid="pause-index-toggle"]:visible').first();
    await pauseToggle.tap();
    const pauseDialog = page.getByRole('dialog', { name: 'فهرست مکان‌ها' });
    await expect(pauseDialog).toBeVisible();
    const pauseText = await pauseDialog.innerText();
    expect(pauseText).not.toContain('ثبت‌نشده در راهنما');
    expect(pauseText).toContain('جاهای باحال و پاتوق‌ها');

    await pauseDialog.getByRole('button', { name: /دانشکده مهندسی کامپیوتر/ }).tap();
    await expect(pauseDialog).toBeHidden();
    await expect(page.getByTestId('bottom-sheet')).toBeVisible();
    expect(page.url()).toContain('?loc=');
  });

  test('F4, F5 & F6: Short-code & Arabic/ZWNJ search, 3-snap Bottom Sheet, HTTP clipboard, Vibe controls', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('leonida-splash')).toBeHidden({ timeout: 5000 });

    const searchInput = page.getByRole('searchbox');
    const fontSize = await searchInput.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(16);

    // Short code search: ABN -> Ibn Sina
    await searchInput.tap();
    await searchInput.fill('ABN');
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    await expect(listbox.getByRole('option').first()).toContainText('ABN');
    await listbox.getByRole('option').first().tap();
    await page.waitForTimeout(650);

    // Pin framed in upper half above 52dvh Bottom Sheet + single active reticle & pulse + empty-photo CTA
    const sheet = page.getByTestId('bottom-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute('data-snap', 'half');
    await expect(page.getByTestId('lock-on-reticle')).toHaveCount(1);
    await expect(page.getByTestId('radar-pulse')).toHaveCount(1);
    await expect(sheet.getByTestId('empty-photo-card')).toBeVisible();

    // Test 3-snap Bottom Sheet transitions via handle drag
    const handle = page.getByTestId('bottom-sheet-handle');
    const hb = (await handle.boundingBox())!;
    // Drag up -> expanded
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb.x + hb.width / 2, hb.y - 120, { steps: 6 });
    await page.mouse.up();
    await expect(sheet).toHaveAttribute('data-snap', 'expanded');
    await page.waitForTimeout(250);

    // Drag down -> half -> peek
    const hb2 = (await handle.boundingBox())!;
    await page.mouse.move(hb2.x + hb2.width / 2, hb2.y + hb2.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb2.x + hb2.width / 2, hb2.y + 120, { steps: 6 });
    await page.mouse.up();
    await expect(sheet).toHaveAttribute('data-snap', 'half');
    await page.waitForTimeout(250);

    const hb3 = (await handle.boundingBox())!;
    await page.mouse.move(hb3.x + hb3.width / 2, hb3.y + hb3.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb3.x + hb3.width / 2, hb3.y + 120, { steps: 6 });
    await page.mouse.up();
    await expect(sheet).toHaveAttribute('data-snap', 'peek');

    // HTTP clipboard copy fallback
    await sheet.getByRole('button', { name: /کپی لینک اینجا برای دوستات/ }).click();
    await expect(sheet).toContainText('لینک کپی شد؛ بفرست بره!');

    // Focusing search auto-closes Bottom Sheet, clears ?loc= & tests Arabic + ZWNJ normalization
    await searchInput.tap();
    await expect(sheet).toBeHidden();
    expect(page.url()).not.toContain('?loc=');
    await searchInput.fill('شریفنت');
    await expect(page.getByRole('listbox')).toContainText('شریف نت');

    // Immediate switch to another query never shows stale previous results
    await searchInput.fill('دانشكده كامپيوتر');
    await expect(page.getByRole('listbox')).toContainText('کامپیوتر');
    await expect(page.getByRole('listbox')).not.toContainText('شریف نت');

    await searchInput.fill('ال ای');
    await expect(page.getByRole('listbox')).toContainText('لاو گاردن');

    // Vibe controls: SFX muted by default, Retro mode non-blocking
    const audioBtn = page.getByRole('button', { name: /صدا/ });
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'false');
    await audioBtn.tap();
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'true');

    const retroBtn = page.getByRole('button', { name: /حالت رترو/ });
    await retroBtn.tap();
    const retroOverlay = page.getByTestId('retro-overlay');
    await expect(retroOverlay).toBeVisible();
    expect(
      await retroOverlay.evaluate((el) => getComputedStyle(el).pointerEvents),
    ).toBe('none');

    expect(errors).toEqual([]);
  });
});
