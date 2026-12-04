import { NextRequest, NextResponse } from 'next/server';
import {
  assertCsrfOrigin,
  clearSessionCookie,
  deleteSessionByToken,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';

export async function POST(req: NextRequest) {
  const csrfErr = assertCsrfOrigin(req);
  if (csrfErr) return csrfErr;

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  await deleteSessionByToken(token);

  const res = NextResponse.json({ ok: true }, { status: 200 });
  clearSessionCookie(res);
  return res;
}
