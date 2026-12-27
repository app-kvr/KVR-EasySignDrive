import { findUser, fail } from '@/lib/server';

export async function POST(req) {
  try {
    const { username, password } = await req.json();
    const user = await findUser(String(username || '').trim(), String(password || ''));
    if (!user) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
    return Response.json(user);
  } catch (e) {
    console.error(e);
    return fail(e.message || 'ตรวจสอบผู้ใช้ไม่สำเร็จ', 500);
  }
}
