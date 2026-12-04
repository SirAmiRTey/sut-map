import { expect, test } from '@playwright/test';

test.describe('Student Desktop UX (1440x900)', () => {
  test('Desktop side drawer (390-420px), AABB non-overlapping labels, ?loc= deep link & Back/Forward', async ({
    page,
  }) => {
    await page.goto('/?loc=cmp', { waitUntil: 'networkidle' });

    // SSR title & OG meta tag present
    const title = await page.title();
    expect(title).toContain('مپ شریف');
    expect(title).toContain('نقشه شریف');
    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content');
    expect(ogTitle).toContain('کامپیوتر');

    // Wait for ?loc=cmp fly-to and assert zoom > 1.5x persists across viewport resize!
    await page.waitForTimeout(750);
    const telemetry = page.getByTestId('sector-telemetry-hud');
    await expect(telemetry).toContainText(/1\.9x|2\.0x/);
    await page.setViewportSize({ width: 1440, height: 760 });
    await page.waitForTimeout(250);
    await expect(telemetry).toContainText(/1\.9x|2\.0x/);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);

    const drawer = page.getByTestId('bottom-sheet');
    await expect(drawer).toBeVisible();
    const box = await drawer.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(390);
    expect(box!.width).toBeLessThanOrEqual(420);

    // Zoom in >= 1.75x and check AABB label collisions
    const zoomIn = page.getByRole('button', { name: /بزرگ‌نمایی/ });
    await zoomIn.click();
    await zoomIn.click();
    await page.waitForTimeout(350);

    const labels = page.getByTestId('map-pin-label');
    const count = await labels.count();
    expect(count).toBeGreaterThan(0);

    const rects: Array<{ left: number; right: number; top: number; bottom: number }> = [];
    for (let i = 0; i < count; i++) {
      const b = await labels.nth(i).boundingBox();
      if (b) {
        rects.push({ left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height });
      }
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const overlaps = !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
        expect(overlaps).toBe(false);
      }
    }

    // Escape closes drawer and clears ?loc=
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    expect(page.url()).not.toContain('?loc=');

    // Browser Back restores ?loc=cmp
    await page.goBack();
    await expect(drawer).toBeVisible();
    expect(page.url()).toContain('?loc=cmp');
  });

  test('Reduced motion + keyboard navigation + unknown slug hidden', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();

    // Unknown deep link ?loc=nonexistent-e2e-slug should NOT open BottomSheet
    await page.goto('/?loc=nonexistent-e2e-slug', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('bottom-sheet')).toBeHidden();

    // Unknown search query returns empty state
    const search = page.getByRole('searchbox');
    await search.fill('XYZUNKNOWN999');
    await expect(page.getByRole('listbox')).toContainText('اینجا همچین جایی پیدا نشد!');

    // Keyboard open Pause Index and select with Enter
    await page.getByRole('button', { name: /فهرست مکان‌ها/ }).focus();
    await page.keyboard.press('Enter');
    const pauseDialog = page.getByRole('dialog', { name: 'فهرست مکان‌ها' });
    await expect(pauseDialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(pauseDialog).toBeHidden();

    // Desktop category filter bar horizontal scroll arrows + wheel support on narrower desktop viewport
    await page.setViewportSize({ width: 780, height: 800 });
    const nextCatBtn = page.getByRole('button', { name: 'اسکرول دسته‌بندی‌ها به چپ' });
    await expect(nextCatBtn).toBeVisible();
    await nextCatBtn.click();
    await page.waitForTimeout(250);
    const gatesBtn = page.getByRole('button', { name: 'سردرها و مترو' });
    await gatesBtn.click();
    await expect(gatesBtn).toHaveAttribute('aria-pressed', 'true');

    await context.close();
  });

  test('SEO assets, SSR directory/location pages, JSON-LD, admin noindex & 404 page', async ({
    browser,
    request,
  }) => {
    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const sitemapText = await sitemap.text();
    expect(sitemapText).toContain('<urlset');
    expect(sitemapText).toContain('/directory');
    expect(sitemapText).toContain('/location/cmp');
    expect(sitemapText).toContain('/location/jakoz');

    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain('Disallow: /admin');
    expect(robotsText).toContain('Sitemap:');

    const manifest = await request.get('/manifest.webmanifest');
    expect(manifest.status()).toBe(200);
    expect(await manifest.text()).toContain('مپ شریف');

    const icon = await request.get('/icon.svg');
    expect(icon.status()).toBe(200);
    expect(icon.headers()['content-type']).toContain('image/svg+xml');

    const ogImg = await request.get('/og-sharif-map.png');
    expect(ogImg.status()).toBe(200);
    expect(ogImg.headers()['content-type']).toContain('image/png');

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // SSR /directory page
    const dirRes = await page.goto('/directory', { waitUntil: 'networkidle' });
    expect(dirRes?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('مپ شریف');
    await expect(page.locator('body')).toContainText('جکوز');
    await expect(page.locator('a[href="/location/cmp"]').first()).toBeVisible();

    // SSR /location/cmp page + JSON-LD + map jump link
    const locRes = await page.goto('/location/cmp', { waitUntil: 'networkidle' });
    expect(locRes?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('کامپیوتر');
    await expect(page.locator('a[href="/?loc=cmp"]').first()).toBeVisible();
    const ldScripts = await page.locator('script[type="application/ld+json"]').allInnerTexts();
    expect(ldScripts.some((s) => s.includes('"Place"') && s.includes('"BreadcrumbList"'))).toBe(true);

    // Admin login has noindex robots meta
    await page.goto('/admin/login', { waitUntil: 'networkidle' });
    const adminRobots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(adminRobots).toContain('noindex');

    // Custom 404 page
    const missingRes = await page.goto('/missing-route-e2e-404', { waitUntil: 'domcontentloaded' });
    expect(missingRes?.status()).toBe(404);
    await expect(page.locator('body')).toContainText('404');

    await context.close();
  });
});
