import crypto from 'node:crypto';
import dns from 'node:dns';
import { google } from 'googleapis';
import { createClient } from '@supabase/supabase-js';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // Ignore if unsupported in runtime
}

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const escapeQ = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

let cachedRoots = null;
let cachedDrive = null;
let cachedDb = null;
const META_TTL = 5 * 60 * 1000;
const metaCache = new Map(); // fileId -> { id, name, parents, exp }

export class ConfigError extends Error {
  status: number;
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
    this.status = 503;
  }
}

export class NetworkError extends Error {
  status: number;
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
    this.status = 503;
  }
}

const errorText = (err: any): string =>
  [
    err?.name,
    err?.code,
    err?.message,
    err?.details,
    err?.cause?.name,
    err?.cause?.code,
    err?.cause?.message,
  ]
    .filter(Boolean)
    .join(' ');

// Connect-phase failures occur before the HTTP request reaches the server, so retrying any method is safe.
const isConnectFailure = (err: any): boolean => {
  const txt = errorText(err);
  return /UND_ERR_CONNECT_TIMEOUT|ConnectTimeoutError|ECONNREFUSED|ENOTFOUND|EAI_AGAIN/i.test(txt);
};

export const isTransientNetworkError = (err: any): boolean => {
  if (isConnectFailure(err)) return true;
  const txt = errorText(err);
  return /fetch failed|ECONNRESET|ETIMEDOUT|UND_ERR_SOCKET|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT/i.test(txt);
};

const sleep = (ms: number, signal?: AbortSignal | null) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason || new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason || new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

const resilientSupabaseFetch: typeof fetch = async (input, init) => {
  const method = String(
    init?.method || (typeof input === 'object' && input !== null && 'method' in input ? (input as Request).method : 'GET')
  ).toUpperCase();
  const isIdempotent = method === 'GET' || method === 'HEAD';
  const maxAttempts = 3;

  let lastErr: any;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (init?.signal?.aborted) {
      throw init.signal.reason || new DOMException('Aborted', 'AbortError');
    }
    try {
      const res = await globalThis.fetch(input, init);
      if (isIdempotent && attempt < maxAttempts && (res.status === 502 || res.status === 503 || res.status === 504)) {
        const delay = 250 * attempt + Math.floor(Math.random() * 150);
        await sleep(delay, init?.signal);
        continue;
      }
      return res;
    } catch (err: any) {
      lastErr = err;
      if (init?.signal?.aborted || err?.name === 'AbortError') throw err;
      const canRetry = attempt < maxAttempts && (isConnectFailure(err) || (isIdempotent && isTransientNetworkError(err)));
      if (!canRetry) throw err;
      const delay = 250 * attempt + Math.floor(Math.random() * 150);
      await sleep(delay, init?.signal);
    }
  }
  throw lastErr;
};

const stripEnvQuotes = (raw?: string): string => {
  let v = String(raw ?? '').trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  return v;
};

const normalizeSupabaseUrl = (raw?: string): string => {
  let url = stripEnvQuotes(raw);
  if (!url) return '';
  if (!/^https?:\/\//i.test(url) && /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(url)) {
    url = `https://${url}`;
  }
  return url;
};

const isValidHttpUrl = (url: string): boolean => {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !!parsed.hostname;
  } catch {
    return false;
  }
};

const isValidHttpHeaderToken = (value: string): boolean => {
  if (!value) return false;
  // Must be printable ASCII (ByteString-safe) and not masked bullet/asterisk placeholders
  if (!/^[\x21-\x7E]+$/.test(value)) return false;
  if (/^\*+$/.test(value)) return false;
  return true;
};

export const getMissingSupabaseEnv = () => {
  const missing = [];
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const key = stripEnvQuotes(process.env.SUPABASE_SERVICE_KEY);
  if (!url || !isValidHttpUrl(url)) missing.push('SUPABASE_URL');
  if (!isValidHttpHeaderToken(key)) missing.push('SUPABASE_SERVICE_KEY');
  return missing;
};

