# مپ شریف | نقشه تعاملی دانشگاه صنعتی شریف (`map-che`)

وب‌اپلیکیشن نقشه تعاملی دو‌بعدی پردیس دانشگاه صنعتی شریف (**مپ شریف / نقشه شریف**) با رابط کاربری فارسی راست‌چین (`RTL`)، جست‌وجوی هوشمند نام رسمی + کد ساختمان + نام‌های مستعار دانشجویی، صفحات سئو شده برای هر مکان (`/directory` و `/location/[slug]`)، پنل مدیریت دسکتاپ و استقرار آماده با Docker روی سرور اوبونتو.

## ۱. راه‌اندازی سریع روی سیستم شخصی (Local Dev)

1. کلون کردن مخزن و کپی فایل تنظیمات محیطی:
   ```bash
   git clone <YOUR_GITHUB_REPO_URL>
   cd map-che
   cp .env.example .env
   ```
2. بالا آوردن دیتابیس PostgreSQL 16 با داکر (پورت پیش‌فرض `5433` تا با سرویس‌های دیگر تداخل نکند):
   ```bash
   docker compose -f docker-compose.dev.yml up -d --wait
   ```
3. نصب وابستگی‌ها، اجرای مایگریشن‌ها و ورود داده‌های نقشه از `data/official-map-seed.json`:
   ```bash
   pnpm install
   pnpm db:migrate
   pnpm db:seed
   ```
4. ساخت حساب مدیر کل (`superadmin`):
   ```bash
   pnpm admin:create --username admin --password 'YourStrongPassword!' --role superadmin
   ```
5. اجرای برنامه:
   ```bash
   pnpm dev --port 3010
   ```
   - نقشه دانشجویی: `http://127.0.0.1:3010`
   - دایرکتوری سئو مکان‌ها: `http://127.0.0.1:3010/directory`
   - پنل مدیریت دسکتاپ: `http://127.0.0.1:3010/admin`

### همگام‌سازی تغییرات دیتابیس با گیت‌هاب (`db:sync-seed`)
هر زمان مکان‌ها، دسته‌بندی‌ها یا نام‌های مستعار را در پنل ادمین تغییر دادید و خواستید نسخه جدید داخل مخزن گیت ذخیره شود:
```bash
pnpm db:sync-seed
```
این دستور آخرین وضعیت `categories`، `locations` و `location_aliases` را به صورت مرتب‌شده در `data/official-map-seed.json` ذخیره می‌کند تا پس از کلون یا انتقال به سرور، همان داده‌ها با `pnpm db:seed` بازسازی شوند.

## ۲. تست‌های خودکار

- تست واحد (`Vitest`): `pnpm test`
- تایپ‌چک و لینت: `pnpm typecheck && pnpm lint`
- بیلد تولیدی: `pnpm build`
- تست‌های جامع E2E (`Playwright` در نمای موبایل و دسکتاپ): `pnpm test:e2e`

## ۳. استقرار روی سرور اوبونتو (Production)

1. آماده کردن پوشه‌های دائمی و دسترسی آپلودها (`UID 1001`):
   ```bash
   sudo mkdir -p /var/lib/mapche/postgres /var/lib/mapche/uploads
   sudo chown -R 1001:1001 /var/lib/mapche/uploads
   sudo chmod -R a+rX /var/lib/mapche/uploads
   ```
2. تنظیم فایل `.env` تولیدی با مقادیر واقعی (`POSTGRES_PASSWORD`، `ALLOWED_ORIGINS=https://your-domain.com`، `NEXT_PUBLIC_SITE_URL=https://your-domain.com`، `COOKIE_SECURE=true`، `TRUST_PROXY=true`).
3. اجرا با داکر کامپوز تولیدی:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
4. مقداردهی اولیه دیتابیس (در صورت راه‌اندازی تازه بدون انتقال از لپ‌تاپ):
   ```bash
   docker exec mapche-prod-app node dist-cli/migrate.cjs
   docker exec mapche-prod-app node dist-cli/seed.cjs
   docker exec -it mapche-prod-app node dist-cli/create-admin.cjs --username admin --password 'YourStrongPassword!' --role superadmin
   ```
5. تنظیم Nginx با قالب `nginx/mapche.conf.template` و دریافت گواهی SSL با Certbot.
6. انتقال داده‌ها و عکس‌های ثبت‌شده از لپ‌تاپ به سرور اوبونتو:
   ```bash
   ./scripts/migrate-to-server.sh user@your-server.com /opt/map-che
   ```
7. فعال‌سازی بکاپ روزانه (`03:30 UTC`) در کرون سرور با `scripts/backup.sh`.
