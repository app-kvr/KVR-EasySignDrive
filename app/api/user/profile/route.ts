import { db, authenticate, fail, check } from '@/lib/server';

export async function PATCH(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
  try {
    const body = await req.json();
    const patch: Record<string, any> = {};

    if ('firstName' in body) patch.first_name = String(body.firstName ?? '').trim();
    if ('lastName' in body) patch.last_name = String(body.lastName ?? '').trim();
    if ('sigOpts' in body && body.sigOpts && typeof body.sigOpts === 'object') {
      const prevOpts = auth.sig_opts && typeof auth.sig_opts === 'object' ? auth.sig_opts : {};
      patch.sig_opts = { ...prevOpts, ...body.sigOpts };
    }
    if ('autoKeywords' in body || 'autoKeyword' in body || 'pinnedItems' in body) {
      const baseOpts = patch.sig_opts || (auth.sig_opts && typeof auth.sig_opts === 'object' ? auth.sig_opts : {});
      const nextOpts = { ...baseOpts };
      if ('autoKeywords' in body && Array.isArray(body.autoKeywords)) {
        nextOpts.autoKeywords = body.autoKeywords
          .map(x => String(x || '').trim())
          .filter(Boolean)
          .slice(0, 30);
      }
      if ('autoKeyword' in body) {
        nextOpts.autoKeyword = String(body.autoKeyword || '').trim();
      }
      if ('pinnedItems' in body && Array.isArray(body.pinnedItems)) {
        nextOpts.pinnedItems = body.pinnedItems
          .filter(it => it && typeof it === 'object' && it.id && it.name && it.type !== 'file')
          .map(it => ({
            id: String(it.id),
            name: String(it.name).trim(),
            type: 'folder',
            parentId: it.parentId ? String(it.parentId) : '',
            path: it.path ? String(it.path).slice(0, 200) : '',
            status: ['all', 'wait_head', 'wait_pcqi', 'completed', 'rejected'].includes(it.status) ? it.status : 'all'
          }))
          .slice(0, 30);
      }
      patch.sig_opts = nextOpts;
    }
    if ('sigImage' in body) {
      const img = String(body.sigImage ?? '');
      const isJsonList = img.startsWith('[');
      if (img && !img.startsWith('data:image/') && !isJsonList) {
        return fail('รูปแบบรูปลายเซ็นไม่ถูกต้อง', 400);
      }
      if (isJsonList) {
        try {
          const parsed = JSON.parse(img);
          if (!Array.isArray(parsed) || !parsed.every(x => typeof x === 'string' && x.startsWith('data:image/'))) {
            return fail('รูปแบบรายการลายเซ็นไม่ถูกต้อง', 400);
          }
          patch.sig_image = JSON.stringify(parsed.slice(0, 3));
        } catch {
          return fail('รูปแบบรายการลายเซ็นไม่ถูกต้อง', 400);
        }
      } else {
        patch.sig_image = img;
      }
    }

    if (Object.keys(patch).length === 0) {
      return Response.json({ ok: true });
    }

    check(
      await db()
        .from('users')
        .update(patch)
        .eq('username', auth.username)
    );

    const first_name = patch.first_name ?? auth.first_name;
    const last_name = patch.last_name ?? auth.last_name;
    const fullName = [first_name, last_name].filter(Boolean).join(' ');

    return Response.json({
      ok: true,
      name: fullName || auth.name,
      first_name,
      last_name,
      sig_opts: patch.sig_opts ?? auth.sig_opts,
      sig_image: patch.sig_image ?? auth.sig_image
    });
  } catch (e) {
    if (e?.status === 503) return fail(e.message, 503);
    console.error(e);
    return fail('บันทึกไม่สำเร็จ กรุณาตรวจสอบว่าได้รันคำสั่ง alter table เพิ่มคอลัมน์ใน Supabase แล้วหรือยัง', 500);
  }
}
