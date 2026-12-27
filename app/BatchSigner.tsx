'use client';
import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import SignatureModal from './SignatureModal';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

const ROLES = { HEAD: 'หัวหน้าแผนก', PCQI: 'PCQI' };
const primaryBtn = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.98] text-white font-medium px-3.5 h-10 text-xs sm:text-sm shadow-sm disabled:opacity-40 whitespace-nowrap';
const ghostBtn = 'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 font-medium px-3 h-10 text-xs sm:text-sm disabled:opacity-40 whitespace-nowrap';
const dangerBtn = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-medium px-3.5 h-10 text-xs sm:text-sm shadow-sm disabled:opacity-40 whitespace-nowrap';
const modalWrap = 'fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-4';
const modalCard = 'bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3 w-full max-w-sm';

const loadImg = (src: string): Promise<HTMLImageElement> => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

const DEFAULT_OPTS = {
  showName: false,
  firstName: '',
  lastName: '',
  nameParens: false,
  showRole: false,
  showDate: false,
  beYear: false,
  showTime: false,
  extraText: '',
  fontSize: 28
};

function loadOpts(user: any) {
  let saved: Record<string, any> = {};
  try {
    const raw = localStorage.getItem('sigOpts');
    if (raw) saved = JSON.parse(raw);
  } catch {}
  const dbOpts = user?.sig_opts && typeof user.sig_opts === 'object' ? user.sig_opts : {};
  return {
    ...DEFAULT_OPTS,
    ...saved,
    ...dbOpts,
    firstName: user?.first_name ?? dbOpts.firstName ?? saved.firstName ?? '',
    lastName: user?.last_name ?? dbOpts.lastName ?? saved.lastName ?? ''
  };
}

function parseSigList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(x => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 3);
  const str = String(raw);
  if (str.startsWith('[')) {
    try {
      const arr = JSON.parse(str);
      if (Array.isArray(arr)) return arr.filter(x => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 3);
    } catch {}
  }
  return str.startsWith('data:image/') ? [str] : [];
}

function loadSavedSigList(user) {
  const fromDb = parseSigList(user?.sig_image);
  if (fromDb.length) return fromDb;
  try {
    const localList = parseSigList(localStorage.getItem('sigList'));
    if (localList.length) return localList;
    return parseSigList(localStorage.getItem('sig') || sessionStorage.getItem('sig'));
  } catch {
    return [];
  }
}

