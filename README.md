<div align="center">

<img src="public/icon.svg" width="84" height="84" alt="لوگوی مپ شریف" />

# مپ شریف — `sut-map`

**Interactive full-stack campus map & PWA for Sharif University of Technology**  
نقشه تعاملی، زنده و ضدحمله پردیس دانشگاه صنعتی شریف با هویت بصری Leonida / GTA

<p>
  <a href="https://sut-map.noxt.ir"><img src="https://img.shields.io/badge/Live-sut--map.noxt.ir-00E5FF?style=for-the-badge&logo=cloudflare&logoColor=07090F" alt="Live Demo" /></a>
  <a href="https://github.com/SirAmiRTey/sut-map/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/SirAmiRTey/sut-map/ci.yml?style=for-the-badge&label=CI" alt="CI Status" /></a>
  <a href="https://siramirtey.ir/projects/sut-map"><img src="https://img.shields.io/badge/Case_Study-siramirtey.ir-FF1E56?style=for-the-badge" alt="Case Study" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Next.js-15-090B12?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Docker-Hardened-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Hardened" />
  <img src="https://img.shields.io/badge/Vitest-11%2F11_Passed-34E89E?style=for-the-badge&logo=vitest&logoColor=07090F" alt="Vitest Passed" />
</p>

<p>
  <a href="#معرفی-پروژه">معرفی</a> •
  <a href="#چرا-مپ-شریف">امکانات</a> •
  <a href="#معماری-امنیتی-و-ضد-ddos">معماری امنیتی</a> •
  <a href="#ساختار-مخزن">ساختار مخزن</a> •
  <a href="#راه‌اندازی-محلی">راه‌اندازی</a> •
  <a href="#استقرار-روی-سرور-اوبونتو">استقرار Production</a>
</p>

<br />

<a href="https://sut-map.noxt.ir">
  <img src="public/og-sharif-map.png" alt="پیش‌نمایش مپ شریف" width="800" />
</a>

<br />