export const getMissingDriveEnv = () => {
  const missing = [];
  if (!stripEnvQuotes(process.env.GOOGLE_CLIENT_EMAIL)) missing.push('GOOGLE_CLIENT_EMAIL');
  if (!stripEnvQuotes(process.env.GOOGLE_PRIVATE_KEY)) missing.push('GOOGLE_PRIVATE_KEY');
  return missing;
};

export function cacheMeta(id, name, parents) {
  metaCache.set(id, { id, name, parents, exp: Date.now() + META_TTL });
}

export async function getMeta(id) {
  const hit = metaCache.get(id);
  if (hit && hit.exp > Date.now()) return hit;
  const { data } = await drive().files.get({ fileId: id, fields: 'id,name,parents', supportsAllDrives: true });
  cacheMeta(data.id, data.name, data.parents || []);
  return metaCache.get(id);
}

export const db = () => {
  if (!cachedDb) {
    const rawUrl = stripEnvQuotes(process.env.SUPABASE_URL);
    const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
    const key = stripEnvQuotes(process.env.SUPABASE_SERVICE_KEY);
    if (rawUrl && !isValidHttpUrl(url)) {
      throw new ConfigError('ค่า SUPABASE_URL ไม่ถูกต้อง (ต้องเป็น URL ที่ขึ้นต้นด้วย https:// เช่น https://xxxx.supabase.co)');
    }
    if (key && !isValidHttpHeaderToken(key)) {
      const hasBullet = /[\u2022\u25CF\u00B7]/.test(key);
      throw new ConfigError(
        hasBullet
          ? 'ค่า SUPABASE_SERVICE_KEY ไม่ถูกต้อง (มีอักขระ • ที่คัดลอกจากช่องปิดบังรหัส กรุณาคัดลอก Service Role Key จริงจาก Supabase Dashboard)'
          : 'ค่า SUPABASE_SERVICE_KEY ไม่ถูกต้อง (ต้องเป็นตัวอักษรภาษาอังกฤษ/ตัวเลข ไม่มีช่องว่างหรืออักขระพิเศษภาษาไทย)'
      );
    }
    const missing = getMissingSupabaseEnv();
    if (missing.length) {
      throw new ConfigError(`ยังไม่ได้ตั้งค่า ${missing.join(', ')} ใน environment variables`);
    }
    try {
      cachedDb = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch: resilientSupabaseFetch },
      });
    } catch (e: any) {
      throw new ConfigError(e?.message || 'ค่า SUPABASE_URL หรือ SUPABASE_SERVICE_KEY ไม่ถูกต้อง');
    }
  }
  return cachedDb;
};
export const drive = () => {
  if (!cachedDrive) {
    const missing = getMissingDriveEnv();
    if (missing.length) {
      throw new ConfigError(`ยังไม่ได้ตั้งค่า ${missing.join(', ')} ใน environment variables`);
    }
    const email = stripEnvQuotes(process.env.GOOGLE_CLIENT_EMAIL);
    const privateKey = stripEnvQuotes(process.env.GOOGLE_PRIVATE_KEY).replace(/\\n/g, '\n');
    cachedDrive = google.drive({ version: 'v3', auth: new google.auth.JWT({
      email,
      key: privateKey,
      scopes: ['https://www.googleapis.com/auth/drive'] }) });
  }
  return cachedDrive;
};
export const fail = (msg, status = 400) => Response.json({ error: msg }, { status });
export const check = ({ error, data }) => {
  if (error) {
    const msg = String(error?.message || '');
    if (msg.includes('ByteString') || msg.includes('Invalid supabaseUrl') || msg.includes('Invalid API key')) {
      throw new ConfigError(
        'ค่า SUPABASE_SERVICE_KEY หรือ SUPABASE_URL ไม่ถูกต้อง (กรุณาคัดลอกค่าจริงจาก Supabase Dashboard โดยไม่มีอักขระ • หรือช่องว่าง)'
      );
    }
    if (isTransientNetworkError(error)) {
      throw new NetworkError('ไม่สามารถเชื่อมต่อฐานข้อมูลได้ชั่วคราว (หมดเวลาการเชื่อมต่อ) กรุณาลองใหม่อีกครั้ง');
    }
    throw error;
  }
  return data;
};

