import { db, lock, inPending, getRoots, moveFileToMirror, authenticate, fail, check } from '@/lib/server';

export async function POST(req, { params }) {
  try {
    const auth = await authenticate(req);
    if (!auth) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
    const { id } = await params;
    if (!(await inPending(id))) return fail('ไม่พบไฟล์ในโฟลเดอร์รอเซ็น', 404);

    const { reason = '' } = await req.json();
    if (await lock(id, req.headers.get('x-session'), auth.name)) return fail('มีผู้อื่นกำลังเซ็นไฟล์นี้', 423);

    const now = new Date();
    check(await db().from('rejections').insert({
      file_id: id, name: auth.name, role: auth.role, reason: String(reason).trim(), rejected_at: now.toISOString()
    }));

    const { pending, rejected } = await getRoots();
    await moveFileToMirror(id, pending, rejected);
    check(await db().from('locks').delete().eq('file_id', id));
    return Response.json({ rejected: true });
  } catch (e) {
    if (e?.status === 503) return fail(e.message, 503);
    console.error(e);
    return fail(e.message || 'ไม่อนุมัติไฟล์ไม่สำเร็จ', 500);
  }
}