> **نسخه زنده و آنلاین:** **[sut-map.noxt.ir](https://sut-map.noxt.ir)** ·
> **[دایرکتوری سئو](https://sut-map.noxt.ir/directory)** ·
> **[پنل مدیریت](https://sut-map.noxt.ir/admin)**

</div>

---

## معرفی پروژه

**مپ شریف (`sut-map`)** یک وب‌اپلیکیشن نقشه تعاملی موبایل‌محور و راست‌چین (`RTL`) برای پردیس دانشگاه صنعتی شریف است که پیدا کردن سریع دانشکده‌ها، آزمایشگاه‌ها، سلف‌ها، کافه‌ها، مراکز خدماتی و پاتوق‌های دانشجویی را به یک تجربه سریع، روان و لذت‌بخش تبدیل می‌کند.

این پروژه با معماری **Full-Stack Next.js 15 + PostgreSQL 16** ساخته شده و علاوه بر موتور رندر اختصاصی نقشه، دارای **پنج لایه دفاعی امنیتی و ضد DDoS** از لبه شبکه (Cloudflare & Nginx) تا کانتینر (Docker `read_only` & `cap_drop`) و لایه اپلیکیشن است.

---

## چرا مپ شریف؟

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🧭 موتور نقشه سوپرسامپل و تله‌متری</h3>
      <p>رندر نرم ۶۰ فریم بر ثانیه با پایه <code>1024px</code>، هرم تایل‌های <code>4x WebP</code>، لایه وکتوری خیابان‌های اطراف، الگوریتم عدم هم‌پوشانی برچسب‌ها (<code>AABB</code>) و نمایشگر زنده بخش (<code>SECTOR A1–I5</code>).</p>
    </td>
    <td width="50%" valign="top">
      <h3>🔎 جست‌وجوی هوشمند و خودمونی</h3>
      <p>پشتیبانی کامل از نام رسمی (<code>مهندسی کامپیوتر</code>)، کد نقشه (<code>CMP</code>، <code>ELC</code>)، نام‌های دانشجویی (<code>جکوز</code>، <code>سلف مرکزی</code>) و نرمال‌سازی حروف عربی/فارسی و نیم‌فاصله (<code>ZWNJ</code>).</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🛠️ میزکار مدیریت زنده (<code>/admin</code>)</h3>
      <p>ویرایشگر درگ‌اند‌دراپ پین‌ها روی نقشه، کاتالوگ ۴۹ آیکون اصلی GTA، مدیریت نام‌های مستعار، گالری عکس با بازرمزگذاری اجباری <code>WebP</code> و کنترل سطح دسترسی (<code>superadmin</code> / <code>editor</code>).</p>
    </td>
    <td width="50%" valign="top">
      <h3>🚀 سئو، PWA و تجربه آفلاین</h3>
      <p>صفحات کاملاً SSR در <code>/directory</code> و <code>/location/[slug]</code>، اسکیمای ضد XSS برای <code>JSON-LD</code>، نقشه سایت پویا و Service Worker با کش محدودشونده برای پاسخ‌گویی سریع روی موبایل.</p>
    </td>
  </tr>
</table>

<details>
<summary><b>📍 مشاهده تمام ۸ دسته‌بندی مکان‌ها و نمونه کدها</b></summary>

<br />

| دسته‌بندی | نمونه مکان‌ها و کدها |
|---|---|
| **دانشکده‌ها** | کامپیوتر (`CMP`)، برق (`ELC`)، مکانیک (`MCH`)، شیمی و نفت (`CHE`)، ریاضی (`MAT`)، عمران (`CIV`) |
| **جاهای باحال و پاتوق‌ها** | جکوز، سردر آزادی، محوطه و تندیس ابن‌سینا، آمفی‌تئاتر مرکزی |
| **آزمایشگاه و کارگاه** | شریف نت، آزمایشگاه‌ها و کارگاه‌های تخصصی |
| **سلف، بوفه و کافه** | سلف مرکزی، کلین فود، فست‌فود شریف، بوفه‌ها و رستوران‌ها |
| **امور اداری و فرهنگی** | کتابخانه مرکزی (`LIB`)، معاونت دانشجویی، معاونت فرهنگی، تالارها |
| **ورزش و استخر** | استخر (`POL`)، سالن‌های ورزشی و زمین چمن |
| **بانک، درمانگاه و خدمات** | درمانگاه، بانک ملت، کتابفروشی، خدمات چاپ و کپی |
| **سردرها و مترو** | سردر اصلی آزادی، ورودی غربی، ورودی شمالی، ایستگاه مترو دانشگاه شریف |

</details>

---

## معماری امنیتی و ضد DDoS

این پروژه با رویکرد **Defense-in-Depth** در برابر حملات لایه ۷، پرشدن منابع سرور، نفوذ کانتینر، تزریق و سوءاستفاده از آپلود/جست‌وجو ایمن‌سازی شده است:

```mermaid
flowchart LR
    Client["کاربر / مهاجم"] -->|"HTTPS Only (TLS 1.2/1.3)"| FW["UFW Firewall + Fail2ban + SYN Cookies"]
    FW -->|"Port 443"| Nginx["Nginx Reverse Proxy\n(limit_req, limit_conn, Slowloris Guard)"]
    Nginx -->|"127.0.0.1 Keepalive"| App["Next.js Container\n(read_only, cap_drop: ALL, 768MB RAM)"]
    App -->|"Drizzle Parameterized"| PG["PostgreSQL 16\n(read_only, cap_drop: ALL, 512MB RAM)"]
```

<details>
<summary><b>🛡️ جزئیات لایه‌های امنیتی پیاده‌سازی‌شده</b></summary>

<br />

| لایه | مکانیزم‌های دفاعی |
|---|---|
| **لبه، فایروال و Nginx** | گواهی Let's Encrypt با TLS 1.2/1.3، مخفی‌سازی نسخه سرور (`server_tokens off`)، محدودیت نرخ چندلایه (`login`: `10r/m`، `api`: `60r/m`، `ssr`: `120r/m`، `static`: `30r/s`، `admin`: `30r/m`) با کد `429`، سقف `25` کانکشن هم‌زمان به ازای هر IP، تایم‌اوت‌های ضد Slowloris (`10s–15s` + `reset_timedout_connection`)، سقف حجم بدنه `1M` (و `25M` فقط برای مسیر آپلود) و مسدودسازی اسکنرها و فایل‌های مخفی (`/.env`, `/.git`, `.php`). |
| **هدرها و کلاینت** | `Content-Security-Policy` سخت‌گیرانه، `Strict-Transport-Security` (HSTS)، `X-Frame-Options: DENY`، `X-Content-Type-Options: nosniff`، `Referrer-Policy`، تجمیع هدرها در [`nginx/security-headers.conf`](nginx/security-headers.conf) بدون حذف در بلوک‌های استاتیک، و فراردهی کامل کاراکترهای خطرناک در `JSON-LD` (`safeJsonLd`). |
| **Docker & Runtime** | فایل‌سیستم `read_only: true`، حذف تمام قابلیت‌های هسته (`cap_drop: ALL`)، `no-new-privileges:true`، سقف حافظه (`768m` اپلیکیشن / `512m` دیتابیس)، سقف پردازنده و PID، چرخش خودکار لاگ (`10m × 5`)، مالکیت `root:root` روی کدهای اجرایی و محدودیت هیپ `--max-old-space-size=512`. |
| **احراز هویت و CSRF** | هش رمز عبور با `Argon2id`، کوکی `HttpOnly` / `SameSite=Lax` با پیش‌فرض `Secure: true` در پروداکشن، جلوگیری از افشای نام کاربری با تایمینگ یکسان و خطای `401`، ابطال تمام سشن‌های دیگر پس از تغییر رمز، بررسی دقیق `Origin`/`Referer`، و محدودساز نرخ مقاوم در برابر جعل هدر با سقف حافظه LRU. |
| **آپلود و API DoS** | کنترل حجم استریم در آپلودهای `Transfer-Encoding: chunked`، سقف ۱۰ فایل در هر درخواست، بررسی Magic Bytes با `file-type`، بازرمزگذاری یک‌پاسه `WebP` با `sharp` (حداکثر ۲۵ مگاپیکسل)، محافظت symlink با `fs.realpath`، فراردهی wildcardهای `LIKE`، سقف `LIMIT` در جست‌وجو، و حذف نوشتن دیسک در `/api/health` با کش ۵ ثانیه‌ای. |

</details>

---

## ساختار مخزن

<details>
<summary><b>📁 مشاهده ساختار کامل پوشه‌ها و فایل‌ها</b></summary>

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
├── public/                   # نقشه پایه، تایل‌های زوم، آیکون‌های GTA، sw.js و تصاویر OG
├── e2e/                      # تست‌های جامع Playwright (موبایل، دسکتاپ، ادمین و امنیت API)
├── nginx/                    # قالب آماده Reverse Proxy (mapche.conf.template) و security-headers.conf
└── scripts/                  # اسکریپت‌های ایمن استقرار و بکاپ اوبونتو (umask 077 + safety dump)
```

</details>

---

## راه‌اندازی محلی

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

- **نقشه دانشجویی:** `http://127.0.0.1:3010` · **دایرکتوری سئو:** `http://127.0.0.1:3010/directory` · **پنل مدیریت:** `http://127.0.0.1:3010/admin`

### همگام‌سازی تغییرات پنل مدیریت با گیت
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
pnpm test:e2e    # تست‌های جامع Playwright در موبایل، دسکتاپ، ادمین و امنیت API
```

---

## استقرار روی سرور اوبونتو

1. ساخت پوشه‌های دائمی و تنظیم مالکیت آپلودها (`UID 1001`):
   ```bash
   sudo mkdir -p /var/lib/mapche/postgres /var/lib/mapche/uploads
   sudo chown -R 1001:1001 /var/lib/mapche/uploads
   sudo chmod 750 /var/lib/mapche/uploads
   ```
2. تکمیل `.env` با `NEXT_PUBLIC_SITE_URL`، `ALLOWED_ORIGINS`، `POSTGRES_PASSWORD` (بدون کاراکترهای رزروشده URL)، `COOKIE_SECURE=true` و `TRUST_PROXY=true`.
3. ساخت و اجرای کانتینرهای سخت‌گیری‌شده با Docker Compose:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   docker exec mapche-prod-app node dist-cli/migrate.cjs
   docker exec mapche-prod-app node dist-cli/seed.cjs
   ```
4. کپی [`nginx/security-headers.conf`](nginx/security-headers.conf) در `/etc/nginx/snippets/security-headers.conf`، اتصال سایت از قالب [`nginx/mapche.conf.template`](nginx/mapche.conf.template) و دریافت گواهی SSL با Certbot.

---

## لایسنس

این پروژه تحت مجوز [MIT](LICENSE) منتشر شده است.