const USER_CACHE_TTL = 15 * 1000;
const userCache = new Map<string, { row: any; exp: number }>();

export function invalidateUserCache(username?: string) {
  if (username) userCache.delete(username);
  else userCache.clear();
}

export async function findUser(username, password, opts?: { bypassCache?: boolean }) {
  if (!username || !password) return null;
  let user: any;
  const cached = !opts?.bypassCache ? userCache.get(username) : undefined;
  if (cached && cached.exp > Date.now()) {
    user = cached.row;
  } else {
    user = check(
      await db()
        .from('users')
        .select('*')
        .eq('username', username)
        .eq('active', true)
        .maybeSingle()
    );
    if (user) {
      userCache.set(username, { row: user, exp: Date.now() + USER_CACHE_TTL });
    } else {
      userCache.delete(username);
    }
  }
  if (!user || user.password !== password) return null;
  if (!user.name || !['HEAD', 'PCQI'].includes(user.role)) return null;
  const fullName = [user.first_name, user.last_name].map(s => (s || '').trim()).filter(Boolean).join(' ');
  const sigOpts = user.sig_opts && typeof user.sig_opts === 'object' ? user.sig_opts : {};
  const customDisplayName = typeof sigOpts.displayName === 'string' ? sigOpts.displayName.trim() : '';
  return {
    username: user.username,
    name: customDisplayName || fullName || user.name,
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    sig_opts: sigOpts,
    sig_image: user.sig_image || '',
    role: user.role
  };
}

export async function authenticate(req) {
  return await findUser(req.headers.get('x-username'), req.headers.get('x-passcode'));
}

export async function findChildFolder(parentId, name) {
  const { data } = await drive().files.list({
    q: `'${escapeQ(parentId)}' in parents and name='${escapeQ(name)}' and mimeType='${FOLDER_MIME}' and trashed=false`,
    fields: 'files(id,name)', pageSize: 1, supportsAllDrives: true, includeItemsFromAllDrives: true
  });
  return data.files?.[0] || null;
}

export async function ensureChildFolder(parentId, name) {
  const existing = await findChildFolder(parentId, name);
  if (existing) return existing;
  const { data } = await drive().files.create({
    requestBody: { name, mimeType: FOLDER_MIME, parents: [parentId] },
    fields: 'id,name', supportsAllDrives: true
  });
  return data;
}

export async function getRoots() {
  if (process.env.FOLDER_PENDING && process.env.FOLDER_DONE && process.env.FOLDER_REJECTED) {
    return {
      pending: process.env.FOLDER_PENDING,
      done: process.env.FOLDER_DONE,
      rejected: process.env.FOLDER_REJECTED
    };
  }
  if (cachedRoots) return cachedRoots;
  const root = process.env.FOLDER_ROOT;
  if (!root && !process.env.FOLDER_PENDING) {
    throw new ConfigError('กรุณาตั้งค่า FOLDER_ROOT หรือ FOLDER_PENDING ใน environment variables');
  }
  const pending = process.env.FOLDER_PENDING || (await findChildFolder(root, 'PDF'))?.id;
  if (!pending) throw new Error('ไม่พบโฟลเดอร์ PDF ใน FOLDER_ROOT');
  const done = process.env.FOLDER_DONE || (await ensureChildFolder(pending, 'เซ็นแล้ว')).id;
  const rejected = process.env.FOLDER_REJECTED || (await ensureChildFolder(pending, 'ไม่อนุมัติ')).id;
  cachedRoots = { pending, done, rejected };
  return cachedRoots;
}

