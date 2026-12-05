import { expect, test } from '@playwright/test';
import {
  makeLandscapeJpegBuffer,
  makeOversizedBuffer,
  makePngPixelBombBuffer,
  makeSpoofElfBuffer,
  makeSpoofHtmlBuffer,
} from './fixtures/media';

test.describe('API, Security, Upload Hardening & Seed Integrity', () => {
  test('Public API health, curated seed integrity (interesting-places, LIB/CHE/JAKOZ published, DIN alias)', async ({
    request,
  }) => {
    const health = await request.get('/api/health');
    expect(health.status()).toBe(200);
    const hj = await health.json();
    expect(hj.ok).toBe(true);

    const mapRes = await request.get('/api/map-data');
    expect(mapRes.status()).toBe(200);
    const mapData = (await mapRes.json()) as {
      categories: Array<{ id: number; slug: string; default_color: string }>;
      locations: Array<{
        slug: string;
        category_id: number;
        icon_key: string;
        blip_color: string;
        pdf_code: string | null;
        aliases: string[];
        is_published: boolean;
        x_norm: number;
        y_norm: number;
      }>;
    };

    expect(mapData.categories.length).toBeGreaterThanOrEqual(8);
    expect(mapData.categories.some((c) => c.slug === 'interesting-places')).toBe(true);
    expect(mapData.categories.some((c) => c.slug === 'food-dining')).toBe(true);
    expect(mapData.categories.some((c) => c.slug === 'parking')).toBe(false);

    const distinctColors = new Set(mapData.categories.map((c) => c.default_color.toUpperCase()));
    expect(distinctColors.size).toBe(8);
    const categoryById = new Map(mapData.categories.map((c) => [c.id, c]));

    expect(mapData.locations.length).toBeGreaterThanOrEqual(80);
    expect(mapData.locations.some((l) => l.slug === 'jakoz')).toBe(true);
    expect(mapData.locations.some((l) => l.slug === 'main-gate-landmark')).toBe(true);
    expect(mapData.locations.some((l) => l.slug === 'ibn-sina-plaza')).toBe(true);

    const poolLoc = mapData.locations.find((l) => l.slug === 'pol');
    expect(poolLoc).toBeDefined();
    expect(poolLoc?.icon_key).toBe('pool_swim');

    for (const loc of mapData.locations) {
      expect(loc.is_published).toBe(true);
      const cat = categoryById.get(loc.category_id);
      expect(cat).toBeDefined();
      expect(loc.blip_color.toUpperCase()).toBe(cat!.default_color.toUpperCase());
      expect(loc.x_norm).toBeGreaterThanOrEqual(0);
      expect(loc.x_norm).toBeLessThanOrEqual(1);
      expect(loc.y_norm).toBeGreaterThanOrEqual(0);
      expect(loc.y_norm).toBeLessThanOrEqual(1);
      expect(loc.slug.startsWith('p-')).toBe(false);
      expect(loc.slug.startsWith('atm-')).toBe(false);
      if (loc.slug === 'din') {
        expect(loc.aliases).toContain('سلف مرکزی');
      } else if (loc.slug === 'love-garden') {
        expect(loc.aliases).toEqual(expect.arrayContaining(['ال ای', 'کامپیوتر لوپ', 'باغ لاو']));
      } else {
        expect(loc.aliases).toEqual([]);
      }
    }

    // Unknown/retired slug returns 404 publicly, while LIB, CHE, JAKOZ, and LOVE-GARDEN are published
    expect((await request.get('/api/locations/nonexistent-e2e-draft')).status()).toBe(404);
    expect((await request.get('/api/locations/wsh-g3-1')).status()).toBe(404);
    expect((await request.get('/api/locations/lib')).status()).toBe(200);
    expect((await request.get('/api/locations/jakoz')).status()).toBe(200);
    expect((await request.get('/api/locations/love-garden')).status()).toBe(200);
    const cheRes = await request.get('/api/locations/che');
    expect(cheRes.status()).toBe(200);
    const cheJson = await cheRes.json();
    expect(cheJson.location.official_name).toContain('دانشکده مهندسی شیمی');

    // Short code search boost & SQL/XSS safety
    const cmpRes = await request.get('/api/locations?q=CMP');
    expect(cmpRes.status()).toBe(200);
    const cmpJson = await cmpRes.json();
    expect(cmpJson.locations[0].pdf_code).toBe('CMP');

    const code1Res = await request.get('/api/locations?q=1');
    expect(code1Res.status()).toBe(200);
    const code1Json = await code1Res.json();
    expect(code1Json.locations[0].pdf_code).toBe('1');

    const xssRes = await request.get(`/api/locations?q=${encodeURIComponent("' OR 1=1;-- <script>alert(1)</script>")}`);
    expect(xssRes.status()).toBe(200);
  });

  test('NAT-safe (ip, username) rate limiter, inactive admin, CSRF Origin, and Export RBAC', async ({
    request,
    playwright,
  }) => {
    // Unauthenticated probes
    expect((await request.get('/api/admin/locations')).status()).toBe(401);
    expect((await request.get('/api/admin/export')).status()).toBe(401);
    expect((await request.get('/api/admin/users')).status()).toBe(401);
    expect((await request.get('/api/auth/me')).status()).toBe(401);

    // Inactive admin returns uniform 401 (no account status enumeration)
    const inactiveRes = await request.post('/api/auth/login', {
      headers: { 'X-Real-IP': '10.99.1.5' },
      data: { username: 'e2e_inactive', password: 'E2eInactivePass!2026' },
    });
    expect(inactiveRes.status()).toBe(401);

    // NAT-safe test: lock e2e_editor on unique IP without locking e2e_superadmin on SAME IP!
    const natIp = `10.${Math.floor(Math.random() * 200) + 20}.${Math.floor(Math.random() * 200) + 20}.10`;
    for (let i = 0; i < 8; i++) {
      const fail = await request.post('/api/auth/login', {
        headers: { 'X-Real-IP': natIp },
        data: { username: 'e2e_editor', password: 'WrongPassword!' },
      });
      expect(fail.status()).toBe(401);
    }

    const lockedAttempt = await request.post('/api/auth/login', {
      headers: { 'X-Real-IP': natIp },
      data: { username: 'e2e_editor', password: 'E2eEditorPass!2026' },
    });
    expect(lockedAttempt.status()).toBe(429);

    // Different user on identical NAT IP succeeds!
    const otherUserOk = await request.post('/api/auth/login', {
      headers: { 'X-Real-IP': natIp },
      data: { username: 'e2e_superadmin', password: 'E2eSuperPass!2026' },
    });
    expect(otherUserOk.status()).toBe(200);

    // CSRF origin check on authenticated session
    const csrfFail = await request.post('/api/admin/categories', {
      headers: { Origin: 'https://evil.attacker' },
      data: { slug: 'csrf-bad', name_fa: 'تست' },
    });
    expect(csrfFail.status()).toBe(403);

    // Superadmin export succeeds (200) & Admin Users RBAC + self-deactivation 400 guard
    const exportOk = await request.get('/api/admin/export');
    expect(exportOk.status()).toBe(200);

    const usersRes = await request.get('/api/admin/users');
    expect(usersRes.status()).toBe(200);
    const usersJson = (await usersRes.json()) as {
      users: Array<{ id: number; username: string; role: string }>;
    };
    const selfAdmin = usersJson.users.find((u) => u.username === 'e2e_superadmin');
    expect(selfAdmin).toBeDefined();
    const selfDeactivate = await request.patch(`/api/admin/users/${selfAdmin!.id}`, {
      data: { isActive: false },
    });
    expect(selfDeactivate.status()).toBe(400);

    // Editor export & admin users forbidden (403) using fresh context + clean IP
    const editorCtx = await playwright.request.newContext({
      baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:3010',
    });
    const edLogin = await editorCtx.post('/api/auth/login', {
      headers: {
        'X-Real-IP': `10.${Math.floor(Math.random() * 200) + 20}.${Math.floor(Math.random() * 200) + 20}.22`,
      },
      data: { username: 'e2e_editor', password: 'E2eEditorPass!2026' },
    });
    expect(edLogin.status()).toBe(200);
    const edExport = await editorCtx.get('/api/admin/export');
    expect(edExport.status()).toBe(403);
    const edUsers = await editorCtx.get('/api/admin/users');
    expect(edUsers.status()).toBe(403);
    await editorCtx.dispose();

    // IP burst cap (60 failed logins across distinct usernames on one IP -> 429)
    const burstIp = `10.${Math.floor(Math.random() * 200) + 20}.${Math.floor(Math.random() * 200) + 20}.99`;
    for (let i = 0; i < 60; i++) {
      const r = await request.post('/api/auth/login', {
        headers: { 'X-Real-IP': burstIp },
        data: { username: `spray_${i}`, password: 'WrongPassword!' },
      });
      expect(r.status()).toBe(401);
    }
    const burstBlocked = await request.post('/api/auth/login', {
      headers: { 'X-Real-IP': burstIp },
      data: { username: 'e2e_superadmin', password: 'E2eSuperPass!2026' },
    });
    expect(burstBlocked.status()).toBe(429);
    expect(Number(burstBlocked.headers()['retry-after'])).toBeGreaterThan(0);
  });

  test('Upload hardening (415 spoof, 413 >10MB, 422 pixel-bomb, traversal block) & 409 category delete', async ({
    playwright,
  }) => {
    const api = await playwright.request.newContext({
      baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:3010',
    });

    const login = await api.post('/api/auth/login', {
      headers: { 'X-Real-IP': '10.99.0.55' },
      data: { username: 'e2e_superadmin', password: 'E2eSuperPass!2026' },
    });
    expect(login.status()).toBe(200);

    const runId = Date.now().toString(36);
    const catA = await (
      await api.post('/api/admin/categories', {
        data: { slug: `e2e-seca-${runId}`, name_fa: `دسته الف ${runId}` },
      })
    ).json();
    const catB = await (
      await api.post('/api/admin/categories', {
        data: { slug: `e2e-secb-${runId}`, name_fa: `دسته ب ${runId}` },
      })
    ).json();

    const pinRes = await api.post('/api/admin/locations', {
      data: {
        slug: `e2e-secpin-${runId}`,
        official_name: `پین تست امنیت ${runId}`,
        category_id: catA.category.id,
        x_norm: 0.5,
        y_norm: 0.5,
        is_published: false,
      },
    });
    expect(pinRes.status()).toBe(201);
    const pinId = (await pinRes.json()).location.id;

    try {
      // 415 Spoofed HTML & ELF
      const htmlSpoof = await api.post(`/api/admin/locations/${pinId}/photos`, {
        multipart: {
          files: {
            name: 'spoof.jpg',
            mimeType: 'image/jpeg',
            buffer: makeSpoofHtmlBuffer(),
          },
        },
      });
      expect(htmlSpoof.status()).toBe(415);

      const elfSpoof = await api.post(`/api/admin/locations/${pinId}/photos`, {
        multipart: {
          files: {
            name: 'elf.webp',
            mimeType: 'image/webp',
            buffer: makeSpoofElfBuffer(),
          },
        },
      });
      expect(elfSpoof.status()).toBe(415);

      // 413 Oversized > 10MB
      const oversized = await api.post(`/api/admin/locations/${pinId}/photos`, {
        multipart: {
          files: {
            name: 'big.jpg',
            mimeType: 'image/jpeg',
            buffer: makeOversizedBuffer(),
          },
        },
      });
      expect(oversized.status()).toBe(413);

      // 422 Pixel bomb (100MP > 40MP)
      const bomb = await api.post(`/api/admin/locations/${pinId}/photos`, {
        multipart: {
          files: {
            name: 'bomb.png',
            mimeType: 'image/png',
            buffer: makePngPixelBombBuffer(),
          },
        },
      });
      expect([415, 422]).toContain(bomb.status());

      // Valid JPEG upload succeeds & serves immutable WebP
      const validUp = await api.post(`/api/admin/locations/${pinId}/photos`, {
        multipart: {
          files: {
            name: 'valid.jpg',
            mimeType: 'image/jpeg',
            buffer: await makeLandscapeJpegBuffer(),
          },
        },
      });
      expect(validUp.status()).toBe(201);
      const upJson = await validUp.json();
      const photoUrl: string = upJson.photos[0].url;
      expect(photoUrl).toMatch(/^\/api\/uploads\/locations\/\d+\/[a-f0-9-]+-display\.webp$/);

      const imgRes = await api.get(photoUrl);
      expect(imgRes.status()).toBe(200);
      expect(imgRes.headers()['content-type']).toContain('image/webp');
      expect(imgRes.headers()['cache-control']).toContain('immutable');

      // Path traversal blocked
      expect((await api.get('/api/uploads/..%2F..%2Fetc%2Fpasswd')).status()).toBeGreaterThanOrEqual(400);
      expect((await api.get('/api/uploads/locations/1/script.js')).status()).toBe(400);

      // 409 Safe Category Delete -> Reassign -> Delete
      const delBusy = await api.delete(`/api/admin/categories/${catA.category.id}`);
      expect(delBusy.status()).toBe(409);

      const reassign = await api.post(`/api/admin/categories/${catA.category.id}/reassign`, {
        data: { targetCategoryId: catB.category.id, deleteSource: true },
      });
      expect(reassign.status()).toBe(200);
    } finally {
      await api.delete(`/api/admin/locations/${pinId}`).catch(() => {});
      await api.delete(`/api/admin/categories/${catA.category.id}`).catch(() => {});
      await api.delete(`/api/admin/categories/${catB.category.id}`).catch(() => {});
      await api.dispose();
    }
  });

  test('Security headers, JSON-LD XSS escaping, LIKE wildcard & alias cap, and session invalidation', async ({
    request,
    playwright,
  }) => {
    const baseURL = process.env.BASE_URL ?? 'http://127.0.0.1:3010';

    // 1. Security headers on HTML route
    const homeRes = await request.get('/');
    expect(homeRes.status()).toBe(200);
    const homeHeaders = homeRes.headers();
    expect(homeHeaders['x-frame-options']).toBe('DENY');
    expect(homeHeaders['x-content-type-options']).toBe('nosniff');
    expect(homeHeaders['content-security-policy']).toContain("default-src 'self'");
    expect(homeHeaders['content-security-policy']).toContain("object-src 'none'");
    expect(homeHeaders['content-security-policy']).toContain("frame-ancestors 'none'");

    // 2. LIKE wildcard escaping on /api/locations?q=%
    const pctRes = await request.get('/api/locations?q=%25');
    expect(pctRes.status()).toBe(200);
    const pctJson = (await pctRes.json()) as { locations: unknown[] };
    expect(pctJson.locations.length).toBe(0);

    // 3. Authenticated tests: alias cap, JSON-LD XSS escaping, session invalidation
    const adminCtx = await playwright.request.newContext({ baseURL });
    const adminLogin = await adminCtx.post('/api/auth/login', {
      headers: { 'X-Real-IP': '10.99.2.10' },
      data: { username: 'e2e_superadmin', password: 'E2eSuperPass!2026' },
    });
    expect(adminLogin.status()).toBe(200);

    const runId = Date.now().toString(36);
    const catRes = await adminCtx.post('/api/admin/categories', {
      data: { slug: `e2e-xss-cat-${runId}`, name_fa: `دسته امنیت ${runId}` },
    });
    expect(catRes.status()).toBe(201);
    const catId = (await catRes.json()).category.id as number;

    // 3a. Alias array cap (>50 rejected with 400)
    const tooManyAliases = Array.from({ length: 51 }, (_, i) => `alias_${i}`);
    const aliasCapRes = await adminCtx.post('/api/admin/locations', {
      data: {
        slug: `e2e-aliascap-${runId}`,
        official_name: 'تست سقف نام مستعار',
        category_id: catId,
        x_norm: 0.5,
        y_norm: 0.5,
        aliases: tooManyAliases,
      },
    });
    expect(aliasCapRes.status()).toBe(400);

    // 3b. JSON-LD XSS escaping
    const xssSlug = `e2e-jsonld-${runId}`;
    const xssPinRes = await adminCtx.post('/api/admin/locations', {
      data: {
        slug: xssSlug,
        official_name: 'مکان </script><script>alert(1)</script> تست',
        category_id: catId,
        x_norm: 0.5,
        y_norm: 0.5,
        description: 'توضیح & تست > ۱',
        is_published: true,
      },
    });
    expect(xssPinRes.status()).toBe(201);
    const xssPinId = (await xssPinRes.json()).location.id as number;

    // 3c. Temporary admin for logout & change-password session invalidation
    const tempUsername = `e2e_sess_${runId}`;
    const tempPass1 = 'TempPass!2026A';
    const tempPass2 = 'TempPass!2026B';
    const createTemp = await adminCtx.post('/api/admin/users', {
      data: { username: tempUsername, password: tempPass1, role: 'editor' },
    });
    expect(createTemp.status()).toBe(201);
    const tempUserId = (await createTemp.json()).user.id as number;

    const ctxA = await playwright.request.newContext({ baseURL });
    const ctxB = await playwright.request.newContext({ baseURL });

    try {
      const pageHtml = await (await request.get(`/location/${xssSlug}`)).text();
      expect(pageHtml).not.toContain('</script><script>alert(1)</script>');
      expect(pageHtml).toContain('\\u003c/script\\u003e\\u003cscript\\u003ealert(1)\\u003c/script\\u003e');

      // Login two separate sessions for temp user
      expect(
        (
          await ctxA.post('/api/auth/login', {
            headers: { 'X-Real-IP': '10.99.2.21' },
            data: { username: tempUsername, password: tempPass1 },
          })
        ).status(),
      ).toBe(200);
      expect(
        (
          await ctxB.post('/api/auth/login', {
            headers: { 'X-Real-IP': '10.99.2.22' },
            data: { username: tempUsername, password: tempPass1 },
          })
        ).status(),
      ).toBe(200);

      expect((await ctxA.get('/api/auth/me')).status()).toBe(200);
      expect((await ctxB.get('/api/auth/me')).status()).toBe(200);

      // Change password in ctxA -> invalidates ctxB's session
      const chgRes = await ctxA.post('/api/auth/change-password', {
        data: {
          currentPassword: tempPass1,
          newPassword: tempPass2,
          confirmPassword: tempPass2,
        },
      });
      expect(chgRes.status()).toBe(200);
      expect((await ctxB.get('/api/auth/me')).status()).toBe(401);

      // Logout ctxA -> invalidates ctxA's session
      const logoutRes = await ctxA.post('/api/auth/logout');
      expect(logoutRes.status()).toBe(200);
      expect((await ctxA.get('/api/auth/me')).status()).toBe(401);
    } finally {
      await ctxA.dispose();
      await ctxB.dispose();
      await adminCtx.patch(`/api/admin/users/${tempUserId}`, { data: { isActive: false } }).catch(() => {});
      await adminCtx.delete(`/api/admin/locations/${xssPinId}`).catch(() => {});
      await adminCtx.delete(`/api/admin/categories/${catId}`).catch(() => {});
      await adminCtx.dispose();
    }
  });
});
