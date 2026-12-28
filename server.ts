import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { Readable } from 'node:stream';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  db,
  drive,
  lock,
  inPending,
  getRoots,
  getTrailUnder,
  getMeta,
  cacheMeta,
  moveFileToMirror,
  findUser,
  check,
  getMissingSupabaseEnv,
} from './lib/server';

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const DRIVE_SCAN_TTL = 2 * 60 * 1000;

interface DriveScanEntry {
  id: string;
  name: string;
  parentId: string;
  folderPath: string;
  modifiedTime?: string;
  bucket: 'pending' | 'completed' | 'rejected';
  date: string;
}

// แชร์ cache รายการ PDF ระหว่าง /api/dashboard และ /api/daily เพื่อลดการสแกน Drive ซ้ำซ้อน
let sharedDriveCache: { exp: number; files: DriveScanEntry[]; pendingIds: Set<string> } = {
  exp: 0,
  files: [],
  pendingIds: new Set(),
};

function invalidateDriveScanCache() {
  sharedDriveCache.exp = 0;
}

function toBangkokDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find(p => p.type === 'year')?.value;
  const m = parts.find(p => p.type === 'month')?.value;
  const day = parts.find(p => p.type === 'day')?.value;
  return y && m && day ? `${y}-${m}-${day}` : '';
}

function getFileDate(file: { name?: string | null; modifiedTime?: string | null }): string {
  const m = String(file?.name || '').match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return toBangkokDate(file?.modifiedTime || undefined);
}

function getItemYearMonth(item: { name?: string | null; modifiedTime?: string | null }) {
  const m = String(item?.name || '').match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
  if (m) return { year: m[1], month: m[2] };
  if (item?.modifiedTime) {
    const d = new Date(item.modifiedTime);
    if (!Number.isNaN(d.getTime())) {
      return {
        year: String(d.getFullYear()),
        month: String(d.getMonth() + 1).padStart(2, '0'),
      };
    }
  }
  return { year: '', month: '' };
}