// ไล่ลำดับโฟลเดอร์แม่จาก itemId ขึ้นไปหา rootId
// คืนค่า array ของโฟลเดอร์ระหว่าง rootId กับ itemId (ไม่รวม rootId และไม่รวม itemId)
// ถ้าไม่อยู่ใต้ rootId จะคืน null
export async function getTrailUnder(itemId, rootId) {
  if (itemId === rootId) return [];
  const ancestors = [];
  let data = await getMeta(itemId);
  for (let depth = 0; depth < 12; depth++) {
    const parentId = data.parents?.[0];
    if (!parentId) return null;
    if (parentId === rootId) return ancestors.reverse();
    data = await getMeta(parentId);
    ancestors.push({ id: data.id, name: data.name });
    if (data.parents?.includes(rootId)) return ancestors.reverse();
  }
  return null;
}

// ยอมเฉพาะไฟล์ที่อยู่ใต้โฟลเดอร์รอเซ็น (รองรับโฟลเดอร์ย่อยหลายชั้น และไม่รวม เซ็นแล้ว/ไม่อนุมัติ)
export async function inPending(id) {
  const { pending, done, rejected } = await getRoots();
  const trail = await getTrailUnder(id, pending);
  if (trail === null) return false;
  if (trail.some(f => f.id === done || f.id === rejected)) return false;
  return true;
}

// ย้ายไฟล์ไปยังโฟลเดอร์ปลายทางโดยคงโครงสร้างโฟลเดอร์ย่อยเดิม (สร้างให้ถ้ายังไม่มี)
export async function moveFileToMirror(fileId, fromRootId, toRootId) {
  const d = drive();
  const { data: fileMeta } = await d.files.get({ fileId, fields: 'parents', supportsAllDrives: true });
  const directParent = fileMeta.parents?.[0];
  if (!directParent) throw new Error('ไม่พบโฟลเดอร์แม่ของไฟล์');

  const trail = await getTrailUnder(fileId, fromRootId);
  if (trail === null) throw new Error('ไฟล์ไม่ได้อยู่ในโฟลเดอร์รอเซ็น');

  let targetParentId = toRootId;
  for (const folder of trail) {
    targetParentId = (await ensureChildFolder(targetParentId, folder.name)).id;
  }

  const updated = await d.files.update({
    fileId, supportsAllDrives: true,
    addParents: targetParentId, removeParents: directParent,
    fields: 'id,name,parents'
  });
  if (updated.data?.id) {
    cacheMeta(updated.data.id, updated.data.name, updated.data.parents || [targetParentId]);
  }
}

// ล็อก 2 นาที: insert ชน primary key = มีคนถืออยู่
export async function lock(fileId, owner, name) {
  const s = db();
  check(await s.from('locks').delete().eq('file_id', fileId).lt('expires_at', new Date().toISOString()));
  const row = { file_id: fileId, owner, name, expires_at: new Date(Date.now() + 120000).toISOString() };
  const { error } = await s.from('locks').insert(row);
  if (!error) return null;
  if (error.code !== '23505') throw error;
  const mine = check(await s.from('locks').update(row).eq('file_id', fileId).eq('owner', owner).select());
  if (mine.length) return null;
  return check(await s.from('locks').select('name').eq('file_id', fileId).maybeSingle())?.name || 'ผู้ใช้อื่น';
}

export interface FolderPrefItem {
  id: string;
  name: string;
  path: string;
}

export interface GlobalFolderPrefs {
  lockedFolder: FolderPrefItem | null;
  hiddenFolders: FolderPrefItem[];
  readOnlyFolders: FolderPrefItem[];
}

export function normalizeFolderPath(raw?: string | null): string {
  return String(raw || '')
    .split('/')
    .map(s => s.trim())
    .filter(Boolean)
    .join(' / ');
}

export function pathMatchesOrChild(targetPath: string, rulePath: string): boolean {
  const t = normalizeFolderPath(targetPath);
  const r = normalizeFolderPath(rulePath);
  if (!t || !r) return false;
  return t === r || t.startsWith(`${r} / `);
}

