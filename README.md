<div align="center">

<img src="public/icon.svg" width="76" height="76" alt="لوگوی مپ شریف" />

# مپ شریف (`sut-map`)

**نقشه تعاملی و دو‌بعدی پردیس دانشگاه صنعتی شریف — با هویت بصری Leonida / GTA 6**

[![Live Demo](https://img.shields.io/badge/Live-sut--map.noxt.ir-00E5FF?style=for-the-badge&logo=vercel&logoColor=07090F)](https://sut-map.noxt.ir)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-090B12?style=for-the-badge&logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Playwright E2E](https://img.shields.io/badge/Playwright-11%2F11_Passed-34E89E?style=for-the-badge&logo=playwright&logoColor=07090F)](https://playwright.dev/)

<br />

<img src="public/og-sharif-map.png" alt="پیش‌نمایش مپ شریف" width="760" />

</div>

---

## معرفی پروژه

**مپ شریف (`sut-map`)** یک وب‌اپلیکیشن نقشه تعاملی موبایل‌محور و راست‌چین (`RTL`) برای دانشگاه صنعتی شریف است که برای پیدا کردن سریع دانشکده‌ها، آزمایشگاه‌ها، سلف‌ها، بوفه‌ها، کافه‌ها، مراکز خدماتی و پاتوق‌های دانشجویی طراحی شده است.

> نسخه زنده در حال اجرا: **[https://sut-map.noxt.ir](https://sut-map.noxt.ir)**

### چرا مپ شریف؟
- **جست‌وجوی دوزبانه و خودمونی:** با جست‌وجوی نام رسمی (`دانشکده مهندسی کامپیوتر`)، کد نقشه (`CMP`، `ELC`، `ABN`) یا نام‌های دانشجویی (`سلف مرکزی`، `جکوز`) و نرمال‌سازی حروف عربی/فارسی و نیم‌فاصله (`ZWNJ`)، بلافاصله مکان را پیدا کنید.
- **طراحی اصولی در هر زوم (`UX Heuristics`):** تمام مکان‌ها حتی در نمای دور (`Zoom Out`) با دسته‌بندی رنگی خوشه‌ها و مقیاس‌بندی علمی آیکون‌ها دیده می‌شوند، در حالی که ناحیه لمس `44×44px` برای موبایل کاملاً حفظ شده است.
- **موتور نقشه سوپرسامپل با برچسب‌های بدون تداخل:** رندر نرم لایه‌بندی‌شده (`1024px` پایه + تایل‌های `512×512 WebP` + لایه وکتوری خیابان‌های اطراف) همراه با الگوریتم عدم هم‌پوشانی برچسب‌ها (`AABB`) و نمایشگر بخش (`SECTOR A1–I5`).
- **سئو کامل برای موتورهای جست‌وجو:** صفحات رندرشده سمت سرور ([`/directory`](https://sut-map.noxt.ir/directory) و `/location/[slug]`)، اسکیمای `JSON-LD` (`Place`, `BreadcrumbList`, `WebApplication`)، `sitemap.xml`، `robots.txt` و `manifest.webmanifest`.
- **میزکار مدیریت اختصاصی (`/admin`):** ویرایشگر زنده روی نقشه با درگ و جاگذاری پین‌ها، انتخابگر ۴۹ آیکون اصلی GTA، مدیریت نام‌های مستعار، گالری عکس با تبدیل خودکار `WebP` (`sharp` + بررسی `file-type`)، مدیریت همکاران ادمین و خروجی کامل.

---

## دسته‌بندی مکان‌ها

| دسته‌بندی | نمونه مکان‌ها |
|---|---|
| `دانشکده‌ها` | کامپیوتر (`CMP`)، برق (`ELC`)، مکانیک (`MCH`)، شیمی و نفت (`CHE`)، ریاضی (`MAT`)، عمران (`CIV`) |
| `جاهای باحال و پاتوق‌ها` | جکوز، سردر آزادی، محوطه و تندیس ابن‌سینا، آمفی‌تئاتر مرکزی |
| `آزمایشگاه و کارگاه` | شریف نت، آزمایشگاه‌ها و کارگاه‌های تخصصی |
| `سلف، بوفه و کافه` | سلف مرکزی، کلین فود، فست‌فود شریف، بوفه‌ها و رستوران‌ها |
| `امور اداری و فرهنگی` | کتابخانه مرکزی (`LIB`)، معاونت دانشجویی، معاونت فرهنگی، تالارها |
| `ورزش و استخر` | استخر (`POL`)، سالن‌های ورزشی و زمین چمن |
| `بانک، درمانگاه و خدمات` | درمانگاه، بانک ملت، کتابفروشی، خدمات چاپ و کپی |
| `سردرها و مترو` | سردر اصلی آزادی، ورودی غربی، ورودی شمالی، ایستگاه مترو دانشگاه شریف |

---

## معماری فنی و ساختار مخزن

```text
sut-map/
├── src/
│   ├── app/                  # صفحات Next.js App Router، SEO routes و API endpoints
│   │   ├── directory/        # صفحه راهنمای کامل متنی پردیس (SSR)
│   │   ├── location/[slug]/  # صفحه اختصاصی سئو برای هر مکان
│   │   ├── admin/            # پنل مدیریت دسکتاپ و صفحه ورود
│   │   └── api/              # REST APIs، آپلود امن تصویر، احراز هویت و healthcheck
│   ├── components/
│   │   ├── student/          # SearchHud، StudentMapShell، BottomSheet، LeonidaSplash، Lightbox
│   │   ├── map/              # MapViewport، TileLayer، OuterStreetsOverlay، SectorTelemetryHud
│   │   ├── blips/            # BlipIcon، LockOnReticle، RadarPulse (۴۹ آیکون GTA)
│   │   └── admin/            # AdminWorkbench، PhotoUploader، CategoryManager، AdminUsersModal
│   ├── db/                   # اسکیمای Drizzle ORM، مایگریشن‌ها و seed
│   └── lib/                  # هسته خوشه‌بندی/AABB، نرمال‌سازی فارسی، امنیت، Rate Limit و SEO
├── data/official-map-seed.json # اسنپ‌شات رسمی داده‌های نقشه قابل همگام‌سازی با db:sync-seed
├── public/                   # نقشه پایه، تایل‌های زوم، آیکون‌های GTA و تصاویر OG
├── e2e/                      # تست‌های جامع Playwright (موبایل، دسکتاپ، ادمین و امنیت API)
├── nginx/                    # قالب آماده Reverse Proxy با SSL، Gzip و کش تایل‌ها
└── scripts/                  # اسکریپت‌های آماده استقرار و بکاپ اوبونتو
```

---

## راه‌اندازی محلی (Local Development)

### پیش‌نیازها
- **Node.js 22+** و **pnpm 12+**
- **Docker & Docker Compose** (برای PostgreSQL 16 + `pg_trgm`)

### مراحل اجرا
```bash
# ۱. کلون کردن مخزن و ساخت فایل محیطی
git clone https://github.com/SirAmiRTey/sut-map.git
cd sut-map
cp .env.example .env

# ۲. بالا آوردن دیتابیس PostgreSQL 16 (پورت 5433)
docker compose -f docker-compose.dev.yml up -d --wait

# ۳. نصب پکیج‌ها، اجرای مایگریشن‌ها و ورود داده‌های نقشه
pnpm install
pnpm db:migrate
pnpm db:seed

# ۴. ساخت اکانت مدیر کل (superadmin)
pnpm admin:create --username admin --password 'YourStrongPassword!' --role superadmin

# ۵. اجرای سرور توسعه
pnpm dev --port 3010
```

- **نقشه دانشجویی:** `http://127.0.0.1:3010`
- **دایرکتوری سئو:** `http://127.0.0.1:3010/directory`
- **پنل مدیریت:** `http://127.0.0.1:3010/admin`

### همگام‌سازی تغییرات دیتابیس با گیت (`db:sync-seed`)
```bash
pnpm db:sync-seed
```
هر تغییری که در پنل مدیریت روی مکان‌ها یا دسته‌بندی‌ها بدهید با این دستور در [`data/official-map-seed.json`](data/official-map-seed.json) ذخیره می‌شود.

---

## تست‌ها و تضمین کیفیت

```bash
pnpm test        # تست‌های واحد Vitest (نرمال‌سازی فارسی، Rate-Limit، خوشه‌بندی و کاتالوگ آیکون)
pnpm typecheck   # بررسی تایپ‌های TypeScript
pnpm lint        # بررسی قواعد ESLint
pnpm build       # بیلد تولیدی Next.js Standalone
pnpm test:e2e    # ۱۱ سناریوی جامع Playwright در موبایل (375×812)، دسکتاپ (1440×900)، ادمین و امنیت API
```

---

## استقرار روی سرور اوبونتو (Production)

1. ساخت پوشه‌های دائمی و تنظیم مالکیت آپلودها (`UID 1001`):
   ```bash
   sudo mkdir -p /var/lib/mapche/postgres /var/lib/mapche/uploads
   sudo chown -R 1001:1001 /var/lib/mapche/uploads
   sudo chmod -R a+rX /var/lib/mapche/uploads
   ```
2. تکمیل `.env` با `NEXT_PUBLIC_SITE_URL`، `ALLOWED_ORIGINS`، `POSTGRES_PASSWORD`، `COOKIE_SECURE=true` و `TRUST_PROXY=true`.
3. ساخت و اجرا با Docker Compose:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   docker exec mapche-prod-app node dist-cli/migrate.cjs
   docker exec mapche-prod-app node dist-cli/seed.cjs
   ```
4. اتصال Nginx از قالب `nginx/mapche.conf.template` و دریافت گواهی SSL با Certbot.

---

## امنیت

- نشست‌های مدیران با کوکی `HttpOnly` (`SameSite=Lax`) و رمزنگاری `Argon2id` نگهداری می‌شوند.
- محدودساز نرخ ورود ترکیبی `(IP, username)` از قفل شدن کاربران پشت NAT دانشگاه جلوگیری می‌کند.
- آپلود تصویر با بررسی Magic Bytes (`file-type`)، بازرمزگذاری اجباری به `WebP` با `sharp` و حذف کامل فراداده انجام می‌شود.
- هدرهای امنیتی (`X-Frame-Options: DENY`، `X-Content-Type-Options: nosniff`، `CSP` روی فایل‌های آپلودی) فعال هستند.
