import { Readable } from 'node:stream';
import { drive, db, lock, inPending, authenticate, fail, check } from '@/lib/server';

export async function POST(req, { params }) {
  try {
    const auth = await authenticate(req);
    if (!auth) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
    const { id } = await params;
    if (!(await inPending(id))) return fail('ไม่พบไฟล์ในโฟลเดอร์รอเซ็น', 404);
    if (await lock(id, req.headers.get('x-session'), auth.name)) return fail('มีผู้อื่นกำลังเซ็นไฟล์นี้อยู่', 423);

    const sb = db();
    const latest = check(
      await sb.from('signatures').select('id,name,role,signed_at').eq('file_id', id).order('id', { ascending: false }).limit(1).maybeSingle()
    );
    if (!latest) return fail('ไฟล์นี้ยังไม่มีประวัติลายเซ็นให้ลบ', 400);

    const d = drive();
    const { data: revData } = await d.revisions.list({
      fileId: id,
      fields: 'revisions(id,modifiedTime,size)',
      pageSize: 50
    });
    const revs = revData.revisions || [];
    if (revs.length < 2) {
      return fail('ไม่พบเวอร์ชันก่อนหน้าใน Google Drive (กรุณาตรวจสอบประวัติเวอร์ชันบน Google Drive)', 400);
    }

    const prevRev = revs[revs.length - 2];
    const prevRes = await d.revisions.get(
      { fileId: id, revisionId: prevRev.id, alt: 'media' },
      { responseType: 'arraybuffer' }
    );
    const prevBuf = Buffer.from(prevRes.data);

    await d.files.update({
      fileId: id,
      supportsAllDrives: true,
      media: { mimeType: 'application/pdf', body: Readable.from(prevBuf) }
    });

    check(await sb.from('signatures').delete().eq('id', latest.id));
    check(await sb.from('locks').delete().eq('file_id', id));

    return Response.json({ ok: true, removed: latest });
  } catch (e) {
    if (e?.status === 503) return fail(e.message, 503);
    console.error(e);
    return fail(e.message || 'ยกเลิกลายเซ็นไม่สำเร็จ', 500);
  }
}