export function isPathInFolderRules(
  folderId: string | null | undefined,
  targetPath: string | null | undefined,
  rules: FolderPrefItem[]
): boolean {
  if (!rules.length) return false;
  const fid = String(folderId || '');
  const tp = normalizeFolderPath(targetPath);
  return rules.some(r => {
    if (fid && r.id === fid) return true;
    return !!(tp && r.path && pathMatchesOrChild(tp, r.path));
  });
}

export function sanitizeFolderPrefItem(raw: any): FolderPrefItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim().slice(0, 128);
  const name = String(raw.name || '').trim().slice(0, 120);
  if (!id || !name) return null;
  const path = normalizeFolderPath(raw.path || name).slice(0, 300);
  return { id, name, path };
}

export function normalizeGlobalFolderPrefs(raw: any): GlobalFolderPrefs {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const lockedFolder = sanitizeFolderPrefItem(obj.lockedFolder);

  const rawHidden = Array.isArray(obj.hiddenFolders) ? obj.hiddenFolders : [];
  const seenHidden = new Set<string>();
  const hiddenFolders: FolderPrefItem[] = [];
  const hiddenPaths = new Set<string>();
  for (const h of rawHidden) {
    const item = sanitizeFolderPrefItem(h);
    if (!item || seenHidden.has(item.id)) continue;
    if (lockedFolder && (item.id === lockedFolder.id || (item.path && lockedFolder.path && item.path === lockedFolder.path))) {
      continue;
    }
    seenHidden.add(item.id);
    if (item.path) hiddenPaths.add(item.path);
    hiddenFolders.push(item);
    if (hiddenFolders.length >= 50) break;
  }

  const rawReadOnly = Array.isArray(obj.readOnlyFolders) ? obj.readOnlyFolders : [];
  const seenReadOnly = new Set<string>();
  const readOnlyFolders: FolderPrefItem[] = [];
  for (const ro of rawReadOnly) {
    const item = sanitizeFolderPrefItem(ro);
    if (!item || seenReadOnly.has(item.id)) continue;
    // โหมด อ่าน และ ซ่อน ต้องไม่ซ้ำกันในโฟลเดอร์เดียวกัน (ซ่อนชนะถ้าชนกัน)
    if (seenHidden.has(item.id) || (item.path && hiddenPaths.has(item.path))) {
      continue;
    }
    seenReadOnly.add(item.id);
    readOnlyFolders.push(item);
    if (readOnlyFolders.length >= 50) break;
  }

  return { lockedFolder, hiddenFolders, readOnlyFolders };
}

export const GLOBAL_PREFS_USER = '__global__';
const GLOBAL_PREFS_KEY = '__folder_prefs__';
const ADMIN_AUTH_KEY = '__admin_auth__';
const GLOBAL_PREFS_TTL = 15 * 1000;
let globalFolderPrefsCache: { data: GlobalFolderPrefs; exp: number } | null = null;

export async function getGlobalFolderPrefs(force = false): Promise<GlobalFolderPrefs> {
  if (!force && globalFolderPrefsCache && globalFolderPrefsCache.exp > Date.now()) {
    return globalFolderPrefsCache.data;
  }
  const row = check(
    await db()
      .from('sig_positions')
      .select('presets')
      .eq('username', GLOBAL_PREFS_USER)
      .eq('folder_id', GLOBAL_PREFS_KEY)
      .maybeSingle()
  );
  const data = normalizeGlobalFolderPrefs(row?.presets);
  globalFolderPrefsCache = { data, exp: Date.now() + GLOBAL_PREFS_TTL };
  return data;
}

export async function saveGlobalFolderPrefs(raw: {
  lockedFolder?: any;
  hiddenFolders?: any;
  readOnlyFolders?: any;
}): Promise<GlobalFolderPrefs> {
  const normalized = normalizeGlobalFolderPrefs(raw);
  check(
    await db()
      .from('sig_positions')
      .upsert(
        {
          username: GLOBAL_PREFS_USER,
          folder_id: GLOBAL_PREFS_KEY,
          presets: normalized,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'username,folder_id' }
      )
  );
  globalFolderPrefsCache = { data: normalized, exp: Date.now() + GLOBAL_PREFS_TTL };
  return normalized;
}

