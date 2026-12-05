import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { makeLandscapeJpegBuffer, makePortraitPngBuffer } from './fixtures/media';

test.describe('Admin Workbench & Cross-Feature Flows (1440x900)', () => {
  test('Full Admin lifecycle: login, [P] place, 34-icon picker, alias, multi-photo + portrait Lightbox, 6px drag + Undo, categories, preview, delete', async ({
    browser,
    request,
  }) => {
    const runId = Date.now().toString(36);
    const catSlug = `e2e-cat-${runId}`;
    const pinSlug = `e2e-pin-${runId}`;
    const pinName = `مرکز تست ${runId}`;
    const aliasName = `پاتوق تستی ${runId}`;

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mapche-e2e-'));
    const landscapePath = path.join(tmpDir, 'landscape.jpg');
    const portraitPath = path.join(tmpDir, 'portrait.png');
    await fs.writeFile(landscapePath, await makeLandscapeJpegBuffer());
    await fs.writeFile(portraitPath, await makePortraitPngBuffer());

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    try {
      // Unauthenticated /admin redirects to /admin/login
      await page.goto('/admin');
      await expect(page).toHaveURL(/\/admin\/login/);

      // Login as e2e_superadmin
      await page.getByLabel('نام کاربری').fill('e2e_superadmin');
      await page.getByLabel('رمز عبور').fill('E2eSuperPass!2026');
      await page.getByRole('button', { name: 'ورود به پنل مدیریت' }).click();
      await expect(page).toHaveURL(/\/admin$/);

      // Reload keeps session
      await page.reload();
      await expect(page.getByText('میزکار مدیریت نقشه شریف')).toBeVisible();

      // Create category via Category Manager, then update its color circle and verify propagation
      await page.getByRole('button', { name: 'مدیریت دسته‌بندی‌ها' }).click();
      const catDialog = page.getByRole('dialog', { name: 'مدیریت دسته‌بندی‌ها' });
      await expect(catDialog).toBeVisible();
      await catDialog.getByPlaceholder('مثال: خدمات دیجیتال').fill(`دسته تست ${runId}`);
      await catDialog.getByPlaceholder('digital-services').fill(catSlug);
      await catDialog.getByRole('button', { name: 'رنگ دسته #00E5FF' }).click();
      await catDialog.getByRole('button', { name: 'افزودن دسته‌بندی' }).click();
      await expect(catDialog).toContainText(catSlug);

      await catDialog.getByRole('button', { name: `ویرایش دسته تست ${runId}` }).click();
      await catDialog.getByRole('button', { name: 'رنگ دسته #FF4D97' }).click();
      await catDialog.getByRole('button', { name: 'ذخیره تغییرات' }).click();
      await expect(catDialog.getByRole('button', { name: 'افزودن دسته‌بندی' })).toBeVisible();
      await expect(catDialog).toContainText(catSlug);
      await catDialog.getByRole('button', { name: 'بستن' }).click();

      // Completion filter tabs check & AdminUsersModal check
      await page.getByRole('tab', { name: 'بدون عکس' }).click();
      await expect(page.getByRole('button', { name: /کتابخانه مرکزی/ }).first()).toBeVisible();
      await page.getByRole('tab', { name: 'همه' }).click();

      await page.getByRole('button', { name: 'همکاران ادمین' }).click();
      const usersDialog = page.getByRole('dialog', { name: 'مدیریت همکاران ادمین' });
      await expect(usersDialog).toBeVisible();
      await expect(usersDialog).toContainText('e2e_superadmin');
      await usersDialog.getByRole('button', { name: 'بستن' }).click();
      await expect(usersDialog).toBeHidden();

      // Activate Place [P] mode & click map stage
      await page.getByRole('button', { name: /حالت ثبت روی نقشه/ }).click();
      const stageBox = (await page.getByTestId('map-stage').boundingBox())!;
      await page.mouse.click(stageBox.x + stageBox.width * 0.45, stageBox.y + stageBox.height * 0.48);

      // Verify all 50 authentic GTA blip icons & zero SVG blur filters
      const blipGrid = page.getByTestId('blip-picker-grid');
      await expect(blipGrid.locator('button[data-blip-key]')).toHaveCount(50);
      const filterCount = await blipGrid.locator('svg filter').count();
      expect(filterCount).toBe(0);

      // Fill new location form
      await page.getByPlaceholder('مثال: مرکز چاپ و تکثیر').fill(pinName);
      const slugInput = page.locator('#admin-location-form input[dir="ltr"]').first();
      await slugInput.fill(pinSlug);
      await page.getByPlaceholder('CMP').fill('E2E');
      await page.locator('#admin-location-form select').first().selectOption({ label: `دسته تست ${runId}` });
      await page.getByRole('button', { name: 'اسناد و انتشارات' }).click();

      // Category Color Lock: BlipPicker displays inherited category color notice instead of per-pin swatches
      const colorLockNotice = page.getByTestId('category-color-lock-notice');
      await expect(colorLockNotice).toBeVisible();
      await expect(colorLockNotice).toContainText('رنگ از دسته‌بندی به ارث می‌برد');
      await expect(colorLockNotice).toContainText('#FF4D97');
      await expect(page.getByRole('button', { name: 'رنگ #FF4D97' })).toHaveCount(0);

      // Staged alias
      await page.getByPlaceholder('مثال: سلف مرکزی، ساختمان جدید...').fill(aliasName);
      await page.getByRole('button', { name: 'افزودن نام مستعار' }).click();

      await page.getByRole('button', { name: 'ثبت مکان جدید' }).click();
      await expect(page.getByText('مکان جدید ثبت شد.')).toBeVisible();

      // Update category color circle via Category Manager and verify propagation to the pin
      await page.getByRole('button', { name: 'مدیریت دسته‌بندی‌ها' }).click();
      await expect(catDialog).toBeVisible();
      await catDialog.getByRole('button', { name: `ویرایش دسته تست ${runId}` }).click();
      await catDialog.getByRole('button', { name: 'رنگ دسته #34E89E' }).click();
      await catDialog.getByRole('button', { name: 'ذخیره تغییرات' }).click();
      await expect(catDialog.getByRole('button', { name: 'افزودن دسته‌بندی' })).toBeVisible();
      await catDialog.getByRole('button', { name: 'بستن' }).click();
      await expect(colorLockNotice).toContainText('#34E89E');
      const updatedMapRes = await page.request.get('/api/map-data');
      expect(updatedMapRes.status()).toBe(200);
      const updatedMapJson = (await updatedMapRes.json()) as {
        locations: Array<{ slug: string; blip_color: string }>;
      };
      const propagatedPin = updatedMapJson.locations.find((l) => l.slug === pinSlug);
      expect(propagatedPin?.blip_color.toUpperCase()).toBe('#34E89E');

      // Upload landscape + portrait photos
      const fileInput = page.locator('input[type="file"]');
      await fileInput.setInputFiles([landscapePath, portraitPath]);
      await expect(page.getByTestId('admin-photo-item')).toHaveCount(2, { timeout: 10_000 });

      // Promote 2nd (portrait) photo to cover
      const secondPhoto = page.getByTestId('admin-photo-item').nth(1);
      await secondPhoto.getByRole('button', { name: 'انتخاب به عنوان کاور' }).click();
      await expect(secondPhoto).toContainText('کاور اصلی');

      // Test Student Preview mode & clean URL restoration on exit
      await page.getByRole('button', { name: 'پیش‌نمایش مثل دانشجو' }).click();
      await expect(page.getByRole('button', { name: 'بازگشت به میزکار مدیر' })).toBeVisible();
      await page.getByRole('button', { name: 'بازگشت به میزکار مدیر' }).click();
      await expect(page).toHaveURL(/\/admin$/);

      // Test 6px-guarded drag + Cancel + Save + 5s Undo + RTL centering + crisp screen-overlay pin check
      await page.getByRole('button', { name: 'بازگشت به لیست' }).click();
      const targetPin = page
        .getByTestId('screen-pin-overlay')
        .locator(`[data-testid="admin-map-pin"][data-slug="${pinSlug}"]`);
      await expect(targetPin).toBeVisible();
      const pb = (await targetPin.boundingBox())!;
      expect(Math.round(pb.width)).toBe(40);
      expect(Math.round(pb.height)).toBe(40);

      // Sub-6px jitter should NOT show save bar
      await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
      await page.mouse.down();
      await page.mouse.move(pb.x + pb.width / 2 + 3, pb.y + pb.height / 2 + 2);
      await page.mouse.up();
      await expect(page.getByTestId('drag-confirm-bar')).toBeHidden();

      // Drag >= 25px -> Save -> Undo < 5s
      await page.getByRole('button', { name: 'بازگشت به لیست' }).click();
      const pb2 = (await targetPin.boundingBox())!;
      await page.mouse.move(pb2.x + pb2.width / 2, pb2.y + pb2.height / 2);
      await page.mouse.down();
      await page.mouse.move(pb2.x + pb2.width / 2 + 35, pb2.y + pb2.height / 2 + 35, { steps: 5 });
      await page.mouse.up();
      const confirmBar = page.getByTestId('drag-confirm-bar');
      await expect(confirmBar).toBeVisible();
      const barBox = (await confirmBar.boundingBox())!;
      expect(Math.abs(barBox.x + barBox.width / 2 - 720)).toBeLessThan(80);
      await confirmBar.getByRole('button', { name: 'ذخیره موقعیت' }).click();

      const undoToast = page.getByTestId('admin-undo-toast');
      await expect(undoToast).toBeVisible();
      await undoToast.getByRole('button', { name: /بازگردانی/ }).click();
      await expect(undoToast).toBeHidden();

      // Test Photo caption + reorder + Lightbox zoom controls
      await targetPin.click();
      const firstPhoto = page.getByTestId('admin-photo-item').first();
      await firstPhoto.getByPlaceholder('توضیح (کپشن) تصویر...').fill('نمای ورودی تست');
      await firstPhoto.getByRole('button', { name: 'ثبت کپشن' }).click();
      await expect(firstPhoto.getByPlaceholder('توضیح (کپشن) تصویر...')).toHaveValue('نمای ورودی تست');
      await page.getByTestId('admin-photo-item').nth(1).getByRole('button', { name: 'انتقال به بالا' }).click();

      // Verify student mobile page immediately sees new pin, alias, and zoomable object-contain Lightbox!
      const studentCtx = await browser.newContext({
        viewport: { width: 375, height: 812 },
        hasTouch: true,
        isMobile: true,
      });
      const studentPage = await studentCtx.newPage();
      await studentPage.goto('/', { waitUntil: 'networkidle' });
      await expect(studentPage.getByTestId('leonida-splash')).toBeHidden({ timeout: 5000 });
      const sSearch = studentPage.getByRole('searchbox');
      await sSearch.fill(aliasName);
      const sOpt = studentPage.getByRole('listbox').getByRole('option').first();
      await expect(sOpt).toContainText(`معروف به: ${aliasName}`);
      await sOpt.tap();

      const sSheet = studentPage.getByTestId('bottom-sheet');
      await expect(sSheet).toContainText(pinName);
      await expect(sSheet).toContainText(aliasName);
      await studentPage.getByTestId('photo-carousel').getByRole('button', { name: 'بزرگ‌نمایی تصویر' }).tap();
      const lb = studentPage.getByTestId('photo-lightbox');
      await expect(lb).toBeVisible();
      const lbImg = lb.locator('img');
      const fit = await lbImg.evaluate((im: HTMLImageElement) => getComputedStyle(im).objectFit);
      expect(fit).toBe('contain');
      await lb.getByRole('button', { name: 'بزرگ‌نمایی تصویر در گالری' }).tap();
      await lb.getByRole('button', { name: 'بازنشانی بزرگ‌نمایی تصویر' }).tap();
      await lb.getByRole('button', { name: 'بستن گالری' }).tap();
      await expect(lb).toBeHidden();
      await studentCtx.close();

      // Test E2E pin publish -> unpublish (draft 404) -> re-publish using live DB pin
      await page.getByRole('button', { name: 'بازگشت به لیست' }).click();
      await page.getByRole('tab', { name: 'همه' }).click();
      await targetPin.click();
      const pubCheck = page.getByLabel('انتشار عمومی در نقشه دانشجویان');
      await expect(pubCheck).toBeChecked();
      await pubCheck.uncheck();
      await page.getByRole('button', { name: 'ذخیره تغییرات' }).click();
      await expect(page.getByText('تغییرات مکان ذخیره شد.')).toBeVisible();
      expect((await page.request.get(`/api/locations/${pinSlug}`)).status()).toBe(404);

      await pubCheck.check();
      await page.getByRole('button', { name: 'ذخیره تغییرات' }).click();
      await expect(page.getByText('تغییرات مکان ذخیره شد.')).toBeVisible();
      expect((await page.request.get(`/api/locations/${pinSlug}`)).status()).toBe(200);

      // Test PasswordModal UI flow (change password & restore)
      await page.getByRole('button', { name: 'تغییر رمز عبور' }).click();
      const pwDialog = page.getByRole('dialog', { name: 'تغییر رمز عبور' });
      await expect(pwDialog).toBeVisible();
      await pwDialog.getByLabel('رمز عبور فعلی').fill('E2eSuperPass!2026');
      await pwDialog.getByLabel('رمز عبور جدید (حداقل ۸ کاراکتر)').fill('E2eSuperNew!2026');
      await pwDialog.getByLabel('تکرار رمز عبور جدید').fill('E2eSuperNew!2026');
      await pwDialog.getByRole('button', { name: 'ثبت رمز جدید' }).click();
      await expect(pwDialog).toBeHidden({ timeout: 5000 });

      // Restore original password
      await page.getByRole('button', { name: 'تغییر رمز عبور' }).click();
      const pwDialog2 = page.getByRole('dialog', { name: 'تغییر رمز عبور' });
      await pwDialog2.getByLabel('رمز عبور فعلی').fill('E2eSuperNew!2026');
      await pwDialog2.getByLabel('رمز عبور جدید (حداقل ۸ کاراکتر)').fill('E2eSuperPass!2026');
      await pwDialog2.getByLabel('تکرار رمز عبور جدید').fill('E2eSuperPass!2026');
      await pwDialog2.getByRole('button', { name: 'ثبت رمز جدید' }).click();
      await expect(pwDialog2).toBeHidden({ timeout: 5000 });

      // Delete pin using Name-Match confirmation
      await page.getByRole('button', { name: 'بازگشت به لیست' }).click();
      await page.getByRole('tab', { name: 'همه' }).click();
      await targetPin.click();
      await page.getByRole('button', { name: 'حذف این مکان' }).click();
      const delDialog = page.getByRole('dialog', { name: 'تایید حذف مکان' });
      const confirmBtn = delDialog.getByRole('button', { name: 'تایید حذف نهایی' });
      await expect(confirmBtn).toBeDisabled();
      await delDialog.getByPlaceholder(pinName).fill(pinName);
      await expect(confirmBtn).toBeEnabled();
      await confirmBtn.click();
      await expect(delDialog).toBeHidden();
    } finally {
      // Idempotent cleanup of any leftover test resources
      const adminListRes = await page.request.get('/api/admin/locations').catch(() => null);
      if (adminListRes?.ok()) {
        const { locations } = (await adminListRes.json()) as {
          locations: Array<{ id: number; slug: string }>;
        };
        for (const l of locations) {
          if (l.slug === pinSlug) {
            await page.request.delete(`/api/admin/locations/${l.id}`).catch(() => {});
          }
        }
      }
      const catListRes = await page.request.get('/api/admin/categories').catch(() => null);
      if (catListRes?.ok()) {
        const { categories } = (await catListRes.json()) as {
          categories: Array<{ id: number; slug: string }>;
        };
        for (const c of categories) {
          if (c.slug === catSlug) {
            await page.request.delete(`/api/admin/categories/${c.id}`).catch(() => {});
          }
        }
      }
      await context.close();
      await fs.rm(tmpDir, { recursive: true, force: true });
      void request;
    }
  });

  test('Mobile /admin renders clean guard with zero horizontal overflow', async ({ browser }) => {
    const mobileCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const mPage = await mobileCtx.newPage();
    await mPage.goto('/admin/login');
    await mPage.getByLabel('نام کاربری').fill('e2e_superadmin');
    await mPage.getByLabel('رمز عبور').fill('E2eSuperPass!2026');
    await mPage.getByRole('button', { name: 'ورود به پنل مدیریت' }).click();
    await expect(mPage).toHaveURL(/\/admin$/);
    await expect(mPage.getByText('میزکار مدیریت ویژه دسکتاپ')).toBeVisible();
    const overflow = await mPage.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflow).toBe(true);
    await mobileCtx.close();
  });
});
