import { db, check, getMissingSupabaseEnv } from '@/lib/server';
export const dynamic = 'force-dynamic';

// ใช้สำหรับ ping กัน Supabase Free plan หยุดทำงานเมื่อไม่ได้ใช้นานเกิน 7 วัน
export async function GET() {
  const missing = getMissingSupabaseEnv();
  if (missing.length) {
    return Response.json({
      ok: false,
      configured: false,
      missing,
      error: `Missing environment variables: ${missing.join(', ')}`
    });
  }
  try {
    check(await db().from('users').select('id').limit(1));
    return Response.json({ ok: true, configured: true });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false, configured: true, error: e.message }, { status: 500 });
  }
}