const POS_KEY = 'sigPosHistory';
function loadPosPresets(folderId) {
  try {
    const all = JSON.parse(localStorage.getItem(POS_KEY) || '{}');
    const list = all[folderId || 'root'];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function savePosPreset(folderId, pos) {
  if (!pos) return [];
  const key = folderId || 'root';
  const entry = {
    page: pos.page,
    x: +pos.x.toFixed(4),
    y: +pos.y.toFixed(4),
    w: +pos.w.toFixed(4),
    h: +pos.h.toFixed(4)
  };
  const same = (a, b) =>
    a.page === b.page &&
    Math.abs(a.x - b.x) < 0.02 &&
    Math.abs(a.y - b.y) < 0.02 &&
    Math.abs(a.w - b.w) < 0.02;
  try {
    const all = JSON.parse(localStorage.getItem(POS_KEY) || '{}');
    const prev = Array.isArray(all[key]) ? all[key] : [];
    const next = [entry, ...prev.filter(item => !same(item, entry))].slice(0, 5);
    all[key] = next;
    localStorage.setItem(POS_KEY, JSON.stringify(all));
    return next;
  } catch {
    return [entry];
  }
}

function buildLines(user, opts) {
  const lines = [];
  const fullName = [opts.firstName, opts.lastName].map(s => (s || '').trim()).filter(Boolean).join(' ');
  const displayName = fullName || user.name;
  if (opts.showName && displayName) lines.push(opts.nameParens ? `(${displayName})` : displayName);
  if (opts.showRole) lines.push(ROLES[user.role] || user.role);
  const now = new Date();
  const datePart = opts.showDate
    ? now.toLocaleDateString(opts.beYear ? 'th-TH' : 'en-GB', {
        timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', year: 'numeric'
      })
    : '';
  const timePart = opts.showTime
    ? now.toLocaleTimeString('th-TH', {
        timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false
      }) + ' น.'
    : '';
  if (datePart && timePart) lines.push(`${datePart} ${timePart}`);
  else if (datePart) lines.push(datePart);
  else if (timePart) lines.push(timePart);
  if (opts.extraText?.trim()) lines.push(opts.extraText.trim());
  return lines;
}

async function compose(sig, user, opts) {
  const img = await loadImg(sig), c = document.createElement('canvas');
  const lines = buildLines(user, opts);
  const fs = Number(opts.fontSize) || 28;
  const lineH = Math.round(fs * 1.3);
  const sigAreaH = 220;
  const padBottom = lines.length ? 12 : 0;
  c.width = 600;
  c.height = sigAreaH + lines.length * lineH + padBottom;
  const g = c.getContext('2d'), k = Math.min(600 / img.width, (sigAreaH - 10) / img.height);
  g.drawImage(img, (600 - img.width * k) / 2, (sigAreaH - img.height * k) / 2, img.width * k, img.height * k);
  if (lines.length) {
    g.font = `${fs}px sans-serif`;
    g.fillStyle = '#0b2a6f';
    g.textAlign = 'center';
    lines.forEach((text, i) => g.fillText(text, 300, sigAreaH + fs + i * lineH - 4, 590));
  }
  return { url: c.toDataURL('image/png'), aspect: c.width / c.height };
}

function BatchPage({ doc, n, width, onPlace, children }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [visible, setVisible] = useState(n < 2);
  const [rendered, setRendered] = useState(false);
  const [h, setH] = useState(width * 1.414);

  useEffect(() => {
    if (visible) return;
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setVisible(true); io.disconnect(); }
    }, { rootMargin: '500px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let task, dead;
    setRendered(false);
    doc.getPage(n + 1).then(p => {
      if (dead) return;
      const baseVp = p.getViewport({ scale: 1 });
      const vp = p.getViewport({ scale: width / baseVp.width });
      const d = Math.min(window.devicePixelRatio || 1, 1.75);
      const c = canvasRef.current;
      if (!c) return;
      c.width = Math.round(vp.width * d);
      c.height = Math.round(vp.height * d);
      setH(vp.height);
      task = p.render({ canvasContext: c.getContext('2d'), viewport: vp, transform: [d, 0, 0, d, 0, 0] });
      task.promise.then(() => { if (!dead) setRendered(true); }).catch(() => {});
    });
    return () => { dead = true; task?.cancel(); };
  }, [doc, n, width, visible]);

  return (
    <div
      ref={wrapRef}
      className="relative mx-auto mb-3 bg-white rounded-lg overflow-hidden shadow-md border border-slate-200/80"
      style={{ width, height: h }}
      onClick={e => {
        const r = e.currentTarget.getBoundingClientRect();
        onPlace(e.clientX - r.left, e.clientY - r.top, width, h);
      }}
    >
      {!rendered && (
        <div className="absolute inset-0 grid place-items-center bg-slate-50/70 text-xs text-slate-400 pointer-events-none">
          หน้า {n + 1}
        </div>
      )}
      <canvas ref={canvasRef} style={{ width, height: h }} className="block" />
      {children}
    </div>
  );
}

function BatchTransformBox({ x, y, w, h, aspectRatio, selected, onSelect, onChange, children }) {
  const wrapRef = useRef(null);
  const [pw, setPw] = useState(0);
  const [ph, setPh] = useState(0);
  const [draft, setDraft] = useState(null);
  const draftRef = useRef(null);
  const gestureRef = useRef(null);

  const commitDraft = next => { draftRef.current = next; setDraft(next); };

  useEffect(() => {
    const parent = wrapRef.current?.parentElement;
    if (!parent) return;
    const sync = () => { setPw(parent.clientWidth); setPh(parent.clientHeight); };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  const cur = draft || { x, y, w, h };

  const startDrag = e => {
    if (e.button > 0) return;
    e.stopPropagation();
    onSelect?.();
    if (!pw || !ph) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const startH = (w * pw / aspectRatio) / ph;
    const init = { x, y, w, h: startH };
    gestureRef.current = { mode: 'drag', startX: e.clientX, startY: e.clientY, orig: init };
    commitDraft(init);
  };

  const startResize = corner => e => {
    if (e.button > 0) return;
    e.stopPropagation();
    onSelect?.();
    if (!pw || !ph) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const startH = (w * pw / aspectRatio) / ph;
    const init = { x, y, w, h: startH };
    gestureRef.current = { mode: 'resize', corner, startX: e.clientX, startY: e.clientY, orig: init };
    commitDraft(init);
  };

  const onMove = e => {
    const g = gestureRef.current;
    if (!g || !pw || !ph) return;
    e.stopPropagation();
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const o = g.orig;
    if (g.mode === 'drag') {
      commitDraft({
        x: Math.max(0, Math.min(1 - o.w, o.x + dx / pw)),
        y: Math.max(0, Math.min(1 - o.h, o.y + dy / ph)),
        w: o.w,
        h: o.h
      });
      return;
    }
    const origL = o.x * pw;
    const origT = o.y * ph;
    const origR = origL + o.w * pw;
    const origB = origT + o.h * ph;
    const isLeft = g.corner.includes('l');
    const isTop = g.corner.includes('t');
    const rawW = (origR - origL) + (isLeft ? -dx : dx);
    const rawH = (origB - origT) + (isTop ? -dy : dy);
    const targetW = Math.abs(dx) >= Math.abs(dy * aspectRatio) ? rawW : rawH * aspectRatio;
    const maxW = isLeft ? origR : pw - origL;
    const maxH = isTop ? origB : ph - origT;
    const newW = Math.max(Math.min(48, pw), Math.min(maxW, maxH * aspectRatio, targetW));
    const newH = newW / aspectRatio;
    const newL = isLeft ? origR - newW : origL;
    const newT = isTop ? origB - newH : origT;
    commitDraft({
      x: Math.max(0, Math.min(1, newL / pw)),
      y: Math.max(0, Math.min(1, newT / ph)),
      w: Math.max(0, Math.min(1, newW / pw)),
      h: Math.max(0, Math.min(1, newH / ph))
    });
  };

  const onEnd = e => {
    if (!gestureRef.current) return;
    e.stopPropagation();
    const finalDraft = draftRef.current;
    gestureRef.current = null;
    draftRef.current = null;
    setDraft(null);
    if (finalDraft) onChange?.(finalDraft);
  };

  const widthPx = cur.w * pw;
  const heightPx = widthPx / aspectRatio;
  const corners = [
    ['tl', '-top-3.5 -left-3.5 cursor-nwse-resize'],
    ['tr', '-top-3.5 -right-3.5 cursor-nesw-resize'],
    ['bl', '-bottom-3.5 -left-3.5 cursor-nesw-resize'],
    ['br', '-bottom-3.5 -right-3.5 cursor-nwse-resize']
  ];

  return (
    <div ref={wrapRef} className="absolute inset-0 pointer-events-none">
      {pw > 0 && ph > 0 && (
        <div
          style={{ left: cur.x * pw, top: cur.y * ph, width: widthPx, height: heightPx, touchAction: 'none' }}
          className={`absolute rounded-md border-2 select-none pointer-events-auto cursor-move ${
            selected ? 'z-10 border-dashed border-teal-600 bg-teal-50/15' : 'border-transparent hover:border-teal-300/70'
          }`}
          onPointerDown={startDrag}
          onPointerMove={onMove}
          onPointerUp={onEnd}
          onPointerCancel={onEnd}
          onClick={e => e.stopPropagation()}
        >
          {children}
          {selected && corners.map(([id, posCls]) => (
            <button
              key={id}
              type="button"
              aria-label="ปรับขนาด"
              style={{ touchAction: 'none' }}
              className={`absolute ${posCls} w-7 h-7 flex items-center justify-center bg-transparent border-0 p-0`}
              onPointerDown={startResize(id)}
              onPointerMove={onMove}
              onPointerUp={onEnd}
              onPointerCancel={onEnd}
              onClick={e => e.stopPropagation()}
            >
              <span className="w-3.5 h-3.5 rounded-full bg-teal-600 border-2 border-white shadow-sm block pointer-events-none" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BatchSigner({ files, folderId = 'root', user, onUserUpdate, onClose }) {
  const [idx, setIdx] = useState(0);
  const [doc, setDoc] = useState(null);
  const [docLoading, setDocLoading] = useState(true);
  const [docError, setDocError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [base, setBase] = useState(0);
  const [sigList, setSigList] = useState(() => loadSavedSigList(user));
  const [sig, setSig] = useState(() => loadSavedSigList(user)[0] || null);
  const [opts] = useState(() => loadOpts(user));
  const [stamp, setStamp] = useState(null);
  const [aspect, setAspect] = useState(2);
  const [padOpen, setPadOpen] = useState(false);
  const [presets, setPresets] = useState(() => loadPosPresets(folderId));
  const [boxes, setBoxes] = useState({}); // fileId -> { page, x, y, w, h }
  const [statuses, setStatuses] = useState({}); // fileId -> 'saved' | 'error'
  const [errors, setErrors] = useState({}); // fileId -> message
  const [sigSelected, setSigSelected] = useState(true);
  const [msg, setMsg] = useState('');
  const [savingAll, setSavingAll] = useState(false);
  const [saveConfirm, setSaveConfirm] = useState(false);
  const [backConfirm, setBackConfirm] = useState(false);
  const [resultModal, setResultModal] = useState(null); // { okCount, failList }

  const viewerRef = useRef(null);
  const docCacheRef = useRef(new Map());
  const lockedIdsRef = useRef(new Set());
  const headers = { 'x-username': user.username, 'x-passcode': user.password, 'x-session': user.session };
  const currentFile = files[idx];
  const currentBox = currentFile ? boxes[currentFile.id] : null;
  const placedFiles = files.filter(f => boxes[f.id] && statuses[f.id] !== 'saved');

  useEffect(() => {
    if (!sig) return;
    compose(sig, user, opts).then(res => { setStamp(res.url); setAspect(res.aspect); });
  }, [sig, opts]);

  useEffect(() => {
    const calcBase = () => {
      const vw = viewerRef.current?.clientWidth || window.innerWidth;
      const vh = viewerRef.current?.clientHeight || Math.max(240, window.innerHeight - 240);
      return Math.max(200, Math.round(Math.min(vw - 20, (vh - 20) * 0.707)));
    };
    setBase(calcBase());
    const onResize = () => setBase(calcBase());
    window.addEventListener('resize', onResize);

    // โหลดตำแหน่งเดิมจาก Supabase
    fetch(`/api/positions?folderId=${encodeURIComponent(folderId || 'root')}`, { headers })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (Array.isArray(d?.presets)) setPresets(d.presets); })
      .catch(() => {});

    // ต่ออายุล็อกทุกไฟล์ที่เปิดอยู่
    const beat = setInterval(() => {
      lockedIdsRef.current.forEach(fid => {
        fetch(`/api/files/${fid}`, { method: 'PATCH', headers }).catch(() => {});
      });
    }, 45000);

    return () => {
      window.removeEventListener('resize', onResize);
      clearInterval(beat);
    };
  }, []);

  const loadFileDoc = async fileObj => {
    if (!fileObj) return null;
    if (docCacheRef.current.has(fileObj.id)) return docCacheRef.current.get(fileObj.id);
    const r = await fetch(`/api/files/${fileObj.id}`, { headers });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      throw new Error(d.error || 'เปิดไฟล์ไม่ได้');
    }
    lockedIdsRef.current.add(fileObj.id);
    const loaded = await pdfjs.getDocument({ data: await r.arrayBuffer() }).promise;
    docCacheRef.current.set(fileObj.id, loaded);
    return loaded;
  };

  useEffect(() => {
    if (!currentFile) return;
    let dead = false;
    setDocError('');
    const cached = docCacheRef.current.get(currentFile.id);
    if (cached) {
      setDoc(cached);
      setDocLoading(false);
    } else {
      setDoc(null);
      setDocLoading(true);
      loadFileDoc(currentFile)
        .then(loaded => {
          if (dead) return;
          setDoc(loaded);
          setDocLoading(false);
        })
        .catch(err => {
          if (dead) return;
          setDocError(err.message || 'เปิดไฟล์ไม่ได้');
          setDocLoading(false);
        });
    }
    // Prefetch ไฟล์ถัดไปในพื้นหลังเพื่อให้กดสลับแล้วขึ้นทันที
    const nextFile = files[idx + 1];
    if (nextFile && !docCacheRef.current.has(nextFile.id)) {
      loadFileDoc(nextFile).catch(() => {});
    }
    return () => { dead = true; };
  }, [currentFile?.id]);

  const releaseAllLocks = async () => {
    const ids = [...lockedIdsRef.current];
    lockedIdsRef.current.clear();
    await Promise.all(ids.map(fid => fetch(`/api/files/${fid}`, { method: 'DELETE', headers }).catch(() => {})));
  };

  const handleClose = async (summaryMsg?: string) => {
    setBackConfirm(false);
    await releaseAllLocks();
    onClose(summaryMsg);
  };

  const requestClose = () => {
    if (placedFiles.length > 0 && !resultModal) {
      setBackConfirm(true);
      return;
    }
    handleClose();
  };

  const handleSaveNewSig = s => {
    const nextList = [s, ...sigList.filter(x => x !== s)].slice(0, 3);
    const serialized = JSON.stringify(nextList);
    setSigList(nextList);
    setSig(s);
    setPadOpen(false);
    try {
      localStorage.setItem('sigList', serialized);
      localStorage.setItem('sig', s);
      sessionStorage.setItem('sig', s);
    } catch {}
    fetch('/api/user/profile', {
      method: 'PATCH',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ sigImage: serialized })
    })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.ok) onUserUpdate?.({ sig_image: serialized }); })
      .catch(() => {});
  };

  const put = n => (cx, cy, pw, ph) => {
    if (!currentFile || statuses[currentFile.id] === 'saved') return;
    if (!stamp) { setPadOpen(true); return; }
    if (sigSelected && currentBox?.page === n) { setSigSelected(false); return; }
    if (currentBox?.page === n) return;
    const w = 0.34;
    const h = (w * pw / aspect) / ph;
    const nextBox = {
      page: n,
      w,
      h,
      x: Math.max(0, Math.min(cx / pw - w / 2, 1 - w)),
      y: Math.max(0, Math.min(cy / ph - h / 2, 0.97 - h))
    };
    setBoxes(prev => ({ ...prev, [currentFile.id]: nextBox }));
    setSigSelected(true);
  };

  const applyBoxToAll = (sourceBox = currentBox) => {
    if (!sourceBox) return;
    setBoxes(prev => {
      const next = { ...prev };
      for (const f of files) {
        if (statuses[f.id] === 'saved') continue;
        const loaded = docCacheRef.current.get(f.id);
        const safePage = loaded ? Math.min(sourceBox.page, loaded.numPages - 1) : sourceBox.page;
        next[f.id] = { ...sourceBox, page: safePage };
      }
      return next;
    });
    setMsg(`คัดลอกตำแหน่งไปทุกไฟล์ที่เลือกแล้ว (${files.filter(f => statuses[f.id] !== 'saved').length} ไฟล์)`);
    setTimeout(() => setMsg(''), 2200);
  };

  const applyPreset = preset => {
    if (!stamp) { setPadOpen(true); return; }
    if (!currentFile) return;
    const safePage = doc ? Math.min(preset.page, doc.numPages - 1) : preset.page;
    const nextBox = { ...preset, page: safePage };
    setBoxes(prev => ({ ...prev, [currentFile.id]: nextBox }));
    setSigSelected(true);
    setMsg(`ใช้ตำแหน่งเดิมแล้ว (หน้า ${safePage + 1})`);
    setTimeout(() => setMsg(''), 1800);
  };

  const saveAll = async (targetFiles = placedFiles) => {
    setSaveConfirm(false);
    if (!targetFiles.length || !stamp) return;
    setSavingAll(true);
    setMsg(`กำลังบันทึก 0/${targetFiles.length} ไฟล์…`);

    let okCount = 0;
    let doneCount = 0;
    const failList = [];
    const lastBox = boxes[targetFiles[0].id];

    // บันทึกแบบขนานทีละ 3 ไฟล์เพื่อความเร็วและไม่ชนลิมิต Drive API
    const CONCURRENCY = 3;
    for (let i = 0; i < targetFiles.length; i += CONCURRENCY) {
      const batch = targetFiles.slice(i, i + CONCURRENCY);
      await Promise.all(
        batch.map(async f => {
          const b = boxes[f.id];
          if (!b) return;
          try {
            const r = await fetch(`/api/files/${f.id}`, {
              method: 'POST',
              headers: { ...headers, 'content-type': 'application/json' },
              body: JSON.stringify({ ...b, image: stamp })
            });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error || 'บันทึกไม่สำเร็จ');
            lockedIdsRef.current.delete(f.id);
            setStatuses(prev => ({ ...prev, [f.id]: 'saved' }));
            setErrors(prev => { const n = { ...prev }; delete n[f.id]; return n; });
            okCount++;
            if (d.done) doneCount++;
          } catch (e) {
            const errMsg = e.message || 'บันทึกไม่สำเร็จ';
            setStatuses(prev => ({ ...prev, [f.id]: 'error' }));
            setErrors(prev => ({ ...prev, [f.id]: errMsg }));
            failList.push({ file: f, error: errMsg });
          }
        })
      );
      setMsg(`กำลังบันทึก ${Math.min(i + CONCURRENCY, targetFiles.length)}/${targetFiles.length} ไฟล์…`);
    }

    if (okCount > 0 && lastBox) {
      const nextPresets = savePosPreset(folderId, lastBox);
      fetch('/api/positions', {
        method: 'PUT',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ folderId: folderId || 'root', presets: nextPresets })
      }).catch(() => {});
    }

    setSavingAll(false);
    setMsg('');
    if (failList.length === 0) {
      await handleClose(`บันทึกครบ ${okCount} ไฟล์แล้ว${doneCount > 0 ? ` (ย้ายไปโฟลเดอร์เซ็นแล้ว ${doneCount} ไฟล์)` : ''}`);
    } else {
      setResultModal({ okCount, doneCount, failList });
    }
  };

  return (
    <div className="h-dvh flex flex-col overflow-hidden">
      <header className="shrink-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="w-full px-2.5 sm:px-4 h-12 sm:h-14 flex items-center gap-2">
          <button
            type="button"
            onClick={requestClose}
            disabled={savingAll}
            className="shrink-0 inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium px-2.5 h-9 text-xs disabled:opacity-40"
          >
            ← <span className="hidden sm:inline">กลับ</span>
          </button>

          <div className="flex-1 min-w-0">
            <h1 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
              เซ็นหลายไฟล์ ({idx + 1}/{files.length}) · {currentFile?.name}
            </h1>
            <p className="text-[10px] sm:text-[11px] text-slate-500">
              วางตำแหน่งแล้ว {placedFiles.length}/{files.filter(f => statuses[f.id] !== 'saved').length} ไฟล์
              {doc ? ` · ${doc.numPages} หน้า` : ''}
            </p>
          </div>

          <div className="flex items-center bg-slate-100/90 border border-slate-200/70 rounded-xl p-0.5 shrink-0 h-9">
            <button type="button" className="w-7 h-full rounded-lg hover:bg-white text-slate-700 font-medium" onClick={() => setZoom(z => Math.max(0.5, +(z - 0.2).toFixed(2)))}>−</button>
            <button type="button" className="text-[11px] font-semibold text-slate-700 w-11 h-full text-center tabular-nums" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
            <button type="button" className="w-7 h-full rounded-lg hover:bg-white text-slate-700 font-medium" onClick={() => setZoom(z => Math.min(3.0, +(z + 0.2).toFixed(2)))}>+</button>
          </div>
        </div>

        {/* แถบเลือกสลับดูตำแหน่งแต่ละไฟล์ */}
        <div className="w-full px-2.5 sm:px-4 pb-2 flex items-center gap-1.5 overflow-x-auto thin-scroll">
          {files.map((f, i) => {
            const st = statuses[f.id];
            const hasBox = !!boxes[f.id];
            const active = i === idx;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => { setIdx(i); setSigSelected(true); }}
                title={f.name}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 h-8 text-[11px] font-medium max-w-[160px] transition-colors ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                    : st === 'saved'
                      ? 'bg-teal-50 text-teal-800 border-teal-200'
                      : st === 'error'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : hasBox
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white'
                }`}
              >
                <span className="tabular-nums font-bold">{i + 1}</span>
                <span className="truncate hidden sm:inline">{f.name}</span>
                {st === 'saved' ? <span>✓</span> : st === 'error' ? <span>!</span> : hasBox ? <span>●</span> : null}
              </button>
            );
          })}
        </div>
      </header>

      {msg && (
        <div className="fixed top-[104px] left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3">
          <p role="status" className="text-xs font-medium rounded-full px-3.5 py-1 shadow-md bg-teal-900/92 text-white">
            {msg}
          </p>
        </div>
      )}

      <div ref={viewerRef} className="flex-1 min-h-0 overflow-auto thin-scroll px-2 pt-2.5 pb-4">
        {docLoading && (
          <div className="max-w-xs mx-auto mt-16 rounded-2xl bg-white border border-slate-200 shadow-md p-6 text-center space-y-3">
            <div className="w-8 h-8 mx-auto rounded-full border-[3px] border-teal-100 border-t-teal-700 animate-spin" />
            <p className="text-xs font-medium text-slate-600 truncate">กำลังเปิด {currentFile?.name}</p>
          </div>
        )}
        {!docLoading && docError && (
          <div className="max-w-xs mx-auto mt-16 rounded-2xl bg-white border border-rose-200 shadow-md p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-rose-700">{docError}</p>
            <p className="text-xs text-slate-500">เลือกไฟล์อื่นจากแถบด้านบนได้</p>
          </div>
        )}
        {!docLoading && doc && base > 0 && Array.from({ length: doc.numPages }, (_, n) => {
          const width = Math.round(base * zoom);
          return (
            <BatchPage key={`${currentFile.id}-${n}`} doc={doc} n={n} width={width} onPlace={put(n)}>
              {currentBox?.page === n && stamp && (
                <BatchTransformBox
                  x={currentBox.x}
                  y={currentBox.y}
                  w={currentBox.w}
                  h={currentBox.h}
                  aspectRatio={aspect || 2}
                  selected={sigSelected && statuses[currentFile.id] !== 'saved'}
                  onSelect={() => setSigSelected(true)}
                  onChange={next => setBoxes(prev => ({ ...prev, [currentFile.id]: { ...prev[currentFile.id], ...next } }))}
                >
                  <img src={stamp} alt="ลายเซ็น" draggable={false} className="w-full h-full select-none pointer-events-none" />
                </BatchTransformBox>
              )}
            </BatchPage>
          );
        })}
      </div>

      <footer className="shrink-0 z-20 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-2.5 py-2 space-y-1.5">
        <div className="max-w-5xl mx-auto h-7 flex items-center gap-1.5 overflow-x-auto thin-scroll">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">ตำแหน่งเดิม:</span>
          {presets.length > 0 ? presets.map((p, i) => (
            <button
              key={`${p.page}-${p.x}-${p.y}-${p.w}`}
              type="button"
              onClick={() => applyPreset(p)}
              className="shrink-0 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-teal-900 px-2 h-7 text-[11px] font-medium whitespace-nowrap"
            >
              #{i + 1} หน้า {p.page + 1} ({Math.round(p.w * 100)}%)
            </button>
          )) : (
            <span className="text-[11px] text-slate-400 whitespace-nowrap">ยังไม่มีตำแหน่งที่บันทึก</span>
          )}
        </div>

        <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-1.5">
          <button type="button" className={ghostBtn + ' h-9 px-3 text-xs'} onClick={() => setPadOpen(true)} disabled={savingAll}>
            {sig ? 'เปลี่ยนลายเซ็น' : 'สร้างลายเซ็น'}
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 font-medium px-3 h-9 text-xs disabled:opacity-40 whitespace-nowrap"
            disabled={!currentBox || savingAll}
            onClick={() => applyBoxToAll(currentBox)}
          >
            ใช้ตำแหน่งนี้กับทุกไฟล์
          </button>
          <button
            type="button"
            className={primaryBtn + ' h-9 px-4 text-xs ml-auto'}
            disabled={!placedFiles.length || !stamp || savingAll}
            onClick={() => setSaveConfirm(true)}
          >
            {savingAll ? 'กำลังบันทึก…' : `บันทึกทั้งหมด (${placedFiles.length})`}
          </button>
        </div>
      </footer>

      {padOpen && (
        <SignatureModal
          onSave={handleSaveNewSig}
          onClose={() => setPadOpen(false)}
        />
      )}

      {saveConfirm && (
        <div className={modalWrap}>
          <div className={modalCard}>
            <h2 className="font-bold text-base text-teal-900">ยืนยันบันทึกทั้งหมด</h2>
            <p className="text-xs text-slate-600">
              จะบันทึกลายเซ็นลงใน <b>{placedFiles.length} ไฟล์</b> ที่วางตำแหน่งไว้แล้ว (บันทึกพร้อมกันทีละ 3 ไฟล์)
            </p>
            {stamp && (
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50 flex justify-center h-24 items-center">
                <img src={stamp} alt="ตัวอย่างลายเซ็น" className="max-h-20 object-contain" />
              </div>
            )}
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => setSaveConfirm(false)}>ยกเลิก</button>
              <button className={primaryBtn} onClick={() => saveAll(placedFiles)}>ยืนยันบันทึก</button>
            </div>
          </div>
        </div>
      )}

      {backConfirm && (
        <div className={modalWrap}>
          <div className={modalCard}>
            <h2 className="font-bold text-base text-slate-900">ยังไม่ได้บันทึกทั้งหมด</h2>
            <p className="text-xs text-slate-600">มี {placedFiles.length} ไฟล์ที่วางตำแหน่งไว้แล้วแต่ยังไม่ได้บันทึก หากออกตอนนี้ตำแหน่งที่จัดไว้จะหายไป</p>
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => setBackConfirm(false)}>อยู่ต่อ</button>
              <button className={dangerBtn} onClick={() => handleClose()}>ออกโดยไม่บันทึก</button>
            </div>
          </div>
        </div>
      )}

      {resultModal && (
        <div className={modalWrap}>
          <div className={modalCard}>
            <h2 className="font-bold text-base text-slate-900">สรุปผลการบันทึก</h2>
            <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-2.5 py-1.5 font-medium">
              สำเร็จ {resultModal.okCount} ไฟล์ · ไม่สำเร็จ {resultModal.failList.length} ไฟล์
            </p>
            <div className="max-h-40 overflow-y-auto thin-scroll space-y-1">
              {resultModal.failList.map(item => (
                <div key={item.file.id} className="text-[11px] bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  <p className="font-medium text-rose-800 truncate">{item.file.name}</p>
                  <p className="text-rose-600">{item.error}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => handleClose(`บันทึกสำเร็จ ${resultModal.okCount} ไฟล์`)}>กลับหน้ารายการ</button>
              <button
                className={primaryBtn}
                onClick={() => {
                  const retryFiles = resultModal.failList.map(x => x.file);
                  setResultModal(null);
                  saveAll(retryFiles);
                }}
              >
                ลองใหม่ ({resultModal.failList.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
