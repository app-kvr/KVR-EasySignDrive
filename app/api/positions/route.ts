import { db, authenticate, fail, check } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const auth = await authenticate(req);
  if (!auth) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
  try {
    const folderId = new URL(req.url).searchParams.get('folderId') || 'root';
    const row = check(
      await db()
        .from('sig_positions')
        .select('presets')
        .eq('username', auth.username)
        .eq('folder_id', folderId)
        .maybeSingle()
    );
    return Response.json({ presets: Array.isArray(row?.presets) ? row.presets : [] });
  } catch (e) {
    if (e?.status === 503) return fail(e.message, 503);
    console.error(e);
    return fail(e.message || 'โหลดตำแหน่งที่จำไว้ไม่สำเร็จ', 500);
  }
}

export async function PUT(req) {
  const auth = await authenticate(req);
  if (!auth) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
  try {
    const body = await req.json();
    const folderId = String(body.folderId || 'root');
    const raw = Array.isArray(body.presets) ? body.presets : [];
    const presets = raw.slice(0, 5).map(p => ({
      page: Number(p.page) || 0,
      x: Number(p.x) || 0,
      y: Number(p.y) || 0,
      w: Number(p.w) || 0.34,
      h: Number(p.h) || 0.15
    }));
    check(
      await db()
        .from('sig_positions')
        .upsert(
          { username: auth.username, folder_id: folderId, presets, updated_at: new Date().toISOString() },
          { onConflict: 'username,folder_id' }
        )
    );
    return Response.json({ ok: true, presets });
  } catch (e) {
    if (e?.status === 503) return fail(e.message, 503);
    console.error(e);
    return fail(e.message || 'บันทึกตำแหน่งไม่สำเร็จ', 500);
  }
}