async function scanAllDrivePdfs(force = false) {
  if (!force && sharedDriveCache.exp > Date.now() && sharedDriveCache.files.length > 0) {
    return sharedDriveCache;
  }
  const { pending, done, rejected } = await getRoots();
  const d = drive();

  const childFoldersByParent = new Map<string, string[]>();
  const folderInfoMap = new Map<string, { name: string; parentId: string }>();
  let fToken: string | undefined;
  for (let i = 0; i < 6; i++) {
    const { data } = await d.files.list({
      q: `mimeType='${FOLDER_MIME}' and trashed=false`,
      fields: 'nextPageToken,files(id,name,parents)',
      pageSize: 1000,
      pageToken: fToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    for (const f of data.files || []) {
      const pid = f.parents?.[0];
      if (!pid || !f.id || !f.name) continue;
      cacheMeta(f.id, f.name, f.parents || []);
      folderInfoMap.set(f.id, { name: f.name, parentId: pid });
      if (!childFoldersByParent.has(pid)) childFoldersByParent.set(pid, []);
      childFoldersByParent.get(pid)!.push(f.id);
    }
    fToken = data.nextPageToken || undefined;
    if (!fToken) break;
  }

  const buildFolderPath = (pid: string) => {
    const parts: string[] = [];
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

  const collectTree = (rootId: string, skipSet = new Set<string>()) => {
    const set = new Set<string>([rootId]);
    const q = [rootId];
    while (q.length) {
      const cur = q.shift()!;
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

  const files: DriveScanEntry[] = [];
  const pendingIds = new Set<string>();
  let pToken: string | undefined;
  for (let i = 0; i < 8; i++) {
    const { data } = await d.files.list({
      q: `mimeType='application/pdf' and trashed=false`,
      fields: 'nextPageToken,files(id,name,parents,modifiedTime)',
      pageSize: 1000,
      pageToken: pToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    for (const f of data.files || []) {
      const pid = f.parents?.[0];
      if (!pid || !f.id || !f.name) continue;
      let bucket: 'pending' | 'completed' | 'rejected' | null = null;
      if (doneFolders.has(pid)) bucket = 'completed';
      else if (rejectedFolders.has(pid)) bucket = 'rejected';
      else if (pendingFolders.has(pid)) bucket = 'pending';
      if (!bucket) continue;

      if (bucket === 'pending') pendingIds.add(f.id);
      cacheMeta(f.id, f.name, f.parents || []);
      files.push({
        id: f.id,
        name: f.name,
        parentId: pid,
        folderPath: buildFolderPath(pid),
        modifiedTime: f.modifiedTime || undefined,
        bucket,
        date: getFileDate(f),
      });
    }
    pToken = data.nextPageToken || undefined;
    if (!pToken) break;
  }

  sharedDriveCache = { exp: Date.now() + DRIVE_SCAN_TTL, files, pendingIds };
  return sharedDriveCache;
}

const sendErr = (res: Response, err: any, fallback: string) => {
  if (err?.status === 503) return res.status(503).json({ error: err.message });
  console.error(err);
  return res.status(500).json({ error: err?.message || fallback });
};

async function authFromReq(req: Request) {
  return findUser(req.get('x-username'), req.get('x-passcode'));
}

const downloadPdf = async (id: string) =>
  Buffer.from(
    (
      await drive().files.get(
        { fileId: id, alt: 'media', supportsAllDrives: true },
        { responseType: 'arraybuffer' }
      )
    ).data as ArrayBuffer
  );

async function start() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  // GET /api/health
  app.get('/api/health', async (_req, res) => {
    try {
      check(await db().from('users').select('id').limit(1));
      return res.json({ ok: true, configured: true });
    } catch (e: any) {
      if (e?.status === 503) {
        return res.json({
          ok: false,
          configured: false,
          missing: getMissingSupabaseEnv(),
          error: e.message,
        });
      }
      console.error(e);
      return res.status(500).json({ ok: false, configured: true, error: e?.message || 'error' });
    }
  });

  // POST /api/auth
  app.post('/api/auth', async (req, res) => {
    try {
      const { username, password } = req.body || {};
      const user = await findUser(String(username || '').trim(), String(password || ''));
      if (!user) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      return res.json(user);
    } catch (e) {
      return sendErr(res, e, 'ตรวจสอบผู้ใช้ไม่สำเร็จ');
    }
  });

  // GET /api/dashboard
  app.get('/api/dashboard', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });

      const sb = db();
      const [sigsRes, rejRes, driveScan] = await Promise.all([
        sb.from('signatures').select('file_id,name,role,page,signed_at').order('signed_at', { ascending: false }).limit(5000),
        sb.from('rejections').select('id', { count: 'exact', head: true }),
        scanAllDrivePdfs().catch(err => {
          console.error('pending scan error:', err?.message || err);
          return sharedDriveCache;
        }),
      ]);

      const sigs = check(sigsRes) || [];
      if (rejRes.error) throw rejRes.error;
      const rejectedCount = rejRes.count || 0;
      const pendingPdfIds = driveScan.pendingIds;
      const driveFileById = new Map((driveScan.files || []).map(f => [f.id, f]));

      const byFile = new Map<string, { roles: Set<string>; lastAt: string; lastBy: string }>();
      let mySignedCount = 0;
      const mySignedFileIds = new Set<string>();
      const signedEventKeys = new Set<string>();
      for (const s of sigs) {
        if (s.name === auth.name) {
          mySignedCount++;
          mySignedFileIds.add(s.file_id);
        }
        signedEventKeys.add(`${s.file_id}:${s.role}`);
        if (!byFile.has(s.file_id)) {
          byFile.set(s.file_id, { roles: new Set(), lastAt: s.signed_at, lastBy: s.name });
        }
        byFile.get(s.file_id)!.roles.add(s.role);
      }

      let unsignedCount = 0;
      for (const pdfId of pendingPdfIds) {
        if (!byFile.has(pdfId)) unsignedCount++;
      }

      let waitingHeadPartial = 0;
      let waitingPcqiPartial = 0;
      let completed = 0;
      const pendingItems: Array<{ id: string; roles: string[]; waitingFor: string; lastAt: string; lastBy: string }> = [];

      for (const [fileId, info] of byFile.entries()) {
        const hasHead = info.roles.has('HEAD');
        const hasPcqi = info.roles.has('PCQI');
        if (hasHead && hasPcqi) {
          completed++;
        } else if (hasHead && !hasPcqi) {
          waitingPcqiPartial++;
          pendingItems.push({ id: fileId, roles: ['HEAD'], waitingFor: 'PCQI', lastAt: info.lastAt, lastBy: info.lastBy });
        } else if (!hasHead && hasPcqi) {
          waitingHeadPartial++;
          pendingItems.push({ id: fileId, roles: ['PCQI'], waitingFor: 'HEAD', lastAt: info.lastAt, lastBy: info.lastBy });
        }
      }

      const waitingHead = unsignedCount + waitingHeadPartial;
      const waitingPcqi = unsignedCount + waitingPcqiPartial;

      const myPendingItems = pendingItems
        .filter(item => item.waitingFor === auth.role)
        .sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime());

      const topPending = myPendingItems.slice(0, 20);
      const pendingFiles = (
        await Promise.all(
          topPending.map(async item => {
            try {
              const meta = await getMeta(item.id);
              return { ...item, name: meta.name, parentId: meta.parents?.[0] || 'root' };
            } catch {
              return null;
            }
          })
        )
      ).filter(Boolean);

      // รวมประวัติการเซ็นล่าสุดเฉพาะของผู้ใช้ปัจจุบัน โดยจัดกลุ่มตามไฟล์เพื่อไม่ให้ซ้ำหน้ากัน
      const recentMap = new Map<string, {
        file_id: string;
        file_name: string;
        folder_path: string;
        doc_date: string;
        doc_status: string;
        name: string;
        role: string;
        page: number;
        pages: number[];
        signed_at: string;
      }>();
      for (const s of sigs) {
        if (s.name !== auth.name) continue;
        const key = s.file_id;
        const existing = recentMap.get(key);
        if (existing) {
          if (Number.isFinite(Number(s.page)) && !existing.pages.includes(Number(s.page))) {
            existing.pages.push(Number(s.page));
          }
          continue;
        }
        if (recentMap.size >= 15) continue;
        const df = driveFileById.get(s.file_id);
        const fileRoles = byFile.get(s.file_id)?.roles;
        const docStatus = df?.bucket === 'rejected'
          ? 'rejected'
          : (df?.bucket === 'completed' || (fileRoles?.has('HEAD') && fileRoles?.has('PCQI')))
            ? 'completed'
            : 'pending';
        recentMap.set(key, {
          file_id: s.file_id,
          file_name: df?.name || '',
          folder_path: df?.folderPath || '',
          doc_date: df?.date || toBangkokDate(s.signed_at),
          doc_status: docStatus,
          name: s.name,
          role: s.role,
          page: Number(s.page) || 1,
          pages: [Number(s.page) || 1],
          signed_at: s.signed_at,
        });
      }
      const recent = await Promise.all(
        [...recentMap.values()].map(async r => {
          let fileName = r.file_name;
          if (!fileName) {
            try {
              const meta = await getMeta(r.file_id);
              fileName = meta?.name || '';
            } catch {}
          }
          return {
            ...r,
            file_name: fileName || 'เอกสาร PDF',
            pages: [...r.pages].sort((a, b) => a - b),
          };
        })
      );

      const myPartialPending = auth.role === 'HEAD' ? waitingHeadPartial : waitingPcqiPartial;

      const nowMs = Date.now();
      const curBkk = toBangkokDate(new Date(nowMs).toISOString());
      const curYearNum = Number(curBkk.slice(0, 4)) || new Date().getFullYear();
      const curMonthNum = Number(curBkk.slice(5, 7)) || (new Date().getMonth() + 1);

      const weeklyActivity: Array<{ date: string; head: number; pcqi: number; total: number }> = [];
      const weeklyBuckets = new Map<string, { headFiles: Set<string>; pcqiFiles: Set<string>; anyFiles: Set<string> }>();
      for (let offset = 6; offset >= 0; offset--) {
        const dStr = toBangkokDate(new Date(nowMs - offset * 86_400_000).toISOString());
        if (dStr && !weeklyBuckets.has(dStr)) {
          weeklyBuckets.set(dStr, { headFiles: new Set(), pcqiFiles: new Set(), anyFiles: new Set() });
          weeklyActivity.push({ date: dStr, head: 0, pcqi: 0, total: 0 });
        }
      }

      const monthlyActivity: Array<{ date: string; head: number; pcqi: number; total: number }> = [];
      const monthBuckets = new Map<string, { headFiles: Set<string>; pcqiFiles: Set<string>; anyFiles: Set<string> }>();
      for (let offset = 5; offset >= 0; offset--) {
        const dt = new Date(Date.UTC(curYearNum, curMonthNum - 1 - offset, 15));
        const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
        if (!monthBuckets.has(ym)) {
          monthBuckets.set(ym, { headFiles: new Set(), pcqiFiles: new Set(), anyFiles: new Set() });
          monthlyActivity.push({ date: ym, head: 0, pcqi: 0, total: 0 });
        }
      }

      const yearlyActivity: Array<{ date: string; head: number; pcqi: number; total: number }> = [];
      const yearBuckets = new Map<string, { headFiles: Set<string>; pcqiFiles: Set<string>; anyFiles: Set<string> }>();
      for (let offset = 4; offset >= 0; offset--) {
        const yr = String(curYearNum - offset);
        if (!yearBuckets.has(yr)) {
          yearBuckets.set(yr, { headFiles: new Set(), pcqiFiles: new Set(), anyFiles: new Set() });
          yearlyActivity.push({ date: yr, head: 0, pcqi: 0, total: 0 });
        }
      }

      for (const s of sigs) {
        const dStr = toBangkokDate(s.signed_at);
        if (!dStr) continue;
        const targets = [
          weeklyBuckets.get(dStr),
          monthBuckets.get(dStr.slice(0, 7)),
          yearBuckets.get(dStr.slice(0, 4)),
        ];
        for (const b of targets) {
          if (!b) continue;
          b.anyFiles.add(s.file_id);
          if (s.role === 'HEAD') b.headFiles.add(s.file_id);
          else if (s.role === 'PCQI') b.pcqiFiles.add(s.file_id);
        }
      }
      for (const row of weeklyActivity) {
        const b = weeklyBuckets.get(row.date)!;
        row.head = b.headFiles.size;
        row.pcqi = b.pcqiFiles.size;
        row.total = b.anyFiles.size;
      }
      for (const row of monthlyActivity) {
        const b = monthBuckets.get(row.date)!;
        row.head = b.headFiles.size;
        row.pcqi = b.pcqiFiles.size;
        row.total = b.anyFiles.size;
      }
      for (const row of yearlyActivity) {
        const b = yearBuckets.get(row.date)!;
        row.head = b.headFiles.size;
        row.pcqi = b.pcqiFiles.size;
        row.total = b.anyFiles.size;
      }

      return res.json({
        waitingHead,
        waitingPcqi,
        waitingHeadPartial,
        waitingPcqiPartial,
        unsignedCount,
        partialPending: waitingHeadPartial + waitingPcqiPartial,
        myPartialPending,
        completed,
        rejectedCount,
        totalSignatures: sigs.length,
        mySignedCount,
        mySignedDocs: mySignedFileIds.size,
        totalSignedEvents: signedEventKeys.size,
        pendingFiles,
        recent,
        weeklyActivity,
        monthlyActivity,
        yearlyActivity,
      });
    } catch (e) {
      return sendErr(res, e, 'โหลดข้อมูลสรุปไม่สำเร็จ');
    }
  });

  // GET /api/daily
  app.get('/api/daily', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });

      const requestedDate = String(req.query.date || '');
      const force = req.query.refresh === '1';

      const [driveScan, sigsRes, rejRes] = await Promise.all([
        scanAllDrivePdfs(force),
        db().from('signatures').select('file_id,name,role,page,signed_at').order('signed_at', { ascending: false }).limit(5000),
        db().from('rejections').select('file_id,name,role,reason,rejected_at').order('rejected_at', { ascending: false }).limit(2000),
      ]);

      const sigs = check(sigsRes) || [];
      const rejs = check(rejRes) || [];

      const rolesByFile = new Map<string, Set<string>>();
      for (const s of sigs) {
        if (!rolesByFile.has(s.file_id)) rolesByFile.set(s.file_id, new Set());
        rolesByFile.get(s.file_id)!.add(s.role);
      }
      const rejByFile = new Map<string, any>();
      for (const r of rejs) {
        if (!rejByFile.has(r.file_id)) rejByFile.set(r.file_id, r);
      }

      const dayMap = new Map<string, { date: string; total: number; signedCount: number; rejectedCount: number; files: any[] }>();
      for (const f of driveScan.files) {
        if (!f.date) continue;
        if (!dayMap.has(f.date)) {
          dayMap.set(f.date, { date: f.date, total: 0, signedCount: 0, rejectedCount: 0, files: [] });
        }
        const entry = dayMap.get(f.date)!;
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
          modifiedTime: f.modifiedTime,
        });
      }

      const dates = [...dayMap.values()]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map(d => ({
          date: d.date,
          total: d.total,
          signedCount: d.signedCount,
          rejectedCount: d.rejectedCount,
        }));

      const selectedDate = requestedDate || dates[0]?.date || toBangkokDate(new Date().toISOString());
      const chosen = dayMap.get(selectedDate);
      const items = chosen ? chosen.files.sort((a, b) => a.name.localeCompare(b.name, 'th')) : [];

      return res.json({ dates, selectedDate, items });
    } catch (e) {
      return sendErr(res, e, 'โหลดรายการเอกสารรายวันไม่สำเร็จ');
    }
  });

  // GET /api/files
  app.get('/api/files', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });

      const { pending, done, rejected } = await getRoots();
      const requestedId = String(req.query.folderId || '');
      let pageToken = req.query.pageToken ? String(req.query.pageToken) : undefined;
      const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 50, 10), 100);
      const filterYear = String(req.query.year || '');
      const filterMonth = String(req.query.month || '');
      const statusParam =
        String(req.query.status || '') ||
        (req.query.hideSigned === '1' ? (auth.role === 'HEAD' ? 'wait_head' : 'wait_pcqi') : 'all');
      const status = ['all', 'wait_head', 'wait_pcqi', 'completed', 'rejected'].includes(statusParam) ? statusParam : 'all';
      const hasDateFilter = !!(filterYear || filterMonth);
      const sortMap: Record<string, string> = {
        name_asc: 'folder,name',
        name_desc: 'folder,name desc',
        date_desc: 'folder,modifiedTime desc',
        date_asc: 'folder,modifiedTime',
      };
      const sortKey = String(req.query.sort || 'name_asc');
      const orderBy = sortMap[sortKey] || sortMap.name_asc;

      const rootInfo =
        status === 'completed'
          ? { id: done, name: 'เซ็นแล้ว' }
          : status === 'rejected'
            ? { id: rejected, name: 'ไม่อนุมัติ' }
            : { id: pending, name: 'PDF' };
      const rootId = rootInfo.id;

      let currentId = requestedId || rootId;
      let trail = await getTrailUnder(currentId, rootId);
      let mirrorMissing = false;
      if (trail === null) {
        const mirrorRaw = String(req.query.mirrorPath || '');
        const segments = mirrorRaw ? mirrorRaw.split('/').map(s => s.trim()).filter(Boolean) : [];
        if (segments.length) {
          let probeId = rootId;
          const foundTrail: Array<{ id: string; name: string }> = [];
          for (const seg of segments) {
            const escaped = seg.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const { data } = await drive().files.list({
              q: `'${probeId}' in parents and mimeType='${FOLDER_MIME}' and name='${escaped}' and trashed=false`,
              fields: 'files(id,name)',
              pageSize: 1,
              supportsAllDrives: true,
              includeItemsFromAllDrives: true,
            });
            const hit = data.files?.[0];
            if (!hit || !hit.id || !hit.name) {
              mirrorMissing = true;
              break;
            }
            cacheMeta(hit.id, hit.name, [probeId]);
            foundTrail.push({ id: hit.id, name: hit.name });
            probeId = hit.id;
          }
          if (!mirrorMissing) {
            currentId = probeId;
            trail = foundTrail.slice(0, -1);
          } else {
            const fallbackBreadcrumbs = [
              { id: rootId, name: rootInfo.name },
              ...segments.map((name, idx) => ({ id: `missing_${idx}_${name}`, name })),
            ];
            return res.json({
              currentId: rootId,
              breadcrumbs: fallbackBreadcrumbs,
              folders: [],
              files: [],
              nextPageToken: null,
              mirrorMissing: true,
            });
          }
        } else {
          currentId = rootId;
          trail = [];
        }
      }

      const breadcrumbs = [{ id: rootId, name: rootInfo.name }, ...trail];
      if (currentId !== rootId) {
        const cur = await getMeta(currentId);
        breadcrumbs.push({ id: cur.id, name: cur.name });
      }

      const qParts = [`'${currentId}' in parents`, 'trashed=false'];
      if (hasDateFilter) {
        qParts.push(`mimeType='application/pdf'`);
        if (filterYear && filterMonth) {
          qParts.push(`name contains '${filterYear}${filterMonth}'`);
        } else if (filterYear) {
          qParts.push(`name contains '${filterYear}'`);
        }
      } else {
        qParts.push(`(mimeType='${FOLDER_MIME}' or mimeType='application/pdf')`);
      }
      const q = qParts.join(' and ');

      let collected: any[] = [];
      let folders: any[] = [];
      let files: any[] = [];
      let nextPageToken: string | null = null;
      const filterRole = status === 'wait_head' ? 'HEAD' : status === 'wait_pcqi' ? 'PCQI' : null;
      const needLoop = (hasDateFilter && !filterYear) || !!filterRole;

      const fetchRejectionsMap = async (ids: string[]) => {
        const rejMap = new Map<string, any>();
        if (!ids.length || status !== 'rejected') return rejMap;
        const rejs = check(await db().from('rejections').select('file_id,name,role,reason,rejected_at').in('file_id', ids));
        for (const r of rejs) {
          rejMap.set(r.file_id, { name: r.name, role: r.role, reason: r.reason || '', rejected_at: r.rejected_at });
        }
        return rejMap;
      };

      if (needLoop) {
        const maxAttempts = 12;
        for (let attempt = 0; attempt < maxAttempts && collected.length < pageSize; attempt++) {
          const { data } = await drive().files.list({
            q,
            fields: 'nextPageToken,files(id,name,mimeType,modifiedTime)',
            orderBy,
            pageSize: filterRole ? Math.min(100, Math.max(pageSize * 2, 100)) : 200,
            pageToken,
            supportsAllDrives: true,
            includeItemsFromAllDrives: true,
          });
          let batch = data.files || [];
          if (hasDateFilter && !filterYear) {
            batch = batch.filter(item => getItemYearMonth(item).month === filterMonth);
          }

          const batchFolders = batch.filter(
            i => i.mimeType === FOLDER_MIME && (!filterRole || (i.id !== done && i.id !== rejected))
          );
          const batchRawFiles = batch.filter(i => i.mimeType === 'application/pdf');

          const roleMap = new Map<string, string[]>();
          if (batchRawFiles.length) {
            const ids = batchRawFiles.map(f => f.id!).filter(Boolean);
            const sigs = check(await db().from('signatures').select('file_id,role').in('file_id', ids));
            for (const s of sigs) {
              if (!roleMap.has(s.file_id)) roleMap.set(s.file_id, []);
              roleMap.get(s.file_id)!.push(s.role);
            }
          }

          for (const f of batchFolders) {
            if (collected.length >= pageSize) break;
            cacheMeta(f.id, f.name, [currentId]);
            const item = { id: f.id, name: f.name, modifiedTime: f.modifiedTime };
            folders.push(item);
            collected.push(item);
          }
          for (const f of batchRawFiles) {
            if (collected.length >= pageSize) break;
            const roles = roleMap.get(f.id!) || [];
            if (filterRole && roles.includes(filterRole)) continue;
            cacheMeta(f.id, f.name, [currentId]);
            const item = { id: f.id, name: f.name, modifiedTime: f.modifiedTime, roles, status };
            files.push(item);
            collected.push(item);
          }

          pageToken = data.nextPageToken || undefined;
          if (!pageToken) break;
        }
        nextPageToken = collected.length > 0 ? pageToken || null : null;
      } else {
        const { data } = await drive().files.list({
          q,
          fields: 'nextPageToken,files(id,name,mimeType,modifiedTime)',
          orderBy,
          pageSize,
          pageToken,
          supportsAllDrives: true,
          includeItemsFromAllDrives: true,
        });
        collected = data.files || [];
        nextPageToken = collected.length > 0 ? data.nextPageToken || null : null;

        folders = collected
          .filter(i => i.mimeType === FOLDER_MIME)
          .map(({ id, name, modifiedTime }) => {
            cacheMeta(id, name, [currentId]);
            return { id, name, modifiedTime };
          });
        const rawFiles = collected
          .filter(i => i.mimeType === 'application/pdf')
          .map(({ id, name, modifiedTime }) => {
            cacheMeta(id, name, [currentId]);
            return { id, name, modifiedTime };
          });

        const ids = rawFiles.map(f => f.id);
        const roleMap = new Map<string, string[]>();
        if (ids.length) {
          const sigs = check(await db().from('signatures').select('file_id,role').in('file_id', ids));
          for (const s of sigs) {
            if (!roleMap.has(s.file_id)) roleMap.set(s.file_id, []);
            roleMap.get(s.file_id)!.push(s.role);
          }
        }
        const rejMap = await fetchRejectionsMap(ids);
        files = rawFiles.map(f => ({
          ...f,
          roles: roleMap.get(f.id) || [],
          rejection: rejMap.get(f.id) || null,
          status,
        }));
      }

      if (collected.length === 0) nextPageToken = null;
      return res.json({ currentId, breadcrumbs, folders, files, nextPageToken });
    } catch (e) {
      return sendErr(res, e, 'โหลดรายการไม่ได้');
    }
  });

  // GET /api/files/:id
  app.get('/api/files/:id', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const id = String(req.params.id);
      const session = req.get('x-session') || '';

      const [allowedInPending, holder, buf] = await Promise.all([
        inPending(id),
        lock(id, session, auth.name),
        downloadPdf(id),
      ]);

      if (!allowedInPending) {
        if (!holder) await db().from('locks').delete().eq('file_id', id).eq('owner', session);
        return res.status(404).json({ error: 'ไม่พบไฟล์ในโฟลเดอร์รอเซ็น' });
      }
      if (holder) return res.status(423).json({ error: `${holder} กำลังเซ็นไฟล์นี้อยู่` });
      res.setHeader('content-type', 'application/pdf');
      res.setHeader('cache-control', 'no-store');
      return res.send(buf);
    } catch (e) {
      return sendErr(res, e, 'โหลดไฟล์ไม่สำเร็จ');
    }
  });

  // PATCH /api/files/:id (ต่ออายุล็อก)
  app.patch('/api/files/:id', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const id = String(req.params.id);
      if (!(await inPending(id))) return res.status(404).json({ error: 'ไม่พบไฟล์ในโฟลเดอร์รอเซ็น' });
      const holder = await lock(id, req.get('x-session') || '', auth.name);
      return holder ? res.status(423).json({ error: `${holder} กำลังเซ็นไฟล์นี้อยู่` }) : res.json({ ok: true });
    } catch (e) {
      return sendErr(res, e, 'ต่ออายุล็อกไม่สำเร็จ');
    }
  });

  // DELETE /api/files/:id (ปลดล็อก)
  app.delete('/api/files/:id', async (req, res) => {
    try {
      if (!(await authFromReq(req))) return res.status(401).json({ error: 'ไม่มีสิทธิ์' });
      const id = String(req.params.id);
      check(await db().from('locks').delete().eq('file_id', id).eq('owner', req.get('x-session') || ''));
      return res.json({ ok: true });
    } catch (e) {
      return sendErr(res, e, 'ปลดล็อกไฟล์ไม่สำเร็จ');
    }
  });

  // POST /api/files/:id (เซ็น/แก้ไข PDF)
  app.post('/api/files/:id', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const id = String(req.params.id);
      if (!(await inPending(id))) return res.status(404).json({ error: 'ไม่พบไฟล์ในโฟลเดอร์รอเซ็น' });

      const { page, x, y, w, h, image, whiteouts = [], textBoxes = [] } = req.body || {};
      const hasSig =
        !!image?.startsWith('data:image/png') &&
        Number.isInteger(page) &&
        page >= 0 &&
        [x, y, w, h].every((n: any) => Number.isFinite(n) && n >= 0 && n <= 1);
      const validWhiteouts = Array.isArray(whiteouts)
        ? whiteouts.filter((wo: any) => Number.isInteger(wo?.page) && wo.page >= 0 && wo?.image?.startsWith('data:image/png'))
        : [];
      const validTextBoxes = Array.isArray(textBoxes)
        ? textBoxes.filter(
            (tb: any) =>
              Number.isInteger(tb?.page) &&
              tb.page >= 0 &&
              tb?.image?.startsWith('data:image/png') &&
              [tb.x, tb.y, tb.w, tb.h].every((n: any) => Number.isFinite(n) && n >= 0 && n <= 1)
          )
        : [];

      if (!hasSig && !validWhiteouts.length && !validTextBoxes.length) {
        return res.status(400).json({ error: 'ข้อมูลไม่ครบ' });
      }
      if (await lock(id, req.get('x-session') || '', auth.name)) {
        return res.status(423).json({ error: 'มีผู้อื่นกำลังเซ็นไฟล์นี้' });
      }

      const pdf = await PDFDocument.load(await downloadPdf(id));

      const drawOnPage = async (pageIdx: number, imgDataUrl: string, rx: number, ry: number, rw: number, rh: number) => {
        const p = pdf.getPages()[pageIdx];
        if (!p) return false;
        const box = p.getCropBox();
        const r = ((p.getRotation().angle % 360) + 360) % 360;
        const [vw, vh] = r % 180 ? [box.height, box.width] : [box.width, box.height];
        const at = (u: number, v: number) => {
          const [a, b] =
            r === 90
              ? [v, u]
              : r === 180
                ? [box.width - u, v]
                : r === 270
                  ? [box.width - v, box.height - u]
                  : [u, box.height - v];
          return { x: box.x + a, y: box.y + b };
        };
        const bottom = (ry + rh) * vh;
        p.drawImage(await pdf.embedPng(imgDataUrl), {
          ...at(rx * vw, bottom),
          width: rw * vw,
          height: rh * vh,
          rotate: degrees(r),
        });
        return true;
      };

      for (const wo of validWhiteouts) {
        await drawOnPage(wo.page, wo.image, 0, 0, 1, 1);
      }
      for (const tb of validTextBoxes) {
        await drawOnPage(tb.page, tb.image, tb.x, tb.y, tb.w, tb.h);
      }

      let signedOk = false;
      if (hasSig) {
        signedOk = await drawOnPage(page, image, x, y, w, h);
        if (!signedOk) return res.status(400).json({ error: 'ไม่พบหน้า' });
      }

      const now = new Date();
      await drive().files.update({
        fileId: id,
        supportsAllDrives: true,
        media: { mimeType: 'application/pdf', body: Readable.from(Buffer.from(await pdf.save())) },
      });

      let done = false;
      if (signedOk) {
        check(
          await db().from('signatures').insert({
            file_id: id,
            name: auth.name,
            role: auth.role,
            page: page + 1,
            signed_at: now.toISOString(),
          })
        );
        const roles = check(await db().from('signatures').select('role').eq('file_id', id)).map((s: any) => s.role);
        done = roles.includes('HEAD') && roles.includes('PCQI');
        if (done) {
          const { pending, done: doneRoot } = await getRoots();
          await moveFileToMirror(id, pending, doneRoot);
          invalidateDriveScanCache();
        }
      }
      check(await db().from('locks').delete().eq('file_id', id));
      return res.json({ done, editOnly: !signedOk });
    } catch (e) {
      return sendErr(res, e, 'บันทึกไฟล์ไม่สำเร็จ');
    }
  });

  // POST /api/files/:id/reject
  app.post('/api/files/:id/reject', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const id = String(req.params.id);
      if (!(await inPending(id))) return res.status(404).json({ error: 'ไม่พบไฟล์ในโฟลเดอร์รอเซ็น' });

      const { reason = '' } = req.body || {};
      if (await lock(id, req.get('x-session') || '', auth.name)) {
        return res.status(423).json({ error: 'มีผู้อื่นกำลังเซ็นไฟล์นี้' });
      }

      const now = new Date();
      check(
        await db().from('rejections').insert({
          file_id: id,
          name: auth.name,
          role: auth.role,
          reason: String(reason).trim(),
          rejected_at: now.toISOString(),
        })
      );

      const { pending, rejected } = await getRoots();
      await moveFileToMirror(id, pending, rejected);
      invalidateDriveScanCache();
      check(await db().from('locks').delete().eq('file_id', id));
      return res.json({ rejected: true });
    } catch (e) {
      return sendErr(res, e, 'ไม่อนุมัติไฟล์ไม่สำเร็จ');
    }
  });

  // POST /api/files/:id/undo
  app.post('/api/files/:id/undo', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const id = String(req.params.id);
      if (!(await inPending(id))) return res.status(404).json({ error: 'ไม่พบไฟล์ในโฟลเดอร์รอเซ็น' });
      if (await lock(id, req.get('x-session') || '', auth.name)) {
        return res.status(423).json({ error: 'มีผู้อื่นกำลังเซ็นไฟล์นี้อยู่' });
      }

      const sb = db();
      const latest = check(
        await sb
          .from('signatures')
          .select('id,name,role,signed_at')
          .eq('file_id', id)
          .order('id', { ascending: false })
          .limit(1)
          .maybeSingle()
      );
      if (!latest) return res.status(400).json({ error: 'ไฟล์นี้ยังไม่มีประวัติลายเซ็นให้ลบ' });

      const d = drive();
      const { data: revData } = await d.revisions.list({
        fileId: id,
        fields: 'revisions(id,modifiedTime,size)',
        pageSize: 50,
      });
      const revs = revData.revisions || [];
      if (revs.length < 2) {
        return res.status(400).json({
          error: 'ไม่พบเวอร์ชันก่อนหน้าใน Google Drive (กรุณาตรวจสอบประวัติเวอร์ชันบน Google Drive)',
        });
      }

      const prevRev = revs[revs.length - 2];
      const prevRes = await d.revisions.get(
        { fileId: id, revisionId: prevRev.id!, alt: 'media' },
        { responseType: 'arraybuffer' }
      );
      const prevBuf = Buffer.from(prevRes.data as ArrayBuffer);

      await d.files.update({
        fileId: id,
        supportsAllDrives: true,
        media: { mimeType: 'application/pdf', body: Readable.from(prevBuf) },
      });

      check(await sb.from('signatures').delete().eq('id', latest.id));
      check(await sb.from('locks').delete().eq('file_id', id));
      invalidateDriveScanCache();

      return res.json({ ok: true, removed: latest });
    } catch (e) {
      return sendErr(res, e, 'ยกเลิกลายเซ็นไม่สำเร็จ');
    }
  });

  // GET /api/positions
  app.get('/api/positions', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const folderId = String(req.query.folderId || 'root');
      const row = check(
        await db()
          .from('sig_positions')
          .select('presets')
          .eq('username', auth.username)
          .eq('folder_id', folderId)
          .maybeSingle()
      );
      return res.json({ presets: Array.isArray(row?.presets) ? row.presets : [] });
    } catch (e) {
      return sendErr(res, e, 'โหลดตำแหน่งที่จำไว้ไม่สำเร็จ');
    }
  });

  // PUT /api/positions
  app.put('/api/positions', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const body = req.body || {};
      const folderId = String(body.folderId || 'root');
      const raw = Array.isArray(body.presets) ? body.presets : [];
      const presets = raw.slice(0, 5).map((p: any) => ({
        page: Number(p.page) || 0,
        x: Number(p.x) || 0,
        y: Number(p.y) || 0,
        w: Number(p.w) || 0.34,
        h: Number(p.h) || 0.15,
      }));
      check(
        await db()
          .from('sig_positions')
          .upsert(
            { username: auth.username, folder_id: folderId, presets, updated_at: new Date().toISOString() },
            { onConflict: 'username,folder_id' }
          )
      );
      return res.json({ ok: true, presets });
    } catch (e) {
      return sendErr(res, e, 'บันทึกตำแหน่งไม่สำเร็จ');
    }
  });

  // PATCH /api/user/profile
  app.patch('/api/user/profile', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const body = req.body || {};
      const patch: Record<string, any> = {};

      if ('firstName' in body) patch.first_name = String(body.firstName ?? '').trim();
      if ('lastName' in body) patch.last_name = String(body.lastName ?? '').trim();
      if ('sigOpts' in body && body.sigOpts && typeof body.sigOpts === 'object') {
        const prevOpts = auth.sig_opts && typeof auth.sig_opts === 'object' ? auth.sig_opts : {};
        patch.sig_opts = { ...prevOpts, ...body.sigOpts };
      }
      if ('displayName' in body || 'autoKeywords' in body || 'autoKeyword' in body || 'pinnedItems' in body) {
        const baseOpts = patch.sig_opts || (auth.sig_opts && typeof auth.sig_opts === 'object' ? auth.sig_opts : {});
        const nextOpts = { ...baseOpts };
        if ('displayName' in body) {
          nextOpts.displayName = String(body.displayName ?? '').trim().slice(0, 80);
        }
        if ('autoKeywords' in body && Array.isArray(body.autoKeywords)) {
          nextOpts.autoKeywords = body.autoKeywords
            .map((x: any) => String(x || '').trim())
            .filter(Boolean)
            .slice(0, 30);
        }
        if ('autoKeyword' in body) {
          nextOpts.autoKeyword = String(body.autoKeyword || '').trim();
        }
        if ('pinnedItems' in body && Array.isArray(body.pinnedItems)) {
          nextOpts.pinnedItems = body.pinnedItems
            .filter((it: any) => it && typeof it === 'object' && it.id && it.name && it.type !== 'file')
            .map((it: any) => ({
              id: String(it.id),
              name: String(it.name).trim(),
              type: 'folder',
              parentId: it.parentId ? String(it.parentId) : '',
              path: it.path ? String(it.path).slice(0, 200) : '',
              status: ['all', 'wait_head', 'wait_pcqi', 'completed', 'rejected'].includes(it.status) ? it.status : 'all',
            }))
            .slice(0, 30);
        }
        patch.sig_opts = nextOpts;
      }
      if ('displayName' in body || 'firstName' in body || 'lastName' in body) {
        const nextFirst = patch.first_name ?? auth.first_name;
        const nextLast = patch.last_name ?? auth.last_name;
        const nextFull = [nextFirst, nextLast].map(s => String(s || '').trim()).filter(Boolean).join(' ');
        const nextCustom = typeof (patch.sig_opts ?? auth.sig_opts)?.displayName === 'string'
          ? (patch.sig_opts ?? auth.sig_opts).displayName.trim()
          : '';
        const resolved = nextCustom || nextFull || auth.name;
        if (resolved) patch.name = resolved;
      }
      if ('sigImage' in body) {
        const img = String(body.sigImage ?? '');
        const isJsonList = img.startsWith('[');
        if (img && !img.startsWith('data:image/') && !isJsonList) {
          return res.status(400).json({ error: 'รูปแบบรูปลายเซ็นไม่ถูกต้อง' });
        }
        if (isJsonList) {
          try {
            const parsed = JSON.parse(img);
            if (!Array.isArray(parsed) || !parsed.every((x: any) => typeof x === 'string' && x.startsWith('data:image/'))) {
              return res.status(400).json({ error: 'รูปแบบรายการลายเซ็นไม่ถูกต้อง' });
            }
            patch.sig_image = JSON.stringify(parsed.slice(0, 3));
          } catch {
            return res.status(400).json({ error: 'รูปแบบรายการลายเซ็นไม่ถูกต้อง' });
          }
        } else {
          patch.sig_image = img;
        }
      }

      if (Object.keys(patch).length === 0) {
        return res.json({ ok: true });
      }

      check(await db().from('users').update(patch).eq('username', auth.username));

      const first_name = patch.first_name ?? auth.first_name;
      const last_name = patch.last_name ?? auth.last_name;
      const fullName = [first_name, last_name].filter(Boolean).join(' ');
      const sigOpts = patch.sig_opts ?? auth.sig_opts;
      const customDisplayName = typeof sigOpts?.displayName === 'string' ? sigOpts.displayName.trim() : '';

      return res.json({
        ok: true,
        name: customDisplayName || fullName || patch.name || auth.name,
        first_name,
        last_name,
        sig_opts: sigOpts,
        sig_image: patch.sig_image ?? auth.sig_image,
      });
    } catch (e: any) {
      if (e?.status === 503) return res.status(503).json({ error: e.message });
      console.error(e);
      return res.status(500).json({
        error: 'บันทึกไม่สำเร็จ กรุณาตรวจสอบว่าได้รันคำสั่ง alter table เพิ่มคอลัมน์ใน Supabase แล้วหรือยัง',
      });
    }
  });

  // Frontend serving: Vite middleware in dev, dist static in prod
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, host: '0.0.0.0', port: 3000 },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`EasySign Drive running on http://0.0.0.0:${port}`);
  });
}

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
