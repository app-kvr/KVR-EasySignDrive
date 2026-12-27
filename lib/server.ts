import { google } from 'googleapis';
import { createClient } from '@supabase/supabase-js';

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
      cachedDb = createClient(url, key);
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
    throw error;
  }
  return data;
};

export async function findUser(username, password) {
  if (!username || !password) return null;
  const user = check(
    await db()
      .from('users')
      .select('*')
      .eq('username', username)
      .eq('active', true)
      .maybeSingle()
  );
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
