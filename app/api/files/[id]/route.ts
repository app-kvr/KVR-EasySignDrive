import { Readable } from 'node:stream';
import { PDFDocument, degrees } from 'pdf-lib';
import { drive, db, lock, inPending, getRoots, moveFileToMirror, authenticate, fail, check } from '@/lib/server';

const download = async id => Buffer.from((await drive().files.get(
  { fileId: id, alt: 'media', supportsAllDrives: true }, { responseType: 'arraybuffer' })).data);

async function guard(req, params) {
  const auth = await authenticate(req);
  if (!auth) return { res: fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401) };
  const { id } = await params;
  if (!(await inPending(id))) return { res: fail('ไม่พบไฟล์ในโฟลเดอร์รอเซ็น', 404) };
  return { id, auth };
}

const handleErr = (e, fallback) => {
  if (e?.status === 503) return fail(e.message, 503);
  console.error(e);
  return fail(e.message || fallback, 500);
};

export async function GET(req, { params }) {
  try {
    const auth = await authenticate(req);
    if (!auth) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
    const { id } = await params;
    const session = req.headers.get('x-session');

    // ตรวจสอบโฟลเดอร์, ล็อกไฟล์ และดาวน์โหลด PDF แบบขนานเพื่อลดเวลารอ
    const [allowedInPending, holder, buf] = await Promise.all([
      inPending(id),
      lock(id, session, auth.name),
      download(id)
    ]);

    if (!allowedInPending) {
      if (!holder) await db().from('locks').delete().eq('file_id', id).eq('owner', session);
      return fail('ไม่พบไฟล์ในโฟลเดอร์รอเซ็น', 404);
    }
    if (holder) return fail(`${holder} กำลังเซ็นไฟล์นี้อยู่`, 423);
    return new Response(buf, { headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store' } });
  } catch (e) {
    return handleErr(e, 'โหลดไฟล์ไม่สำเร็จ');
  }
}

// ต่ออายุล็อก
export async function PATCH(req, { params }) {
  try {
    const { id, auth, res } = await guard(req, params);
    if (res) return res;
    const holder = await lock(id, req.headers.get('x-session'), auth.name);
    return holder ? fail(`${holder} กำลังเซ็นไฟล์นี้อยู่`, 423) : Response.json({ ok: true });
  } catch (e) {
    return handleErr(e, 'ต่ออายุล็อกไม่สำเร็จ');
  }
}

export async function DELETE(req, { params }) {
  try {
    if (!(await authenticate(req))) return fail('ไม่มีสิทธิ์', 401);
    const { id } = await params;
    check(await db().from('locks').delete().eq('file_id', id).eq('owner', req.headers.get('x-session')));
    return Response.json({ ok: true });
  } catch (e) {
    return handleErr(e, 'ปลดล็อกไฟล์ไม่สำเร็จ');
  }
}

export async function POST(req, { params }) {
  try {
    const { id, auth, res } = await guard(req, params);
    if (res) return res;
    const { page, x, y, w, h, image, whiteouts = [], textBoxes = [] } = await req.json();
    const hasSig = !!image?.startsWith('data:image/png') &&
      Number.isInteger(page) && page >= 0 &&
      [x, y, w, h].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
    const validWhiteouts = Array.isArray(whiteouts)
      ? whiteouts.filter(wo => Number.isInteger(wo?.page) && wo.page >= 0 && wo?.image?.startsWith('data:image/png'))
      : [];
    const validTextBoxes = Array.isArray(textBoxes)
      ? textBoxes.filter(tb =>
          Number.isInteger(tb?.page) && tb.page >= 0 &&
          tb?.image?.startsWith('data:image/png') &&
          [tb.x, tb.y, tb.w, tb.h].every(n => Number.isFinite(n) && n >= 0 && n <= 1)
        )
      : [];

    if (!hasSig && !validWhiteouts.length && !validTextBoxes.length) return fail('ข้อมูลไม่ครบ');
    if (await lock(id, req.headers.get('x-session'), auth.name)) return fail('มีผู้อื่นกำลังเซ็นไฟล์นี้', 423);

    const pdf = await PDFDocument.load(await download(id));

    // helper สำหรับแปลงพิกัดหน้าจอ (ซ้ายบน) เป็นพิกัด PDF รองรับหน้าที่ถูกหมุน
    const drawOnPage = async (pageIdx, imgDataUrl, rx, ry, rw, rh) => {
      const p = pdf.getPages()[pageIdx];
      if (!p) return false;
      const box = p.getCropBox(), r = ((p.getRotation().angle % 360) + 360) % 360;
      const [vw, vh] = r % 180 ? [box.height, box.width] : [box.width, box.height];
      const at = (u, v) => {
        const [a, b] = r === 90 ? [v, u] : r === 180 ? [box.width - u, v]
          : r === 270 ? [box.width - v, box.height - u] : [u, box.height - v];
        return { x: box.x + a, y: box.y + b };
      };
      const bottom = (ry + rh) * vh;
      p.drawImage(await pdf.embedPng(imgDataUrl), { ...at(rx * vw, bottom), width: rw * vw, height: rh * vh, rotate: degrees(r) });
      return true;
    };

    // วาดสีขาว (whiteout/ยางลบ) ก่อน เพื่อไม่ให้ทับข้อความและลายเซ็นใหม่
    for (const wo of validWhiteouts) {
      await drawOnPage(wo.page, wo.image, 0, 0, 1, 1);
    }

    // วาดกล่องข้อความอิสระ (รองรับภาษาไทยผ่าน PNG จาก browser)
    for (const tb of validTextBoxes) {
      await drawOnPage(tb.page, tb.image, tb.x, tb.y, tb.w, tb.h);
    }

    let signedOk = false;
    if (hasSig) {
      signedOk = await drawOnPage(page, image, x, y, w, h);
      if (!signedOk) return fail('ไม่พบหน้า');
    }

    // เวลาจากเซิร์ฟเวอร์บันทึกลง Supabase เสมอ
    const now = new Date();

    await drive().files.update({ fileId: id, supportsAllDrives: true,
      media: { mimeType: 'application/pdf', body: Readable.from(Buffer.from(await pdf.save())) } });

    let done = false;
    if (signedOk) {
      check(await db().from('signatures').insert({
        file_id: id, name: auth.name, role: auth.role, page: page + 1, signed_at: now.toISOString()
      }));
      const roles = check(await db().from('signatures').select('role').eq('file_id', id)).map(s => s.role);
      done = roles.includes('HEAD') && roles.includes('PCQI');
      if (done) {
        const { pending, done: doneRoot } = await getRoots();
        await moveFileToMirror(id, pending, doneRoot);
      }
    }
    check(await db().from('locks').delete().eq('file_id', id));
    return Response.json({ done, editOnly: !signedOk });
  } catch (e) {
    return handleErr(e, 'บันทึกไฟล์ไม่สำเร็จ');
  }
}
