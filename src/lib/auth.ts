import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { hash, verify } from '@node-rs/argon2';
import { and, eq, gt, lt } from 'drizzle-orm';
import { db } from '@/db';
import { admins, adminSessions } from '@/db/schema';

export const SESSION_COOKIE_NAME = 'mapche_session';

export interface AuthenticatedAdmin {
  id: number;
  username: string;
  role: 'superadmin' | 'editor';
  isActive: boolean;
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

export function getClientIpFromHeaders(hdrs: Headers): string {
  if (process.env.TRUST_PROXY === 'true') {
    const cfIp = hdrs.get('cf-connecting-ip')?.trim();
    if (cfIp) return cfIp;
    const xRealIp = hdrs.get('x-real-ip')?.trim();
    if (xRealIp) return xRealIp;
    const xff = hdrs.get('x-forwarded-for');
    if (xff) {
      // Use the rightmost (proxy-appended) entry rather than the client-spoofable leftmost entry
      const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
      const last = parts[parts.length - 1];
      if (last) return last;
    }
  }
  return '127.0.0.1';
}

function isOriginAllowedForRequest(originNormalized: string, req: NextRequest): boolean {
  const trustProxy = process.env.TRUST_PROXY === 'true';
  const host = (trustProxy ? req.headers.get('x-forwarded-host') : null) || req.headers.get('host');
  const proto =
    (trustProxy ? req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() : null) ||
    req.nextUrl.protocol.replace(':', '') ||
    'http';

  if (host) {
    const expectedSameOrigin = `${proto}://${host}`;
    if (originNormalized === expectedSameOrigin) return true;
    // Only tolerate http vs https host match in non-production or when COOKIE_SECURE is explicitly 'false'
    const allowHttpDowngrade =
      process.env.NODE_ENV !== 'production' || process.env.COOKIE_SECURE === 'false';
    if (allowHttpDowngrade) {
      try {
        const u = new URL(originNormalized);
        if (u.host === host) return true;
      } catch {
        // ignore
      }
    }
  }

  const configured = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.includes(originNormalized)) {
    return true;
  }

  return false;
}

export function isAllowedOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) {
    const secFetchSite = req.headers.get('sec-fetch-site');
    if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
      return false;
    }
    const referer = req.headers.get('referer');
    if (referer) {
      try {
        const refOrigin = new URL(referer).origin;
        return isOriginAllowedForRequest(refOrigin, req);
      } catch {
        return false;
      }
    }
    return true;
  }

  let originNormalized: string;
  try {
    originNormalized = new URL(origin).origin;
  } catch {
    return false;
  }

  return isOriginAllowedForRequest(originNormalized, req);
}

export function assertCsrfOrigin(req: NextRequest): NextResponse | null {
  if (!isAllowedOrigin(req)) {
    return NextResponse.json({ error: 'درخواست نامعتبر است (CSRF Origin).' }, { status: 403 });
  }
  return null;
}

export async function createAdminSession(adminId: number, reqHeaders: Headers): Promise<{ token: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const ttlDays = Number(process.env.SESSION_TTL_DAYS ?? 7) || 7;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);

  // Opportunistic cleanup of expired sessions
  await db.delete(adminSessions).where(lt(adminSessions.expiresAt, now));

  await db.insert(adminSessions).values({
    id: tokenHash,
    adminId,
    expiresAt,
    ipAddress: getClientIpFromHeaders(reqHeaders),
    userAgent: reqHeaders.get('user-agent')?.slice(0, 300) ?? null,
  });

  await db.update(admins).set({ lastLoginAt: now }).where(eq(admins.id, adminId));

  return { token: rawToken, expiresAt };
}

function isCookieSecure(): boolean {
  if (process.env.NODE_ENV === 'production') {
    return process.env.COOKIE_SECURE !== 'false';
  }
  return process.env.COOKIE_SECURE === 'true';
}

export function setSessionCookie(res: NextResponse, token: string, expiresAt: Date): void {
  const secure = isCookieSecure();
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  const secure = isCookieSecure();
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 0,
  });
}

export async function getAdminFromToken(rawToken: string | undefined): Promise<AuthenticatedAdmin | null> {
  if (!rawToken || rawToken.length < 32) return null;
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      adminId: admins.id,
      username: admins.username,
      role: admins.role,
      isActive: admins.isActive,
      sessionId: adminSessions.id,
      lastSeenAt: adminSessions.lastSeenAt,
    })
    .from(adminSessions)
    .innerJoin(admins, eq(adminSessions.adminId, admins.id))
    .where(and(eq(adminSessions.id, tokenHash), gt(adminSessions.expiresAt, now)))
    .limit(1);

  if (rows.length === 0) return null;
  const row = rows[0];
  if (!row.isActive) return null;

  // Throttle lastSeenAt writes (only update if > 5 minutes stale)
  if (!row.lastSeenAt || now.getTime() - row.lastSeenAt.getTime() > 5 * 60 * 1000) {
    await db
      .update(adminSessions)
      .set({ lastSeenAt: now })
      .where(eq(adminSessions.id, row.sessionId));
  }

  return {
    id: row.adminId,
    username: row.username,
    role: row.role as 'superadmin' | 'editor',
    isActive: row.isActive,
  };
}

export async function getCurrentAdmin(): Promise<AuthenticatedAdmin | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getAdminFromToken(token);
}

export async function requireAdminApi(): Promise<
  { admin: AuthenticatedAdmin; errorResponse: null } | { admin: null; errorResponse: NextResponse }
> {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return {
      admin: null,
      errorResponse: NextResponse.json({ error: 'احراز هویت الزامی است.' }, { status: 401 }),
    };
  }
  return { admin, errorResponse: null };
}

export async function deleteSessionByToken(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  await db.delete(adminSessions).where(eq(adminSessions.id, tokenHash));
}

export async function getRequestHeaders(): Promise<Headers> {
  return headers();
}
