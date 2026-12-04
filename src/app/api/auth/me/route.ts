import { NextResponse } from 'next/server';
import { getCurrentAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'احراز هویت الزامی است.' }, { status: 401 });
  }
  return NextResponse.json(
    {
      admin: {
        id: admin.id,
        username: admin.username,
        role: admin.role,
      },
    },
    { status: 200 },
  );
}
