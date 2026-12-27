import { drive, db, getRoots, getTrailUnder, getMeta, cacheMeta, authenticate, fail, check } from '@/lib/server';
export const dynamic = 'force-dynamic';

const FOLDER_MIME = 'application/vnd.google-apps.folder';

function getItemYearMonth(item) {
  const m = String(item?.name || '').match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
  if (m) return { year: m[1], month: m[2] };
  if (item?.modifiedTime) {
    const d = new Date(item.modifiedTime);
    if (!Number.isNaN(d.getTime())) {
      return {
        year: String(d.getFullYear()),
        month: String(d.getMonth() + 1).padStart(2, '0')
      };
    }
  }
  return { year: '', month: '' };
}

export async function GET(req) {
  try {
    const auth = await authenticate(req);
    if (!auth) return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
    const { pending, done, rejected } = await getRoots();
    const params = new URL(req.url).searchParams;
    const requestedId = params.get('folderId');
    let pageToken = params.get('pageToken') || undefined;
    const pageSize = Math.min(Math.max(Number(params.get('pageSize')) || 50, 10), 100);
    const filterYear = params.get('year') || '';
    const filterMonth = params.get('month') || '';
    const statusParam = params.get('status') || (params.get('hideSigned') === '1' ? (auth.role === 'HEAD' ? 'wait_head' : 'wait_pcqi') : 'all');
    const status = ['all', 'wait_head', 'wait_pcqi', 'completed', 'rejected'].includes(statusParam) ? statusParam : 'all';
    const hasDateFilter = !!(filterYear || filterMonth);
    const sortMap = {
      name_asc: 'folder,name',
      name_desc: 'folder,name desc',
      date_desc: 'folder,modifiedTime desc',
      date_asc: 'folder,modifiedTime'
    };
    const sortKey = params.get('sort') || 'name_asc';
    const orderBy = sortMap[sortKey] || sortMap.name_asc;

    const rootInfo = status === 'completed'
      ? { id: done, name: 'เซ็นแล้ว' }
      : status === 'rejected'
        ? { id: rejected, name: 'ไม่อนุมัติ' }
        : { id: pending, name: 'PDF' };
    const rootId = rootInfo.id;

    // กรณีสลับสถานะข้าม root (PDF ↔ เซ็นแล้ว ↔ ไม่อนุมัติ) ให้พยายามเปิดโฟลเดอร์ชื่อเดียวกันตาม path เดิม
    let currentId = requestedId || rootId;
    let trail = await getTrailUnder(currentId, rootId);
    let mirrorMissing = false;
    if (trail === null) {
      const mirrorRaw = params.get('mirrorPath') || '';
      const segments = mirrorRaw ? mirrorRaw.split('/').map(s => s.trim()).filter(Boolean) : [];
      if (segments.length) {
        let probeId = rootId;
        const foundTrail = [];
        for (const seg of segments) {
          const escaped = seg.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          const { data } = await drive().files.list({
            q: `'${probeId}' in parents and mimeType='${FOLDER_MIME}' and name='${escaped}' and trashed=false`,
            fields: 'files(id,name)',
            pageSize: 1,
            supportsAllDrives: true,
            includeItemsFromAllDrives: true
          });
          const hit = data.files?.[0];
          if (!hit) {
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
          // แสดง path เดิมไว้เป็น breadcrumb (แบบไม่มีไฟล์ในโฟลเดอร์นั้น) เพื่อไม่ให้เด้งออกจาก path ปัจจุบัน
          const fallbackBreadcrumbs = [
            { id: rootId, name: rootInfo.name },
            ...segments.map((name, idx) => ({ id: `missing_${idx}_${name}`, name }))
          ];
          return Response.json({
            currentId: rootId,
            breadcrumbs: fallbackBreadcrumbs,
            folders: [],
            files: [],
            nextPageToken: null,
            mirrorMissing: true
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

    let collected = [];
    let folders = [];
    let files = [];
    let nextPageToken = null;
    const filterRole = status === 'wait_head' ? 'HEAD' : status === 'wait_pcqi' ? 'PCQI' : null;
    const needLoop = (hasDateFilter && !filterYear) || !!filterRole;

    const fetchRejectionsMap = async ids => {
      const rejMap = new Map();
      if (!ids.length || status !== 'rejected') return rejMap;
      const rejs = check(await db().from('rejections').select('file_id,name,role,reason,rejected_at').in('file_id', ids));
      for (const r of rejs) {
        rejMap.set(r.file_id, { name: r.name, role: r.role, reason: r.reason || '', rejected_at: r.rejected_at });
      }
      return rejMap;
    };

    if (needLoop) {
      // วนดึงจนครบ pageSize รายการ (หลังกรองเดือน/ตัดไฟล์ที่บทบาทนั้นเซ็นแล้ว) หรือหมดหน้า
      const maxAttempts = 12;
      for (let attempt = 0; attempt < maxAttempts && collected.length < pageSize; attempt++) {
        const { data } = await drive().files.list({
          q,
          fields: 'nextPageToken,files(id,name,mimeType,modifiedTime)',
          orderBy,
          pageSize: filterRole ? Math.min(100, Math.max(pageSize * 2, 100)) : 200,
          pageToken,
          supportsAllDrives: true,
          includeItemsFromAllDrives: true
        });
        let batch = data.files || [];
        if (hasDateFilter && !filterYear) {
          batch = batch.filter(item => getItemYearMonth(item).month === filterMonth);
        }

        const batchFolders = batch.filter(i =>
          i.mimeType === FOLDER_MIME &&
          (!filterRole || (i.id !== done && i.id !== rejected))
        );
        const batchRawFiles = batch.filter(i => i.mimeType === 'application/pdf');

        const roleMap = new Map();
        if (batchRawFiles.length) {
          const ids = batchRawFiles.map(f => f.id);
          const sigs = check(await db().from('signatures').select('file_id,role').in('file_id', ids));
          for (const s of sigs) {
            if (!roleMap.has(s.file_id)) roleMap.set(s.file_id, []);
            roleMap.get(s.file_id).push(s.role);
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
          const roles = roleMap.get(f.id) || [];
          if (filterRole && roles.includes(filterRole)) continue;
          cacheMeta(f.id, f.name, [currentId]);
          const item = { id: f.id, name: f.name, modifiedTime: f.modifiedTime, roles, status };
          files.push(item);
          collected.push(item);
        }

        pageToken = data.nextPageToken || undefined;
        if (!pageToken) break;
      }
      nextPageToken = collected.length > 0 ? (pageToken || null) : null;
    } else {
      const { data } = await drive().files.list({
        q,
        fields: 'nextPageToken,files(id,name,mimeType,modifiedTime)',
        orderBy,
        pageSize,
        pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true
      });
      collected = data.files || [];
      nextPageToken = collected.length > 0 ? (data.nextPageToken || null) : null;

      folders = collected.filter(i => i.mimeType === FOLDER_MIME).map(({ id, name, modifiedTime }) => {
        cacheMeta(id, name, [currentId]);
        return { id, name, modifiedTime };
      });
      const rawFiles = collected.filter(i => i.mimeType === 'application/pdf').map(({ id, name, modifiedTime }) => {
        cacheMeta(id, name, [currentId]);
        return { id, name, modifiedTime };
      });

      const ids = rawFiles.map(f => f.id);
      const roleMap = new Map();
      if (ids.length) {
        const sigs = check(await db().from('signatures').select('file_id,role').in('file_id', ids));
        for (const s of sigs) {
          if (!roleMap.has(s.file_id)) roleMap.set(s.file_id, []);
          roleMap.get(s.file_id).push(s.role);
        }
      }
      const rejMap = await fetchRejectionsMap(ids);
      files = rawFiles.map(f => ({
        ...f,
        roles: roleMap.get(f.id) || [],
        rejection: rejMap.get(f.id) || null,
        status
      }));
    }

    if (collected.length === 0) nextPageToken = null;

    return Response.json({ currentId, breadcrumbs, folders, files, nextPageToken });
  } catch (e) {
    if (e?.status === 503) return fail(e.message, 503);
    console.error(e);
    return fail(e.message || 'โหลดรายการไม่ได้', 500);
  }
}
