import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import SignaturePadCanvas from './SignaturePadCanvas';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

const ROLES = { HEAD: 'หัวหน้าแผนก', PCQI: 'PCQI' };
const primaryBtn = 'inline-flex items-center justify-center rounded-xl bg-blue-900 hover:bg-blue-950 active:scale-[0.98] text-white font-medium px-3.5 h-10 text-xs sm:text-sm shadow-sm disabled:opacity-40 whitespace-nowrap';
const ghostBtn = 'inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 font-medium px-3 h-10 text-xs sm:text-sm disabled:opacity-40 whitespace-nowrap';
const warnBtn = 'inline-flex items-center justify-center rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-medium px-3 h-10 text-xs sm:text-sm disabled:opacity-40 whitespace-nowrap';
const dangerBtn = 'inline-flex items-center justify-center rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-medium px-3.5 h-10 text-xs sm:text-sm shadow-sm disabled:opacity-40 whitespace-nowrap';
const modalWrap = 'fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-4';
const modalCard = 'bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3 w-full max-w-sm';
const fieldCls = 'w-full rounded-xl border border-slate-200 bg-white px-3 h-9 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-800/25 focus:border-blue-800';

const loadImg = (src: string): Promise<HTMLImageElement> => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

const PointerIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 3l14 9-6.5 1.5L9 20 5 3Z" />
  </svg>
);
const PenIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
  </svg>
);
const SignatureIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 17c2.4-6.2 4.2-9.5 5.4-9.5 1.4 0 .4 7.5 1.8 7.5 1.3 0 2.6-4.5 3.8-4.5 1 0 .6 3.5 1.9 3.5 1 0 2.2-1.6 3.6-1.6.7 0 1.2.4 1.5 1.1" />
    <path strokeLinecap="round" d="M3 20h18" />
  </svg>
);
const SlidersIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" d="M4 6h10m4 0h2M4 12h4m4 0h8M4 18h12m4 0h0" />
    <circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
  </svg>
);
const EraserIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7 8.5 17.5a2.12 2.12 0 0 1-3 0L4 16a2.12 2.12 0 0 1 0-3L14.5 2.5a2.12 2.12 0 0 1 3 0L20 5a2.12 2.12 0 0 1-1 2ZM9 19h11" />
  </svg>
);
const TypeIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 7V5h16v2M12 5v14m-4 0h8" />
  </svg>
);
const RectIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="4" y="5" width="16" height="14" rx="2" />
  </svg>
);
const RECT_COLORS = ['#dc2626', '#0b2a6f', '#0f766e', '#1e293b', '#ffffff'];

function renderRectBoxPng(rect, boxW, boxH) {
  const scale = 3;
  const c = document.createElement('canvas');
  c.width = Math.max(24, Math.round(boxW * scale));
  c.height = Math.max(24, Math.round(boxH * scale));
  const g = c.getContext('2d');
  const fill = rect.fillColor !== undefined ? rect.fillColor : (rect.filled ? (rect.color || '#dc2626') : '');
  const stroke = rect.borderColor !== undefined ? rect.borderColor : (rect.filled ? '' : (rect.color || '#dc2626'));
  const sw = rect.strokeWidth !== undefined ? Number(rect.strokeWidth) : (stroke ? 2 : 0);
  if (fill && fill !== 'transparent') {
    g.fillStyle = fill;
    g.fillRect(0, 0, c.width, c.height);
  }
  if (stroke && stroke !== 'transparent' && sw > 0) {
    const lw = Math.max(2, sw * scale);
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.strokeRect(lw / 2, lw / 2, c.width - lw, c.height - lw);
  }
  return c.toDataURL('image/png');
}
const UndoIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 14 4 9l5-5" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);
const RejectIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path strokeLinecap="round" d="m15 9-6 6m0-6 6 6" />
  </svg>
);
const CheckIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
  </svg>
);
const TargetIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="2.5" />
    <path strokeLinecap="round" d="M12 2v3m0 14v3M2 12h3m14 0h3" />
  </svg>
);
const FitWidthIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6v12M20 6v12M7 12h10m-7-3-3 3 3 3m4-6 3 3-3 3" />
  </svg>
);
const FitHeightIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 4h12M6 20h12M12 7v10m-3-7 3-3 3 3m-6 4 3 3 3-3" />
  </svg>
);

async function dataUrlToBytes(dataUrl) {
  const r = await fetch(dataUrl);
  return new Uint8Array(await r.arrayBuffer());
}