const ADMIN_TOKEN_SECRET = stripEnvQuotes(process.env.ADMIN_SESSION_SECRET) || crypto.randomBytes(32).toString('hex');
export const ADMIN_TOKEN_TTL_MS = 30 * 60 * 1000;

function scryptHashPasscode(passcode: string, saltHex?: string) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length === 0 || aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function verifyEnvPasscode(input: string, configured: string): boolean {
  const a = crypto.createHash('sha256').update(input, 'utf8').digest();
  const b = crypto.createHash('sha256').update(configured, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

export async function getAdminPasscodeState(): Promise<
  | { configured: true; source: 'env'; envPasscode: string }
  | { configured: true; source: 'claimed'; salt: string; hash: string }
  | { configured: false; source: 'none' }
> {
  const envPasscode = stripEnvQuotes(process.env.ADMIN_PASSCODE);
  if (envPasscode) {
    return { configured: true, source: 'env', envPasscode };
  }
  const row = check(
    await db()
      .from('sig_positions')
      .select('presets')
      .eq('username', GLOBAL_PREFS_USER)
      .eq('folder_id', ADMIN_AUTH_KEY)
      .maybeSingle()
  );
  const rec = row?.presets;
  if (rec && typeof rec === 'object' && typeof rec.salt === 'string' && typeof rec.hash === 'string' && rec.salt && rec.hash) {
    return { configured: true, source: 'claimed', salt: rec.salt, hash: rec.hash };
  }
  return { configured: false, source: 'none' };
}

export async function claimAdminPasscode(passcode: string): Promise<{ ok: boolean; alreadyConfigured?: boolean }> {
  const state = await getAdminPasscodeState();
  if (state.configured) {
    return { ok: false, alreadyConfigured: true };
  }
  const { salt, hash } = scryptHashPasscode(passcode);
  const { error } = await db()
    .from('sig_positions')
    .insert({
      username: GLOBAL_PREFS_USER,
      folder_id: ADMIN_AUTH_KEY,
      presets: { salt, hash },
      updated_at: new Date().toISOString(),
    });
  if (error) {
    if (error.code === '23505') return { ok: false, alreadyConfigured: true };
    throw error;
  }
  return { ok: true };
}

export async function verifyAdminPasscode(passcode: string): Promise<{ valid: boolean; configured: boolean }> {
  const state = await getAdminPasscodeState();
  if (!state.configured) return { valid: false, configured: false };
  if (state.source === 'env') {
    return { valid: verifyEnvPasscode(passcode, state.envPasscode), configured: true };
  }
  const { hash } = scryptHashPasscode(passcode, state.salt);
  return { valid: timingSafeHexEqual(hash, state.hash), configured: true };
}

export function issueAdminToken(username: string): string {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Date.now() + ADMIN_TOKEN_TTL_MS }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string | undefined, username: string): boolean {
  if (!token || !username) return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return false;
  const expectedSig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed?.u === username && Number(parsed?.exp) > Date.now();
  } catch {
    return false;
  }
}

const adminAttemptMap = new Map<string, { count: number; lockUntil: number }>();

export function checkAdminRateLimit(key: string): number {
  const rec = adminAttemptMap.get(key);
  if (!rec) return 0;
  if (rec.lockUntil > Date.now()) {
    return Math.ceil((rec.lockUntil - Date.now()) / 1000);
  }
  if (rec.lockUntil > 0) adminAttemptMap.delete(key);
  return 0;
}

export function recordAdminFailure(key: string) {
  const prev = adminAttemptMap.get(key);
  const count = (prev?.count || 0) + 1;
  const lockUntil = count >= 5 ? Date.now() + 5 * 60 * 1000 : 0;
  adminAttemptMap.set(key, { count, lockUntil });
}

export function clearAdminFailures(key: string) {
  adminAttemptMap.delete(key);
}
