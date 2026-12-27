import { db, check } from '@/lib/server';
export const dynamic = 'force-dynamic';

// ใช้สำหรับ ping กัน Supabase Free plan หยุดทำงานเมื่อไม่ได้ใช้นานเกิน 7 วัน
export async function GET() {
  try {
    check(await db().from('users').select('id').limit(1));
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false, error: e.message }, { status: 500 });
  }
}