async function stampLocalPdfAndDownload(localFile, { box, image, whiteouts = [], textBoxes = [] }) {
  const { PDFDocument } = await import('pdf-lib');
  const srcBytes = await localFile.arrayBuffer();
  const pdfDoc = await PDFDocument.load(srcBytes);
  const pages = pdfDoc.getPages();

  for (const wo of whiteouts) {
    if (!wo?.image) continue;
    const pg = pages[wo.page];
    if (!pg) continue;
    const { width: pw, height: ph } = pg.getSize();
    const img = await pdfDoc.embedPng(await dataUrlToBytes(wo.image));
    pg.drawImage(img, { x: 0, y: 0, width: pw, height: ph });
  }

  for (const tb of textBoxes) {
    if (!tb?.image) continue;
    const pg = pages[tb.page];
    if (!pg) continue;
    const { width: pw, height: ph } = pg.getSize();
    const img = await pdfDoc.embedPng(await dataUrlToBytes(tb.image));
    const w = tb.w * pw;
    const h = tb.h * ph;
    pg.drawImage(img, { x: tb.x * pw, y: ph - tb.y * ph - h, width: w, height: h });
  }

  if (box && image) {
    const pg = pages[box.page];
    if (pg) {
      const { width: pw, height: ph } = pg.getSize();
      const img = await pdfDoc.embedPng(await dataUrlToBytes(image));
      const w = box.w * pw;
      const h = box.h * ph;
      pg.drawImage(img, { x: box.x * pw, y: ph - box.y * ph - h, width: w, height: h });
    }
  }

  const outBytes = await pdfDoc.save();
  const blob = new Blob([outBytes as unknown as BlobPart], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = localFile.name.startsWith('signed_') ? localFile.name : `signed_${localFile.name}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
}

const DEFAULT_AUTO_KEYWORDS = ['PCQI :', 'หัวหน้าแผนก :', 'ผู้อนุมัติ :', 'ลงชื่อ :'];
const AUTO_KW_KEY = 'autoPlaceKeywords';
const AUTO_KW_ACTIVE_KEY = 'autoPlaceActiveKeyword';
const userKey = (base: string, username?: string) => (username ? `${base}:${username}` : base);

function loadAutoKeywords(user) {
  const fromDb = user?.sig_opts?.autoKeywords;
  if (Array.isArray(fromDb) && fromDb.length) {
    const cleaned = fromDb.map(s => String(s || '').trim()).filter(Boolean);
    if (cleaned.length) return cleaned;
  }
  try {
    const raw = localStorage.getItem(userKey(AUTO_KW_KEY, user?.username));
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length) {
        const cleaned = arr.map(s => String(s || '').trim()).filter(Boolean);
        if (cleaned.length) return cleaned;
      }
    }
  } catch {}
  return DEFAULT_AUTO_KEYWORDS;
}

function loadActiveKeyword(list, user) {
  const fromDb = user?.sig_opts?.autoKeyword;
  if (fromDb && list.includes(fromDb)) return fromDb;
  try {
    const saved = localStorage.getItem(userKey(AUTO_KW_ACTIVE_KEY, user?.username));
    if (saved && list.includes(saved)) return saved;
  } catch {}
  return list[0] || 'PCQI :';
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const THAI_PUA_MAP = {
  '\uF700': '\u0E10', // ฐ
  '\uF701': '\u0E34', '\uF702': '\u0E35', '\uF703': '\u0E36', '\uF704': '\u0E37', // ิ ี ึ ื
  '\uF705': '\u0E48', '\uF706': '\u0E49', '\uF707': '\u0E4A', '\uF708': '\u0E4B', '\uF709': '\u0E4C', // ่ ้ ๊ ๋ ์
  '\uF70A': '\u0E48', '\uF70B': '\u0E49', '\uF70C': '\u0E4A', '\uF70D': '\u0E4B', '\uF70E': '\u0E4C',
  '\uF70F': '\u0E0D', // ญ
  '\uF710': '\u0E31', // ั
  '\uF711': '\u0E4D', // ํ
  '\uF712': '\u0E47', // ็
  '\uF713': '\u0E48', '\uF714': '\u0E49', '\uF715': '\u0E4A', '\uF716': '\u0E4B', '\uF717': '\u0E4C',
  '\uF718': '\u0E38', '\uF719': '\u0E39', '\uF71A': '\u0E3A' // ุ ู ฺ
};

function normalizePdfText(s) {
  let out = String(s || '')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\uF700-\uF71A]/g, ch => THAI_PUA_MAP[ch] || ch);
  // รวม นิคหิต + สระอา (ํา) เป็น สระอำ (ำ) ให้ตรงกันทั้งสองแบบ
  out = out
    .replace(/\u0E4D([\u0E48-\u0E4B])\u0E32/g, '$1\u0E33')
    .replace(/([\u0E48-\u0E4B])\u0E4D\u0E32/g, '$1\u0E33')
    .replace(/\u0E4D\u0E32/g, '\u0E33');
  return out.normalize('NFC');
}

function buildKeywordPatterns(rawKeyword) {
  const kw = normalizePdfText(rawKeyword).trim();
  if (!kw) return [];
  const toPattern = (text, wordBoundary = false) => {
    const hasThai = /[\u0E00-\u0E7F]/.test(text);
    let body;
    if (hasThai) {
      // อนุญาตช่องว่างเล็กๆ ที่ PDF ภาษาไทยชอบแทรกระหว่างตัวอักษรหรือสระ
      body = Array.from(text.replace(/\s+/g, ''))
        .map(ch => (ch === ':' || ch === '：' ? '\\s*[:：]' : `${escapeRegExp(ch)}\\s*`))
        .join('')
        .replace(/\\s\*$/, '');
    } else {
      body = escapeRegExp(text)
        .replace(/\s+/g, '\\s*')
        .replace(/[:：]/g, '\\s*[:：]');
    }
    if (wordBoundary && /^[A-Za-z0-9_]+$/.test(text)) {
      return new RegExp(`\\b${body}\\b`, 'i');
    }
    return new RegExp(body, 'i');
  };
  const patterns = [{ regex: toPattern(kw, false), label: String(rawKeyword).trim() }];
  if (/[:：]\s*$/.test(kw)) {
    const bare = kw.replace(/\s*[:：]\s*$/, '').trim();
    if (bare) patterns.push({ regex: toPattern(bare, true), label: bare });
  }
  return patterns;
}

const SIG_AREA_H = 220;
const SIG_BASE_W = 600;
const SIG_TARGET_RATIO = 2.4;
const AUTO_MATCH_FONT_SIZE = Math.round(SIG_AREA_H / SIG_TARGET_RATIO);

async function findKeywordPosition(pdfDoc, keyword = 'PCQI :', sigAspect = 2, stampMeta: any = null) {
  if (!pdfDoc) return null;
  const patterns = buildKeywordPatterns(keyword);
  if (!patterns.length) return null;

  const searchPattern = async (regex, matchLabel) => {
    for (let pageIdx = pdfDoc.numPages - 1; pageIdx >= 0; pageIdx--) {
      const page = await pdfDoc.getPage(pageIdx + 1);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const rawItems = [];
      for (const item of tc.items || []) {
        const str = normalizePdfText(item.str || '');
        if (!str.trim()) continue;
        const tx = pdfjs.Util.transform(vp.transform, item.transform);
        const fontH = Math.hypot(tx[2], tx[3]) || Math.abs(item.height) || 12;
        const x0 = tx[4];
        const yBottom = tx[5];
        const yTop = yBottom - fontH;
        const w = Math.abs(item.width || 0);
        rawItems.push({ str, x0, x1: x0 + w, yTop, yBottom, yCenter: (yTop + yBottom) / 2, fontH });
      }
      if (!rawItems.length) continue;

      // จัดกลุ่มข้อความที่อยู่บรรทัดเดียวกัน (เผื่อระยะสำหรับสระ/วรรณยุกต์ภาษาไทย)
      rawItems.sort((a, b) => a.yCenter - b.yCenter || a.x0 - b.x0);
      const lines = [];
      for (const it of rawItems) {
        const lastLine = lines[lines.length - 1];
        if (lastLine && Math.abs(it.yCenter - lastLine.yCenter) <= Math.max(it.fontH, lastLine.fontH) * 0.75) {
          lastLine.items.push(it);
          lastLine.yCenter = (lastLine.yCenter * (lastLine.items.length - 1) + it.yCenter) / lastLine.items.length;
          lastLine.fontH = Math.max(lastLine.fontH, it.fontH);
        } else {
          lines.push({ yCenter: it.yCenter, fontH: it.fontH, items: [it] });
        }
      }

      let found = null;
      for (const line of lines) {
        line.items.sort((a, b) => a.x0 - b.x0);
        let combined = '';
        const spans = [];
        for (let i = 0; i < line.items.length; i++) {
          const it = line.items[i];
          if (i > 0) {
            const gap = it.x0 - line.items[i - 1].x1;
            if (gap > it.fontH * 0.15) combined += ' ';
          }
          const start = combined.length;
          combined += it.str;
          spans.push({ start, end: combined.length, item: it });
        }

        const globalRe = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
        let m;
        while ((m = globalRe.exec(combined)) !== null) {
          const endIdx = m.index + m[0].length;
          const endSpan = spans.find(sp => endIdx > sp.start && endIdx <= sp.end) || spans[spans.length - 1];
          const it = endSpan.item;
          const segLen = Math.max(1, endSpan.end - endSpan.start);
          const frac = Math.min(1, Math.max(0, (endIdx - endSpan.start) / segLen));
          const labelEndX = it.x0 + (it.x1 - it.x0) * frac;
          const lineTop = Math.min(...line.items.map(s => s.yTop));
          const lineBottom = Math.max(...line.items.map(s => s.yBottom));
          const lineMidY = (lineTop + lineBottom) / 2;

          // ปรับขนาดพื้นที่ลายเซ็นให้สมดุลกับขนาดตัวหนังสือของบรรทัดที่พบ
          // หากมีข้อความใต้ลายเซ็น จะขยายกล่องรวมตามสัดส่วนเพื่อไม่ให้ลายเซ็นหดและให้ขนาดอักษรตรงจริง
          const matchedFontH = it.fontH || line.fontH || 12;
          const pageAspect = vp.width / vp.height;
          const safeAspect = stampMeta?.aspect || sigAspect || 2;
          const hasCaption = !!(stampMeta && stampMeta.lineCount > 0 && stampMeta.height > stampMeta.sigAreaH);
          const sigHpx = Math.max(18, Math.min(matchedFontH * SIG_TARGET_RATIO, vp.height * 0.095));
          const targetHpx = hasCaption
            ? sigHpx * (stampMeta.height / stampMeta.sigAreaH)
            : Math.max(18, Math.min(matchedFontH * 2.6, vp.height * 0.11));
          const targetWpx = targetHpx * safeAspect;
          const padX = 0.006;
          const rawX = Math.max(0, labelEndX / vp.width + padX);
          const availW = Math.max(0.08, 0.98 - rawX);
          let w = Math.min(targetWpx / vp.width, availW);
          let h = (w * pageAspect) / safeAspect;
          if (h < 0.022 && (0.022 * safeAspect) / pageAspect <= availW) {
            h = 0.022;
            w = (h * safeAspect) / pageAspect;
          }
          const x = Math.min(rawX, 1 - w);
          const sigCenterFrac = hasCaption
            ? (stampMeta.sigAreaH * 0.5) / stampMeta.height
            : 0.52;
          const y = Math.max(0, Math.min(lineMidY / vp.height - h * sigCenterFrac, 0.98 - h));

          found = {
            page: pageIdx,
            x: +x.toFixed(4),
            y: +y.toFixed(4),
            w: +w.toFixed(4),
            h: +h.toFixed(4),
            label: matchLabel,
            matchedFontH: +matchedFontH.toFixed(2)
          };
        }
      }
      if (found) return found;
    }
    return null;
  };

  for (const pat of patterns) {
    const res = await searchPattern(pat.regex, pat.label);
    if (res) return res;
  }
  return null;
}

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
  fontSize: 28,
  matchKeywordSize: false
};

function loadOpts(user: any) {
  let saved: Record<string, any> = {};
  try {
    const raw = localStorage.getItem(userKey('sigOpts', user?.username));
    if (raw) saved = JSON.parse(raw);
  } catch {}
  const dbOpts = user?.sig_opts && typeof user.sig_opts === 'object' ? user.sig_opts : {};
  const merged = {
    ...DEFAULT_OPTS,
    ...saved,
    ...dbOpts,
    firstName: user?.first_name ?? dbOpts.firstName ?? saved.firstName ?? '',
    lastName: user?.last_name ?? dbOpts.lastName ?? saved.lastName ?? ''
  };
  return {
    ...merged,
    fontSize: Math.max(16, Math.min(120, Number(merged.fontSize) || DEFAULT_OPTS.fontSize)),
    matchKeywordSize: Boolean(merged.matchKeywordSize)
  };
}

function parseSigList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(x => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 3);
  const str = String(raw);
  if (str.startsWith('[')) {
    try {
      const arr = JSON.parse(str);
      if (Array.isArray(arr)) {
        return arr.filter(x => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 3);
      }
    } catch {}
  }
  if (str.startsWith('data:image/')) return [str];
  return [];
}

function loadSavedSigList(user) {
  return parseSigList(user?.sig_image);
}

const POS_KEY = 'sigPosHistory';
function loadPosPresets(folderId, username?: string) {
  try {
    const all = JSON.parse(localStorage.getItem(userKey(POS_KEY, username)) || '{}');
    const list = all[folderId || 'root'];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function isSamePos(a, b) {
  return a.page === b.page &&
    Math.abs(a.x - b.x) < 0.02 &&
    Math.abs(a.y - b.y) < 0.02 &&
    Math.abs(a.w - b.w) < 0.02;
}

function savePosPreset(folderId, pos, username?: string) {
  if (!pos) return [];
  const key = folderId || 'root';
  const storeKey = userKey(POS_KEY, username);
  const entry = {
    page: pos.page,
    x: +pos.x.toFixed(4),
    y: +pos.y.toFixed(4),
    w: +pos.w.toFixed(4),
    h: +pos.h.toFixed(4)
  };
  try {
    const all = JSON.parse(localStorage.getItem(storeKey) || '{}');
    const prev = Array.isArray(all[key]) ? all[key] : [];
    const next = [entry, ...prev.filter(item => !isSamePos(item, entry))].slice(0, 5);
    all[key] = next;
    localStorage.setItem(storeKey, JSON.stringify(all));
    return next;
  } catch {
    return [entry];
  }
}

function cachePosPresets(folderId, presets, username?: string) {
  const key = folderId || 'root';
  const storeKey = userKey(POS_KEY, username);
  try {
    const all = JSON.parse(localStorage.getItem(storeKey) || '{}');
    all[key] = presets;
    localStorage.setItem(storeKey, JSON.stringify(all));
  } catch {}
}

function clearPosPresets(folderId, username?: string) {
  const key = folderId || 'root';
  const storeKey = userKey(POS_KEY, username);
  try {
    const all = JSON.parse(localStorage.getItem(storeKey) || '{}');
    delete all[key];
    localStorage.setItem(storeKey, JSON.stringify(all));
  } catch {}
}

function buildLines(user, opts) {
  const lines = [];
  const fullName = [opts.firstName, opts.lastName].map(s => (s || '').trim()).filter(Boolean).join(' ');
  const displayName = fullName || user.name;
  if (opts.showName && displayName) {
    lines.push(opts.nameParens ? `(${displayName})` : displayName);
  }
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
  const fs = opts.matchKeywordSize
    ? AUTO_MATCH_FONT_SIZE
    : Math.max(16, Math.min(120, Number(opts.fontSize) || 28));
  const fontStr = `${fs}px "Noto Sans Thai", sans-serif`;
  const lineH = Math.round(fs * 1.32);
  const padBottom = lines.length ? Math.max(12, Math.round(fs * 0.22)) : 0;

  // คำนวณความกว้างให้พอดีกับข้อความโดยไม่บีบตัวอักษรแนวนอน
  let cw = SIG_BASE_W;
  if (lines.length) {
    const mg = c.getContext('2d');
    if (mg) {
      mg.font = fontStr;
      const maxLineW = lines.reduce((m, text) => Math.max(m, mg.measureText(text).width), 0);
      cw = Math.max(SIG_BASE_W, Math.ceil(maxLineW + 40));
    }
  }
  const ch = SIG_AREA_H + lines.length * lineH + padBottom;
  c.width = cw;
  c.height = ch;

  const g = c.getContext('2d');
  const k = Math.min(SIG_BASE_W / img.width, (SIG_AREA_H - 10) / img.height);
  g.drawImage(img, (cw - img.width * k) / 2, (SIG_AREA_H - img.height * k) / 2, img.width * k, img.height * k);
  if (lines.length) {
    g.font = fontStr;
    g.fillStyle = '#0b2a6f';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    lines.forEach((text, i) => {
      g.fillText(text, cw / 2, SIG_AREA_H + fs + i * lineH - 4);
    });
  }
  const aspect = cw / ch;
  return {
    url: c.toDataURL('image/png'),
    aspect,
    width: cw,
    height: ch,
    fontSize: fs,
    sigAreaH: SIG_AREA_H,
    lineCount: lines.length
  };
}

function renderTextBoxPng(text, fontSize, boxW, boxH) {
  const scale = 3;
  const c = document.createElement('canvas');
  c.width = Math.max(40, Math.round(boxW * scale));
  c.height = Math.max(24, Math.round(boxH * scale));
  const g = c.getContext('2d');
  const fs = (Number(fontSize) || 16) * scale;
  g.font = `500 ${fs}px "Noto Sans Thai", sans-serif`;
  g.fillStyle = '#0b2a6f';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const lines = String(text || '').split('\n');
  const lineH = fs * 1.25;
  const startY = (c.height - (lines.length - 1) * lineH) / 2;
  lines.forEach((line, i) => {
    g.fillText(line, 6 * scale, startY + i * lineH);
  });
  return c.toDataURL('image/png');
}

function renderWhiteoutPng(strokes, pageAspect) {
  const c = document.createElement('canvas');
  const cw = 1200;
  const ch = Math.max(100, Math.round(cw / (pageAspect || 0.707)));
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d');
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#ffffff';
  g.fillStyle = '#ffffff';
  for (const s of strokes) {
    if (!s.points?.length) continue;
    const lw = Math.max(2, s.size * cw);
    g.lineWidth = lw;
    if (s.points.length === 1) {
      g.beginPath();
      g.arc(s.points[0].x * cw, s.points[0].y * ch, lw / 2, 0, Math.PI * 2);
      g.fill();
    } else {
      g.beginPath();
      g.moveTo(s.points[0].x * cw, s.points[0].y * ch);
      for (let i = 1; i < s.points.length; i++) {
        g.lineTo(s.points[i].x * cw, s.points[i].y * ch);
      }
      g.stroke();
    }
  }
  return c.toDataURL('image/png');
}

function Page({ doc, n, width, aspectHint, onPlace, eraseMode, brushSize, strokes, onAddStroke, rectDrawMode, rectStyle, onDrawRect, onAspect, children }: any) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const drawRef = useRef(null);
  const cursorRef = useRef(null);
  const activeStrokeRef = useRef(null);
  const rectDragRef = useRef(null);
  const [rectPreview, setRectPreview] = useState(null);
  const [visible, setVisible] = useState(n < 2);
  const [rendered, setRendered] = useState(false);
  const [h, setH] = useState(width * (aspectHint || 1.414));

  useEffect(() => {
    if (visible) return;
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '600px 0px' }
    );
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
      onAspect?.(n, baseVp.width / baseVp.height);
      const scale = width / baseVp.width;
      const vp = p.getViewport({ scale });
      // จำกัด DPR ไม่เกิน 1.75 เพื่อให้มือถือ render เร็วและไม่กินแรม
      const d = Math.min(window.devicePixelRatio || 1, 1.75);
      const c = canvasRef.current;
      if (!c) return;
      c.width = Math.round(vp.width * d);
      c.height = Math.round(vp.height * d);
      setH(vp.height);
      task = p.render({
        canvasContext: c.getContext('2d'),
        viewport: vp,
        transform: [d, 0, 0, d, 0, 0]
      });
      task.promise.then(() => { if (!dead) setRendered(true); }).catch(() => {});
    });
    return () => { dead = true; task?.cancel(); };
  }, [doc, n, width, visible]);

  // วาดเส้นสีขาว (whiteout) ลง overlay canvas เมื่อซูม/เปลี่ยนหน้า/เพิ่มเส้น
  useEffect(() => {
    const dc = drawRef.current;
    if (!dc) return;
    dc.width = Math.round(width);
    dc.height = Math.round(h);
    const g = dc.getContext('2d');
    g.clearRect(0, 0, dc.width, dc.height);
    if (!strokes?.length) return;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#ffffff';
    g.fillStyle = '#ffffff';
    for (const s of strokes) {
      if (!s.points?.length) continue;
      const lw = Math.max(2, s.size * dc.width);
      g.lineWidth = lw;
      if (s.points.length === 1) {
        g.beginPath();
        g.arc(s.points[0].x * dc.width, s.points[0].y * dc.height, lw / 2, 0, Math.PI * 2);
        g.fill();
      } else {
        g.beginPath();
        g.moveTo(s.points[0].x * dc.width, s.points[0].y * dc.height);
        for (let i = 1; i < s.points.length; i++) {
          g.lineTo(s.points[i].x * dc.width, s.points[i].y * dc.height);
        }
        g.stroke();
      }
    }
  }, [strokes, width, h]);

  const TOUCH_OFFSET_Y = 42;
  const getNormPt = e => {
    const r = drawRef.current.getBoundingClientRect();
    const offsetY = e.pointerType === 'touch' ? TOUCH_OFFSET_Y : 0;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top - offsetY) / r.height))
    };
  };

  const updateCursor = (e, show = true) => {
    const cur = cursorRef.current;
    const dc = drawRef.current;
    if (!cur || !dc) return;
    if (!show || !eraseMode) {
      cur.style.opacity = '0';
      return;
    }
    const r = dc.getBoundingClientRect();
    const offsetY = e.pointerType === 'touch' ? TOUCH_OFFSET_Y : 0;
    const x = e.clientX - r.left;
    const y = e.clientY - r.top - offsetY;
    const sz = Math.max(6, brushSize * r.width);
    cur.style.width = `${sz}px`;
    cur.style.height = `${sz}px`;
    cur.style.transform = `translate(${x - sz / 2}px, ${y - sz / 2}px)`;
    cur.style.opacity = '1';
  };

  useEffect(() => {
    if (!eraseMode && cursorRef.current) {
      cursorRef.current.style.opacity = '0';
    }
  }, [eraseMode]);

  const onPointerDown = e => {
    if (!eraseMode) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateCursor(e, true);
    const pt = getNormPt(e);
    activeStrokeRef.current = { size: brushSize, points: [pt] };
    const dc = drawRef.current;
    const g = dc.getContext('2d');
    const lw = Math.max(2, brushSize * dc.width);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(pt.x * dc.width, pt.y * dc.height, lw / 2, 0, Math.PI * 2);
    g.fill();
  };

  const onPointerMove = e => {
    if (!eraseMode) return;
    updateCursor(e, true);
    if (!activeStrokeRef.current) return;
    e.stopPropagation();
    const pt = getNormPt(e);
    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    pts.push(pt);
    const dc = drawRef.current;
    const g = dc.getContext('2d');
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(2, activeStrokeRef.current.size * dc.width);
    g.beginPath();
    g.moveTo(prev.x * dc.width, prev.y * dc.height);
    g.lineTo(pt.x * dc.width, pt.y * dc.height);
    g.stroke();
  };

  const onPointerUp = e => {
    if (e.pointerType === 'touch') updateCursor(e, false);
    if (!activeStrokeRef.current) return;
    e.stopPropagation();
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    onAddStroke?.(n, finished);
  };

  const onRectDown = e => {
    if (!rectDrawMode) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    rectDragRef.current = { x0: x, y0: y, x1: x, y1: y };
    setRectPreview({ x, y, w: 0, h: 0 });
  };

  const onRectMove = e => {
    if (!rectDragRef.current) return;
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const x1 = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const y1 = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    rectDragRef.current.x1 = x1;
    rectDragRef.current.y1 = y1;
    const { x0, y0 } = rectDragRef.current;
    setRectPreview({
      x: Math.min(x0, x1),
      y: Math.min(y0, y1),
      w: Math.abs(x1 - x0),
      h: Math.abs(y1 - y0)
    });
  };

  const onRectUp = e => {
    if (!rectDragRef.current) return;
    e.stopPropagation();
    const { x0, y0, x1, y1 } = rectDragRef.current;
    rectDragRef.current = null;
    setRectPreview(null);
    let rx = Math.min(x0, x1);
    let ry = Math.min(y0, y1);
    let rw = Math.abs(x1 - x0);
    let rh = Math.abs(y1 - y0);
    if (rw < 0.015 && rh < 0.015) {
      rw = 0.2;
      rh = 0.06;
      rx = Math.max(0, Math.min(x0 - rw / 2, 1 - rw));
      ry = Math.max(0, Math.min(y0 - rh / 2, 0.98 - rh));
    } else {
      rw = Math.max(0.02, rw);
      rh = Math.max(0.015, rh);
    }
    onDrawRect?.(n, { x: rx, y: ry, w: rw, h: rh });
  };

  return (
    <div
      ref={wrapRef}
      className="relative mx-auto mb-3 bg-white rounded-lg overflow-hidden shadow-md border border-slate-200/80"
      style={{ width, height: h }}
      onClick={e => {
        if (eraseMode || rectDrawMode) return;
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
      <canvas
        ref={drawRef}
        style={{ width, height: h, touchAction: eraseMode ? 'none' : 'auto' }}
        className={`absolute inset-0 ${eraseMode ? 'cursor-none pointer-events-auto' : 'pointer-events-none'}`}
        onPointerEnter={e => updateCursor(e, true)}
        onPointerLeave={e => updateCursor(e, false)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      {rectDrawMode && (
        <div
          style={{ touchAction: 'none' }}
          className="absolute inset-0 cursor-crosshair z-10"
          onPointerDown={onRectDown}
          onPointerMove={onRectMove}
          onPointerUp={onRectUp}
          onPointerCancel={onRectUp}
        >
          {rectPreview && (
            <div
              className="absolute pointer-events-none"
              style={{
                left: `${rectPreview.x * 100}%`,
                top: `${rectPreview.y * 100}%`,
                width: `${rectPreview.w * 100}%`,
                height: `${rectPreview.h * 100}%`,
                backgroundColor: rectStyle?.fillColor && rectStyle.fillColor !== 'transparent' ? rectStyle.fillColor : 'transparent',
                border: rectStyle?.borderColor && rectStyle.borderColor !== 'transparent' && (rectStyle.strokeWidth ?? 0) > 0
                  ? `${rectStyle.strokeWidth}px solid ${rectStyle.borderColor}`
                  : '1px dashed #0f766e',
                boxSizing: 'border-box'
              }}
            />
          )}
        </div>
      )}
      <div
        ref={cursorRef}
        aria-hidden="true"
        style={{ opacity: 0, left: 0, top: 0 }}
        className="absolute pointer-events-none rounded-full border-2 border-slate-700/80 ring-1 ring-white/90 bg-white/45 transition-opacity duration-75 will-change-transform z-10"
      />
      {children}
    </div>
  );
}

function TransformBox({
  x,
  y,
  w,
  h,
  minW = 48,
  minH = 24,
  aspectRatio = null,
  selected,
  disabled = false,
  className = '',
  onSelect,
  onChange,
  children
}) {
  const wrapRef = useRef(null);
  const [ph, setPh] = useState(0);
  const [pw, setPw] = useState(0);
  const [draft, setDraft] = useState(null);
  const draftRef = useRef(null);
  const gestureRef = useRef(null);

  const commitDraft = next => {
    draftRef.current = next;
    setDraft(next);
  };

  useEffect(() => {
    const parent = wrapRef.current?.parentElement;
    if (!parent) return;
    const sync = () => {
      setPw(parent.clientWidth);
      setPh(parent.clientHeight);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  const cur = draft || { x, y, w, h };

  const startDrag = e => {
    if (disabled || e.button > 0) return;
    e.stopPropagation();
    onSelect?.();
    if (!pw || !ph) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const startH = aspectRatio ? (w * pw / aspectRatio) / ph : h;
    const init = { x, y, w, h: startH };
    gestureRef.current = {
      mode: 'drag',
      startX: e.clientX,
      startY: e.clientY,
      orig: init
    };
    commitDraft(init);
  };

  const startResize = corner => e => {
    if (disabled || e.button > 0) return;
    e.stopPropagation();
    onSelect?.();
    if (!pw || !ph) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const startH = aspectRatio ? (w * pw / aspectRatio) / ph : h;
    const init = { x, y, w, h: startH };
    gestureRef.current = {
      mode: 'resize',
      corner,
      startX: e.clientX,
      startY: e.clientY,
      orig: init
    };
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
      const nx = Math.max(0, Math.min(1 - o.w, o.x + dx / pw));
      const ny = Math.max(0, Math.min(1 - o.h, o.y + dy / ph));
      commitDraft({ x: nx, y: ny, w: o.w, h: o.h });
      return;
    }

    const origL = o.x * pw;
    const origT = o.y * ph;
    const origR = origL + o.w * pw;
    const origB = origT + o.h * ph;
    const isLeft = g.corner.includes('l');
    const isTop = g.corner.includes('t');

    let newL = origL;
    let newT = origT;
    let newW = origR - origL;
    let newH = origB - origT;

    if (aspectRatio) {
      // คำนวณขนาดตามระยะที่ลากทั้งแกน X และ Y เพื่อให้ลากขยาย/ย่อได้ลื่นทุกทิศทาง
      const rawW = (origR - origL) + (isLeft ? -dx : dx);
      const rawH = (origB - origT) + (isTop ? -dy : dy);
      const wFromH = rawH * aspectRatio;
      const targetW = Math.abs(dx) >= Math.abs(dy * aspectRatio) ? rawW : wFromH;

      const maxW = isLeft ? origR : pw - origL;
      const maxH = isTop ? origB : ph - origT;
      const maxWByH = maxH * aspectRatio;
      newW = Math.max(Math.min(minW, pw), Math.min(maxW, maxWByH, targetW));
      newH = newW / aspectRatio;
      newL = isLeft ? origR - newW : origL;
      newT = isTop ? origB - newH : origT;
    } else {
      newW = Math.max(minW, Math.min(isLeft ? origR : pw - origL, (origR - origL) + (isLeft ? -dx : dx)));
      newH = Math.max(minH, Math.min(isTop ? origB : ph - origT, (origB - origT) + (isTop ? -dy : dy)));
      newL = isLeft ? origR - newW : origL;
      newT = isTop ? origB - newH : origT;
    }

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

  const leftPx = cur.x * pw;
  const topPx = cur.y * ph;
  const widthPx = cur.w * pw;
  const heightPx = aspectRatio ? widthPx / aspectRatio : cur.h * ph;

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
          style={{
            left: leftPx,
            top: topPx,
            width: widthPx,
            height: heightPx,
            touchAction: disabled ? 'auto' : 'none'
          }}
          className={`absolute rounded-md border-2 select-none ${
            disabled ? 'pointer-events-none' : 'pointer-events-auto cursor-move'
          } ${selected ? 'z-10' : ''} ${className}`}
          onPointerDown={startDrag}
          onPointerMove={onMove}
          onPointerUp={onEnd}
          onPointerCancel={onEnd}
          onClick={e => e.stopPropagation()}
        >
          {children}
          {selected && !disabled && corners.map(([id, posCls]) => (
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
              <span className="w-3.5 h-3.5 rounded-full bg-blue-800 border-2 border-white shadow-sm block pointer-events-none" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Signer({
  file: singleFile,
  files,
  folderId = 'root',
  user,
  onUserUpdate,
  onClose,
  embedded = false,
  onImportFiles,
  onRemoveFile,
  onPickDrive,
  onClearFiles,
  focusFileId
}: any) {
  const fileList = Array.isArray(files) ? files : (singleFile ? [singleFile] : []);
  const isBatch = fileList.length > 1 || embedded;
  const showSidebar = isBatch;
  const [fileIdx, setFileIdx] = useState(0);
  useEffect(() => {
    if (!focusFileId || !fileList.length) return;
    const idx = fileList.findIndex(f => f.id === focusFileId);
    if (idx >= 0) setFileIdx(idx);
  }, [focusFileId, fileList.length]);
  const safeIdx = fileList.length ? Math.min(fileIdx, fileList.length - 1) : 0;
  const file = fileList[safeIdx] || null;
  const importRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [doc, setDoc] = useState<any>();
  const docCacheRef = useRef(new Map());
  const loadingPromisesRef = useRef(new Map());
  const lockedIdsRef = useRef(new Set());
  const [loadedCount, setLoadedCount] = useState(0);
  const [boxes, setBoxes] = useState({});
  const [fileStatuses, setFileStatuses] = useState({});
  const [batchResult, setBatchResult] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [base, setBase] = useState(0);
  const [sigList, setSigList] = useState(() => loadSavedSigList(user));
  const [sig, setSig] = useState(() => loadSavedSigList(user)[0] || null);
  const [pendingSig, setPendingSig] = useState(null);
  const [presets, setPresets] = useState(() => loadPosPresets(folderId, user?.username));
  const [opts, setOpts] = useState(() => loadOpts(user));
  const [optsSnapshot, setOptsSnapshot] = useState('');
  const [optsSaving, setOptsSaving] = useState(false);
  const [optsMsg, setOptsMsg] = useState('');
  const [stamp, setStamp] = useState<string | undefined>();
  const [previewStamp, setPreviewStamp] = useState<string | undefined>();
  const [drawnDraft, setDrawnDraft] = useState(null);
  const [aspect, setAspect] = useState(2);
  const [stampMeta, setStampMeta] = useState<any>(null);
  const prevStampMetaRef = useRef<any>(null);
  const [detectedKw, setDetectedKw] = useState<{ label: string; fontH: number } | null>(null);
  const [pad, setPad] = useState(false);
  const optsDirty = pad && optsSnapshot !== '' && JSON.stringify(opts) !== optsSnapshot;
  const box = file ? (boxes[file.id] || null) : null;
  const setBox = updater => {
    if (!file) return;
    setBoxes(prev => {
      const cur = prev[file.id] || null;
      const next = typeof updater === 'function' ? updater(cur) : updater;
      if (!next) {
        const copy = { ...prev };
        delete copy[file.id];
        return copy;
      }
      return { ...prev, [file.id]: next };
    });
  };
  useEffect(() => {
    const nextList = loadSavedSigList(user);
    setSigList(prev => {
      if (prev.length === nextList.length && prev.every((v, i) => v === nextList[i])) return prev;
      return nextList;
    });
    setSig(prev => {
      if (prev && nextList.includes(prev)) return prev;
      return nextList[0] || null;
    });
    setPendingSig(prev => {
      if (prev && nextList.includes(prev)) return prev;
      return nextList[0] || null;
    });
    if (!nextList.length) {
      setStamp(undefined);
      setBoxes({});
    }
  }, [user?.sig_image]);
  const placedBatchFiles = fileList.filter(f => boxes[f.id] && fileStatuses[f.id] !== 'saved');
  const [sigSelected, setSigSelected] = useState(false);
  const [activeTool, setActiveTool] = useState('sign'); // 'select' | 'sign' | 'text' | 'erase'
  const [textBoxes, setTextBoxes] = useState([]);
  const [selectedTextId, setSelectedTextId] = useState(null);
  const [rectBoxes, setRectBoxes] = useState([]);
  const [selectedRectId, setSelectedRectId] = useState(null);
  const [rectStyle, setRectStyle] = useState({ fillColor: '#ffffff', borderColor: '#dc2626', strokeWidth: 2 });
  const [deleteSigIdx, setDeleteSigIdx] = useState(null);
  const eraseMode = activeTool === 'erase';
  const [brushSize, setBrushSize] = useState(0.032);
  const [whiteouts, setWhiteouts] = useState({});
  const [strokeHistory, setStrokeHistory] = useState([]);
  const pageAspectsRef = useRef({});
  const firstAspectRef = useRef(0.707);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [backConfirmOpen, setBackConfirmOpen] = useState(false);
  const [clearBoxConfirmOpen, setClearBoxConfirmOpen] = useState(false);
  const [resetOptsConfirmOpen, setResetOptsConfirmOpen] = useState(false);
  const [msg, setMsg] = useState(file ? 'กำลังเปิดเอกสาร…' : '');
  const [busy, setBusy] = useState(false);
  const [saveProgress, setSaveProgress] = useState(null);
  const [autoPlacing, setAutoPlacing] = useState(false);
  const [autoKeywords, setAutoKeywords] = useState(() => loadAutoKeywords(user));
  const [autoKeyword, setAutoKeyword] = useState(() => loadActiveKeyword(loadAutoKeywords(user), user));
  const [keywordModalOpen, setKeywordModalOpen] = useState(false);
  const [newKeyword, setNewKeyword] = useState('');
  const [editingKeyword, setEditingKeyword] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const canvas = useRef<any>(null);
  const padWrapRef = useRef(null);
  const [padSize, setPadSize] = useState({ width: 300, height: 150 });
  const viewerRef = useRef(null);
  const contentRef = useRef(null);
  const pinchRef = useRef(null);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const url = file ? `/api/files/${file.id}` : '';
  const headers = { 'x-username': user.username, 'x-passcode': user.password, 'x-session': user.session };

  const calcBase = () => {
    const vw = viewerRef.current?.clientWidth || window.innerWidth;
    const vh = viewerRef.current?.clientHeight || Math.max(240, window.innerHeight - 210);
    const fitW = vw - 20;
    const fitHWidth = (vh - 20) * (firstAspectRef.current || 0.707);
    return Math.max(200, Math.round(Math.min(fitW, fitHWidth)));
  };

  const fitWidth = () => {
    const vw = viewerRef.current?.clientWidth || window.innerWidth;
    const targetW = Math.max(200, vw - 24);
    const nextZoom = Math.min(4.0, Math.max(0.5, +(targetW / (base || targetW)).toFixed(2)));
    setZoom(nextZoom);
  };

  const fitHeight = () => {
    const vh = viewerRef.current?.clientHeight || Math.max(240, window.innerHeight - 210);
    const targetW = Math.max(200, (vh - 24) * (firstAspectRef.current || 0.707));
    const nextZoom = Math.min(4.0, Math.max(0.5, +(targetW / (base || targetW)).toFixed(2)));
    setZoom(nextZoom);
  };

  const loadFileDoc = fileObj => {
    if (!fileObj) return Promise.resolve(null);
    if (docCacheRef.current.has(fileObj.id)) return Promise.resolve(docCacheRef.current.get(fileObj.id));
    if (loadingPromisesRef.current.has(fileObj.id)) return loadingPromisesRef.current.get(fileObj.id);
    const p = (async () => {
      try {
        let buf;
        if (fileObj.isLocal && fileObj.localFile) {
          buf = await fileObj.localFile.arrayBuffer();
        } else {
          const r = await fetch(`/api/files/${fileObj.id}`, { headers });
          if (!r.ok) {
            const d = await r.json().catch(() => ({}));
            throw new Error(d.error || 'เปิดไฟล์ไม่ได้');
          }
          lockedIdsRef.current.add(fileObj.id);
          buf = await r.arrayBuffer();
        }
        const loaded = await pdfjs.getDocument({ data: buf }).promise;
        docCacheRef.current.set(fileObj.id, loaded);
        setLoadedCount(docCacheRef.current.size);
        return loaded;
      } finally {
        loadingPromisesRef.current.delete(fileObj.id);
      }
    })();
    loadingPromisesRef.current.set(fileObj.id, p);
    return p;
  };

  // โหลดล่วงหน้าทุกไฟล์ที่เลือกในพื้นหลัง (ทีละ 3 ไฟล์พร้อมกัน) เพื่อสลับดูได้ทันทีไม่ต้องรอโหลด
  const fileIdsKey = fileList.map(f => f.id).join(',');
  useEffect(() => {
    if (!isBatch || !fileList.length) return;
    let cancelled = false;
    const queue = fileList.filter(f => !docCacheRef.current.has(f.id));
    if (!queue.length) {
      setLoadedCount(docCacheRef.current.size);
      return;
    }
    const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (!cancelled && queue.length) {
        const next = queue.shift();
        if (!next || docCacheRef.current.has(next.id)) continue;
        try {
          await loadFileDoc(next);
        } catch {}
      }
    });
    return () => { cancelled = true; void workers; };
  }, [fileIdsKey]);

  useEffect(() => {
    setBase(calcBase());
    const onResize = () => setBase(calcBase());
    window.addEventListener('resize', onResize);
    const onKey = e => {
      if (e.key !== 'Escape') return;
      setSelectedTextId(null);
      setSelectedRectId(null);
      setDeleteSigIdx(null);
      setPad(false);
      setSaveConfirmOpen(false);
      setBackConfirmOpen(false);
      setClearBoxConfirmOpen(false);
      setResetOptsConfirmOpen(false);
      setKeywordModalOpen(false);
      setConfirmDialog(null);
      setRejectOpen(false);
      setActiveTool('sign');
    };
    window.addEventListener('keydown', onKey);
    const beat = setInterval(() => {
      const ids = lockedIdsRef.current.size ? [...lockedIdsRef.current] : (file ? [file.id] : []);
      ids.forEach(fid => fetch(`/api/files/${fid}`, { method: 'PATCH', headers }).catch(() => {}));
    }, 45000);
    // โหลดตำแหน่งลายเซ็นที่จำไว้จาก Supabase DB (ใช้ได้ทุกเครื่อง)
    fetch(`/api/positions?folderId=${encodeURIComponent(folderId || 'root')}`, { headers })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d || !Array.isArray(d.presets)) return;
        setPresets(d.presets);
        cachePosPresets(folderId, d.presets, user?.username);
      })
      .catch(() => {});
    return () => {
      clearInterval(beat);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!file) {
      setDoc(undefined);
      setMsg('');
      return;
    }
    let dead = false;
    const cached = docCacheRef.current.get(file.id);
    if (cached) {
      setDoc(cached);
      setMsg('');
    } else {
      setDoc(undefined);
      setMsg('กำลังเปิดเอกสาร…');
      loadFileDoc(file)
        .then(async loaded => {
          if (dead || !loaded) return;
          try {
            const p1 = await loaded.getPage(1);
            const vp1 = p1.getViewport({ scale: 1 });
            if (vp1.height > 0) firstAspectRef.current = vp1.width / vp1.height;
          } catch {}
          setDoc(loaded);
          setBase(calcBase());
          setMsg('');
        })
        .catch(err => {
          if (dead) return;
          setMsg(err.message || 'เปิดไฟล์ไม่ได้ กรุณาลองใหม่อีกครั้ง');
        });
    }
    return () => { dead = true; };
  }, [file?.id]);

  // ซูมเข้า-ออกด้วย 2 นิ้ว (pinch-to-zoom) และ Ctrl/Cmd + ลูกกลิ้งเมาส์
  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    const MIN_ZOOM = 0.5;
    const MAX_ZOOM = 4.0;
    const onStart = e => {
      if (e.touches.length !== 2) return;
      const [t1, t2] = e.touches;
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      pinchRef.current = { startDist: dist, startZoom: zoomRef.current, ratio: 1 };
    };
    const onMove = e => {
      if (!pinchRef.current || e.touches.length !== 2) return;
      e.preventDefault();
      const [t1, t2] = e.touches;
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const rawRatio = dist / (pinchRef.current.startDist || 1);
      const targetZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, pinchRef.current.startZoom * rawRatio));
      const ratio = targetZoom / pinchRef.current.startZoom;
      pinchRef.current.ratio = ratio;
      if (contentRef.current) {
        contentRef.current.style.transformOrigin = 'top center';
        contentRef.current.style.transform = `scale(${ratio})`;
      }
    };
    const onEnd = e => {
      if (!pinchRef.current || e.touches.length >= 2) return;
      const { startZoom, ratio } = pinchRef.current;
      pinchRef.current = null;
      if (contentRef.current) contentRef.current.style.transform = '';
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +(startZoom * ratio).toFixed(2)));
      if (Math.abs(nextZoom - zoomRef.current) >= 0.03) setZoom(nextZoom);
    };
    const onWheel = e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom(z => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +(z + delta).toFixed(2))));
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd, { passive: true });
    el.addEventListener('touchcancel', onEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  useEffect(() => {
    if (!pad) return;
    const el = padWrapRef.current;
    if (!el) return;
    const sync = () => {
      const w = Math.max(200, Math.floor(el.clientWidth));
      const h = Math.max(110, Math.floor(el.clientHeight));
      setPadSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pad]);

  useEffect(() => {
    try { localStorage.setItem(userKey('sigOpts', user?.username), JSON.stringify(opts)); } catch {}
    if (!sig) return;
    let dead = false;
    compose(sig, user, opts).then(res => {
      if (dead) return;
      const prevMeta = prevStampMetaRef.current;
      prevStampMetaRef.current = res;
      setStamp(res.url);
      setAspect(res.aspect);
      setStampMeta(res);
      // เมื่อปรับขนาดหรือข้อความใต้ลายเซ็น ให้คงความสูงส่วนลายเซ็นเดิมและปรับกรอบตามสัดส่วนใหม่
      if (
        prevMeta &&
        (prevMeta.fontSize !== res.fontSize ||
          prevMeta.lineCount !== res.lineCount ||
          Math.abs(prevMeta.aspect - res.aspect) > 0.005)
      ) {
        setBoxes(prev => {
          const keys = Object.keys(prev);
          if (!keys.length) return prev;
          const next = { ...prev };
          for (const id of keys) {
            const b = prev[id];
            if (!b) continue;
            const pageAspect = pageAspectsRef.current[b.page] || firstAspectRef.current || 0.707;
            const sigHFrac = prevMeta.height > 0 ? prevMeta.sigAreaH / prevMeta.height : 1;
            const oldSigH = b.h * sigHFrac;
            let newH = oldSigH * (res.height / res.sigAreaH);
            let newW = (newH * res.aspect) / pageAspect;
            if (newW > 0.94) {
              newW = 0.94;
              newH = (newW * pageAspect) / res.aspect;
            }
            const centerX = b.x + b.w / 2;
            const oldSigCenterY = b.y + oldSigH / 2;
            const newSigH = newH * (res.sigAreaH / res.height);
            next[id] = {
              ...b,
              w: +newW.toFixed(4),
              h: +newH.toFixed(4),
              x: +Math.max(0, Math.min(centerX - newW / 2, 1 - newW)).toFixed(4),
              y: +Math.max(0, Math.min(oldSigCenterY - newSigH / 2, 0.98 - newH)).toFixed(4)
            };
          }
          return next;
        });
      }
    });
    return () => { dead = true; };
  }, [sig, opts]);

  useEffect(() => {
    if (!pad) return;
    const activeSrc = pendingSig !== null ? pendingSig : drawnDraft;
    if (!activeSrc) {
      setPreviewStamp(undefined);
      return;
    }
    let dead = false;
    compose(activeSrc, user, opts).then(res => {
      if (!dead) setPreviewStamp(res.url);
    });
    return () => { dead = true; };
  }, [pad, pendingSig, sig, drawnDraft, opts]);

  const persistSigList = nextList => {
    const cleaned = nextList.slice(0, 3);
    const serialized = cleaned.length ? JSON.stringify(cleaned) : '';
    try {
      if (cleaned.length) {
        localStorage.setItem(userKey('sigList', user?.username), serialized);
        localStorage.setItem(userKey('sig', user?.username), cleaned[0]);
        sessionStorage.setItem(userKey('sig', user?.username), cleaned[0]);
      } else {
        localStorage.removeItem(userKey('sigList', user?.username));
        localStorage.removeItem(userKey('sig', user?.username));
        sessionStorage.removeItem(userKey('sig', user?.username));
      }
    } catch {}
    setSigList(cleaned);
    onUserUpdate?.({ sig_image: serialized });
    fetch('/api/user/profile', {
      method: 'PATCH',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ sigImage: serialized })
    })
      .then(async r => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          setMsg(d.error || 'บันทึกลายเซ็นลงบัญชีไม่สำเร็จ');
          setTimeout(() => setMsg(''), 2600);
          return;
        }
        if (typeof d.sig_image === 'string') {
          onUserUpdate?.({ sig_image: d.sig_image });
        }
      })
      .catch(() => {
        setMsg('บันทึกลายเซ็นลงบัญชีไม่สำเร็จ');
        setTimeout(() => setMsg(''), 2600);
      });
  };

  const keep = s => {
    if (sigList.length >= 3 && !sigList.includes(s)) {
      setMsg('ลายเซ็นเต็มแล้ว (3/3) กรุณาลบของเดิมก่อนเพิ่มใหม่');
      setTimeout(() => setMsg(''), 2500);
      return;
    }
    const nextList = [s, ...sigList.filter(item => item !== s)].slice(0, 3);
    setSig(s);
    setDrawnDraft(null);
    setPad(false);
    persistSigList(nextList);
    setMsg('บันทึกลายเซ็นลงบัญชีแล้ว');
    setTimeout(() => setMsg(''), 1800);
  };

  const selectSavedSig = s => {
    if (!s) return;
    setSig(s);
    try {
      localStorage.setItem(userKey('sig', user?.username), s);
      sessionStorage.setItem(userKey('sig', user?.username), s);
    } catch {}
    setPad(false);
    setMsg('เลือกลายเซ็นแล้ว');
    setTimeout(() => setMsg(''), 1500);
  };

  const confirmSigModal = async () => {
    const useDraft = pendingSig === null && !!drawnDraft;
    const hasDrawn = canvas.current && !canvas.current.isEmpty();
    if ((useDraft || (pendingSig === null && hasDrawn)) && sigList.length >= 3) {
      setOptsMsg('ลายเซ็นเต็มแล้ว (3/3) กรุณาลบของเดิมก่อนเพิ่มใหม่');
      return;
    }
    if (optsDirty) {
      setOptsSaving(true);
      try {
        const { firstName, lastName, ...sigOpts } = opts;
        const r = await fetch('/api/user/profile', {
          method: 'PATCH',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify({ firstName, lastName, sigOpts })
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        onUserUpdate?.({
          name: d.name,
          first_name: d.first_name,
          last_name: d.last_name,
          sig_opts: d.sig_opts
        });
        setOptsSnapshot(JSON.stringify(opts));
      } catch (e) {
        setOptsMsg(e.message || 'บันทึกข้อความใต้ลายเซ็นไม่สำเร็จ');
        setOptsSaving(false);
        return;
      } finally {
        setOptsSaving(false);
      }
    }
    if (useDraft) {
      keep(drawnDraft);
      return;
    }
    if (pendingSig === null && hasDrawn) {
      keep(canvas.current.toDataURL());
      return;
    }
    if (pendingSig) {
      selectSavedSig(pendingSig);
      return;
    }
    setPad(false);
  };

  const requestClosePad = () => {
    const hasDrawn = !!drawnDraft || (canvas.current && !canvas.current.isEmpty());
    if (hasDrawn || optsDirty) {
      const items = [
        hasDrawn ? 'ลายเซ็นที่วาดค้างไว้' : '',
        optsDirty ? 'ข้อความใต้ลายเซ็นที่แก้ไข' : ''
      ].filter(Boolean).join(' และ ');
      setConfirmDialog({
        title: 'ยังไม่ได้บันทึกลายเซ็น',
        message: `คุณมี${items} หากปิดตอนนี้ข้อมูลที่ยังไม่ได้กด "ตกลง" จะหายไป`,
        confirmText: 'ปิดโดยไม่บันทึก',
        tone: 'danger',
        onConfirm: () => {
          setDrawnDraft(null);
          if (optsDirty && optsSnapshot) {
            try { setOpts(JSON.parse(optsSnapshot)); } catch {}
          }
          setPad(false);
        }
      });
      return;
    }
    setPad(false);
  };

  const deleteSavedSig = idx => {
    const target = sigList[idx];
    const nextList = sigList.filter((_, i) => i !== idx);
    persistSigList(nextList);
    if (pendingSig === target) {
      setPendingSig(nextList[0] || null);
    }
    if (sig === target) {
      const fallback = nextList[0] || null;
      setSig(fallback);
      if (!fallback) {
        setStamp(undefined);
        setBox(null);
      }
    }
  };

  const resetOpts = () => {
    setResetOptsConfirmOpen(false);
    localStorage.removeItem(userKey('sigOpts', user?.username));
    setOpts(DEFAULT_OPTS);
    setOptsMsg('ล้างค่าเรียบร้อย (กด "บันทึกลง DB" เพื่ออัปเดตฐานข้อมูล)');
  };

  const saveOptsToDb = async () => {
    setOptsSaving(true);
    setOptsMsg('กำลังบันทึกลงฐานข้อมูล…');
    try {
      const { firstName, lastName, ...sigOpts } = opts;
      const r = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, sigOpts })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      onUserUpdate?.({
        name: d.name,
        first_name: d.first_name,
        last_name: d.last_name,
        sig_opts: d.sig_opts
      });
      setOptsMsg('');
      setOptsSnapshot(JSON.stringify(opts));
      setMsg('บันทึกการตั้งค่าใต้ลายเซ็นแล้ว');
      setTimeout(() => setMsg(''), 2000);
    } catch (e) {
      setOptsMsg(e.message || 'บันทึกไม่สำเร็จ');
    } finally {
      setOptsSaving(false);
    }
  };

  const upload = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => keep(r.result);
    r.readAsDataURL(f);
  };

  const close = async (summaryMsg?: string) => {
    setBackConfirmOpen(false);
    const ids = [...lockedIdsRef.current];
    lockedIdsRef.current.clear();
    if (ids.length) {
      await Promise.all(ids.map(fid => fetch(`/api/files/${fid}`, { method: 'DELETE', headers }).catch(() => {})));
    } else if (doc && !file?.isLocal) {
      await fetch(url, { method: 'DELETE', headers }).catch(() => {});
    }
    onClose(summaryMsg);
  };

  const applyBoxToAll = () => {
    if (!box) return;
    setBoxes(prev => {
      const next = { ...prev };
      for (const f of fileList) {
        if (fileStatuses[f.id] === 'saved') continue;
        const loaded = docCacheRef.current.get(f.id);
        const safePage = loaded ? Math.min(box.page, loaded.numPages - 1) : box.page;
        next[f.id] = { ...box, page: safePage };
      }
      return next;
    });
    setMsg(`คัดลอกตำแหน่งไปทุกไฟล์แล้ว (${fileList.filter(f => fileStatuses[f.id] !== 'saved').length} ไฟล์)`);
    setTimeout(() => setMsg(''), 2000);
  };

  const requestClose = () => {
    const hasUnsaved = (isBatch ? placedBatchFiles.length > 0 : !!(box && stamp)) || strokeHistory.length > 0 || textBoxes.some(t => t.text.trim()) || rectBoxes.length > 0;
    if (hasUnsaved && !batchResult) {
      setBackConfirmOpen(true);
      return;
    }
    close();
  };

  const put = n => (cx, cy, pw, ph) => {
    if (activeTool === 'select') {
      setSelectedTextId(null);
      setSelectedRectId(null);
      setSigSelected(false);
      return;
    }
    if (activeTool === 'rect') {
      if (selectedRectId) {
        setSelectedRectId(null);
        return;
      }
      const id = `rb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const w = 0.22;
      const h = 0.08;
      const rb = {
        id,
        page: n,
        x: Math.max(0, Math.min(cx / pw - w / 2, 1 - w)),
        y: Math.max(0, Math.min(cy / ph - h / 2, 0.97 - h)),
        w,
        h,
        color: '#dc2626',
        filled: false,
        strokeWidth: 2.5
      };
      setRectBoxes(prev => [...prev, rb]);
      setSelectedRectId(id);
      setSelectedTextId(null);
      setSigSelected(false);
      setActiveTool('select');
      return;
    }
    if (activeTool === 'text') {
      if (selectedTextId) {
        setSelectedTextId(null);
        return;
      }
      const id = `tb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const w = 0.28;
      const h = 0.055;
      const tb = {
        id,
        page: n,
        x: Math.max(0, Math.min(cx / pw - w / 2, 1 - w)),
        y: Math.max(0, Math.min(cy / ph - h / 2, 0.97 - h)),
        w,
        h,
        text: 'ข้อความ',
        fontSize: 16
      };
      setTextBoxes(prev => [...prev, tb]);
      setSelectedTextId(id);
      setSigSelected(false);
      setActiveTool('select');
      return;
    }
    if (activeTool !== 'sign') return;
    if (selectedTextId) {
      setSelectedTextId(null);
      return;
    }
    if (sigSelected && box?.page === n) {
      setSigSelected(false);
      return;
    }
    if (!stamp) {
      setPendingSig(sig);
      setPad(true);
      return;
    }
    if (box?.page === n) return;
    const w = 0.34, h = (w * pw / aspect) / ph;
    setBox({
      page: n,
      w,
      h,
      x: Math.max(0, Math.min(cx / pw - w / 2, 1 - w)),
      y: Math.max(0, Math.min(cy / ph - h / 2, 0.97 - h))
    });
    setSigSelected(true);
    setActiveTool('select');
  };

  const selectedText = textBoxes.find(t => t.id === selectedTextId) || null;
  const updateTextBox = (id, patch) => {
    setTextBoxes(prev => prev.map(t => (t.id === id ? { ...t, ...patch } : t)));
  };
  const removeTextBox = id => {
    setTextBoxes(prev => prev.filter(t => t.id !== id));
    if (selectedTextId === id) setSelectedTextId(null);
  };
  const selectedRect = rectBoxes.find(r => r.id === selectedRectId) || null;
  const updateRectBox = (id, patch) => {
    setRectBoxes(prev => prev.map(r => (r.id === id ? { ...r, ...patch } : r)));
  };
  const removeRectBox = id => {
    setRectBoxes(prev => prev.filter(r => r.id !== id));
    if (selectedRectId === id) setSelectedRectId(null);
  };
  const handleDrawRect = (pageIdx, rectCoords) => {
    const id = `rb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const rb = {
      id,
      page: pageIdx,
      ...rectCoords,
      fillColor: rectStyle.fillColor,
      borderColor: rectStyle.borderColor,
      strokeWidth: rectStyle.strokeWidth
    };
    setRectBoxes(prev => [...prev, rb]);
    setSelectedRectId(id);
    setSelectedTextId(null);
    setSigSelected(false);
    setActiveTool('select');
  };

  const applyPreset = preset => {
    if (!stamp) {
      setPad(true);
      return;
    }
    if (!doc) return;
    const safePage = Math.min(preset.page, doc.numPages - 1);
    setBox({ ...preset, page: safePage });
    setSigSelected(true);
    setActiveTool('select');
    setMsg(`ใช้ตำแหน่งที่จำไว้แล้ว (หน้า ${safePage + 1})`);
    setTimeout(() => setMsg(''), 1800);
  };

  const syncAutoKeywordsToDb = (nextList, nextActive) => {
    fetch('/api/user/profile', {
      method: 'PATCH',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ autoKeywords: nextList, autoKeyword: nextActive })
    })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.ok && d.sig_opts) onUserUpdate?.({ sig_opts: d.sig_opts });
      })
      .catch(() => {});
  };

  const persistAutoKeywords = nextList => {
    const cleaned = nextList.length ? nextList : DEFAULT_AUTO_KEYWORDS;
    setAutoKeywords(cleaned);
    try { localStorage.setItem(userKey(AUTO_KW_KEY, user?.username), JSON.stringify(cleaned)); } catch {}
    const nextActive = cleaned.includes(autoKeyword) ? autoKeyword : cleaned[0];
    if (nextActive !== autoKeyword) {
      setAutoKeyword(nextActive);
      try { localStorage.setItem(userKey(AUTO_KW_ACTIVE_KEY, user?.username), nextActive); } catch {}
    }
    syncAutoKeywordsToDb(cleaned, nextActive);
  };

  const selectAutoKeyword = kw => {
    setAutoKeyword(kw);
    try { localStorage.setItem(userKey(AUTO_KW_ACTIVE_KEY, user?.username), kw); } catch {}
    syncAutoKeywordsToDb(autoKeywords, kw);
  };

  const addAutoKeyword = () => {
    const kw = newKeyword.trim();
    if (!kw) return;
    if (editingKeyword !== null) {
      const nextList = autoKeywords
        .map(k => (k === editingKeyword ? kw : k))
        .filter((k, idx, arr) => arr.indexOf(k) === idx);
      persistAutoKeywords(nextList);
      if (autoKeyword === editingKeyword || !nextList.includes(autoKeyword)) {
        selectAutoKeyword(kw);
      }
      setEditingKeyword(null);
      setNewKeyword('');
      return;
    }
    const nextList = autoKeywords.includes(kw) ? autoKeywords : [...autoKeywords, kw];
    persistAutoKeywords(nextList);
    selectAutoKeyword(kw);
    setNewKeyword('');
  };

  const startEditKeyword = kw => {
    setEditingKeyword(kw);
    setNewKeyword(kw);
  };

  const cancelEditKeyword = () => {
    setEditingKeyword(null);
    setNewKeyword('');
  };

  const removeAutoKeyword = kw => {
    if (editingKeyword === kw) cancelEditKeyword();
    const nextList = autoKeywords.filter(k => k !== kw);
    persistAutoKeywords(nextList);
  };

  const autoPlacePcqi = async (kwOverride?: string) => {
    const kw = (typeof kwOverride === 'string' ? kwOverride : autoKeyword).trim() || 'PCQI :';
    if (!stamp) {
      setPendingSig(sig);
      setPad(true);
      setMsg('กรุณาสร้างหรือเลือกลายเซ็นก่อน');
      setTimeout(() => setMsg(''), 2000);
      return;
    }
    if (!doc) return;
    setAutoPlacing(true);
    try {
      const pos = await findKeywordPosition(doc, kw, aspect || 2, stampMeta);
      if (!pos) {
        setMsg(`ไม่พบข้อความ "${kw}" ในเอกสารนี้`);
        setTimeout(() => setMsg(''), 2600);
        return;
      }
      const { label, matchedFontH, ...boxPos } = pos;
      if (matchedFontH) setDetectedKw({ label, fontH: matchedFontH });
      setBox(boxPos);
      setSigSelected(true);
      setActiveTool('select');
      const sizeNote = opts.matchKeywordSize && matchedFontH ? ` · ขนาดอักษร ${Math.round(matchedFontH)}pt` : '';
      setMsg(`วางอัตโนมัติตรง "${label}" แล้ว (หน้า ${pos.page + 1}${sizeNote})`);
      setTimeout(() => setMsg(''), 2400);
    } catch {
      setMsg(`ค้นหาข้อความ "${kw}" ไม่สำเร็จ`);
      setTimeout(() => setMsg(''), 2400);
    } finally {
      setAutoPlacing(false);
    }
  };

  const autoPlacePcqiAll = async (kwOverride?: string) => {
    const kw = (typeof kwOverride === 'string' ? kwOverride : autoKeyword).trim() || 'PCQI :';
    if (!stamp) {
      setPendingSig(sig);
      setPad(true);
      setMsg('กรุณาสร้างหรือเลือกลายเซ็นก่อน');
      setTimeout(() => setMsg(''), 2000);
      return;
    }
    const targets = fileList.filter(f => fileStatuses[f.id] !== 'saved');
    if (!targets.length) return;
    setAutoPlacing(true);
    let matched = 0;
    const missed = [];
    const nextBoxes = {};
    try {
      for (let i = 0; i < targets.length; i++) {
        const f = targets[i];
        setMsg(`กำลังค้นหา "${kw}" (${i + 1}/${targets.length})…`);
        try {
          const loaded = await loadFileDoc(f);
          const pos = await findKeywordPosition(loaded, kw, aspect || 2, stampMeta);
          if (pos) {
            const { label, matchedFontH, ...boxPos } = pos;
            if (matchedFontH && f.id === file?.id) setDetectedKw({ label, fontH: matchedFontH });
            else if (matchedFontH && !detectedKw) setDetectedKw({ label, fontH: matchedFontH });
            nextBoxes[f.id] = boxPos;
            matched++;
          } else {
            missed.push(f.name);
          }
        } catch {
          missed.push(f.name);
        }
      }
      if (Object.keys(nextBoxes).length) {
        setBoxes(prev => ({ ...prev, ...nextBoxes }));
        setSigSelected(true);
        setActiveTool('select');
      }
      if (missed.length === 0) {
        setMsg(`วางอัตโนมัติตรง "${kw}" ครบทั้ง ${matched} ไฟล์แล้ว`);
      } else {
        setMsg(`วางได้ ${matched}/${targets.length} ไฟล์ (ไม่พบ "${kw}" ${missed.length} ไฟล์)`);
      }
      setTimeout(() => setMsg(''), 3200);
    } finally {
      setAutoPlacing(false);
    }
  };

  const handleAddStroke = (pageIdx, stroke) => {
    setWhiteouts(prev => ({
      ...prev,
      [pageIdx]: [...(prev[pageIdx] || []), stroke]
    }));
    setStrokeHistory(prev => [...prev, pageIdx]);
  };
  const undoLastWhiteout = () => {
    if (!strokeHistory.length) return;
    const lastPage = strokeHistory[strokeHistory.length - 1];
    setStrokeHistory(prev => prev.slice(0, -1));
    setWhiteouts(prev => {
      const arr = prev[lastPage] || [];
      return { ...prev, [lastPage]: arr.slice(0, -1) };
    });
  };
  const clearAllWhiteouts = () => {
    setWhiteouts({});
    setStrokeHistory([]);
  };
  const totalWhiteouts = strokeHistory.length;
  const validTextCount = textBoxes.filter(t => t.text.trim()).length;
  const rectCount = rectBoxes.length;
  const canSave = (isBatch ? placedBatchFiles.length > 0 && !!stamp : !!(box && stamp)) || totalWhiteouts > 0 || validTextCount > 0 || rectCount > 0;

  const save = async (targetBatchFiles = placedBatchFiles) => {
    setSaveConfirmOpen(false);
    setBusy(true);
    try {
      const whiteoutPayload = (Object.entries(whiteouts) as [string, any[]][])
        .filter(([, arr]) => arr?.length > 0)
        .map(([pageStr, arr]) => ({
          page: Number(pageStr),
          image: renderWhiteoutPng(arr, pageAspectsRef.current[Number(pageStr)] || 0.707)
        }));
      const pwBase = base || 780;
      const textPayload = [
        ...textBoxes
          .filter(t => t.text.trim())
          .map(t => {
            const ph = pwBase / (pageAspectsRef.current[t.page] || 0.707);
            return {
              page: t.page,
              x: t.x,
              y: t.y,
              w: t.w,
              h: t.h,
              image: renderTextBoxPng(t.text.trim(), t.fontSize, t.w * pwBase, t.h * ph)
            };
          }),
        ...rectBoxes.map(r => {
          const ph = pwBase / (pageAspectsRef.current[r.page] || 0.707);
          return {
            page: r.page,
            x: r.x,
            y: r.y,
            w: r.w,
            h: r.h,
            image: renderRectBoxPng(r, r.w * pwBase, r.h * ph)
          };
        })
      ];

      // กรณีเลือกหลายไฟล์: บันทึกแบบขนานทีละ 3 ไฟล์
      if (isBatch && targetBatchFiles.length > 0 && stamp) {
        const total = targetBatchFiles.length;
        let okCount = 0;
        let doneCount = 0;
        let processed = 0;
        const failList = [];
        const firstBox = boxes[targetBatchFiles[0].id];
        setSaveProgress({ done: 0, total, ok: 0, fail: 0, currentName: targetBatchFiles[0]?.name || '' });
        setMsg('');

        for (let i = 0; i < total; i += 3) {
          const chunk = targetBatchFiles.slice(i, i + 3);
          setSaveProgress(prev => ({ ...prev, currentName: chunk[0]?.name || '' }));
          await Promise.all(
            chunk.map(async f => {
              const b = boxes[f.id];
              if (!b) {
                processed++;
                return;
              }
              const isCur = f.id === file.id;
              const body = isCur
                ? { ...b, image: stamp, whiteouts: whiteoutPayload, textBoxes: textPayload }
                : { ...b, image: stamp };
              try {
                if (f.isLocal && f.localFile) {
                  await stampLocalPdfAndDownload(f.localFile, {
                    box: b,
                    image: stamp,
                    whiteouts: isCur ? whiteoutPayload : [],
                    textBoxes: isCur ? textPayload : []
                  });
                  setFileStatuses(prev => ({ ...prev, [f.id]: 'saved' }));
                  okCount++;
                } else {
                  const r = await fetch(`/api/files/${f.id}`, {
                    method: 'POST',
                    headers: { ...headers, 'content-type': 'application/json' },
                    body: JSON.stringify(body)
                  });
                  const d = await r.json();
                  if (!r.ok) throw new Error(d.error || 'บันทึกไม่สำเร็จ');
                  lockedIdsRef.current.delete(f.id);
                  setFileStatuses(prev => ({ ...prev, [f.id]: 'saved' }));
                  okCount++;
                  if (d.done) doneCount++;
                }
              } catch (err) {
                setFileStatuses(prev => ({ ...prev, [f.id]: 'error' }));
                failList.push({ file: f, error: err.message || 'บันทึกไม่สำเร็จ' });
              } finally {
                processed++;
                setSaveProgress({
                  done: processed,
                  total,
                  ok: okCount,
                  fail: failList.length,
                  currentName: f.name
                });
              }
            })
          );
        }

        if (okCount > 0 && firstBox) {
          const nextPresets = savePosPreset(folderId, firstBox, user?.username);
          fetch('/api/positions', {
            method: 'PUT',
            headers: { ...headers, 'content-type': 'application/json' },
            body: JSON.stringify({ folderId: folderId || 'root', presets: nextPresets })
          }).catch(() => {});
        }
        setSaveProgress(null);
        setBusy(false);
        setMsg('');
        if (failList.length === 0) {
          await close(`บันทึกครบ ${okCount} ไฟล์แล้ว${doneCount > 0 ? ` (ย้ายไปโฟลเดอร์เซ็นแล้ว ${doneCount} ไฟล์)` : ''}`);
        } else {
          setBatchResult({ okCount, failList });
        }
        return;
      }

      setMsg('กำลังบันทึก…');
      if (file.isLocal && file.localFile) {
        await stampLocalPdfAndDownload(file.localFile, {
          box: box && stamp ? box : null,
          image: stamp,
          whiteouts: whiteoutPayload,
          textBoxes: textPayload
        });
        if (box && stamp) {
          const nextPresets = savePosPreset(folderId, box, user?.username);
          fetch('/api/positions', {
            method: 'PUT',
            headers: { ...headers, 'content-type': 'application/json' },
            body: JSON.stringify({ folderId: folderId || 'root', presets: nextPresets })
          }).catch(() => {});
        }
        onClose(`ดาวน์โหลดไฟล์ที่เซ็นแล้ว (${file.name})`);
        return;
      }
      const body = box && stamp
        ? { ...box, image: stamp, whiteouts: whiteoutPayload, textBoxes: textPayload }
        : { whiteouts: whiteoutPayload, textBoxes: textPayload };
      const r = await fetch(url, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      lockedIdsRef.current.delete(file.id);
      if (box && stamp) {
        const nextPresets = savePosPreset(folderId, box, user?.username);
        fetch('/api/positions', {
          method: 'PUT',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify({ folderId: folderId || 'root', presets: nextPresets })
        }).catch(() => {});
      }
      if (d.editOnly) {
        onClose('บันทึกการแก้ไขลง PDF แล้ว');
      } else {
        onClose(d.done ? 'เซ็นครบแล้ว ย้ายไปโฟลเดอร์เซ็นแล้ว' : 'บันทึกลายเซ็นแล้ว');
      }
    } catch (e) {
      setMsg(`บันทึกไม่สำเร็จ ${e.message || ''} ให้เปิดไฟล์ตรวจก่อนเซ็นซ้ำ`);
      setBusy(false);
    }
  };

  const reject = async () => {
    setBusy(true);
    setMsg('กำลังย้ายไปโฟลเดอร์ไม่อนุมัติ…');
    try {
      const r = await fetch(`${url}/reject`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ reason })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      onClose('ย้ายไฟล์ไปโฟลเดอร์ไม่อนุมัติแล้ว');
    } catch (e) {
      setMsg(`ไม่อนุมัติไม่สำเร็จ ${e.message || ''}`);
      setBusy(false);
      setRejectOpen(false);
    }
  };

  const readyBatchCount = fileList.filter(f => docCacheRef.current.has(f.id)).length;
  const fullNamePreview = [opts.firstName, opts.lastName].map(s => (s || '').trim()).filter(Boolean).join(' ') || user.name;

  return (
    <div className={`${embedded ? 'h-full' : 'h-dvh'} flex flex-col overflow-hidden`}>
      {onImportFiles && (
        <input
          ref={importRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={e => {
            onImportFiles(e.target.files);
            e.target.value = '';
          }}
        />
      )}
      <header className="shrink-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="w-full px-2.5 sm:px-3 py-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          {!embedded && (
            <button
              type="button"
              onClick={requestClose}
              disabled={busy}
              aria-label="กลับหน้ารายการ"
              className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 font-medium w-8 sm:w-auto sm:px-2.5 h-8 text-xs disabled:opacity-40"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M12.78 15.78a.75.75 0 0 1-1.06 0l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 1 1 1.06 1.06L8.06 10l4.72 4.72a.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
              </svg>
              <span className="hidden sm:inline">กลับ</span>
            </button>
          )}

          {/* ชื่อไฟล์ */}
          <div className="flex-1 min-w-[140px] max-w-xs flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 text-[9px] font-bold tracking-tight shrink-0">
              PDF
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="text-xs font-semibold text-slate-900 truncate leading-tight" title={file?.name || 'ยังไม่ได้เลือกไฟล์'}>
                {file ? file.name : 'เซ็นเอกสาร'}
              </h1>
              <div className="flex items-center gap-1 mt-0.5 min-h-[14px]">
                <span className="text-[10px] text-slate-500 whitespace-nowrap leading-none">
                  {!file ? 'นำเข้า PDF หรือเลือกจาก Drive' : doc ? `${doc.numPages} หน้า` : 'กำลังเปิด…'}
                </span>
                {file?.isLocal && (
                  <span className="hidden md:inline-flex items-center rounded bg-indigo-50 border border-indigo-200/70 px-1 py-0 text-[9px] font-medium text-indigo-800 whitespace-nowrap leading-[13px]">
                    ในเครื่อง
                  </span>
                )}
                {file?.roles?.length > 0 && (
                  <span className="hidden md:inline-flex items-center rounded bg-blue-50 border border-blue-200/70 px-1 py-0 text-[9px] font-medium text-blue-950 whitespace-nowrap leading-[13px]">
                    {([...new Set(file.roles)] as string[]).map(r => ROLES[r] + 'เซ็นแล้ว').join(', ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ซูม */}
          <div className="flex items-center bg-slate-100/90 border border-slate-200/70 rounded-lg p-0.5 shrink-0 h-8">
            <button
              type="button"
              className="w-7 h-full rounded-md hover:bg-white active:scale-95 text-slate-700 hover:text-blue-950 grid place-items-center"
              aria-label="กว้างเต็มจอ"
              title="กว้างเต็มจอ"
              onClick={fitWidth}
            >
              <FitWidthIcon />
            </button>
            <button
              type="button"
              className="w-7 h-full rounded-md hover:bg-white active:scale-95 text-slate-700 hover:text-blue-950 grid place-items-center"
              aria-label="สูงเต็มจอ"
              title="สูงเต็มจอ"
              onClick={fitHeight}
            >
              <FitHeightIcon />
            </button>
            <span className="w-px h-4 bg-slate-200 mx-0.5 shrink-0" aria-hidden="true" />
            <button
              type="button"
              className="w-6 h-full rounded-md hover:bg-white active:scale-95 text-slate-700 grid place-items-center text-sm font-medium leading-none"
              aria-label="ซูมออก"
              title="ซูมออก"
              onClick={() => setZoom(z => Math.max(0.5, +(z - 0.2).toFixed(2)))}
            >
              −
            </button>
            <button
              type="button"
              className="text-[11px] font-semibold text-slate-700 hover:text-blue-950 w-10 h-full rounded-md hover:bg-white/70 text-center tabular-nums"
              title="รีเซ็ตขนาดพอดีจอ (100%)"
              onClick={() => setZoom(1)}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="w-6 h-full rounded-md hover:bg-white active:scale-95 text-slate-700 grid place-items-center text-sm font-medium leading-none"
              aria-label="ซูมเข้า"
              title="ซูมเข้า"
              onClick={() => setZoom(z => Math.min(4.0, +(z + 0.2).toFixed(2)))}
            >
              +
            </button>
          </div>

          <span className="hidden xl:block w-px h-5 bg-slate-200 shrink-0" aria-hidden="true" />

          {/* เครื่องมือหลัก */}
          {doc && (
            <div className="flex items-center gap-1 shrink-0 w-full sm:w-auto">
              <div className="flex-1 sm:flex-initial grid grid-cols-5 gap-0.5 bg-slate-100/90 border border-slate-200/70 p-0.5 rounded-lg h-8">
                <button
                  type="button"
                  title="เครื่องมือเลือก/ย้าย (Move Tool)"
                  aria-label="เลือก/ย้าย"
                  onClick={() => { setSelectedRectId(null); setActiveTool('select'); }}
                  className={`inline-flex items-center justify-center rounded-md sm:w-8 h-full transition-all ${
                    activeTool === 'select'
                      ? 'bg-blue-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <PointerIcon />
                </button>

                <button
                  type="button"
                  title="วางลายเซ็น"
                  aria-label="วางลายเซ็น"
                  onClick={() => { setSelectedTextId(null); setSelectedRectId(null); setActiveTool('sign'); }}
                  className={`inline-flex items-center justify-center rounded-md sm:w-8 h-full transition-all ${
                    activeTool === 'sign'
                      ? 'bg-blue-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <SignatureIcon />
                </button>

                <button
                  type="button"
                  title="กล่องข้อความ"
                  aria-label="กล่องข้อความ"
                  onClick={() => { setSelectedRectId(null); setActiveTool('text'); }}
                  className={`inline-flex items-center justify-center rounded-md sm:w-8 h-full transition-all ${
                    activeTool === 'text'
                      ? 'bg-blue-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <TypeIcon />
                </button>

                <button
                  type="button"
                  title="กล่องสี่เหลี่ยม"
                  aria-label="กล่องสี่เหลี่ยม"
                  onClick={() => { setSelectedTextId(null); setActiveTool('rect'); }}
                  className={`inline-flex items-center justify-center rounded-md sm:w-8 h-full transition-all ${
                    activeTool === 'rect'
                      ? 'bg-blue-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <RectIcon />
                </button>

                <button
                  type="button"
                  title="ยางลบสีขาว"
                  aria-label="ยางลบสีขาว"
                  onClick={() => { setSelectedTextId(null); setSelectedRectId(null); setActiveTool('erase'); }}
                  className={`inline-flex items-center justify-center rounded-md sm:w-8 h-full transition-all ${
                    activeTool === 'erase'
                      ? 'bg-blue-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <EraserIcon />
                </button>
              </div>

              <button
                type="button"
                title="ลบกรอบลายเซ็นที่วาง"
                aria-label="ลบกรอบลายเซ็นที่วาง"
                disabled={!box}
                onClick={() => setClearBoxConfirmOpen(true)}
                className="shrink-0 w-8 h-8 rounded-lg grid place-items-center border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 disabled:opacity-30 disabled:bg-white disabled:border-slate-200 disabled:text-slate-400 text-base leading-none"
              >
                ×
              </button>
            </div>
          )}

          {/* วางอัตโนมัติ */}
          <div className="flex items-center gap-1 shrink-0 overflow-x-auto thin-scroll">
            {isBatch && (
              <button
                type="button"
                disabled={!doc || busy || autoPlacing}
                onClick={() => {
                  const cnt = fileList.filter(f => fileStatuses[f.id] !== 'saved').length;
                  setConfirmDialog({
                    title: 'ยืนยันวางลายเซ็นอัตโนมัติทุกไฟล์',
                    message: `ระบบจะค้นหา "${autoKeyword}" และวางลายเซ็นลงบน ${cnt} ไฟล์ที่ยังไม่บันทึก (ตำแหน่งเดิมที่วางไว้ในไฟล์ที่พบจะถูกแทนที่)`,
                    confirmText: `วางทุกไฟล์ (${cnt})`,
                    tone: 'primary',
                    onConfirm: () => autoPlacePcqiAll()
                  });
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white px-2.5 h-8 text-[11px] font-semibold whitespace-nowrap shadow-sm disabled:opacity-40"
                title={`ค้นหา "${autoKeyword}" และวางลายเซ็นอัตโนมัติทุกไฟล์ที่ยังไม่บันทึก`}
              >
                <TargetIcon />
                <span>{autoPlacing ? 'กำลังวาง…' : 'วางทุกไฟล์'}</span>
              </button>
            )}
            <div className="shrink-0 inline-flex items-center rounded-lg border border-indigo-200 bg-indigo-50/70 overflow-hidden h-8">
              <button
                type="button"
                disabled={!doc || busy || autoPlacing}
                onClick={() => autoPlacePcqi()}
                className="inline-flex items-center gap-1 hover:bg-indigo-100/80 text-indigo-900 px-2 h-full text-[11px] font-semibold whitespace-nowrap disabled:opacity-40 max-w-[120px]"
                title={`ค้นหาข้อความ "${autoKeyword}" แล้ววางลายเซ็นในไฟล์นี้`}
              >
                <span className="truncate">วาง: {autoKeyword}</span>
              </button>
              <button
                type="button"
                onClick={() => setKeywordModalOpen(true)}
                className="px-1.5 h-full border-l border-indigo-200 bg-white/70 hover:bg-indigo-100 text-indigo-700 text-[11px] font-medium whitespace-nowrap"
                title="เลือกหรือเพิ่มคำที่ต้องการค้นหา"
              >
                เปลี่ยน
              </button>
            </div>
          </div>

          {/* กลุ่มปุ่มดำเนินการ: แยก "ไม่อนุมัติ" ออกจาก "บันทึก" ชัดเจน กันกดพลาด */}
          <div className="flex items-center gap-1.5 ml-auto w-full sm:w-auto justify-between sm:justify-end shrink-0">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50/80 hover:bg-rose-100 text-rose-700 font-medium px-2.5 h-8 text-[11px] whitespace-nowrap disabled:opacity-35 transition-colors"
              disabled={!doc || busy || !!file?.isLocal}
              onClick={() => setRejectOpen(true)}
              title={file?.isLocal ? 'ไฟล์นำเข้าในเครื่องไม่มีโฟลเดอร์ไม่อนุมัติ' : 'ไม่อนุมัติเอกสาร'}
            >
              <RejectIcon />
              <span>ไม่อนุมัติ</span>
            </button>

            <span className="hidden sm:block w-px h-5 bg-slate-200 shrink-0" aria-hidden="true" />

            <button
              type="button"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 active:scale-[0.98] text-amber-900 font-semibold px-2.5 h-8 text-[11px] whitespace-nowrap transition-colors"
              onClick={() => {
                setPendingSig(sig);
                setOptsMsg('');
                setOptsSnapshot(JSON.stringify(opts));
                setPad(true);
              }}
              title={sig ? 'ลายเซ็นและตั้งค่าข้อความใต้ลายเซ็น' : 'สร้างลายเซ็น'}
            >
              <PenIcon />
              <span>ลายเซ็น</span>
            </button>

            <span className="hidden sm:block w-px h-5 bg-slate-200 shrink-0" aria-hidden="true" />

            <button
              type="button"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-semibold px-3.5 h-8 text-[11px] shadow-sm whitespace-nowrap disabled:opacity-35 transition-colors"
              disabled={!canSave || busy}
              onClick={() => setSaveConfirmOpen(true)}
              title="บันทึก"
            >
              <CheckIcon />
              <span>{isBatch && placedBatchFiles.length > 0 ? `บันทึก (${placedBatchFiles.length})` : 'บันทึก'}</span>
            </button>
          </div>
        </div>

        {showSidebar && (
          <div className="sm:hidden w-full px-2.5 pb-2 flex items-center gap-1.5 overflow-x-auto thin-scroll border-t border-slate-100 pt-1.5">
            {onPickDrive && (
              <button
                type="button"
                onClick={onPickDrive}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-2.5 h-7 text-[11px] font-semibold whitespace-nowrap shadow-sm"
              >
                เลือกจาก Drive
              </button>
            )}
            {onImportFiles && (
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white text-slate-700 px-2 h-7 text-[11px] font-medium whitespace-nowrap"
                title="นำเข้าไฟล์ PDF จากเครื่อง"
              >
                + PDF
              </button>
            )}
            {fileList.length > 0 && (
              <span className="text-[11px] font-medium text-slate-500 shrink-0 tabular-nums">
                {safeIdx + 1}/{fileList.length}:
              </span>
            )}
            {fileList.map((f, i) => {
              const st = fileStatuses[f.id];
              const hasB = !!boxes[f.id];
              const active = i === safeIdx;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => { setFileIdx(i); setSigSelected(true); }}
                  title={f.name}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-lg border px-2 h-7 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                      : st === 'saved'
                        ? 'bg-blue-50 text-blue-950 border-blue-200'
                        : st === 'error'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : hasB
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span className="tabular-nums font-bold">{i + 1}</span>
                  {st === 'saved' ? <span>✓</span> : st === 'error' ? <span>!</span> : hasB ? <span>●</span> : null}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {(msg || (doc && (activeTool === 'erase' || activeTool === 'text' || (!box && !totalWhiteouts && !validTextCount)))) && (
        <div className={`fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 w-full max-w-md flex justify-center transition-all ${
          doc && (eraseMode || selectedText || selectedRect) ? 'bottom-[74px]' : 'bottom-4'
        }`}>
          <p role="status" className={`pointer-events-auto text-[11px] sm:text-xs font-medium rounded-full px-3 py-1 shadow-md backdrop-blur-md border ${
            msg?.includes('ไม่')
              ? 'bg-rose-50/95 text-rose-700 border-rose-200'
              : 'bg-blue-950/90 text-white border-blue-950'
          }`}>
            {msg || (
              activeTool === 'select'
                ? 'แตะลายเซ็น/ข้อความเพื่อเลือกและย้าย · แตะที่ว่างเพื่อซ่อนขอบ'
                : activeTool === 'erase'
                  ? 'ลากนิ้ว/เมาส์เพื่อระบายสีขาว (บนมือถือวงกลมจะอยู่เหนือปลายนิ้ว)'
                  : activeTool === 'text'
                    ? 'แตะบนหน้า PDF เพื่อวางกล่องข้อความ'
                    : (stamp ? 'แตะบนหน้า PDF เพื่อวางลายเซ็น' : 'กด "ลายเซ็น" เพื่อสร้างลายเซ็น')
            )}
          </p>
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {showSidebar && (
          <aside className="hidden sm:flex sm:flex-col w-56 shrink-0 bg-white/95 border-r border-slate-200/80 min-h-0">
            <div className="px-2.5 py-2 border-b border-slate-100 space-y-1.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">ไฟล์ที่เลือก ({fileList.length})</span>
                <span className="text-[10px] font-medium text-blue-900 bg-blue-50 border border-blue-200/70 rounded-md px-1.5 py-0.5 tabular-nums">
                  วาง {placedBatchFiles.length}
                </span>
              </div>
              {(onPickDrive || onImportFiles) && (
                <div className="flex items-center gap-1">
                  {onPickDrive && (
                    <button
                      type="button"
                      onClick={onPickDrive}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white h-8 px-2 text-[11px] font-semibold whitespace-nowrap shadow-sm"
                      title="เลือกไฟล์จาก Google Drive"
                    >
                      เลือกจาก Drive
                    </button>
                  )}
                  {onImportFiles && (
                    <button
                      type="button"
                      onClick={() => importRef.current?.click()}
                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 h-8 px-2 text-[11px] font-medium whitespace-nowrap"
                      title="นำเข้าไฟล์ PDF จากเครื่อง"
                    >
                      + PDF
                    </button>
                  )}
                </div>
              )}
              {fileList.length > 0 && (
                <div className="flex items-center justify-between text-[10px]">
                  <span className={readyBatchCount >= fileList.length ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                    {readyBatchCount >= fileList.length ? 'นำเข้าครบแล้ว' : `กำลังนำเข้า ${readyBatchCount}/${fileList.length}`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {readyBatchCount < fileList.length && (
                      <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-blue-200 border-t-blue-800 animate-spin" />
                    )}
                    {onClearFiles && (
                      <button
                        type="button"
                        onClick={() => setConfirmDialog({
                          title: 'ยืนยันล้างรายการไฟล์',
                          message: `ต้องการนำไฟล์ทั้งหมด ${fileList.length} ไฟล์ออกจากคิวใช่หรือไม่?`,
                          confirmText: 'ล้างทั้งหมด',
                          tone: 'danger',
                          onConfirm: () => { setBoxes({}); setFileStatuses({}); onClearFiles(); }
                        })}
                        className="text-rose-500 hover:text-rose-700 font-medium"
                      >
                        ล้าง
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto thin-scroll p-1.5 space-y-1">
              {fileList.length === 0 ? (
                <div className="px-2 py-6 text-center text-[11px] text-slate-400">
                  ยังไม่มีไฟล์ในรายการ
                </div>
              ) : fileList.map((f, i) => {
                const st = fileStatuses[f.id];
                const hasB = !!boxes[f.id];
                const isReady = docCacheRef.current.has(f.id);
                const active = i === safeIdx;
                return (
                  <div
                    key={f.id}
                    className={`w-full rounded-lg border flex items-center gap-1 pr-1 transition-colors ${
                      active
                        ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                        : st === 'saved'
                          ? 'bg-blue-50/70 text-blue-950 border-blue-200 hover:bg-blue-50'
                          : st === 'error'
                            ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100/70'
                            : hasB
                              ? 'bg-emerald-50/70 text-emerald-900 border-emerald-200 hover:bg-emerald-50'
                              : 'bg-white text-slate-700 border-transparent hover:bg-slate-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => { setFileIdx(i); setSigSelected(true); }}
                      title={isReady ? f.name : `${f.name} (กำลังนำเข้า)`}
                      className="flex-1 min-w-0 text-left px-2 py-1.5 flex items-center gap-2"
                    >
                      <span className={`shrink-0 w-5 h-5 rounded-md text-[10px] font-bold grid place-items-center tabular-nums ${
                        active ? 'bg-white/20 text-white' : f.isLocal ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {i + 1}
                      </span>
                      <span className="flex-1 min-w-0 text-[11px] font-medium truncate">{f.name}</span>
                      {st === 'saved' ? (
                        <span className={`text-xs font-bold shrink-0 ${active ? 'text-white' : 'text-blue-900'}`}>✓</span>
                      ) : st === 'error' ? (
                        <span className={`text-xs font-bold shrink-0 ${active ? 'text-amber-200' : 'text-rose-600'}`}>!</span>
                      ) : hasB ? (
                        <span className={`text-[10px] shrink-0 ${active ? 'text-blue-200' : 'text-emerald-600'}`}>●</span>
                      ) : !isReady ? (
                        <span className={`w-2.5 h-2.5 shrink-0 rounded-full border-[1.5px] animate-spin ${active ? 'border-white/30 border-t-white' : 'border-slate-200 border-t-blue-800'}`} />
                      ) : null}
                    </button>
                    {onRemoveFile && (
                      <button
                        type="button"
                        onClick={() => onRemoveFile(f.id)}
                        title={`นำ "${f.name}" ออก`}
                        aria-label={`นำ ${f.name} ออก`}
                        className={`w-5 h-5 rounded-md text-xs leading-none grid place-items-center shrink-0 ${
                          active ? 'text-white/75 hover:bg-white/20 hover:text-white' : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                        }`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        )}

      <div
        ref={viewerRef}
        className="flex-1 min-w-0 min-h-0 overflow-auto thin-scroll px-2 pt-2.5 pb-4"
        style={{ touchAction: 'pan-x pan-y' }}
      >
        {!file && (
          <div
            onDragOver={e => { if (onImportFiles) { e.preventDefault(); setDragOver(true); } }}
            onDragLeave={() => setDragOver(false)}
            onDrop={e => {
              if (!onImportFiles) return;
              e.preventDefault();
              setDragOver(false);
              onImportFiles(e.dataTransfer?.files);
            }}
            className={`max-w-sm mx-auto mt-14 sm:mt-24 rounded-2xl border-2 border-dashed p-8 text-center space-y-2 transition-all ${
              dragOver ? 'border-blue-600 bg-blue-50/80 scale-[0.99]' : 'border-slate-200 bg-white/80'
            }`}
          >
            <div className="w-11 h-11 mx-auto rounded-2xl bg-blue-50 text-blue-900 border border-blue-100 grid place-items-center">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 3v5h5M9 13h6M9 17h4" />
              </svg>
            </div>
            <p className="text-sm font-bold text-slate-800">ยังไม่ได้เลือกเอกสาร</p>
            <p className="text-xs text-slate-500 leading-relaxed">
              <span className="hidden sm:inline">กด <strong>เลือกจาก Drive</strong> หรือ <strong>+ PDF</strong> ที่แถบด้านซ้าย</span>
              <span className="sm:hidden">กด <strong>เลือกจาก Drive</strong> หรือ <strong>+ PDF</strong> ด้านบน</span>
              <br />หรือลากไฟล์ PDF มาวางในพื้นที่นี้ได้เลย
            </p>
          </div>
        )}
        {file && !doc && !msg?.includes('ไม่') && (
          <div className="max-w-xs mx-auto mt-16 rounded-2xl bg-white border border-slate-200/80 shadow-md p-6 text-center space-y-3">
            <div className="w-9 h-9 mx-auto rounded-full border-[3px] border-blue-100 border-t-blue-900 animate-spin" />
            <div>
              <p className="text-sm font-semibold text-slate-800">กำลังเปิดเอกสาร…</p>
              <p className="text-xs text-slate-500 mt-1 truncate">{file.name}</p>
            </div>
          </div>
        )}
        {file && !doc && msg?.includes('ไม่') && (
          <div className="max-w-xs mx-auto mt-16 rounded-2xl bg-white border border-rose-200 shadow-md p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-700">{msg}</p>
            {!embedded && <button className={ghostBtn} onClick={() => close()}>กลับไปหน้ารายการ</button>}
          </div>
        )}
        <div ref={contentRef} className="will-change-transform">
          {doc && base > 0 && Array.from({ length: doc.numPages }, (_, n) => {
            const width = Math.round(base * zoom);
            return (
              <Page
                key={n}
                doc={doc}
                n={n}
                width={width}
                onPlace={put(n)}
                eraseMode={eraseMode}
                brushSize={brushSize}
                strokes={whiteouts[n]}
                onAddStroke={handleAddStroke}
                rectDrawMode={activeTool === 'rect'}
                rectStyle={rectStyle}
                onDrawRect={handleDrawRect}
                onAspect={(idx, a) => { pageAspectsRef.current[idx] = a; }}
              >
                {textBoxes.filter(tb => tb.page === n).map(tb => {
                  const isSel = selectedTextId === tb.id;
                  return (
                    <TransformBox
                      key={tb.id}
                      x={tb.x}
                      y={tb.y}
                      w={tb.w}
                      h={tb.h}
                      minW={56}
                      minH={24}
                      selected={isSel}
                      disabled={activeTool === 'erase'}
                      className={
                        isSel
                          ? 'border-dashed border-blue-800 bg-white/85'
                          : 'border-transparent hover:border-slate-300/80 bg-transparent'
                      }
                      onSelect={() => {
                        setActiveTool('text');
                        setSelectedTextId(tb.id);
                        setSelectedRectId(null);
                        setSigSelected(false);
                      }}
                      onChange={next => updateTextBox(tb.id, next)}
                    >
                      <div
                        className="w-full h-full px-1.5 flex items-center overflow-hidden select-none pointer-events-none"
                        style={{ fontSize: `${(tb.fontSize || 16) * (width / (base || 780))}px`, color: '#0b2a6f', lineHeight: 1.25 }}
                      >
                        <span className="truncate">{tb.text || 'ข้อความ'}</span>
                      </div>
                    </TransformBox>
                  );
                })}
                {rectBoxes.filter(rb => rb.page === n).map(rb => {
                  const isSel = selectedRectId === rb.id;
                  return (
                    <TransformBox
                      key={rb.id}
                      x={rb.x}
                      y={rb.y}
                      w={rb.w}
                      h={rb.h}
                      minW={24}
                      minH={20}
                      selected={isSel}
                      disabled={activeTool === 'erase'}
                      className={isSel ? 'border-dashed border-blue-800 bg-transparent' : 'border-transparent bg-transparent'}
                      onSelect={() => {
                        setSelectedTextId(null);
                        setSigSelected(false);
                        setSelectedRectId(rb.id);
                        setActiveTool('select');
                      }}
                      onChange={next => updateRectBox(rb.id, next)}
                    >
                      <div
                        className="w-full h-full pointer-events-none select-none"
                        style={{
                          backgroundColor: rb.fillColor && rb.fillColor !== 'transparent' ? rb.fillColor : 'transparent',
                          border: rb.borderColor && rb.borderColor !== 'transparent' && (rb.strokeWidth ?? 0) > 0
                            ? `${rb.strokeWidth}px solid ${rb.borderColor}`
                            : 'none',
                          boxSizing: 'border-box'
                        }}
                      />
                    </TransformBox>
                  );
                })}
                {box?.page === n && stamp && (
                  <TransformBox
                    x={box.x}
                    y={box.y}
                    w={box.w}
                    h={box.h}
                    minW={48}
                    minH={24}
                    aspectRatio={aspect || 2}
                    selected={sigSelected && (activeTool === 'sign' || activeTool === 'select')}
                    disabled={activeTool === 'erase'}
                    className={
                      sigSelected && (activeTool === 'sign' || activeTool === 'select')
                        ? 'border-dashed border-blue-800 bg-blue-50/15'
                        : 'border-transparent hover:border-blue-300/70'
                    }
                    onSelect={() => {
                      setSelectedTextId(null);
                      if (activeTool !== 'select') setActiveTool('sign');
                      setSigSelected(true);
                    }}
                    onChange={next => setBox(b => ({ ...b, ...next }))}
                  >
                    <img src={stamp} alt="ลายเซ็น" draggable={false} className="w-full h-full select-none pointer-events-none" />
                  </TransformBox>
                )}
              </Page>
            );
          })}
        </div>
      </div>
      </div>

      {/* แถบตัวเลือกเครื่องมือ (แสดงเฉพาะตอนใช้ยางลบ, กล่องข้อความ หรือวาด/แก้ไขกล่องสี่เหลี่ยม) */}
      {doc && (eraseMode || selectedText || selectedRect || activeTool === 'rect') && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-16px)]">
          <div className="flex flex-wrap items-center justify-center gap-1.5 bg-white/95 backdrop-blur-md border border-slate-200 shadow-xl rounded-2xl p-1.5">
            {eraseMode ? (
              <>
                {[
                  [0.016, 'เล็ก'],
                  [0.032, 'กลาง'],
                  [0.06, 'ใหญ่']
                ].map(([sz, label]) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setBrushSize(Number(sz))}
                    className={`rounded-xl border px-2.5 h-9 text-xs font-medium whitespace-nowrap ${
                      brushSize === sz
                        ? 'bg-blue-50 border-blue-500 text-blue-950'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={!totalWhiteouts}
                  onClick={undoLastWhiteout}
                  title="ย้อนเส้นล่าสุด"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-2.5 h-9 text-xs font-medium disabled:opacity-35 whitespace-nowrap"
                >
                  <UndoIcon />
                  <span className="hidden sm:inline">ย้อน</span>
                </button>
                <button
                  type="button"
                  disabled={!totalWhiteouts}
                  onClick={() => setConfirmDialog({
                    title: 'ยืนยันล้างรอยยางลบทั้งหมด',
                    message: `ต้องการลบรอยระบายสีขาวทั้งหมด ${totalWhiteouts} เส้นใช่หรือไม่?`,
                    confirmText: 'ล้างทั้งหมด',
                    tone: 'danger',
                    onConfirm: clearAllWhiteouts
                  })}
                  title="ล้างสีขาวทั้งหมด"
                  className="rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 h-9 text-xs font-medium disabled:opacity-35 whitespace-nowrap"
                >
                  ล้าง
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTool('sign')}
                  className="rounded-xl bg-blue-900 hover:bg-blue-950 text-white px-2.5 h-9 text-xs font-medium whitespace-nowrap"
                >
                  เสร็จ
                </button>
              </>
            ) : selectedText ? (
              <>
                <input
                  autoFocus
                  className="w-36 sm:w-52 rounded-xl border border-slate-200 bg-slate-50 px-2.5 h-9 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-800/25 focus:border-blue-800"
                  placeholder="พิมพ์ข้อความ…"
                  value={selectedText.text}
                  onChange={e => updateTextBox(selectedText.id, { text: e.target.value })}
                />
                <select
                  aria-label="ขนาดข้อความ"
                  className="rounded-xl border border-slate-200 bg-white px-1.5 h-9 text-xs text-slate-700"
                  value={selectedText.fontSize}
                  onChange={e => updateTextBox(selectedText.id, { fontSize: Number(e.target.value) })}
                >
                  <option value={12}>เล็ก</option>
                  <option value={16}>กลาง</option>
                  <option value={22}>ใหญ่</option>
                </select>
                <button
                  type="button"
                  title="ลบกล่องข้อความนี้"
                  onClick={() => setConfirmDialog({
                    title: 'ยืนยันลบกล่องข้อความ',
                    message: `ต้องการลบกล่องข้อความ "${selectedText.text || 'ข้อความ'}" ใช่หรือไม่?`,
                    confirmText: 'ลบ',
                    tone: 'danger',
                    onConfirm: () => removeTextBox(selectedText.id)
                  })}
                  className="rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 h-9 text-xs font-medium whitespace-nowrap"
                >
                  ลบ
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTextId(null)}
                  className="rounded-xl bg-blue-900 hover:bg-blue-950 text-white px-2.5 h-9 text-xs font-medium whitespace-nowrap"
                >
                  เสร็จ
                </button>
              </>
            ) : (selectedRect || activeTool === 'rect') ? (
              (() => {
                const curRect = selectedRect || rectStyle;
                const applyStyle = patch => {
                  setRectStyle(prev => ({ ...prev, ...patch }));
                  if (selectedRect) updateRectBox(selectedRect.id, patch);
                };
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => applyStyle({ fillColor: '#ffffff', borderColor: 'transparent', strokeWidth: 0 })}
                      className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-2 h-8 text-[11px] font-medium whitespace-nowrap"
                      title="พื้นหลังสีขาวทึบ ไม่มีเส้นขอบ (ใช้ปิดทับข้อความแทนยางลบ)"
                    >
                      ขาวทึบปิดทับ
                    </button>
                    <span className="w-px h-5 bg-slate-200 shrink-0" aria-hidden="true" />
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] font-medium text-slate-500">พื้น:</span>
                      <button
                        type="button"
                        onClick={() => applyStyle({ fillColor: 'transparent' })}
                        title="พื้นหลังโปร่งใส"
                        className={`w-5 h-5 rounded-full border text-[9px] leading-none grid place-items-center bg-slate-50 text-rose-500 ${
                          !curRect.fillColor || curRect.fillColor === 'transparent' ? 'ring-2 ring-blue-800 ring-offset-1 border-blue-600' : 'border-slate-300'
                        }`}
                      >
                        ×
                      </button>
                      {RECT_COLORS.map(c => (
                        <button
                          key={`fill_${c}`}
                          type="button"
                          onClick={() => applyStyle({ fillColor: c })}
                          title={`พื้นสี ${c}`}
                          className={`w-5 h-5 rounded-full border ${
                            curRect.fillColor === c ? 'ring-2 ring-blue-800 ring-offset-1 border-blue-600' : 'border-slate-300'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="เลือกสีพื้นหลัง"
                        value={curRect.fillColor && curRect.fillColor !== 'transparent' ? curRect.fillColor : '#ffffff'}
                        onChange={e => applyStyle({ fillColor: e.target.value })}
                        className="w-6 h-6 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
                      />
                    </div>
                    <span className="w-px h-5 bg-slate-200 shrink-0" aria-hidden="true" />
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] font-medium text-slate-500">เส้น:</span>
                      <button
                        type="button"
                        onClick={() => applyStyle({ borderColor: 'transparent', strokeWidth: 0 })}
                        title="ไม่มีเส้นขอบ"
                        className={`w-5 h-5 rounded-full border text-[9px] leading-none grid place-items-center bg-slate-50 text-rose-500 ${
                          !curRect.borderColor || curRect.borderColor === 'transparent' || !curRect.strokeWidth ? 'ring-2 ring-blue-800 ring-offset-1 border-blue-600' : 'border-slate-300'
                        }`}
                      >
                        ×
                      </button>
                      {RECT_COLORS.map(c => (
                        <button
                          key={`bd_${c}`}
                          type="button"
                          onClick={() => applyStyle({ borderColor: c, strokeWidth: curRect.strokeWidth > 0 ? curRect.strokeWidth : 2 })}
                          title={`เส้นสี ${c}`}
                          className={`w-5 h-5 rounded-full border ${
                            curRect.borderColor === c && (curRect.strokeWidth ?? 0) > 0 ? 'ring-2 ring-blue-800 ring-offset-1 border-blue-600' : 'border-slate-300'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                      <select
                        aria-label="ความหนาเส้น"
                        className="rounded-lg border border-slate-200 bg-white px-1 h-7 text-[11px] text-slate-700"
                        value={curRect.strokeWidth ?? 0}
                        onChange={e => {
                          const sw = Number(e.target.value);
                          applyStyle({
                            strokeWidth: sw,
                            borderColor: sw > 0 && (!curRect.borderColor || curRect.borderColor === 'transparent') ? '#dc2626' : curRect.borderColor
                          });
                        }}
                      >
                        <option value={0}>ไม่มี</option>
                        <option value={1.5}>บาง</option>
                        <option value={2.5}>กลาง</option>
                        <option value={4}>หนา</option>
                      </select>
                    </div>
                    {selectedRect && (
                      <button
                        type="button"
                        title="ลบกล่องสี่เหลี่ยมนี้"
                        onClick={() => setConfirmDialog({
                          title: 'ยืนยันลบกล่องสี่เหลี่ยม',
                          message: 'ต้องการลบกล่องสี่เหลี่ยมนี้ใช่หรือไม่?',
                          confirmText: 'ลบ',
                          tone: 'danger',
                          onConfirm: () => removeRectBox(selectedRect.id)
                        })}
                        className="rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 h-8 text-xs font-medium whitespace-nowrap"
                      >
                        ลบ
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRectId(null);
                        if (activeTool === 'rect') setActiveTool('select');
                      }}
                      className="rounded-xl bg-blue-900 hover:bg-blue-950 text-white px-2.5 h-8 text-xs font-medium whitespace-nowrap"
                    >
                      เสร็จ
                    </button>
                  </>
                );
              })()
            ) : null}
          </div>
        </div>
      )}

      {saveProgress && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm grid place-items-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 w-full max-w-sm space-y-4 text-center">
            <div className="w-11 h-11 mx-auto rounded-full border-[3.5px] border-blue-100 border-t-blue-900 animate-spin" />
            <div className="space-y-1">
              <h2 className="font-bold text-base text-slate-900">
                กำลังบันทึกเอกสาร ({saveProgress.done}/{saveProgress.total})
              </h2>
              {saveProgress.currentName && (
                <p className="text-xs text-slate-500 truncate" title={saveProgress.currentName}>
                  {saveProgress.currentName}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-blue-800 rounded-full transition-all duration-200"
                  style={{ width: `${saveProgress.total ? Math.round((saveProgress.done / saveProgress.total) * 100) : 0}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-medium tabular-nums">
                <span className="text-blue-900">สำเร็จ {saveProgress.ok}</span>
                <span className="text-slate-600">
                  {saveProgress.total ? Math.round((saveProgress.done / saveProgress.total) * 100) : 0}%
                </span>
                <span className={saveProgress.fail > 0 ? 'text-rose-600' : 'text-slate-400'}>
                  ไม่สำเร็จ {saveProgress.fail}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">กรุณาอย่าปิดหน้านี้จนกว่าจะบันทึกเสร็จ</p>
          </div>
        </div>
      )}

      {keywordModalOpen && (
        <div className={modalWrap} onClick={() => setKeywordModalOpen(false)}>
          <div className={modalCard} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-base text-slate-900">คำค้นหาสำหรับวางอัตโนมัติ</h2>
              <button
                type="button"
                onClick={() => setKeywordModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 grid place-items-center text-lg leading-none"
                aria-label="ปิด"
              >
                ×
              </button>
            </div>
            <p className="text-xs text-slate-500">
              เลือกคำที่ต้องการให้ระบบค้นหาใน PDF ขนาดลายเซ็นจะถูกปรับให้ใกล้เคียงกับขนาดตัวหนังสือของบรรทัดนั้น
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto thin-scroll">
              {autoKeywords.map(kw => {
                const active = kw === autoKeyword;
                const isEditing = kw === editingKeyword;
                return (
                  <div
                    key={kw}
                    className={`inline-flex items-center rounded-lg border text-xs transition-colors overflow-hidden ${
                      isEditing
                        ? 'bg-amber-50 text-amber-900 border-amber-400 ring-1 ring-amber-300'
                        : active
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectAutoKeyword(kw)}
                      className="px-2.5 h-8 font-medium whitespace-nowrap"
                    >
                      {kw}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditKeyword(kw)}
                      className={`px-1.5 h-8 text-[11px] border-l ${
                        isEditing
                          ? 'border-amber-300 text-amber-700'
                          : active
                            ? 'border-sky-500 hover:bg-sky-700 text-sky-100'
                            : 'border-slate-200 hover:bg-amber-50 hover:text-amber-700 text-slate-400'
                      }`}
                      title={`แก้ไข "${kw}"`}
                      aria-label={`แก้ไข ${kw}`}
                    >
                      ✎
                    </button>
                    {autoKeywords.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setConfirmDialog({
                          title: 'ยืนยันลบคำค้นหา',
                          message: `ต้องการลบคำค้นหา "${kw}" ออกจากรายการใช่หรือไม่?`,
                          confirmText: 'ลบ',
                          tone: 'danger',
                          onConfirm: () => removeAutoKeyword(kw)
                        })}
                        className={`px-1.5 h-8 text-xs border-l ${
                          isEditing
                            ? 'border-amber-300 hover:bg-rose-50 hover:text-rose-600 text-amber-600'
                            : active
                              ? 'border-sky-500 hover:bg-sky-700 text-sky-100'
                              : 'border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-400'
                        }`}
                        title={`ลบ "${kw}"`}
                        aria-label={`ลบ ${kw}`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <form
              className="flex gap-1.5"
              onSubmit={e => {
                e.preventDefault();
                addAutoKeyword();
              }}
            >
              <input
                className={fieldCls}
                placeholder={editingKeyword !== null ? 'แก้ไขคำค้นหา…' : 'พิมพ์คำค้นหาใหม่ เช่น QA :, Verified by'}
                value={newKeyword}
                onChange={e => setNewKeyword(e.target.value)}
              />
              {editingKeyword !== null && (
                <button type="button" onClick={cancelEditKeyword} className={ghostBtn}>
                  ยกเลิก
                </button>
              )}
              <button type="submit" disabled={!newKeyword.trim()} className={ghostBtn}>
                {editingKeyword !== null ? 'บันทึก' : 'เพิ่ม'}
              </button>
            </form>
          </div>
        </div>
      )}

      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-4"
          onClick={() => setConfirmDialog(null)}
        >
          <div className={modalCard} onClick={e => e.stopPropagation()}>
            <h2 className="font-bold text-base text-slate-900">{confirmDialog.title}</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{confirmDialog.message}</p>
            <div className="flex gap-2 justify-end pt-1">
              <button type="button" className={ghostBtn} onClick={() => setConfirmDialog(null)}>
                ยกเลิก
              </button>
              <button
                type="button"
                className={confirmDialog.tone === 'danger' ? dangerBtn : primaryBtn}
                onClick={() => {
                  const fn = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  fn?.();
                }}
              >
                {confirmDialog.confirmText || 'ยืนยัน'}
              </button>
            </div>
          </div>
        </div>
      )}

      {backConfirmOpen && (
        <div className={modalWrap}>
          <div className={modalCard}>
            <h2 className="font-bold text-base text-slate-900">ยังไม่ได้บันทึกการแก้ไข</h2>
            <p className="text-xs text-slate-600">
              คุณมีการแก้ไขที่ยังไม่ได้บันทึกหรือล้าง ({[
                box && stamp ? 'ลายเซ็นที่วาง' : '',
                validTextCount > 0 ? `กล่องข้อความ ${validTextCount} จุด` : '',
                rectCount > 0 ? `กล่องสี่เหลี่ยม ${rectCount} จุด` : '',
                totalWhiteouts > 0 ? `รอยลบสีขาว ${totalWhiteouts} เส้น` : ''
              ].filter(Boolean).join(', ')}) หากออกตอนนี้การแก้ไขจะหายไป
            </p>
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => setBackConfirmOpen(false)}>อยู่ต่อ</button>
              <button className={dangerBtn} onClick={() => close()}>ออกโดยไม่บันทึก</button>
            </div>
          </div>
        </div>
      )}

      {saveConfirmOpen && (
        <div className={modalWrap}>
          <div className={modalCard}>
            <h2 className="font-bold text-base text-blue-950">
              {box && stamp ? 'ยืนยันบันทึกลายเซ็น' : 'ยืนยันบันทึกการแก้ไข PDF'}
            </h2>
            <p className="text-xs text-slate-600 break-all">{file?.name || ''}</p>
            {box && stamp && (
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50 flex justify-center">
                <img src={stamp} alt="ตัวอย่างลายเซ็น" className="max-h-28 object-contain" />
              </div>
            )}
            {(totalWhiteouts > 0 || validTextCount > 0 || rectCount > 0) && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                {[
                  validTextCount > 0 ? `กล่องข้อความ ${validTextCount} จุด` : '',
                  rectCount > 0 ? `กล่องสี่เหลี่ยม ${rectCount} จุด` : '',
                  totalWhiteouts > 0 ? `รอยลบสีขาว ${totalWhiteouts} เส้น` : ''
                ].filter(Boolean).join(' · ')}
              </p>
            )}
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} disabled={busy} onClick={() => setSaveConfirmOpen(false)}>ยกเลิก</button>
              <button className={primaryBtn} disabled={busy} onClick={() => save(placedBatchFiles)}>ยืนยันบันทึก</button>
            </div>
          </div>
        </div>
      )}

      {batchResult && (
        <div className={modalWrap}>
          <div className={modalCard}>
            <h2 className="font-bold text-base text-slate-900">สรุปผลการบันทึก</h2>
            <p className="text-xs text-blue-950 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5 font-medium">
              สำเร็จ {batchResult.okCount} ไฟล์ · ไม่สำเร็จ {batchResult.failList.length} ไฟล์
            </p>
            <div className="max-h-40 overflow-y-auto thin-scroll space-y-1">
              {batchResult.failList.map(item => (
                <div key={item.file.id} className="text-[11px] bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  <p className="font-medium text-rose-800 truncate">{item.file.name}</p>
                  <p className="text-rose-600">{item.error}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => close(`บันทึกสำเร็จ ${batchResult.okCount} ไฟล์`)}>กลับหน้ารายการ</button>
              <button
                className={primaryBtn}
                onClick={() => {
                  const retryFiles = batchResult.failList.map(x => x.file);
                  setBatchResult(null);
                  save(retryFiles);
                }}
              >
                ลองใหม่ ({batchResult.failList.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {clearBoxConfirmOpen && (
        <div className={modalWrap}>
          <div className={modalCard}>
            <h2 className="font-bold text-base text-slate-900">ยืนยันลบจุดที่วาง</h2>
            <p className="text-sm text-slate-600">ต้องการลบกรอบลายเซ็นที่วางบนหน้านี้ใช่หรือไม่?</p>
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => setClearBoxConfirmOpen(false)}>ยกเลิก</button>
              <button className={dangerBtn} onClick={() => { setBox(null); setClearBoxConfirmOpen(false); }}>ยืนยันลบ</button>
            </div>
          </div>
        </div>
      )}

      {resetOptsConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm grid place-items-center p-4">
          <div className={modalCard}>
            <h2 className="font-bold text-base text-slate-900">ยืนยันล้างค่าเดิม</h2>
            <p className="text-sm text-slate-600">ต้องการล้างชื่อ-นามสกุลและตัวเลือกทั้งหมดกลับเป็นค่าเริ่มต้นใช่หรือไม่?</p>
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => setResetOptsConfirmOpen(false)}>ยกเลิก</button>
              <button className={dangerBtn} onClick={resetOpts}>ยืนยันล้างค่า</button>
            </div>
          </div>
        </div>
      )}

      {rejectOpen && (
        <div className={modalWrap}>
          <div className={modalCard}>
            <h2 className="font-bold text-base text-rose-700">ยืนยันไม่อนุมัติเอกสาร</h2>
            <p className="text-xs text-slate-700 break-all">{file.name}</p>
            <input className={fieldCls} placeholder="เหตุผลที่ไม่อนุมัติ (ไม่บังคับ)" value={reason} onChange={e => setReason(e.target.value)} />
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} disabled={busy} onClick={() => setRejectOpen(false)}>ยกเลิก</button>
              <button className={dangerBtn} disabled={busy} onClick={reject}>ยืนยันไม่อนุมัติ</button>
            </div>
          </div>
        </div>
      )}

      {pad && (
        <div className="fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
            {/* หัวหน้าต่าง */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-sm sm:text-base text-slate-900 leading-tight">ลายเซ็นและข้อความใต้ลายเซ็น</h2>
                <p className="text-[11px] text-slate-500">เลือก/วาดลายเซ็นและปรับข้อความได้พร้อมกัน เห็นตัวอย่างสดทันที</p>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                disabled={optsSaving}
                onClick={requestClosePad}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 grid place-items-center text-lg leading-none shrink-0"
              >
                ×
              </button>
            </div>

            {/* เนื้อหา 2 คอลัมน์ (คอม) / เรียงลง (มือถือ) */}
            <div className="flex-1 min-h-0 overflow-y-auto thin-scroll p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* ซ้าย: พรีวิวสด + ลายเซ็นที่บันทึก + กระดานวาด */}
              <div className="space-y-3 min-w-0">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600">ตัวอย่างลายเซ็นจริง</span>
                  <div className="border border-slate-200 rounded-xl p-2 bg-slate-50 h-28 flex items-center justify-center overflow-hidden">
                    {previewStamp ? (
                      <img src={previewStamp} alt="ตัวอย่างลายเซ็น" className="max-h-24 max-w-full object-contain" />
                    ) : (
                      <span className="text-xs text-slate-400">ยังไม่มีลายเซ็น (วาดหรืออัปโหลดด้านล่าง)</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 h-4">
                    <span className="font-semibold text-slate-600">ลายเซ็นที่บันทึกไว้ ({sigList.length}/3)</span>
                    <span className="truncate">{sigList.length >= 3 ? 'เต็มแล้ว' : 'แตะช่องว่างเพื่อวาดใหม่'}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2].map(idx => {
                      const item = sigList[idx];
                      const active = item ? item === pendingSig : pendingSig === null;
                      if (!item) {
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setPendingSig(null);
                              padWrapRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
                            }}
                            title={`กดเพื่อวาดลายเซ็นใหม่ในช่องที่ ${idx + 1}`}
                            className={`relative h-12 rounded-xl border border-dashed grid place-items-center text-[10px] font-medium transition-all overflow-hidden p-1 ${
                              active
                                ? 'border-blue-800 ring-2 ring-blue-800/20 bg-blue-50/60 text-blue-950'
                                : 'border-slate-300 bg-slate-50/70 text-slate-400 hover:border-blue-500 hover:text-blue-900 hover:bg-blue-50/30'
                            }`}
                          >
                            {drawnDraft && idx === sigList.length ? (
                              <img src={drawnDraft} alt="แบบร่างที่วาด" className="max-h-full max-w-full object-contain opacity-90" />
                            ) : (
                              '+ วาดใหม่'
                            )}
                          </button>
                        );
                      }
                      return (
                        <div
                          key={idx}
                          className={`relative h-12 rounded-xl border bg-white p-1 transition-all ${
                            active ? 'border-blue-800 ring-2 ring-blue-800/20' : 'border-slate-200 hover:border-blue-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setPendingSig(item)}
                            className="w-full h-full flex items-center justify-center"
                            title={`กดเพื่อดูตัวอย่างลายเซ็นที่ ${idx + 1}`}
                          >
                            <img src={item} alt={`ลายเซ็น ${idx + 1}`} className="max-h-full max-w-full object-contain" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteSigIdx(idx)}
                            aria-label={`ลบลายเซ็นที่ ${idx + 1}`}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs leading-none grid place-items-center shadow-sm"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] h-4">
                    <span className="font-semibold text-slate-600">
                      {sigList.length >= 3 ? 'กระดานวาด (เต็ม 3/3)' : 'วาดลายเซ็นใหม่'}
                    </span>
                    <button
                      type="button"
                      disabled={sigList.length >= 3}
                      onClick={() => {
                        canvas.current?.clear();
                        setDrawnDraft(null);
                        if (pendingSig === null) setPreviewStamp(undefined);
                      }}
                      className="text-[11px] font-medium text-slate-500 hover:text-rose-600 disabled:opacity-35"
                    >
                      ล้างกระดาน
                    </button>
                  </div>
                  <div
                    ref={padWrapRef}
                    className={`w-full h-28 rounded-xl border bg-white overflow-hidden transition-all ${
                      sigList.length >= 3
                        ? 'opacity-40 pointer-events-none border-slate-200'
                        : pendingSig === null
                          ? 'border-blue-600 ring-2 ring-blue-800/15'
                          : 'border-slate-200'
                    }`}
                  >
                    <SignaturePadCanvas
                      ref={canvas}
                      penColor="#0b2a6f"
                      onEnd={() => {
                        if (canvas.current && !canvas.current.isEmpty()) {
                          const dataUrl = canvas.current.toDataURL();
                          setDrawnDraft(dataUrl);
                          setPendingSig(null);
                        }
                      }}
                      canvasProps={{
                        width: padSize.width,
                        height: padSize.height,
                        className: 'block w-full h-full touch-none bg-white'
                      }}
                    />
                  </div>
                  <input
                    type="file"
                    accept="image/png"
                    disabled={sigList.length >= 3}
                    aria-label="อัปโหลดไฟล์ PNG ลายเซ็น"
                    className="block w-full text-[11px] text-slate-500 file:mr-2 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:px-2.5 file:py-1 file:text-[11px] file:font-medium hover:file:bg-slate-100 disabled:opacity-40"
                    onChange={upload}
                  />
                </div>
              </div>

              {/* ขวา: ตั้งค่าข้อความใต้ลายเซ็น */}
              <div className="space-y-2 min-w-0 md:border-l md:border-slate-100 md:pl-4">
                <div className="flex items-center justify-between h-4">
                  <span className="text-[11px] font-semibold text-slate-600">ข้อความใต้ลายเซ็น</span>
                  <button
                    type="button"
                    disabled={optsSaving}
                    onClick={() => setResetOptsConfirmOpen(true)}
                    className="text-[11px] font-medium text-slate-500 hover:text-rose-600 disabled:opacity-40"
                  >
                    ล้างค่าเดิม
                  </button>
                </div>

                <div className="space-y-1.5 text-xs sm:text-[13px] text-slate-700">
                  <label className="flex items-center gap-2 py-0.5 cursor-pointer">
                    <input type="checkbox" className="accent-blue-900 w-4 h-4" checked={opts.showName} onChange={e => setOpts({ ...opts, showName: e.target.checked })} />
                    แสดงชื่อ-นามสกุล
                  </label>
                  <div className={`pl-6 space-y-1.5 pb-0.5 transition-opacity ${opts.showName ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input className={fieldCls + ' h-8 text-xs'} disabled={!opts.showName} placeholder="ชื่อ" value={opts.firstName} onChange={e => setOpts({ ...opts, firstName: e.target.value })} />
                      <input className={fieldCls + ' h-8 text-xs'} disabled={!opts.showName} placeholder="นามสกุล" value={opts.lastName} onChange={e => setOpts({ ...opts, lastName: e.target.value })} />
                    </div>
                    <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer h-5">
                      <input type="checkbox" disabled={!opts.showName} className="accent-blue-900 w-3.5 h-3.5 shrink-0" checked={opts.nameParens} onChange={e => setOpts({ ...opts, nameParens: e.target.checked })} />
                      <span className="truncate">ใส่วงเล็บ → ({fullNamePreview})</span>
                    </label>
                  </div>
                  <label className="flex items-center gap-2 py-0.5 cursor-pointer">
                    <input type="checkbox" className="accent-blue-900 w-4 h-4" checked={opts.showRole} onChange={e => setOpts({ ...opts, showRole: e.target.checked })} />
                    แสดงบทบาท ({ROLES[user.role]})
                  </label>
                  <label className="flex items-center gap-2 py-0.5 cursor-pointer">
                    <input type="checkbox" className="accent-blue-900 w-4 h-4" checked={opts.showDate} onChange={e => setOpts({ ...opts, showDate: e.target.checked })} />
                    แสดงวันที่
                  </label>
                  <label className={`flex items-center gap-2 text-[11px] text-slate-600 pl-6 h-5 transition-opacity ${opts.showDate ? 'opacity-100 cursor-pointer' : 'opacity-40 pointer-events-none'}`}>
                    <input type="checkbox" disabled={!opts.showDate} className="accent-blue-900 w-3.5 h-3.5 shrink-0" checked={opts.beYear} onChange={e => setOpts({ ...opts, beYear: e.target.checked })} />
                    ใช้ปี พ.ศ. (ไม่ติ๊ก = ค.ศ.)
                  </label>
                  <label className="flex items-center gap-2 py-0.5 cursor-pointer">
                    <input type="checkbox" className="accent-blue-900 w-4 h-4" checked={opts.showTime} onChange={e => setOpts({ ...opts, showTime: e.target.checked })} />
                    แสดงเวลา (เช่น 15:10 น.)
                  </label>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="block text-[11px] text-slate-600">
                    ข้อความเพิ่มเติม
                    <input className={fieldCls + ' mt-1 h-8 text-xs'} placeholder="เช่น ผู้ตรวจสอบ" value={opts.extraText} onChange={e => setOpts({ ...opts, extraText: e.target.value })} />
                  </label>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700">ขนาดอักษรใต้ลายเซ็น</span>
                      <span className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                        opts.matchKeywordSize
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-white border border-slate-200 text-blue-950'
                      }`}>
                        {opts.matchKeywordSize ? `อัตโนมัติ (${AUTO_MATCH_FONT_SIZE}px)` : `${opts.fontSize}px`}
                      </span>
                    </div>

                    <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-indigo-600 w-3.5 h-3.5 mt-0.5 shrink-0"
                        checked={!!opts.matchKeywordSize}
                        onChange={e => setOpts({ ...opts, matchKeywordSize: e.target.checked })}
                      />
                      <span className="leading-snug">
                        <span className="font-semibold text-indigo-900">ปรับขนาดเท่าคำที่ค้นหาอัตโนมัติ</span>
                        <span className="block text-[10px] text-slate-500">
                          {detectedKw
                            ? `ตรวจพบ "${detectedKw.label}" ขนาด ≈ ${Math.round(detectedKw.fontH)} pt`
                            : `จะปรับให้เท่าขนาดคำ "${autoKeyword}" ตอนกดวาง`}
                        </span>
                      </span>
                    </label>

                    <div className={`space-y-1.5 transition-opacity ${opts.matchKeywordSize ? 'opacity-45' : 'opacity-100'}`}>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="ลดขนาดอักษร"
                          onClick={() => setOpts({
                            ...opts,
                            matchKeywordSize: false,
                            fontSize: Math.max(16, (Number(opts.fontSize) || 28) - 2)
                          })}
                          className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold grid place-items-center shrink-0"
                        >
                          −
                        </button>
                        <input
                          type="range"
                          min={16}
                          max={120}
                          step={2}
                          aria-label="ปรับขนาดอักษรใต้ลายเซ็น"
                          value={opts.matchKeywordSize ? AUTO_MATCH_FONT_SIZE : (Number(opts.fontSize) || 28)}
                          onChange={e => setOpts({
                            ...opts,
                            matchKeywordSize: false,
                            fontSize: Number(e.target.value)
                          })}
                          className="flex-1 min-w-0 accent-blue-900 cursor-pointer"
                        />
                        <button
                          type="button"
                          aria-label="เพิ่มขนาดอักษร"
                          onClick={() => setOpts({
                            ...opts,
                            matchKeywordSize: false,
                            fontSize: Math.min(120, (Number(opts.fontSize) || 28) + 2)
                          })}
                          className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold grid place-items-center shrink-0"
                        >
                          +
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1">
                        {[
                          { label: 'เล็ก', size: 24 },
                          { label: 'กลาง', size: 36 },
                          { label: 'ใหญ่', size: 52 },
                          { label: 'ใหญ่มาก', size: 76 }
                        ].map(p => {
                          const active = !opts.matchKeywordSize && Number(opts.fontSize) === p.size;
                          return (
                            <button
                              key={p.size}
                              type="button"
                              onClick={() => setOpts({ ...opts, matchKeywordSize: false, fontSize: p.size })}
                              className={`h-6 rounded-md text-[10px] font-semibold border transition-colors ${
                                active
                                  ? 'bg-blue-900 border-blue-900 text-white'
                                  : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-950'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* แถบปุ่มล่าง */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
              <p role="status" className="text-[11px] font-medium text-blue-950 truncate min-w-0">
                {optsMsg || (optsDirty ? 'มีการปรับข้อความ (กด "ตกลง" เพื่อบันทึกลง DB)' : '')}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" className={ghostBtn + ' h-9 px-3 text-xs'} disabled={optsSaving} onClick={requestClosePad}>
                  ยกเลิก
                </button>
                <button type="button" className={primaryBtn + ' h-9 px-4 text-xs'} disabled={optsSaving} onClick={confirmSigModal}>
                  {optsSaving ? 'กำลังบันทึก…' : 'ตกลง'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {deleteSigIdx !== null && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm grid place-items-center p-4">
          <div className={modalCard}>
            <h2 className="font-bold text-base text-rose-700">ยืนยันลบลายเซ็นที่บันทึกไว้</h2>
            {sigList[deleteSigIdx] && (
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50 flex justify-center h-20 items-center">
                <img src={sigList[deleteSigIdx]} alt="ลายเซ็นที่จะลบ" className="max-h-16 object-contain" />
              </div>
            )}
            <p className="text-xs text-slate-600">ต้องการลบลายเซ็นที่ {deleteSigIdx + 1} ออกจากบัญชีของคุณใช่หรือไม่?</p>
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => setDeleteSigIdx(null)}>ยกเลิก</button>
              <button
                className={dangerBtn}
                onClick={() => {
                  deleteSavedSig(deleteSigIdx);
                  setDeleteSigIdx(null);
                }}
              >
                ยืนยันลบ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
