import { db, drive, getRoots, cacheMeta, authenticate, fail, check } from '@/lib/server';

export const dynamic = 'force-dynamic';

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const DAILY_CACHE_TTL = 2 * 60 * 1000;
let driveFilesCache = { exp: 0, files: [] };

function toBangkokDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);
  const y = parts.find(p => p.type === 'year')?.value;
  const m = parts.find(p => p.type === 'month')?.value;
  const day = parts.find(p => p.type === 'day')?.value;
  return y && m && day ? `${y}-${m}-${day}` : '';
}

function getFileDate(file) {
  const m = String(file?.name || '').match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return toBangkokDate(file?.modifiedTime);
}

async function listAllDrivePdfs(force = false) {
  if (!force && driveFilesCache.exp > Date.now() && driveFilesCache.files.length > 0) {
    return driveFilesCache.files;
  }
  const { pending, done, rejected } = await getRoots();
  const d = drive();

  // ดึงโฟลเดอร์ทั้งหมดเพื่อแยกออกว่าไฟล์อยู่ใต้ pending / done / rejected และสร้างชื่อ path
  const childFoldersByParent = new Map();
  const folderInfoMap = new Map();
  let fToken;
  for (let i = 0; i < 6; i++) {
    const { data } = await d.files.list({
      q: `mimeType='${FOLDER_MIME}' and trashed=false`,
      fields: 'nextPageToken,files(id,name,parents)',
      pageSize: 1000,
      pageToken: fToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true
    });
    for (const f of data.files || []) {
      const pid = f.parents?.[0];
      if (!pid) continue;
      cacheMeta(f.id, f.name, f.parents || []);
      folderInfoMap.set(f.id, { name: f.name, parentId: pid });
      if (!childFoldersByParent.has(pid)) childFoldersByParent.set(pid, []);
      childFoldersByParent.get(pid).push(f.id);
    }
    fToken = data.nextPageToken;
    if (!fToken) break;
  }

  const buildFolderPath = pid => {
    const parts = [];
    let cur = pid;
    for (let depth = 0; depth < 12; depth++) {
      if (!cur || cur === pending || cur === done || cur === rejected) break;
      const info = folderInfoMap.get(cur);
      if (!info) break;
      parts.push(info.name);
      cur = info.parentId;
    }
    return parts.reverse().join(' / ');
  };

  const collectTree = (rootId, skipSet = new Set()) => {
    const set = new Set([rootId]);
    const q = [rootId];
    while (q.length) {
      const cur = q.shift();
      for (const cid of childFoldersByParent.get(cur) || []) {
        if (skipSet.has(cid)) continue;
        if (!set.has(cid)) {
          set.add(cid);
          q.push(cid);
        }
      }
    }
    return set;
  };

  const doneFolders = collectTree(done);
  const rejectedFolders = collectTree(rejected);
  const pendingFolders = collectTree(pending, new Set([done, rejected]));

  const files = [];
  let pToken;
  for (let i = 0; i < 8; i++) {
    const { data } = await d.files.list({
      q: `mimeType='application/pdf' and trashed=false`,
      fields: 'nextPageToken,files(id,name,parents,modifiedTime)',
      pageSize: 1000,
      pageToken: pToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true
    });
    for (const f of data.files || []) {
      const pid = f.parents?.[0];
      if (!pid) continue;
      let bucket = null;
      if (doneFolders.has(pid)) bucket = 'completed';
      else if (rejectedFolders.has(pid)) bucket = 'rejected';
      else if (pendingFolders.has(pid)) bucket = 'pending';
      if (!bucket) continue;

      cacheMeta(f.id, f.name, f.parents || []);
      files.push({
        id: f.id,
        name: f.name,
        parentId: pid,
        folderPath: buildFolderPath(pid),
        modifiedTime: f.modifiedTime,
        bucket,
        date: getFileDate(f)
      });
    }
    pToken = data.nextPageToken;
    if (!pToken) break;
  }

  driveFilesCache = { exp: Date.now() + DAILY_CACHE_TTL, files };
  return files;
}

export async function GET(req) {
  const auth = await authenticate(req);
  if (!auth) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);

  try {
    const params = new URL(req.url).searchParams;
    const requestedDate = params.get('date') || '';
    const force = params.get('refresh') === '1';

    const [allFiles, sigsRes, rejRes] = await Promise.all([
      listAllDrivePdfs(force),
      db().from('signatures').select('file_id,name,role,page,signed_at').order('signed_at', { ascending: false }).limit(5000),
      db().from('rejections').select('file_id,name,role,reason,rejected_at').order('rejected_at', { ascending: false }).limit(2000)
    ]);

    const sigs = check(sigsRes) || [];
    const rejs = check(rejRes) || [];

    const rolesByFile = new Map();
    for (const s of sigs) {
      if (!rolesByFile.has(s.file_id)) rolesByFile.set(s.file_id, new Set());
      rolesByFile.get(s.file_id).add(s.role);
    }
    const rejByFile = new Map();
    for (const r of rejs) {
      if (!rejByFile.has(r.file_id)) rejByFile.set(r.file_id, r);
    }

    // จัดกลุ่มไฟล์จาก Drive ตามวันที่ในชื่อไฟล์ (YYYYMMDD)
    const dayMap = new Map();
    for (const f of allFiles) {
      if (!f.date) continue;
      if (!dayMap.has(f.date)) {
        dayMap.set(f.date, { date: f.date, total: 0, signedCount: 0, rejectedCount: 0, files: [] });
      }
      const entry = dayMap.get(f.date);
      entry.total++;
      const roles = [...(rolesByFile.get(f.id) || [])];
      const isRejected = f.bucket === 'rejected' || rejByFile.has(f.id);
      const isCompleted = !isRejected && (f.bucket === 'completed' || (roles.includes('HEAD') && roles.includes('PCQI')));
      if (isRejected) entry.rejectedCount++;
      else if (isCompleted) entry.signedCount++;
      entry.files.push({
        id: f.id,
        name: f.name,
        parentId: f.parentId,
        folderPath: f.folderPath || '',
        status: isRejected ? 'rejected' : isCompleted ? 'completed' : 'pending',
        roles,
        rejection: rejByFile.get(f.id) || null,
        modifiedTime: f.modifiedTime
      });
    }

    const dates = [...dayMap.values()]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(d => ({
        date: d.date,
        total: d.total,
        signedCount: d.signedCount,
        rejectedCount: d.rejectedCount
      }));

    const selectedDate = requestedDate || dates[0]?.date || toBangkokDate(new Date().toISOString());
    const chosen = dayMap.get(selectedDate);
    const items = chosen
      ? chosen.files.sort((a, b) => a.name.localeCompare(b.name, 'th'))
      : [];

    return Response.json({ dates, selectedDate, items });
  } catch (e) {
    if (e?.status === 503) return fail(e.message, 503);
    console.error(e);
    return fail(e.message || 'โหลดรายการเอกสารรายวันไม่สำเร็จ', 500);
  }
}
