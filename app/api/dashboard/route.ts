import { db, drive, getRoots, getMeta, authenticate, fail, check } from '@/lib/server';

export const dynamic = 'force-dynamic';

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const PENDING_SCAN_TTL = 2 * 60 * 1000;
let pendingScanCache = { exp: 0, ids: new Set() };

// นับไฟล์ PDF ทั้งหมดที่อยู่ใต้โฟลเดอร์รอเซ็น (cache 2 นาที เพื่อความเร็ว)
async function getPendingPdfIds() {
  if (pendingScanCache.exp > Date.now()) return pendingScanCache.ids;
  try {
    const { pending, done, rejected } = await getRoots();
    const d = drive();
    // ดึงโฟลเดอร์ทั้งหมดแบบรวดเร็ว (จำกัดไม่เกิน 3 หน้า)
    const childFoldersByParent = new Map();
    let fToken;
    for (let i = 0; i < 3; i++) {
      const { data } = await d.files.list({
        q: `mimeType='${FOLDER_MIME}' and trashed=false`,
        fields: 'nextPageToken,files(id,parents)',
        pageSize: 1000,
        pageToken: fToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true
      });
      for (const f of data.files || []) {
        const pid = f.parents?.[0];
        if (!pid) continue;
        if (!childFoldersByParent.has(pid)) childFoldersByParent.set(pid, []);
        childFoldersByParent.get(pid).push(f.id);
      }
      fToken = data.nextPageToken;
      if (!fToken) break;
    }

    // BFS หาโฟลเดอร์ทั้งหมดใต้ pending โดยข้ามโฟลเดอร์ เซ็นแล้ว และ ไม่อนุมัติ
    const excluded = new Set([done, rejected]);
    const validFolders = new Set([pending]);
    const queue = [pending];
    while (queue.length) {
      const cur = queue.shift();
      for (const cid of childFoldersByParent.get(cur) || []) {
        if (excluded.has(cid)) continue;
        if (!validFolders.has(cid)) {
          validFolders.add(cid);
          queue.push(cid);
        }
      }
    }

    // ดึง PDF ทั้งหมดในครั้งเดียว (จำกัดไม่เกิน 5 หน้า = 5,000 ไฟล์)
    const pdfIds = new Set();
    let pToken;
    for (let i = 0; i < 5; i++) {
      const { data } = await d.files.list({
        q: `mimeType='application/pdf' and trashed=false`,
        fields: 'nextPageToken,files(id,parents)',
        pageSize: 1000,
        pageToken: pToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true
      });
      for (const f of data.files || []) {
        const pid = f.parents?.[0];
        if (pid && validFolders.has(pid)) pdfIds.add(f.id);
      }
      pToken = data.nextPageToken;
      if (!pToken) break;
    }

    pendingScanCache = { exp: Date.now() + PENDING_SCAN_TTL, ids: pdfIds };
    return pdfIds;
  } catch (err) {
    console.error('pending scan error:', err?.message || err);
    return pendingScanCache.ids;
  }
}

export async function GET(req) {
  const auth = await authenticate(req);
  if (!auth) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);

  try {
    const sb = db();
    const [sigsRes, rejRes, pendingPdfIds] = await Promise.all([
      sb.from('signatures').select('file_id,name,role,page,signed_at').order('signed_at', { ascending: false }),
      sb.from('rejections').select('id', { count: 'exact', head: true }),
      getPendingPdfIds()
    ]);

    const sigs = check(sigsRes) || [];
    if (rejRes.error) throw rejRes.error;
    const rejectedCount = rejRes.count || 0;

    // จัดกลุ่มตาม file_id เพื่อนับจำนวนที่ค้างแต่ละบทบาท
    const byFile = new Map();
    let mySignedCount = 0;
    for (const s of sigs) {
      if (s.name === auth.name) mySignedCount++;
      if (!byFile.has(s.file_id)) {
        byFile.set(s.file_id, { roles: new Set(), lastAt: s.signed_at, lastBy: s.name });
      }
      byFile.get(s.file_id).roles.add(s.role);
    }

    // นับไฟล์ใหม่ที่อยู่ในโฟลเดอร์รอเซ็นและยังไม่มีใครเซ็นเลย
    let unsignedCount = 0;
    for (const pdfId of pendingPdfIds) {
      if (!byFile.has(pdfId)) unsignedCount++;
    }

    let waitingHeadPartial = 0;
    let waitingPcqiPartial = 0;
    let completed = 0;
    const pendingItems = [];

    for (const [fileId, info] of byFile.entries()) {
      const hasHead = info.roles.has('HEAD');
      const hasPcqi = info.roles.has('PCQI');
      if (hasHead && hasPcqi) {
        completed++;
      } else if (hasHead && !hasPcqi) {
        waitingPcqiPartial++;
        pendingItems.push({
          id: fileId,
          roles: ['HEAD'],
          waitingFor: 'PCQI',
          lastAt: info.lastAt,
          lastBy: info.lastBy
        });
      } else if (!hasHead && hasPcqi) {
        waitingHeadPartial++;
        pendingItems.push({
          id: fileId,
          roles: ['PCQI'],
          waitingFor: 'HEAD',
          lastAt: info.lastAt,
          lastBy: info.lastBy
        });
      }
    }

    const waitingHead = unsignedCount + waitingHeadPartial;
    const waitingPcqi = unsignedCount + waitingPcqiPartial;

    // เรียงเอาไฟล์ที่รอบทบาทของผู้ใช้ปัจจุบันขึ้นก่อน และจำกัด 20 ไฟล์เพื่อความเร็ว
    pendingItems.sort((a, b) => {
      const aMine = a.waitingFor === auth.role ? 0 : 1;
      const bMine = b.waitingFor === auth.role ? 0 : 1;
      if (aMine !== bMine) return aMine - bMine;
      return new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime();
    });

    const topPending = pendingItems.slice(0, 20);
    const pendingFiles = (
      await Promise.all(
        topPending.map(async item => {
          try {
            const meta = await getMeta(item.id);
            return {
              ...item,
              name: meta.name,
              parentId: meta.parents?.[0] || 'root'
            };
          } catch {
            // ข้ามไฟล์ที่ถูกลบหรือไม่อยู่ใน Drive แล้ว
            return null;
          }
        })
      )
    ).filter(Boolean);

    const recent = sigs.slice(0, 6).map(s => ({
      file_id: s.file_id,
      name: s.name,
      role: s.role,
      page: s.page,
      signed_at: s.signed_at
    }));

    return Response.json({
      waitingHead,
      waitingPcqi,
      waitingHeadPartial,
      waitingPcqiPartial,
      unsignedCount,
      partialPending: waitingHeadPartial + waitingPcqiPartial,
      completed,
      rejectedCount,
      totalSignatures: sigs.length,
      mySignedCount,
      pendingFiles,
      recent
    });
  } catch (e) {
    if (e?.status === 503) return fail(e.message, 503);
    console.error(e);
    return fail(e.message || 'โหลดข้อมูลสรุปไม่สำเร็จ', 500);
  }
}
