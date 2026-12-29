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
  isTransientNetworkError,
  invalidateUserCache,
  getGlobalFolderPrefs,
  saveGlobalFolderPrefs,
  getAdminPasscodeState,
  claimAdminPasscode,
  verifyAdminPasscode,
  issueAdminToken,
  verifyAdminToken,
  checkAdminRateLimit,
  recordAdminFailure,
  clearAdminFailures,
  FolderPrefItem,
  normalizeFolderPath,
  pathMatchesOrChild,
  isPathInFolderRules,
  ADMIN_TOKEN_TTL_MS,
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
  if (err?.status === 503) {
    if (err?.name === 'NetworkError') console.warn(err.message);
    return res.status(503).json({ error: err.message });
  }
  if (isTransientNetworkError(err)) {
    const message = 'ไม่สามารถเชื่อมต่อฐานข้อมูลได้ชั่วคราว (หมดเวลาการเชื่อมต่อ) กรุณาลองใหม่อีกครั้ง';
    console.warn(message, err?.cause?.code || err?.code || err?.message);
    return res.status(503).json({ error: message });
  }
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
      if (e?.name === 'ConfigError') {
        return res.json({
          ok: false,
          configured: false,
          missing: getMissingSupabaseEnv(),
          error: e.message,
        });
      }
      if (e?.status === 503 || isTransientNetworkError(e)) {
        const message = e?.status === 503
          ? e.message
          : 'ไม่สามารถเชื่อมต่อฐานข้อมูลได้ชั่วคราว (หมดเวลาการเชื่อมต่อ) กรุณาลองใหม่อีกครั้ง';
        console.warn('/api/health network timeout:', e?.cause?.code || e?.code || e?.message);
        return res.status(503).json({ ok: false, configured: true, error: message });
      }
      console.error(e);
      return res.status(500).json({ ok: false, configured: true, error: e?.message || 'error' });
    }
  });

  // POST /api/auth
  app.post('/api/auth', async (req, res) => {
    try {
      const { username, password } = req.body || {};
      const user = await findUser(String(username || '').trim(), String(password || ''), { bypassCache: true });
      if (!user) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const [folderPrefs, adminState] = await Promise.all([
        getGlobalFolderPrefs().catch(() => ({ lockedFolder: null, hiddenFolders: [], readOnlyFolders: [] })),
        getAdminPasscodeState().catch(() => ({ configured: false as const })),
      ]);
      return res.json({
        ...user,
        folderPrefs,
        adminConfigured: adminState.configured,
      });
    } catch (e) {
      return sendErr(res, e, 'ตรวจสอบผู้ใช้ไม่สำเร็จ');
    }
  });

  // GET /api/folder-prefs (การตั้งค่าโฟลเดอร์ส่วนกลางที่แอดมินจัดการ)
  app.get('/api/folder-prefs', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const [prefs, adminState] = await Promise.all([
        getGlobalFolderPrefs(),
        getAdminPasscodeState(),
      ]);
      return res.json({
        lockedFolder: prefs.lockedFolder,
        hiddenFolders: prefs.hiddenFolders,
        readOnlyFolders: prefs.readOnlyFolders,
        adminConfigured: adminState.configured,
      });
    } catch (e) {
      return sendErr(res, e, 'โหลดการตั้งค่าโฟลเดอร์ไม่สำเร็จ');
    }
  });

  // POST /api/admin/setup (ตั้งค่ารหัสผ่านแอดมินครั้งแรก เมื่อยังไม่ได้ตั้งค่า ADMIN_PASSCODE ใน env/DB)
  app.post('/api/admin/setup', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const rateKey = `admin:${auth.username}`;
      const waitSec = checkAdminRateLimit(rateKey);
      if (waitSec > 0) {
        return res.status(429).json({
          error: `ใส่รหัสผ่านผิดหลายครั้ง กรุณารอ ${waitSec} วินาทีแล้วลองใหม่`,
          retryAfter: waitSec,
        });
      }
      const passcode = String(req.body?.passcode ?? '').trim();
      if (passcode.length < 4 || passcode.length > 64) {
        return res.status(400).json({ error: 'รหัสผ่านแอดมินต้องมีความยาว 4–64 ตัวอักษร' });
      }
      const claimed = await claimAdminPasscode(passcode);
      if (!claimed.ok && claimed.alreadyConfigured) {
        return res.status(409).json({ error: 'รหัสผ่านแอดมินถูกตั้งค่าไว้แล้ว กรุณาใส่รหัสผ่านแอดมินเพื่อยืนยัน' });
      }
      clearAdminFailures(rateKey);
      const adminToken = issueAdminToken(auth.username);
      return res.json({ ok: true, adminToken, expiresInMs: ADMIN_TOKEN_TTL_MS });
    } catch (e) {
      return sendErr(res, e, 'ตั้งค่ารหัสผ่านแอดมินไม่สำเร็จ');
    }
  });

  // POST /api/admin/verify (ตรวจสอบรหัสผ่านแอดมินและออกโทเค็นชั่วคราว)
  app.post('/api/admin/verify', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const rateKey = `admin:${auth.username}`;
      const waitSec = checkAdminRateLimit(rateKey);
      if (waitSec > 0) {
        return res.status(429).json({
          error: `ใส่รหัสผ่านผิดหลายครั้ง กรุณารอ ${waitSec} วินาทีแล้วลองใหม่`,
          retryAfter: waitSec,
        });
      }
      const passcode = String(req.body?.passcode ?? '').trim();
      if (!passcode) {
        return res.status(400).json({ error: 'กรุณากรอกรหัสผ่านแอดมิน' });
      }
      const result = await verifyAdminPasscode(passcode);
      if (!result.configured) {
        return res.status(400).json({ error: 'ยังไม่ได้ตั้งค่ารหัสผ่านแอดมิน', needsSetup: true });
      }
      if (!result.valid) {
        recordAdminFailure(rateKey);
        return res.status(401).json({ error: 'รหัสผ่านแอดมินไม่ถูกต้อง' });
      }
      clearAdminFailures(rateKey);
      const adminToken = issueAdminToken(auth.username);
      return res.json({ ok: true, adminToken, expiresInMs: ADMIN_TOKEN_TTL_MS });
    } catch (e) {
      return sendErr(res, e, 'ตรวจสอบรหัสผ่านแอดมินไม่สำเร็จ');
    }
  });

  // PUT /api/admin/folder-prefs (บันทึกการล็อค/ซ่อนโฟลเดอร์ส่วนกลาง — เฉพาะผู้ยืนยันสิทธิ์แอดมิน)
  app.put('/api/admin/folder-prefs', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      if (!verifyAdminToken(req.get('x-admin-token'), auth.username)) {
        return res.status(403).json({
          error: 'สิทธิ์แอดมินหมดอายุหรือยังไม่ได้ยืนยัน กรุณาใส่รหัสผ่านแอดมินใหม่',
          adminAuthRequired: true,
        });
      }
      const body = req.body || {};
      const saved = await saveGlobalFolderPrefs({
        lockedFolder: 'lockedFolder' in body ? body.lockedFolder : null,
        hiddenFolders: Array.isArray(body.hiddenFolders) ? body.hiddenFolders : [],
        readOnlyFolders: Array.isArray(body.readOnlyFolders) ? body.readOnlyFolders : [],
      });
      return res.json({
        ok: true,
        lockedFolder: saved.lockedFolder,
        hiddenFolders: saved.hiddenFolders,
        readOnlyFolders: saved.readOnlyFolders,
      });
    } catch (e) {
      return sendErr(res, e, 'บันทึกการตั้งค่าโฟลเดอร์ไม่สำเร็จ');
    }
  });

  // GET /api/dashboard
  app.get('/api/dashboard', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });

      const sb = db();
      const [sigsRes, rejRes, driveScan, folderPrefs] = await Promise.all([
        sb.from('signatures').select('file_id,name,role,page,signed_at').order('signed_at', { ascending: false }).limit(5000),
        sb.from('rejections').select('file_id').limit(5000),
        scanAllDrivePdfs().catch(err => {
          console.error('pending scan error:', err?.message || err);
          return sharedDriveCache;
        }),
        getGlobalFolderPrefs().catch(() => ({ lockedFolder: null, hiddenFolders: [], readOnlyFolders: [] })),
      ]);

      const sigs = check(sigsRes) || [];
      const rejRows = check(rejRes) || [];
      const rejectedFileIds = new Set<string>(
        rejRows.map((r: any) => String(r?.file_id || '')).filter(Boolean)
      );
      const rejectedCount = rejectedFileIds.size;
      const pendingPdfIds = driveScan.pendingIds;
      const driveFileById = new Map((driveScan.files || []).map(f => [f.id, f]));
      const { lockedFolder, hiddenFolders, readOnlyFolders } = folderPrefs;
      const isExcludedFromPending = (entry?: DriveScanEntry | null) => {
        if (!entry) return false;
        if (lockedFolder?.path && !pathMatchesOrChild(entry.folderPath, lockedFolder.path)) return true;
        if (isPathInFolderRules(entry.parentId, entry.folderPath, hiddenFolders)) return true;
        if (isPathInFolderRules(entry.parentId, entry.folderPath, readOnlyFolders)) return true;
        return false;
      };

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
        if (byFile.has(pdfId) || rejectedFileIds.has(pdfId)) continue;
        if (isExcludedFromPending(driveFileById.get(pdfId))) continue;
        unsignedCount++;
      }

      let waitingHeadPartial = 0;
      let waitingPcqiPartial = 0;
      let completed = 0;
      const pendingItems: Array<{ id: string; roles: string[]; waitingFor: string; lastAt: string; lastBy: string }> = [];

      for (const [fileId, info] of byFile.entries()) {
        if (rejectedFileIds.has(fileId)) continue;
        const hasHead = info.roles.has('HEAD');
        const hasPcqi = info.roles.has('PCQI');
        if (hasHead && hasPcqi) {
          completed++;
          continue;
        }
        if (isExcludedFromPending(driveFileById.get(fileId))) continue;
        if (hasHead && !hasPcqi) {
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

      const curMonthStr = String(curMonthNum).padStart(2, '0');
      const daysInCurMonth = new Date(Date.UTC(curYearNum, curMonthNum, 0)).getUTCDate();

      const monthDaysActivity: Array<{ date: string; head: number; pcqi: number; total: number }> = [];
      const monthDayBuckets = new Map<string, { headFiles: Set<string>; pcqiFiles: Set<string>; anyFiles: Set<string> }>();
      for (let day = 1; day <= daysInCurMonth; day++) {
        const dStr = `${curYearNum}-${curMonthStr}-${String(day).padStart(2, '0')}`;
        monthDayBuckets.set(dStr, { headFiles: new Set(), pcqiFiles: new Set(), anyFiles: new Set() });
        monthDaysActivity.push({ date: dStr, head: 0, pcqi: 0, total: 0 });
      }

      const monthlyActivity: Array<{ date: string; head: number; pcqi: number; total: number }> = [];
      const monthBuckets = new Map<string, { headFiles: Set<string>; pcqiFiles: Set<string>; anyFiles: Set<string> }>();
      for (let month = 1; month <= 12; month++) {
        const ym = `${curYearNum}-${String(month).padStart(2, '0')}`;
        monthBuckets.set(ym, { headFiles: new Set(), pcqiFiles: new Set(), anyFiles: new Set() });
        monthlyActivity.push({ date: ym, head: 0, pcqi: 0, total: 0 });
      }

      const yearDayBuckets = new Map<string, { headFiles: Set<string>; pcqiFiles: Set<string>; anyFiles: Set<string> }>();
      const curYearPrefix = `${curYearNum}-`;

      for (const s of sigs) {
        const dStr = toBangkokDate(s.signed_at);
        if (!dStr) continue;
        if (dStr.startsWith(curYearPrefix)) {
          let yb = yearDayBuckets.get(dStr);
          if (!yb) {
            yb = { headFiles: new Set(), pcqiFiles: new Set(), anyFiles: new Set() };
            yearDayBuckets.set(dStr, yb);
          }
          yb.anyFiles.add(s.file_id);
          if (s.role === 'HEAD') yb.headFiles.add(s.file_id);
          else if (s.role === 'PCQI') yb.pcqiFiles.add(s.file_id);
        }
        const targets = [
          monthDayBuckets.get(dStr),
          monthBuckets.get(dStr.slice(0, 7)),
        ];
        for (const b of targets) {
          if (!b) continue;
          b.anyFiles.add(s.file_id);
          if (s.role === 'HEAD') b.headFiles.add(s.file_id);
          else if (s.role === 'PCQI') b.pcqiFiles.add(s.file_id);
        }
      }
      const yearDailyCounts: Record<string, { head: number; pcqi: number; total: number }> = {};
      for (const [dStr, b] of yearDayBuckets.entries()) {
        yearDailyCounts[dStr] = {
          head: b.headFiles.size,
          pcqi: b.pcqiFiles.size,
          total: b.anyFiles.size,
        };
      }
      for (const row of monthDaysActivity) {
        const b = monthDayBuckets.get(row.date)!;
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

      const headSignedDocs = completed + waitingPcqiPartial;
      const pcqiSignedDocs = completed + waitingHeadPartial;
      const totalDocs = unsignedCount + waitingHeadPartial + waitingPcqiPartial + completed + rejectedCount;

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
        headSignedDocs,
        pcqiSignedDocs,
        totalDocs,
        totalSignatures: sigs.length,
        mySignedCount,
        mySignedDocs: mySignedFileIds.size,
        totalSignedEvents: signedEventKeys.size,
        pendingFiles,
        recent,
        monthDaysActivity,
        monthlyActivity,
        yearDailyCounts,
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

      const { lockedFolder, hiddenFolders, readOnlyFolders } = await getGlobalFolderPrefs();
      const dayMap = new Map<string, { date: string; total: number; signedCount: number; rejectedCount: number; files: any[] }>();
      for (const f of driveScan.files) {
        if (!f.date) continue;
        if (lockedFolder?.path && !pathMatchesOrChild(f.folderPath, lockedFolder.path)) continue;
        if (isPathInFolderRules(f.parentId, f.folderPath, hiddenFolders)) continue;
        if (!dayMap.has(f.date)) {
          dayMap.set(f.date, { date: f.date, total: 0, signedCount: 0, rejectedCount: 0, files: [] });
        }
        const entry = dayMap.get(f.date)!;
        entry.total++;
        const roles = [...(rolesByFile.get(f.id) || [])];
        const isRejected = f.bucket === 'rejected' || rejByFile.has(f.id);
        const isCompleted = !isRejected && (f.bucket === 'completed' || (roles.includes('HEAD') && roles.includes('PCQI')));
        const isReadOnly = isPathInFolderRules(f.parentId, f.folderPath, readOnlyFolders);
        if (isRejected) entry.rejectedCount++;
        else if (isCompleted) entry.signedCount++;
        entry.files.push({
          id: f.id,
          name: f.name,
          parentId: f.parentId,
          folderPath: f.folderPath || '',
          status: isRejected ? 'rejected' : isCompleted ? 'completed' : 'pending',
          roles,
          readOnly: isReadOnly,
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

  // GET /api/pending-files
  app.get('/api/pending-files', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });

      const force = req.query.refresh === '1';
      const limit = Math.min(Math.max(Number(req.query.limit) || 1000, 1), 1000);

      const [driveScan, sigsRes, rejRes, folderPrefs] = await Promise.all([
        scanAllDrivePdfs(force).catch(err => {
          console.error('pending-files drive scan error:', err?.message || err);
          if (sharedDriveCache.files.length > 0) return sharedDriveCache;
          throw err;
        }),
        db().from('signatures').select('file_id,role').limit(5000),
        db().from('rejections').select('file_id').limit(2000),
        getGlobalFolderPrefs(),
      ]);

      const sigs = check(sigsRes) || [];
      const rejs = check(rejRes) || [];
      const { lockedFolder, hiddenFolders, readOnlyFolders } = folderPrefs;

      const rolesByFile = new Map<string, Set<string>>();
      for (const s of sigs) {
        if (!s?.file_id) continue;
        if (!rolesByFile.has(s.file_id)) rolesByFile.set(s.file_id, new Set());
        if (s.role) rolesByFile.get(s.file_id)!.add(s.role);
      }
      const rejectedIds = new Set<string>(
        rejs.map((r: any) => String(r?.file_id || '')).filter(Boolean)
      );

      const matched: Array<{
        id: string;
        name: string;
        parentId: string;
        folderPath: string;
        roles: string[];
        status: 'pending';
        modifiedTime?: string;
      }> = [];

      for (const f of driveScan.files || []) {
        if (f.bucket !== 'pending') continue;
        if (rejectedIds.has(f.id)) continue;
        if (lockedFolder?.path && !pathMatchesOrChild(f.folderPath, lockedFolder.path)) continue;
        if (isPathInFolderRules(f.parentId, f.folderPath, hiddenFolders)) continue;
        if (isPathInFolderRules(f.parentId, f.folderPath, readOnlyFolders)) continue;
        const roles = [...(rolesByFile.get(f.id) || [])];
        if (roles.includes('HEAD') && roles.includes('PCQI')) continue;
        if ((auth.role === 'HEAD' || auth.role === 'PCQI') && roles.includes(auth.role)) continue;
        matched.push({
          id: f.id,
          name: f.name,
          parentId: f.parentId,
          folderPath: f.folderPath || '',
          roles,
          status: 'pending',
          modifiedTime: f.modifiedTime,
        });
      }

      matched.sort((a, b) => {
        const aPartial = a.roles.length > 0 ? 0 : 1;
        const bPartial = b.roles.length > 0 ? 0 : 1;
        if (aPartial !== bPartial) return aPartial - bPartial;
        return a.name.localeCompare(b.name, 'th');
      });

      return res.json({
        total: matched.length,
        files: matched.slice(0, limit),
      });
    } catch (e: any) {
      console.error('GET /api/pending-files error:', e?.message || e);
      return sendErr(res, e, 'ดึงเอกสารรอตรวจไม่สำเร็จ');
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

      const wantIncludeHidden = req.query.includeHidden === '1';
      if (wantIncludeHidden && !verifyAdminToken(req.get('x-admin-token'), auth.username)) {
        return res.status(403).json({
          error: 'สิทธิ์แอดมินหมดอายุหรือยังไม่ได้ยืนยัน กรุณาใส่รหัสผ่านแอดมินใหม่',
          adminAuthRequired: true,
        });
      }
      const includeHidden = wantIncludeHidden;
      const { lockedFolder, hiddenFolders, readOnlyFolders } = includeHidden
        ? {
            lockedFolder: null as FolderPrefItem | null,
            hiddenFolders: [] as FolderPrefItem[],
            readOnlyFolders: [] as FolderPrefItem[],
          }
        : await getGlobalFolderPrefs();
      const hiddenIds = new Set(hiddenFolders.map(h => h.id));
      const hiddenPaths = hiddenFolders.map(h => h.path).filter(Boolean);

      const resolveMirrorFolder = async (segRaw: string) => {
        const segments = segRaw ? segRaw.split('/').map(s => s.trim()).filter(Boolean) : [];
        if (!segments.length) return { id: rootId, trail: [] as Array<{ id: string; name: string }>, missing: false, segments };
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
            return { id: rootId, trail: [] as Array<{ id: string; name: string }>, missing: true, segments };
          }
          cacheMeta(hit.id, hit.name, [probeId]);
          foundTrail.push({ id: hit.id, name: hit.name });
          probeId = hit.id;
        }
        return { id: probeId, trail: foundTrail.slice(0, -1), missing: false, segments };
      };

      let effectiveRootId = rootId;
      let lockedRootActive = false;
      if (lockedFolder) {
        lockedRootActive = true;
        if (rootId === pending) {
          const validLock = await getTrailUnder(lockedFolder.id, pending);
          if (validLock !== null) effectiveRootId = lockedFolder.id;
          else lockedRootActive = false;
        } else if (lockedFolder.path) {
          const resolvedLock = await resolveMirrorFolder(lockedFolder.path);
          if (resolvedLock.missing) {
            const segments = lockedFolder.path.split('/').map(s => s.trim()).filter(Boolean);
            return res.json({
              currentId: rootId,
              breadcrumbs: [{ id: `missing_lock_${rootId}`, name: lockedFolder.name || segments[segments.length - 1] || rootInfo.name }],
              folders: [],
              files: [],
              nextPageToken: null,
              mirrorMissing: true,
              lockedFolderActive: true,
            });
          }
          effectiveRootId = resolvedLock.id;
        } else {
          lockedRootActive = false;
        }
      }

      const activeRootId = lockedRootActive ? effectiveRootId : rootId;
      let currentId = requestedId || activeRootId;
      let trail = await getTrailUnder(currentId, activeRootId);
      let mirrorMissing = false;
      if (trail === null) {
        const mirrorRaw = String(req.query.mirrorPath || '');
        if (!lockedRootActive && mirrorRaw) {
          const resolved = await resolveMirrorFolder(mirrorRaw);
          if (!resolved.missing) {
            currentId = resolved.id;
            trail = resolved.trail;
          } else {
            mirrorMissing = true;
            const fallbackBreadcrumbs = [
              { id: rootId, name: rootInfo.name },
              ...resolved.segments.map((name, idx) => ({ id: `missing_${idx}_${name}`, name })),
            ];
            return res.json({
              currentId: rootId,
              breadcrumbs: fallbackBreadcrumbs,
              folders: [],
              files: [],
              nextPageToken: null,
              mirrorMissing: true,
              lockedFolderActive: false,
            });
          }
        } else {
          currentId = activeRootId;
          trail = [];
        }
      }

      const rootCrumbName = lockedRootActive && lockedFolder ? lockedFolder.name : rootInfo.name;
      const breadcrumbs = [{ id: activeRootId, name: rootCrumbName }, ...trail];
      if (currentId !== activeRootId) {
        const cur = await getMeta(currentId);
        breadcrumbs.push({ id: cur.id, name: cur.name });
      }

      const fullParentPath = lockedRootActive && lockedFolder
        ? normalizeFolderPath([lockedFolder.path, ...breadcrumbs.slice(1).map(b => b.name)].join('/'))
        : normalizeFolderPath(breadcrumbs.slice(1).map(b => b.name).join('/'));
      const isCurrentFolderHidden =
        !includeHidden &&
        (hiddenIds.has(currentId) || (fullParentPath && hiddenPaths.some(hp => pathMatchesOrChild(fullParentPath, hp))));
      if (isCurrentFolderHidden) {
        return res.json({
          currentId: activeRootId,
          breadcrumbs: [{ id: activeRootId, name: rootCrumbName }],
          folders: [],
          files: [],
          nextPageToken: null,
          lockedFolderActive: lockedRootActive,
          hiddenByAdmin: true,
        });
      }
      const isFolderHidden = (folderIdToCheck: string, folderNameToCheck: string) => {
        if (includeHidden) return false;
        if (hiddenIds.has(folderIdToCheck)) return true;
        if (!hiddenPaths.length) return false;
        const candidatePath = normalizeFolderPath([fullParentPath, folderNameToCheck].filter(Boolean).join('/'));
        return hiddenPaths.some(hp => pathMatchesOrChild(candidatePath, hp));
      };
      const isCurrentFolderReadOnly = isPathInFolderRules(currentId, fullParentPath, readOnlyFolders);
      const isSubFolderReadOnly = (folderIdToCheck: string, folderNameToCheck: string) => {
        if (!readOnlyFolders.length) return false;
        const candidatePath = normalizeFolderPath([fullParentPath, folderNameToCheck].filter(Boolean).join('/'));
        return isPathInFolderRules(folderIdToCheck, candidatePath, readOnlyFolders);
      };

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
            if (isFolderHidden(f.id, f.name)) continue;
            cacheMeta(f.id, f.name, [currentId]);
            const item = { id: f.id, name: f.name, modifiedTime: f.modifiedTime, readOnly: isSubFolderReadOnly(f.id, f.name) };
            folders.push(item);
            collected.push(item);
          }
          for (const f of batchRawFiles) {
            if (collected.length >= pageSize) break;
            const roles = roleMap.get(f.id!) || [];
            if (filterRole && roles.includes(filterRole)) continue;
            cacheMeta(f.id, f.name, [currentId]);
            const item = { id: f.id, name: f.name, modifiedTime: f.modifiedTime, roles, status, readOnly: isCurrentFolderReadOnly };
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
          .filter(i => i.mimeType === FOLDER_MIME && !isFolderHidden(i.id, i.name))
          .map(({ id, name, modifiedTime }) => {
            cacheMeta(id, name, [currentId]);
            return { id, name, modifiedTime, readOnly: isSubFolderReadOnly(id, name) };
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
          readOnly: isCurrentFolderReadOnly,
        }));
      }

      if (collected.length === 0) nextPageToken = null;
      return res.json({
        currentId,
        breadcrumbs,
        folders,
        files,
        nextPageToken,
        lockedFolderActive: lockedRootActive,
        readOnly: isCurrentFolderReadOnly,
      });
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

  const isFileReadOnly = async (fileId: string): Promise<boolean> => {
    const prefs = await getGlobalFolderPrefs().catch(() => ({ lockedFolder: null, hiddenFolders: [], readOnlyFolders: [] }));
    if (!prefs.readOnlyFolders.length) return false;
    const { pending } = await getRoots();
    const trail = await getTrailUnder(fileId, pending);
    if (trail === null) return false;
    const folderPath = normalizeFolderPath(trail.map(t => t.name).join('/'));
    const parentId = trail[trail.length - 1]?.id || pending;
    if (trail.some(t => prefs.readOnlyFolders.some(r => r.id === t.id))) return true;
    return isPathInFolderRules(parentId, folderPath, prefs.readOnlyFolders);
  };

  // POST /api/files/:id (เซ็น/แก้ไข PDF)
  app.post('/api/files/:id', async (req, res) => {
    try {
      const auth = await authFromReq(req);
      if (!auth) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      const id = String(req.params.id);
      if (!(await inPending(id))) return res.status(404).json({ error: 'ไม่พบไฟล์ในโฟลเดอร์รอเซ็น' });
      if (await isFileReadOnly(id)) {
        return res.status(403).json({ error: 'โฟลเดอร์นี้ตั้งค่าเป็นอ่านอย่างเดียว (ไม่ต้องเซ็น)' });
      }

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
      if (await isFileReadOnly(id)) {
        return res.status(403).json({ error: 'โฟลเดอร์นี้ตั้งค่าเป็นอ่านอย่างเดียว (ไม่ต้องเซ็น)' });
      }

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
        const {
          lockedFolder: _ignoreLock,
          hiddenFolders: _ignoreHidden,
          readOnlyFolders: _ignoreReadOnly,
          ...safeSigOpts
        } = body.sigOpts;
        patch.sig_opts = { ...prevOpts, ...safeSigOpts };
      }
      if (
        'displayName' in body ||
        'autoKeywords' in body ||
        'autoKeyword' in body ||
        'pinnedItems' in body ||
        'primarySigIdx' in body
      ) {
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
        if ('primarySigIdx' in body) {
          const idxNum = Number(body.primarySigIdx);
          nextOpts.primarySigIdx = Number.isInteger(idxNum) && idxNum >= 0 && idxNum <= 2 ? idxNum : 0;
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
            if (
              !Array.isArray(parsed) ||
              parsed.length > 3 ||
              !parsed.every((x: any) => typeof x === 'string' && (x === '' || x.startsWith('data:image/')))
            ) {
              return res.status(400).json({ error: 'รูปแบบรายการลายเซ็นไม่ถูกต้อง' });
            }
            const slots = [0, 1, 2].map(i => (typeof parsed[i] === 'string' && parsed[i].startsWith('data:image/') ? parsed[i] : ''));
            patch.sig_image = slots.some(Boolean) ? JSON.stringify(slots) : '';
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
      invalidateUserCache(auth.username);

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
