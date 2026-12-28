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
const SpinnerIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" strokeOpacity="0.3" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);
const CheckSmallIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
  </svg>
);
const AlertIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path strokeLinecap="round" d="M12 8v5m0 3.2h.01" />
  </svg>
);
const DriveIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4l2 2h7A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-9Z" />
  </svg>
);
const UploadPdfIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0-4 4m4-4 4 4M4 17v1.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V17" />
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

  const extractMatchOnPage = async (pageIdx: number, maxPatCount: number) => {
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
    if (!rawItems.length) return null;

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

    const preparedLines = lines.map(line => {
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
      return { line, combined, spans };
    });

    const pageAspect = vp.width / vp.height;
    const safeAspect = stampMeta?.aspect || sigAspect || 2;
    const hasCaption = !!(stampMeta && stampMeta.lineCount > 0 && stampMeta.height > stampMeta.sigAreaH);

    // ตรวจทีละ pattern ตามลำดับความสำคัญในรอบเดียวต่อหน้า (ไม่ต้องแยกข้อความซ้ำ)
    for (let patIdx = 0; patIdx < maxPatCount; patIdx++) {
      const pat = patterns[patIdx];
      const globalRe = new RegExp(pat.regex.source, pat.regex.flags.includes('g') ? pat.regex.flags : `${pat.regex.flags}g`);
      let found = null;
      for (const { line, combined, spans } of preparedLines) {
        globalRe.lastIndex = 0;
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

          const matchedFontH = it.fontH || line.fontH || 12;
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
            label: pat.label,
            matchedFontH: +matchedFontH.toFixed(2)
          };
        }
      }
      if (found) return { patIdx, result: found };
    }
    return null;
  };

  let bestPatIdx = patterns.length;
  let bestResult: any = null;
  const PAGE_BATCH = 8;

  for (let end = pdfDoc.numPages - 1; end >= 0; end -= PAGE_BATCH) {
    const start = Math.max(0, end - PAGE_BATCH + 1);
    const idxs: number[] = [];
    for (let p = end; p >= start; p--) idxs.push(p);
    const hits = await Promise.all(idxs.map(p => extractMatchOnPage(p, bestPatIdx)));
    for (const hit of hits) {
      if (!hit) continue;
      if (hit.patIdx < bestPatIdx) {
        bestPatIdx = hit.patIdx;
        bestResult = hit.result;
        if (bestPatIdx === 0) return bestResult;
      }
    }
  }
  return bestResult;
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

function parseSigList(raw): [string, string, string] {
  const empty: [string, string, string] = ['', '', ''];
  if (!raw) return empty;
  if (Array.isArray(raw)) {
    return [0, 1, 2].map(i => (typeof raw[i] === 'string' && raw[i].startsWith('data:image/') ? raw[i] : '')) as [string, string, string];
  }
  const str = String(raw);
  if (str.startsWith('[')) {
    try {
      const arr = JSON.parse(str);
      if (Array.isArray(arr)) {
        return [0, 1, 2].map(i => (typeof arr[i] === 'string' && arr[i].startsWith('data:image/') ? arr[i] : '')) as [string, string, string];
      }
    } catch {}
  }
  if (str.startsWith('data:image/')) return [str, '', ''];
  return empty;
}

function loadSavedSigList(user): [string, string, string] {
  return parseSigList(user?.sig_image);
}

function countSigs(list: string[]): number {
  return list.filter(Boolean).length;
}

function getPrimarySigIdx(user: any, list: string[]): number {
  const idx = Number(user?.sig_opts?.primarySigIdx);
  if (Number.isInteger(idx) && idx >= 0 && idx < 3 && list[idx]) return idx;
  const first = list.findIndex(Boolean);
  return first >= 0 ? first : 0;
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
      data-page-idx={n}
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
  onPullPending,
  pullingPending = false,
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
  const [queueCollapsed, setQueueCollapsed] = useState(false);
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [queueFilter, setQueueFilter] = useState<'all' | 'pending' | 'placed' | 'miss'>('all');
  const handlePullPending = async () => {
    if (!onPullPending || pullingPending) return;
    const res = await onPullPending();
    if (res?.message) {
      showStatusMsg(res.message, res.tone || (res.ok ? 'success' : 'error'), 3200);
    }
  };
  const toggleQueue = () => {
    setQueueCollapsed(prev => {
      const next = !prev;
      setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
      return next;
    });
  };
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
  const [sigList, setSigList] = useState<[string, string, string]>(() => loadSavedSigList(user));
  const [sig, setSig] = useState(() => {
    const list = loadSavedSigList(user);
    return list[getPrimarySigIdx(user, list)] || list.find(Boolean) || null;
  });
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
  const [drawOpen, setDrawOpen] = useState(false);
  const [drawSlot, setDrawSlot] = useState<number | null>(null);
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
    setAutoFileStatus(prev => {
      if (!prev[file.id]) return prev;
      const copy = { ...prev };
      delete copy[file.id];
      return copy;
    });
  };
  const prevPrimaryIdxRef = useRef(getPrimarySigIdx(user, loadSavedSigList(user)));
  useEffect(() => {
    const nextList = loadSavedSigList(user);
    const nextPrimaryIdx = getPrimarySigIdx(user, nextList);
    const primaryChanged = prevPrimaryIdxRef.current !== nextPrimaryIdx;
    prevPrimaryIdxRef.current = nextPrimaryIdx;
    const primaryUrl = nextList[nextPrimaryIdx] || nextList.find(Boolean) || null;
    setSigList(prev => {
      if (prev.length === nextList.length && prev.every((v, i) => v === nextList[i])) return prev;
      return nextList;
    });
    setSig(prev => {
      if (primaryChanged) return primaryUrl;
      if (prev && nextList.includes(prev)) return prev;
      return primaryUrl;
    });
    setPendingSig(prev => {
      if (primaryChanged) return primaryUrl;
      if (prev && nextList.includes(prev)) return prev;
      return primaryUrl;
    });
    if (!nextList.some(Boolean)) {
      setStamp(undefined);
      setBoxes({});
    }
  }, [user?.sig_image, user?.sig_opts?.primarySigIdx]);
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
  const [msgTone, setMsgTone] = useState<'info' | 'success' | 'warn' | 'error'>('info');
  const msgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showStatusMsg = (text: string, tone: 'info' | 'success' | 'warn' | 'error' = 'info', durationMs?: number) => {
    if (msgTimerRef.current) {
      clearTimeout(msgTimerRef.current);
      msgTimerRef.current = null;
    }
    setMsgTone(tone);
    setMsg(text);
    if (durationMs && durationMs > 0) {
      msgTimerRef.current = setTimeout(() => {
        setMsg('');
        setMsgTone('info');
        msgTimerRef.current = null;
      }, durationMs);
    }
  };
  useEffect(() => () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);
  const [busy, setBusy] = useState(false);
  const [saveProgress, setSaveProgress] = useState(null);
  const [autoPlacing, setAutoPlacing] = useState(false);
  const [autoFeedback, setAutoFeedback] = useState<{
    status: 'idle' | 'loading' | 'success' | 'partial' | 'error';
    label?: string;
    missedNames?: string[];
  }>({ status: 'idle' });
  const [autoFileStatus, setAutoFileStatus] = useState<Record<string, 'found' | 'miss'>>({});
  const [missedModalOpen, setMissedModalOpen] = useState(false);
  const [autoKeywords, setAutoKeywords] = useState(() => loadAutoKeywords(user));
  const [autoKeyword, setAutoKeyword] = useState(() => loadActiveKeyword(loadAutoKeywords(user), user));
  const [keywordModalOpen, setKeywordModalOpen] = useState(false);
  const [newKeyword, setNewKeyword] = useState('');
  const [editingKeyword, setEditingKeyword] = useState(null);
  const kwInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  useEffect(() => {
    if (stamp && autoFeedback.status === 'error' && autoFeedback.label === 'สร้างลายเซ็นก่อน') {
      setAutoFeedback({ status: 'idle' });
    }
  }, [stamp, autoFeedback.status, autoFeedback.label]);
  useEffect(() => {
    if (!isBatch) setAutoFeedback({ status: 'idle' });
  }, [file?.id, isBatch]);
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
      setMissedModalOpen(false);
      setMobileQueueOpen(false);
      setMobileToolsOpen(false);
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
    if (!pad || !drawOpen) return;
    const el = padWrapRef.current;
    if (!el) return;
    const sync = () => {
      const w = Math.max(200, Math.floor(el.clientWidth));
      const h = Math.max(96, Math.floor(el.clientHeight));
      setPadSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pad, drawOpen]);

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

  const persistSigList = (nextList, nextPrimaryIdx?: number) => {
    const cleaned = [0, 1, 2].map(i => (typeof nextList[i] === 'string' && nextList[i].startsWith('data:image/') ? nextList[i] : '')) as [string, string, string];
    const hasAny = cleaned.some(Boolean);
    const serialized = hasAny ? JSON.stringify(cleaned) : '';
    const resolvedPrimaryIdx = hasAny
      ? (typeof nextPrimaryIdx === 'number' && nextPrimaryIdx >= 0 && nextPrimaryIdx < 3 && cleaned[nextPrimaryIdx]
          ? nextPrimaryIdx
          : getPrimarySigIdx(user, cleaned))
      : 0;
    const primaryUrl = cleaned[resolvedPrimaryIdx] || cleaned.find(Boolean) || '';
    try {
      if (hasAny) {
        localStorage.setItem(userKey('sigList', user?.username), serialized);
        localStorage.setItem(userKey('sig', user?.username), primaryUrl);
        sessionStorage.setItem(userKey('sig', user?.username), primaryUrl);
      } else {
        localStorage.removeItem(userKey('sigList', user?.username));
        localStorage.removeItem(userKey('sig', user?.username));
        sessionStorage.removeItem(userKey('sig', user?.username));
      }
    } catch {}
    setSigList(cleaned);
    onUserUpdate?.({
      sig_image: serialized,
      sig_opts: { ...(user?.sig_opts || {}), primarySigIdx: resolvedPrimaryIdx }
    });
    fetch('/api/user/profile', {
      method: 'PATCH',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ sigImage: serialized, primarySigIdx: resolvedPrimaryIdx })
    })
      .then(async r => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          setMsg(d.error || 'บันทึกลายเซ็นลงบัญชีไม่สำเร็จ');
          setTimeout(() => setMsg(''), 2600);
          return;
        }
        const patch: Record<string, any> = {};
        if (typeof d.sig_image === 'string') patch.sig_image = d.sig_image;
        if (d.sig_opts && typeof d.sig_opts === 'object') patch.sig_opts = d.sig_opts;
        if (Object.keys(patch).length) onUserUpdate?.(patch);
      })
      .catch(() => {
        setMsg('บันทึกลายเซ็นลงบัญชีไม่สำเร็จ');
        setTimeout(() => setMsg(''), 2600);
      });
  };

  const saveSigToSlot = (s: string, preferredSlot: number | null = drawSlot, closeModal = false) => {
    const existingIdx = sigList.indexOf(s);
    const targetIdx =
      preferredSlot !== null && preferredSlot >= 0 && preferredSlot < 3 && !sigList[preferredSlot]
        ? preferredSlot
        : existingIdx >= 0
          ? existingIdx
          : sigList.findIndex(x => !x);
    if (targetIdx < 0) {
      setOptsMsg('ลายเซ็นเต็มแล้ว (3/3) กรุณาลบของเดิมก่อนเพิ่มใหม่');
      setMsg('ลายเซ็นเต็มแล้ว (3/3) กรุณาลบของเดิมก่อนเพิ่มใหม่');
      setTimeout(() => setMsg(''), 2500);
      return;
    }
    const hadNone = countSigs(sigList) === 0;
    const nextList = [...sigList] as [string, string, string];
    nextList[targetIdx] = s;
    const nextPrimaryIdx = hadNone ? targetIdx : getPrimarySigIdx(user, nextList);
    setSig(s);
    setPendingSig(s);
    setDrawnDraft(null);
    canvas.current?.clear();
    setDrawOpen(false);
    setDrawSlot(null);
    if (closeModal) setPad(false);
    persistSigList(nextList, nextPrimaryIdx);
    const doneLabel = `บันทึกลายเซ็นในช่อง #${targetIdx + 1} แล้ว`;
    if (closeModal) {
      setMsg(doneLabel);
      setTimeout(() => setMsg(''), 1800);
    } else {
      setOptsMsg(doneLabel);
      setTimeout(() => setOptsMsg(prev => (prev === doneLabel ? '' : prev)), 2200);
    }
  };

  const commitCurrentDrawing = () => {
    const dataUrl =
      drawnDraft ||
      (canvas.current && !canvas.current.isEmpty() ? canvas.current.toDataURL() : null);
    if (!dataUrl) return;
    saveSigToSlot(dataUrl, drawSlot, false);
  };

  const selectSavedSig = s => {
    if (!s) return;
    setSig(s);
    try {
      localStorage.setItem(userKey('sig', user?.username), s);
      sessionStorage.setItem(userKey('sig', user?.username), s);
    } catch {}
    setDrawOpen(false);
    setDrawSlot(null);
    setPad(false);
    setMsg('เลือกลายเซ็นแล้ว');
    setTimeout(() => setMsg(''), 1500);
  };

  const confirmSigModal = async () => {
    const useDraft = pendingSig === null && !!drawnDraft;
    const hasDrawn = canvas.current && !canvas.current.isEmpty();
    const sigCount = countSigs(sigList);
    if ((useDraft || (pendingSig === null && hasDrawn)) && sigCount >= 3) {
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
      saveSigToSlot(drawnDraft, drawSlot, true);
      return;
    }
    if (pendingSig === null && hasDrawn) {
      saveSigToSlot(canvas.current.toDataURL(), drawSlot, true);
      return;
    }
    if (pendingSig) {
      selectSavedSig(pendingSig);
      return;
    }
    setDrawOpen(false);
    setDrawSlot(null);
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
        message: `คุณมี${items} หากปิดตอนนี้ข้อมูลที่ยังไม่ได้บันทึกจะหายไป`,
        confirmText: 'ปิดโดยไม่บันทึก',
        tone: 'danger',
        onConfirm: () => {
          setDrawnDraft(null);
          if (optsDirty && optsSnapshot) {
            try { setOpts(JSON.parse(optsSnapshot)); } catch {}
          }
          setDrawOpen(false);
          setDrawSlot(null);
          setPad(false);
        }
      });
      return;
    }
    setDrawOpen(false);
    setDrawSlot(null);
    setPad(false);
  };

  const deleteSavedSig = idx => {
    const target = sigList[idx];
    const curPrimary = getPrimarySigIdx(user, sigList);
    const nextList = [...sigList] as [string, string, string];
    nextList[idx] = '';
    const firstValid = nextList.findIndex(Boolean);
    const nextPrimaryIdx = firstValid < 0
      ? 0
      : idx === curPrimary
        ? firstValid
        : curPrimary;
    persistSigList(nextList, nextPrimaryIdx);
    const fallback = nextList[nextPrimaryIdx] || nextList.find(Boolean) || null;
    if (pendingSig === target) {
      setPendingSig(fallback);
    }
    if (sig === target) {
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
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      if (typeof r.result === 'string') saveSigToSlot(r.result, drawSlot, false);
    };
    r.readAsDataURL(f);
    e.target.value = '';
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
    setAutoFeedback({ status: 'idle' });
    setAutoFileStatus({});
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
    setTimeout(() => kwInputRef.current?.focus(), 20);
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
      setDrawOpen(false);
      setPad(true);
      return;
    }
    if (!doc) return;
    setAutoPlacing(true);
    setAutoFeedback({ status: 'loading', label: 'กำลังวาง…' });
    setMsg('');
    try {
      const pos = await findKeywordPosition(doc, kw, aspect || 2, stampMeta);
      if (!pos) {
        setAutoFeedback({ status: 'error', label: 'ไม่พบคำ' });
        if (file) setAutoFileStatus(prev => ({ ...prev, [file.id]: 'miss' }));
        showStatusMsg(`ไม่พบ "${kw}" ในเอกสารนี้`, 'error', 4200);
        return;
      }
      const { label, matchedFontH, ...boxPos } = pos;
      if (matchedFontH) setDetectedKw({ label, fontH: matchedFontH });
      setBox(boxPos);
      if (file) setAutoFileStatus(prev => ({ ...prev, [file.id]: 'found' }));
      setSigSelected(true);
      setActiveTool('select');
      setAutoFeedback({ status: 'success', label: `วางแล้ว · หน้า ${pos.page + 1}` });
      setTimeout(() => {
        const pgEl = viewerRef.current?.querySelector(`[data-page-idx="${pos.page}"]`);
        pgEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    } catch {
      setAutoFeedback({ status: 'error', label: 'วางไม่สำเร็จ' });
      showStatusMsg(`ค้นหา "${kw}" ไม่สำเร็จ`, 'error', 3600);
    } finally {
      setAutoPlacing(false);
    }
  };

  const autoPlacePcqiAll = async (kwOverride?: string) => {
    const kw = (typeof kwOverride === 'string' ? kwOverride : autoKeyword).trim() || 'PCQI :';
    if (!stamp) {
      setPendingSig(sig);
      setDrawOpen(false);
      setPad(true);
      return;
    }
    const targets = fileList.filter(f => fileStatuses[f.id] !== 'saved');
    if (!targets.length) {
      showStatusMsg('ทุกไฟล์บันทึกครบแล้ว', 'warn', 2600);
      return;
    }
    setAutoPlacing(true);
    setMsg('');
    setAutoFeedback({ status: 'loading', label: `กำลังวาง 0/${targets.length}…` });
    let matched = 0;
    let processed = 0;
    let nextIdx = 0;
    const missed: string[] = [];
    const nextBoxes: Record<string, any> = {};
    const statusUpdates: Record<string, 'found' | 'miss'> = {};
    try {
      const workerCount = Math.min(4, targets.length);
      await Promise.all(
        Array.from({ length: workerCount }, async () => {
          while (nextIdx < targets.length) {
            const f = targets[nextIdx++];
            try {
              const loaded = await loadFileDoc(f);
              const pos = await findKeywordPosition(loaded, kw, aspect || 2, stampMeta);
              if (pos) {
                const { label, matchedFontH, ...boxPos } = pos;
                if (matchedFontH && f.id === file?.id) setDetectedKw({ label, fontH: matchedFontH });
                else if (matchedFontH && !detectedKw) setDetectedKw({ label, fontH: matchedFontH });
                nextBoxes[f.id] = boxPos;
                statusUpdates[f.id] = 'found';
                matched++;
              } else {
                statusUpdates[f.id] = 'miss';
                missed.push(f.name);
              }
            } catch {
              statusUpdates[f.id] = 'miss';
              missed.push(f.name);
            } finally {
              processed++;
              setAutoFeedback({ status: 'loading', label: `กำลังวาง ${processed}/${targets.length}…` });
            }
          }
        })
      );
      setAutoFileStatus(prev => ({ ...prev, ...statusUpdates }));
      if (Object.keys(nextBoxes).length) {
        setBoxes(prev => ({ ...prev, ...nextBoxes }));
        setSigSelected(true);
        setActiveTool('select');
        const curBox = file ? nextBoxes[file.id] : null;
        if (curBox) {
          setTimeout(() => {
            const pgEl = viewerRef.current?.querySelector(`[data-page-idx="${curBox.page}"]`);
            pgEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 60);
        }
      }
      if (missed.length === 0) {
        setAutoFeedback({ status: 'success', label: `วางแล้ว ${matched}/${targets.length}` });
      } else if (matched > 0) {
        setAutoFeedback({ status: 'partial', label: `ได้ ${matched}/${targets.length}`, missedNames: missed });
        showStatusMsg(`ไม่พบ "${kw}" ${missed.length} ไฟล์`, 'warn', 5500);
      } else {
        setAutoFeedback({ status: 'error', label: `ไม่พบ 0/${targets.length}`, missedNames: missed });
        showStatusMsg(`ไม่พบ "${kw}" ทั้ง ${targets.length} ไฟล์`, 'error', 5500);
      }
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

  const openPadModal = () => {
    setPendingSig(sig);
    setDrawnDraft(null);
    setDrawOpen(false);
    setDrawSlot(null);
    setOptsMsg('');
    setOptsSnapshot(JSON.stringify(opts));
    setPad(true);
  };

  const openAutoPlaceAllConfirm = () => {
    const cnt = fileList.filter(f => fileStatuses[f.id] !== 'saved').length;
    if (cnt === 0) {
      showStatusMsg('ทุกไฟล์บันทึกครบแล้ว ไม่มีไฟล์ที่ต้องวาง', 'warn', 3200);
      return;
    }
    setConfirmDialog({
      title: 'ยืนยันวางลายเซ็นอัตโนมัติทุกไฟล์',
      message: `ระบบจะค้นหา "${autoKeyword}" และวางลายเซ็นลงบน ${cnt} ไฟล์ที่ยังไม่บันทึก (ตำแหน่งเดิมที่วางไว้ในไฟล์ที่พบจะถูกแทนที่)`,
      confirmText: `วางทุกไฟล์ (${cnt})`,
      tone: 'primary',
      onConfirm: () => autoPlacePcqiAll()
    });
  };

  const toolItems = [
    {
      id: 'select',
      title: 'เครื่องมือเลือก/ย้าย (Move Tool)',
      label: 'เลือก/ย้าย',
      shortLabel: 'เลือก',
      icon: <PointerIcon />,
      onClick: () => { setSelectedRectId(null); setActiveTool('select'); }
    },
    {
      id: 'sign',
      title: 'วางลายเซ็น',
      label: 'วางลายเซ็น',
      shortLabel: 'เซ็น',
      icon: <SignatureIcon />,
      onClick: () => { setSelectedTextId(null); setSelectedRectId(null); setActiveTool('sign'); }
    },
    {
      id: 'text',
      title: 'กล่องข้อความ',
      label: 'กล่องข้อความ',
      shortLabel: 'ข้อความ',
      icon: <TypeIcon />,
      onClick: () => { setSelectedRectId(null); setActiveTool('text'); }
    },
    {
      id: 'rect',
      title: 'กล่องสี่เหลี่ยม',
      label: 'กล่องสี่เหลี่ยม',
      shortLabel: 'กรอบ',
      icon: <RectIcon />,
      onClick: () => { setSelectedTextId(null); setActiveTool('rect'); }
    },
    {
      id: 'erase',
      title: 'ยางลบสีขาว',
      label: 'ยางลบสีขาว',
      shortLabel: 'ยางลบ',
      icon: <EraserIcon />,
      onClick: () => { setSelectedTextId(null); setSelectedRectId(null); setActiveTool('erase'); }
    }
  ];

  const showToolOptionsBar = !!(doc && (eraseMode || selectedText || selectedRect || activeTool === 'rect'));
  const showHintBanner = !!msg;
  const autoTone = autoPlacing ? 'loading' : autoFeedback.status;
  const autoWrapCls =
    autoTone === 'success'
      ? 'border-emerald-300 bg-emerald-600'
      : autoTone === 'partial'
        ? 'border-amber-300 bg-amber-500'
        : autoTone === 'error'
          ? 'border-rose-300 bg-rose-600'
          : 'border-indigo-200 bg-indigo-600';
  const autoMainHoverCls =
    autoTone === 'success'
      ? 'hover:bg-emerald-700'
      : autoTone === 'partial'
        ? 'hover:bg-amber-600'
        : autoTone === 'error'
          ? 'hover:bg-rose-700'
          : 'hover:bg-indigo-700';
  const autoDropCls =
    autoTone === 'success'
      ? 'border-emerald-500 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
      : autoTone === 'partial'
        ? 'border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-800'
        : autoTone === 'error'
          ? 'border-rose-500 bg-rose-50 hover:bg-rose-100 text-rose-800'
          : 'border-indigo-500 bg-indigo-50 hover:bg-indigo-100 text-indigo-800';
  const autoBtnIcon =
    autoTone === 'loading'
      ? <SpinnerIcon />
      : autoTone === 'success'
        ? <CheckSmallIcon />
        : autoTone === 'partial' || autoTone === 'error'
          ? <AlertIcon />
          : <TargetIcon />;
  const autoBtnLabel = autoPlacing
    ? (autoFeedback.label || 'กำลังวาง…')
    : autoFeedback.status !== 'idle' && autoFeedback.label
      ? autoFeedback.label
      : `วาง: ${autoKeyword}`;
  const autoBtnTitle =
    autoFeedback.status === 'success'
      ? `${autoBtnLabel} (คำค้นหา "${autoKeyword}") — กดเพื่อวางใหม่อีกครั้ง`
      : autoFeedback.status === 'partial'
        ? `${autoBtnLabel} — มีไฟล์ที่ไม่พบ "${autoKeyword}" กดเพื่อลองใหม่หรือเปลี่ยนคำค้นหา`
        : autoFeedback.status === 'error'
          ? `${autoBtnLabel} — ไม่พบ "${autoKeyword}" ลองเปลี่ยนคำค้นหาจากปุ่ม ▾`
          : isBatch
            ? `ค้นหา "${autoKeyword}" และวางลายเซ็นอัตโนมัติทุกไฟล์ที่ยังไม่บันทึก`
            : `ค้นหาข้อความ "${autoKeyword}" แล้ววางลายเซ็นในเอกสารนี้`;
  const effectiveMsgTone: 'info' | 'success' | 'warn' | 'error' =
    msg ? (msgTone !== 'info' ? msgTone : (msg.includes('ไม่') ? 'error' : 'info')) : 'info';
  const bannerToneCls =
    effectiveMsgTone === 'success'
      ? 'bg-emerald-600/95 text-white border-emerald-500'
      : effectiveMsgTone === 'warn'
        ? 'bg-amber-500/95 text-white border-amber-400'
        : effectiveMsgTone === 'error'
          ? 'bg-rose-600/95 text-white border-rose-500'
          : 'bg-blue-950/92 text-white border-blue-950';

  return (
    <div className={`${embedded ? 'h-full' : 'h-dvh'} flex flex-col overflow-hidden bg-slate-50/40`}>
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

      {/* แถบบนแถวเดียว: กระชับทั้งมือถือและคอม (ไม่มีแถบคิวซ้อนให้บังจอ) */}
      <header className="shrink-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="w-full px-2 sm:px-3 h-11 sm:h-auto sm:min-h-12 xl:h-12 py-0 sm:py-1 xl:py-0 flex flex-nowrap sm:flex-wrap xl:flex-nowrap items-center gap-1 sm:gap-x-2 sm:gap-y-1">
          {!embedded && (
            <button
              type="button"
              onClick={requestClose}
              disabled={busy}
              aria-label="กลับหน้ารายการ"
              className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 font-medium w-7 sm:w-auto sm:px-2 h-8 text-xs disabled:opacity-40"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M12.78 15.78a.75.75 0 0 1-1.06 0l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 1 1 1.06 1.06L8.06 10l4.72 4.72a.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
              </svg>
              <span className="hidden sm:inline">กลับ</span>
            </button>
          )}

          {/* มือถือ: ปุ่มสลับไฟล์ในคิวแบบกระชับ 1 จุด (แตะตัวเลขเพื่อเปิดดูรายชื่อไฟล์ทั้งหมด) */}
          {showSidebar && (
            <div className="sm:hidden flex items-center gap-0.5 shrink-0">
              {fileList.length > 0 ? (
                <div className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50/80 overflow-hidden h-7">
                  <button
                    type="button"
                    disabled={safeIdx <= 0}
                    onClick={() => { setFileIdx(i => Math.max(0, i - 1)); setSigSelected(true); }}
                    aria-label="ไฟล์ก่อนหน้า"
                    className="w-5 h-full grid place-items-center text-blue-900 disabled:opacity-30 active:bg-blue-100"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => { setQueueFilter('all'); setMobileQueueOpen(true); }}
                    title="ดูรายการไฟล์ในคิว"
                    className="px-1.5 h-full inline-flex items-center gap-1 text-[10px] font-bold text-blue-950 tabular-nums border-x border-blue-200/70 active:bg-blue-100"
                  >
                    <span>{safeIdx + 1}/{fileList.length}</span>
                    {placedBatchFiles.length > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-[9px] text-blue-700">▾</span>
                  </button>
                  <button
                    type="button"
                    disabled={safeIdx >= fileList.length - 1}
                    onClick={() => { setFileIdx(i => Math.min(fileList.length - 1, i + 1)); setSigSelected(true); }}
                    aria-label="ไฟล์ถัดไป"
                    className="w-5 h-full grid place-items-center text-blue-900 disabled:opacity-30 active:bg-blue-100"
                  >
                    ›
                  </button>
                </div>
              ) : (
                <>
                  {onPickDrive && (
                    <button
                      type="button"
                      onClick={onPickDrive}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-900 text-white px-2 h-7 text-[11px] font-semibold whitespace-nowrap"
                    >
                      <DriveIcon />
                      <span>Drive</span>
                    </button>
                  )}
                  {onImportFiles && (
                    <button
                      type="button"
                      onClick={() => importRef.current?.click()}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700"
                      title="นำเข้าไฟล์ PDF จากเครื่อง"
                      aria-label="นำเข้าไฟล์ PDF จากเครื่อง"
                    >
                      <UploadPdfIcon />
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* ชื่อไฟล์ */}
          <div className="flex-1 min-w-0 sm:min-w-[130px] max-w-none xl:max-w-[260px] flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 text-[9px] font-bold tracking-tight shrink-0">
              PDF
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="text-[11px] sm:text-xs font-semibold text-slate-900 truncate leading-tight" title={file?.name || 'ยังไม่ได้เลือกไฟล์'}>
                {file ? file.name : 'เซ็นเอกสาร'}
              </h1>
              <div className="flex items-center gap-1 mt-0.5 min-h-[12px]">
                <span className="text-[10px] text-slate-500 whitespace-nowrap leading-none tabular-nums">
                  {!file ? 'เลือก PDF เพื่อเริ่มเซ็น' : doc ? `${doc.numPages} หน้า` : 'กำลังเปิด…'}
                </span>
                {file?.isLocal && (
                  <span className="hidden sm:inline-flex items-center rounded bg-indigo-50 border border-indigo-200/70 px-1 py-0 text-[9px] font-medium text-indigo-800 whitespace-nowrap leading-[13px]">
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

          {/* เครื่องมือหลัก (เฉพาะคอม — มือถือย้ายลงแถบล่างให้กดง่าย) */}
          {doc && (
            <div className="hidden sm:flex items-center shrink-0">
              <div className="flex items-center gap-0.5 bg-slate-100/90 border border-slate-200/70 p-0.5 rounded-lg h-8">
                {toolItems.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.title}
                    aria-label={t.label}
                    onClick={t.onClick}
                    className={`inline-flex items-center justify-center rounded-md w-7 h-full transition-all ${
                      activeTool === t.id
                        ? 'bg-blue-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {t.icon}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ซูม + กว้างเต็มจอ + สูงเต็มจอ (อยู่แถวเดียวกับชื่อไฟล์ทั้งมือถือและคอม) */}
          <div className="flex items-center bg-slate-100/90 border border-slate-200/70 rounded-lg p-0.5 shrink-0 h-7 sm:h-8">
            <button
              type="button"
              className="w-6 sm:w-7 h-full rounded-md hover:bg-white active:scale-95 text-slate-700 hover:text-blue-950 grid place-items-center"
              aria-label="กว้างเต็มจอ"
              title="กว้างเต็มจอ"
              onClick={fitWidth}
            >
              <FitWidthIcon />
            </button>
            <button
              type="button"
              className="w-6 sm:w-7 h-full rounded-md hover:bg-white active:scale-95 text-slate-700 hover:text-blue-950 grid place-items-center"
              aria-label="สูงเต็มจอ"
              title="สูงเต็มจอ"
              onClick={fitHeight}
            >
              <FitHeightIcon />
            </button>
            <span className="w-px h-4 bg-slate-200 mx-0.5 shrink-0" aria-hidden="true" />
            <button
              type="button"
              className="w-5 sm:w-6 h-full rounded-md hover:bg-white active:scale-95 text-slate-700 grid place-items-center text-sm font-medium leading-none"
              aria-label="ซูมออก"
              title="ซูมออก"
              onClick={() => setZoom(z => Math.max(0.5, +(z - 0.2).toFixed(2)))}
            >
              −
            </button>
            <button
              type="button"
              className="text-[10px] sm:text-[11px] font-semibold text-slate-700 hover:text-blue-950 w-8 sm:w-10 h-full rounded-md hover:bg-white/70 text-center tabular-nums"
              title="รีเซ็ตขนาดพอดีจอ (100%)"
              onClick={() => setZoom(1)}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="w-5 sm:w-6 h-full rounded-md hover:bg-white active:scale-95 text-slate-700 grid place-items-center text-sm font-medium leading-none"
              aria-label="ซูมเข้า"
              title="ซูมเข้า"
              onClick={() => setZoom(z => Math.min(4.0, +(z + 0.2).toFixed(2)))}
            >
              +
            </button>
          </div>

          {/* วางอัตโนมัติ (ปุ่มเดียว: แสดงสถานะ กำลังวาง / วางแล้ว / ได้บางส่วน / ไม่พบ บนปุ่มทันที) */}
          <div className="hidden sm:flex items-center shrink-0">
            <div className={`shrink-0 inline-flex items-center rounded-lg border overflow-hidden h-8 shadow-sm transition-colors ${autoWrapCls}`}>
              <button
                type="button"
                disabled={!doc || busy || autoPlacing}
                onClick={() => (isBatch ? openAutoPlaceAllConfirm() : autoPlacePcqi())}
                className={`inline-flex items-center gap-1 active:scale-[0.98] text-white px-2.5 h-full text-[11px] font-semibold whitespace-nowrap disabled:opacity-75 max-w-[164px] transition-colors ${autoMainHoverCls}`}
                title={autoBtnTitle}
              >
                {autoBtnIcon}
                <span className="truncate">{autoBtnLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setKeywordModalOpen(true)}
                className={`px-2 h-full border-l text-[11px] font-medium whitespace-nowrap transition-colors ${autoDropCls}`}
                title="เลือกหรือจัดการคำค้นหา"
                aria-label="เลือกคำค้นหา"
              >
                ▾
              </button>
            </div>
          </div>

          {/* กลุ่มปุ่มดำเนินการ (เฉพาะคอม — มือถือย้ายลงแถบล่างให้กดง่ายด้วยนิ้วโป้ง) */}
          <div className="hidden sm:flex items-center gap-1.5 ml-auto shrink-0">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50/80 hover:bg-rose-100 text-rose-700 font-medium px-2.5 h-8 text-[11px] whitespace-nowrap disabled:opacity-35 transition-colors"
              disabled={!doc || busy || !!file?.isLocal}
              onClick={() => setRejectOpen(true)}
              title={file?.isLocal ? 'ไฟล์นำเข้าในเครื่องไม่มีโฟลเดอร์ไม่อนุมัติ' : 'ไม่อนุมัติเอกสาร'}
            >
              <RejectIcon />
              <span className="hidden md:inline">ไม่อนุมัติ</span>
            </button>

            <button
              type="button"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 active:scale-[0.98] text-amber-900 font-semibold px-2.5 h-8 text-[11px] whitespace-nowrap transition-colors"
              onClick={openPadModal}
              title={sig ? 'ลายเซ็นและตั้งค่าข้อความใต้ลายเซ็น' : 'สร้างลายเซ็น'}
            >
              <PenIcon />
              <span>ลายเซ็น</span>
            </button>

            <button
              type="button"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-semibold px-3 h-8 text-[11px] shadow-sm whitespace-nowrap disabled:opacity-35 transition-colors"
              disabled={!canSave || busy}
              onClick={() => setSaveConfirmOpen(true)}
              title="บันทึก"
            >
              <CheckIcon />
              <span>{isBatch && placedBatchFiles.length > 0 ? `บันทึก (${placedBatchFiles.length})` : 'บันทึก'}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {showSidebar && (
          <aside className={`hidden sm:flex sm:flex-col shrink-0 bg-white/95 border-r border-slate-200/80 min-h-0 transition-[width] duration-150 ${
            queueCollapsed ? 'w-11' : 'w-52'
          }`}>
            {queueCollapsed ? (
              <div className="flex flex-col items-center gap-2 py-2 px-1">
                <button
                  type="button"
                  onClick={toggleQueue}
                  title="ขยายรายการไฟล์"
                  aria-label="ขยายรายการไฟล์"
                  className="w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 grid place-items-center"
                >
                  <svg className="w-3.5 h-3.5 rotate-180" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path fillRule="evenodd" d="M12.78 15.78a.75.75 0 0 1-1.06 0l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 1 1 1.06 1.06L8.06 10l4.72 4.72a.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
                  </svg>
                </button>
                <span
                  title={`ไฟล์ที่เลือก ${fileList.length} (วางแล้ว ${placedBatchFiles.length})`}
                  className="w-8 h-7 rounded-lg bg-blue-50 border border-blue-200/70 text-blue-900 text-[10px] font-bold grid place-items-center tabular-nums"
                >
                  {fileList.length}
                </span>
                {onPickDrive && (
                  <button
                    type="button"
                    onClick={onPickDrive}
                    title="เลือกไฟล์จาก Google Drive"
                    aria-label="เลือกไฟล์จาก Google Drive"
                    className="w-8 h-8 rounded-lg bg-blue-900 hover:bg-blue-950 text-white grid place-items-center shadow-sm transition-colors"
                  >
                    <DriveIcon />
                  </button>
                )}
                {onImportFiles && (
                  <button
                    type="button"
                    onClick={() => importRef.current?.click()}
                    title="นำเข้าไฟล์ PDF จากเครื่อง"
                    aria-label="นำเข้าไฟล์ PDF"
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 grid place-items-center transition-colors"
                  >
                    <UploadPdfIcon />
                  </button>
                )}
              </div>
            ) : (
            <>
            <div className="px-2.5 py-2 border-b border-slate-100 space-y-1.5 shrink-0">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-bold text-slate-800 truncate">คิวไฟล์ ({fileList.length})</span>
                  <span className="text-[10px] font-semibold text-blue-900 bg-blue-50 border border-blue-200/70 rounded px-1 py-0 leading-[16px] tabular-nums shrink-0">
                    วาง {placedBatchFiles.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={toggleQueue}
                  title="ย่อแถบคิวไฟล์"
                  aria-label="ย่อแถบคิวไฟล์"
                  className="w-6 h-6 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700 grid place-items-center shrink-0"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path fillRule="evenodd" d="M12.78 15.78a.75.75 0 0 1-1.06 0l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 1 1 1.06 1.06L8.06 10l4.72 4.72a.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
              {(onPullPending || onPickDrive || onImportFiles) && (
                <div className="space-y-1.5">
                  {onPullPending && (
                    <button
                      type="button"
                      disabled={pullingPending}
                      onClick={handlePullPending}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-900 hover:bg-blue-950 active:scale-[0.98] text-white h-8 px-2.5 text-[11px] font-semibold whitespace-nowrap shadow-sm disabled:opacity-60 transition-colors"
                      title="ดึงเอกสารที่รอตรวจทั้งหมดเข้าคิว"
                    >
                      {pullingPending ? (
                        <span className="w-3 h-3 rounded-full border-[1.5px] border-white/35 border-t-white animate-spin" />
                      ) : (
                        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v12m0 0-4-4m4 4 4-4M4 18h16" />
                        </svg>
                      )}
                      <span>{pullingPending ? 'กำลังดึง…' : 'ดึงรอตรวจ'}</span>
                    </button>
                  )}
                  {(onPickDrive || onImportFiles) && (
                    <div className="flex items-center gap-1.5">
                      {onPickDrive && (
                        <button
                          type="button"
                          onClick={onPickDrive}
                          className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1 rounded-lg active:scale-[0.98] h-8 px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                            onPullPending
                              ? 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                              : 'bg-blue-900 hover:bg-blue-950 text-white shadow-sm'
                          }`}
                          title="เลือกไฟล์จาก Google Drive"
                        >
                          <DriveIcon />
                          <span>Drive</span>
                        </button>
                      )}
                      {onImportFiles && (
                        <button
                          type="button"
                          onClick={() => importRef.current?.click()}
                          className="shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 transition-colors"
                          title="นำเข้าไฟล์ PDF จากเครื่อง"
                          aria-label="นำเข้าไฟล์ PDF จากเครื่อง"
                        >
                          <UploadPdfIcon />
                        </button>
                      )}
                    </div>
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
                          onConfirm: () => { setBoxes({}); setFileStatuses({}); setAutoFileStatus({}); setAutoFeedback({ status: 'idle' }); onClearFiles(); }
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
                const isMiss = !hasB && st !== 'saved' && st !== 'error' && autoFileStatus[f.id] === 'miss';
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
                              : isMiss
                                ? 'bg-amber-50/80 text-amber-900 border-amber-300 hover:bg-amber-50'
                                : 'bg-white text-slate-700 border-transparent hover:bg-slate-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => { setFileIdx(i); setSigSelected(true); }}
                      title={isMiss ? `${f.name} — ไม่พบคำค้นหา "${autoKeyword}"` : isReady ? f.name : `${f.name} (กำลังนำเข้า)`}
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
                      ) : isMiss ? (
                        <span className={`text-[9px] font-bold px-1 py-0.5 rounded leading-none shrink-0 ${active ? 'bg-amber-400 text-amber-950' : 'bg-amber-100 text-amber-800 border border-amber-200'}`}>ไม่พบ</span>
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
            </>
            )}
          </aside>
        )}

      <div className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
      <div
        ref={viewerRef}
        className="flex-1 min-w-0 min-h-0 overflow-auto thin-scroll px-2 pt-2 pb-6"
        style={{ touchAction: 'pan-x pan-y' }}
      >
        {!file && (
          <div className="min-h-full grid place-items-center p-3">
            <div
              onDragOver={e => { if (onImportFiles) { e.preventDefault(); setDragOver(true); } }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => {
                if (!onImportFiles) return;
                e.preventDefault();
                setDragOver(false);
                onImportFiles(e.dataTransfer?.files);
              }}
              className={`w-full max-w-sm rounded-2xl border-2 border-dashed p-5 sm:p-7 text-center space-y-3 transition-all ${
                dragOver ? 'border-blue-600 bg-blue-50/80 scale-[0.99]' : 'border-slate-200 bg-white/90 shadow-sm'
              }`}
            >
              <div className="w-11 h-11 mx-auto rounded-2xl bg-blue-50 text-blue-900 border border-blue-100 grid place-items-center">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14 3v5h5M9 13h6M9 17h4" />
                </svg>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-800">ยังไม่ได้เลือกเอกสาร</p>
                <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed">
                  เลือกไฟล์จาก Google Drive หรือนำเข้าไฟล์ PDF เพื่อเริ่มเซ็น
                  <span className="hidden sm:inline"> (หรือลากไฟล์มาวางที่นี่)</span>
                </p>
              </div>
              {(onPullPending || onPickDrive || onImportFiles) && (
                <div className="space-y-2 pt-0.5 max-w-[260px] mx-auto">
                  {onPullPending && (
                    <button
                      type="button"
                      disabled={pullingPending}
                      onClick={handlePullPending}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-900 hover:bg-blue-950 active:scale-[0.98] text-white font-semibold px-4 h-10 text-xs shadow-sm disabled:opacity-60 whitespace-nowrap transition-colors"
                    >
                      {pullingPending ? (
                        <span className="w-3.5 h-3.5 rounded-full border-2 border-white/35 border-t-white animate-spin" />
                      ) : (
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v12m0 0-4-4m4 4 4-4M4 18h16" />
                        </svg>
                      )}
                      <span>{pullingPending ? 'กำลังดึงเอกสารรอตรวจ…' : 'ดึงเอกสารรอตรวจ'}</span>
                    </button>
                  )}
                  {(onPickDrive || onImportFiles) && (
                    <div className="flex items-center justify-center gap-2">
                      {onPickDrive && (
                        <button
                          type="button"
                          onClick={onPickDrive}
                          className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-xl active:scale-[0.98] font-semibold px-3.5 h-9 text-xs whitespace-nowrap transition-colors ${
                            onPullPending
                              ? 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                              : 'bg-blue-900 hover:bg-blue-950 text-white shadow-sm'
                          }`}
                        >
                          <DriveIcon />
                          <span>เลือกจาก Drive</span>
                        </button>
                      )}
                      {onImportFiles && (
                        <button
                          type="button"
                          onClick={() => importRef.current?.click()}
                          className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 transition-colors"
                          title="นำเข้าไฟล์ PDF จากเครื่อง"
                          aria-label="นำเข้าไฟล์ PDF จากเครื่อง"
                        >
                          <UploadPdfIcon />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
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

      {/* ป้ายสถานะ/คำแนะนำวางในกรอบ PDF ไม่ทับแถบล่าง */}
      {showHintBanner && (
        <div className={`absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3 w-full max-w-md flex justify-center transition-all ${
          showToolOptionsBar ? 'bottom-[56px] sm:bottom-[64px]' : 'bottom-2.5'
        }`}>
          <div
            role="status"
            onClick={() => {
              if (msg && !msg.includes('กำลัง')) {
                if (msgTimerRef.current) { clearTimeout(msgTimerRef.current); msgTimerRef.current = null; }
                setMsg('');
                setMsgTone('info');
              }
            }}
            className={`pointer-events-auto inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-medium rounded-full px-3 py-1.5 shadow-lg backdrop-blur-md border text-center leading-snug transition-colors ${
              msg && !msg.includes('กำลัง') ? 'cursor-pointer' : ''
            } ${bannerToneCls}`}
          >
            {msg ? (
              <>
                {msg.includes('กำลัง') ? (
                  <SpinnerIcon />
                ) : effectiveMsgTone === 'success' ? (
                  <CheckSmallIcon />
                ) : effectiveMsgTone === 'warn' || effectiveMsgTone === 'error' ? (
                  <AlertIcon />
                ) : null}
                <span>{msg}</span>
                {autoFeedback.missedNames && autoFeedback.missedNames.length > 0 && (effectiveMsgTone === 'warn' || effectiveMsgTone === 'error') && (
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); setMissedModalOpen(true); }}
                    className="ml-0.5 rounded-full bg-white/25 hover:bg-white/35 px-2 py-0.5 text-[10px] font-semibold underline underline-offset-2 whitespace-nowrap"
                  >
                    ดูรายชื่อ
                  </button>
                )}
              </>
            ) : (
              <span>
                {activeTool === 'select'
                  ? 'แตะลายเซ็น/ข้อความเพื่อเลือกและย้าย · แตะที่ว่างเพื่อซ่อนขอบ'
                  : activeTool === 'erase'
                    ? 'ลากนิ้ว/เมาส์เพื่อระบายสีขาว'
                    : activeTool === 'text'
                      ? 'แตะบนหน้า PDF เพื่อวางกล่องข้อความ'
                      : (stamp ? 'แตะบนหน้า PDF เพื่อวางลายเซ็น' : 'กด "ลายเซ็น" เพื่อสร้างลายเซ็น')}
              </span>
            )}
          </div>
        </div>
      )}

      {/* แถบตัวเลือกเครื่องมือ (แสดงเฉพาะตอนใช้ยางลบ, กล่องข้อความ หรือสี่เหลี่ยม — ไม่ทับปุ่มบันทึก/เมนูมือถือ) */}
      {showToolOptionsBar && (
        <div className="sm:absolute sm:bottom-3 sm:left-1/2 sm:-translate-x-1/2 shrink-0 z-20 sm:max-w-[calc(100%-24px)] border-t border-slate-200/80 sm:border-0 bg-white/98 sm:bg-transparent px-2 py-1.5 sm:p-0">
          <div className="flex flex-wrap items-center justify-between sm:justify-center gap-1.5 sm:bg-white/95 sm:backdrop-blur-md sm:border sm:border-slate-200 sm:shadow-xl sm:rounded-2xl sm:p-1.5">
            {eraseMode ? (
              <div className="w-full sm:w-auto flex items-center justify-between sm:justify-center gap-1">
                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/80 gap-0.5 shrink-0">
                  {[
                    [0.016, 'เล็ก'],
                    [0.032, 'กลาง'],
                    [0.06, 'ใหญ่']
                  ].map(([sz, label]) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setBrushSize(Number(sz))}
                      className={`rounded-md px-2 sm:px-2.5 h-7 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        brushSize === sz
                          ? 'bg-white text-blue-950 shadow-2xs ring-1 ring-blue-500/40'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={!totalWhiteouts}
                    onClick={undoLastWhiteout}
                    title="ย้อนเส้นล่าสุด"
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-2 h-8 text-[11px] font-medium disabled:opacity-35 whitespace-nowrap"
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
                    className="rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 h-8 text-[11px] font-medium disabled:opacity-35 whitespace-nowrap"
                  >
                    ล้าง
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTool('sign')}
                    className="rounded-lg bg-blue-900 hover:bg-blue-950 text-white px-2.5 sm:px-3 h-8 text-[11px] font-semibold whitespace-nowrap"
                  >
                    เสร็จ
                  </button>
                </div>
              </div>
            ) : selectedText ? (
              <div className="w-full sm:w-auto flex items-center gap-1.5">
                <input
                  autoFocus
                  className="flex-1 min-w-0 sm:flex-none sm:w-52 rounded-lg border border-slate-200 bg-slate-50 px-2.5 h-8 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-800/25 focus:border-blue-800"
                  placeholder="พิมพ์ข้อความ…"
                  value={selectedText.text}
                  onChange={e => updateTextBox(selectedText.id, { text: e.target.value })}
                />
                <select
                  aria-label="ขนาดข้อความ"
                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-1.5 h-8 text-[11px] text-slate-700"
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
                  className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 h-8 text-[11px] font-medium whitespace-nowrap"
                >
                  ลบ
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTextId(null)}
                  className="shrink-0 rounded-lg bg-blue-900 hover:bg-blue-950 text-white px-2.5 sm:px-3 h-8 text-[11px] font-semibold whitespace-nowrap"
                >
                  เสร็จ
                </button>
              </div>
            ) : (selectedRect || activeTool === 'rect') ? (
              (() => {
                const curRect = selectedRect || rectStyle;
                const applyStyle = patch => {
                  setRectStyle(prev => ({ ...prev, ...patch }));
                  if (selectedRect) updateRectBox(selectedRect.id, patch);
                };
                return (
                  <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-center gap-1.5">
                    <div className="flex items-center justify-between gap-1.5 sm:contents">
                      <div className="flex items-center gap-1.5 sm:contents">
                        <button
                          type="button"
                          onClick={() => applyStyle({ fillColor: '#ffffff', borderColor: 'transparent', strokeWidth: 0 })}
                          className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-2 h-7 sm:h-8 text-[11px] font-medium whitespace-nowrap sm:order-1"
                          title="พื้นหลังสีขาวทึบ ไม่มีเส้นขอบ (ใช้ปิดทับข้อความแทนยางลบ)"
                        >
                          ขาวทึบปิดทับ
                        </button>
                        <select
                          aria-label="ความหนาเส้น"
                          className="rounded-lg border border-slate-200 bg-white px-1.5 h-7 sm:h-8 text-[11px] text-slate-700 sm:order-3"
                          value={curRect.strokeWidth ?? 0}
                          onChange={e => {
                            const sw = Number(e.target.value);
                            applyStyle({
                              strokeWidth: sw,
                              borderColor: sw > 0 && (!curRect.borderColor || curRect.borderColor === 'transparent') ? '#dc2626' : curRect.borderColor
                            });
                          }}
                        >
                          <option value={0}>ไร้เส้น</option>
                          <option value={1.5}>บาง</option>
                          <option value={2.5}>กลาง</option>
                          <option value={4}>หนา</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1 sm:order-5">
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
                            className="rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 h-7 sm:h-8 text-[11px] font-medium whitespace-nowrap"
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
                          className="rounded-lg bg-blue-900 hover:bg-blue-950 text-white px-2.5 sm:px-3 h-7 sm:h-8 text-[11px] font-semibold whitespace-nowrap"
                        >
                          เสร็จ
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-center gap-x-2 gap-y-1 sm:order-2">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-semibold text-slate-500">พื้น:</span>
                        <button
                          type="button"
                          onClick={() => applyStyle({ fillColor: 'transparent' })}
                          title="พื้นหลังโปร่งใส"
                          className={`w-[18px] h-[18px] sm:w-5 sm:h-5 rounded-full border text-[9px] leading-none grid place-items-center bg-slate-50 text-rose-500 ${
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
                            className={`w-[18px] h-[18px] sm:w-5 sm:h-5 rounded-full border ${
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
                          className="w-5 h-5 sm:w-6 sm:h-6 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
                        />
                      </div>
                      <span className="hidden sm:block w-px h-4 bg-slate-200 shrink-0" aria-hidden="true" />
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-semibold text-slate-500">เส้น:</span>
                        <button
                          type="button"
                          onClick={() => applyStyle({ borderColor: 'transparent', strokeWidth: 0 })}
                          title="ไม่มีเส้นขอบ"
                          className={`w-[18px] h-[18px] sm:w-5 sm:h-5 rounded-full border text-[9px] leading-none grid place-items-center bg-slate-50 text-rose-500 ${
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
                            className={`w-[18px] h-[18px] sm:w-5 sm:h-5 rounded-full border ${
                              curRect.borderColor === c && (curRect.strokeWidth ?? 0) > 0 ? 'ring-2 ring-blue-800 ring-offset-1 border-blue-600' : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : null}
          </div>
        </div>
      )}
      </div>
      </div>

      {/* แถบล่างมือถือเหลือแถวเดียวกระชับ (เปิดแถบเครื่องมือเพิ่มเติมเฉพาะตอนกด) */}
      <div className="sm:hidden shrink-0 z-20 bg-white/98 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-1px_4px_rgba(15,23,42,0.04)]">
        {doc && mobileToolsOpen && (
          <div className="px-1.5 py-1.5 border-b border-slate-100 bg-slate-50/95">
            <div className={`grid gap-1 ${box ? 'grid-cols-6' : 'grid-cols-5'}`}>
              {toolItems.map(t => (
                <button
                  key={t.id}
                  type="button"
                  title={t.title}
                  onClick={() => {
                    t.onClick();
                    if (t.id === 'sign' || t.id === 'select') setMobileToolsOpen(false);
                  }}
                  className={`min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 px-0.5 text-[10px] font-medium leading-none whitespace-nowrap transition-colors ${
                    activeTool === t.id
                      ? 'bg-blue-900 border-blue-900 text-white shadow-sm'
                      : 'bg-white border-slate-200/90 text-slate-700 active:bg-slate-100'
                  }`}
                >
                  {t.icon}
                  <span className="truncate max-w-full">{t.shortLabel}</span>
                </button>
              ))}
              {box && (
                <button
                  type="button"
                  title="ลบลายเซ็น"
                  aria-label="ลบลายเซ็น"
                  onClick={() => { setMobileToolsOpen(false); setClearBoxConfirmOpen(true); }}
                  className="min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-lg border border-rose-200 bg-rose-50 active:bg-rose-100 text-rose-700 py-1.5 px-0.5 text-[10px] font-medium leading-none whitespace-nowrap"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18" />
                    <path d="M8 6V4h8v2" />
                    <path d="M19 6l-1 14H6L5 6" />
                  </svg>
                  <span className="truncate max-w-full">ลบ</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="px-1.5 py-1.5 flex items-center gap-1">
          {doc && (
            <>
              <button
                type="button"
                aria-expanded={mobileToolsOpen}
                aria-label="เครื่องมือ"
                title="เครื่องมือ"
                onClick={() => setMobileToolsOpen(v => !v)}
                className={`shrink-0 inline-flex items-center justify-center gap-0.5 rounded-lg border px-1.5 h-8 text-[11px] font-medium transition-colors ${
                  mobileToolsOpen || activeTool !== 'sign'
                    ? 'bg-blue-900 border-blue-900 text-white'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                {(toolItems.find(t => t.id === activeTool) || toolItems[1]).icon}
                <span className="text-[9px] opacity-80">▾</span>
              </button>

              <div className={`flex-1 min-w-0 inline-flex items-center rounded-lg border overflow-hidden h-8 shadow-sm transition-colors ${autoWrapCls}`}>
                <button
                  type="button"
                  disabled={busy || autoPlacing}
                  onClick={() => (isBatch ? openAutoPlaceAllConfirm() : autoPlacePcqi())}
                  className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1 text-white px-1.5 h-full text-[11px] font-semibold whitespace-nowrap disabled:opacity-75 transition-colors ${autoMainHoverCls}`}
                  title={autoBtnTitle}
                >
                  {autoBtnIcon}
                  <span className="truncate">{autoBtnLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setKeywordModalOpen(true)}
                  className={`shrink-0 px-1.5 h-full border-l text-[11px] font-medium whitespace-nowrap transition-colors ${autoDropCls}`}
                  aria-label="เลือกคำค้นหา"
                >
                  ▾
                </button>
              </div>
            </>
          )}

          {!doc && <div className="flex-1" />}

          <button
            type="button"
            className="shrink-0 relative w-8 h-8 inline-flex items-center justify-center rounded-lg border border-amber-300 bg-amber-50 text-amber-900"
            onClick={openPadModal}
            title={sig ? 'ลายเซ็น' : 'สร้างลายเซ็น'}
            aria-label={sig ? 'ลายเซ็น' : 'สร้างลายเซ็น'}
          >
            <PenIcon />
            {!stamp && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />}
          </button>

          <button
            type="button"
            className="shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50/90 text-rose-700 disabled:opacity-35"
            disabled={!doc || busy || !!file?.isLocal}
            onClick={() => setRejectOpen(true)}
            title="ไม่อนุมัติ"
            aria-label="ไม่อนุมัติ"
          >
            <RejectIcon />
          </button>

          <button
            type="button"
            className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-semibold px-2.5 h-8 text-[11px] shadow-sm whitespace-nowrap disabled:opacity-35 tabular-nums"
            disabled={!canSave || busy}
            onClick={() => setSaveConfirmOpen(true)}
          >
            <CheckIcon />
            <span>{isBatch && placedBatchFiles.length > 0 ? `บันทึก (${placedBatchFiles.length})` : 'บันทึก'}</span>
          </button>
        </div>
      </div>

      {mobileQueueOpen && showSidebar && (() => {
        const pendingCount = fileList.filter(f => !boxes[f.id] && fileStatuses[f.id] !== 'saved').length;
        const missCount = fileList.filter(f => !boxes[f.id] && fileStatuses[f.id] !== 'saved' && autoFileStatus[f.id] === 'miss').length;
        const filteredQueue = fileList
          .map((f, i) => ({ f, i }))
          .filter(({ f }) => {
            const st = fileStatuses[f.id];
            const hasB = !!boxes[f.id];
            if (queueFilter === 'pending') return !hasB && st !== 'saved';
            if (queueFilter === 'placed') return hasB && st !== 'saved';
            if (queueFilter === 'miss') return !hasB && st !== 'saved' && autoFileStatus[f.id] === 'miss';
            return true;
          });
        return (
        <div className="fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-3 sm:p-4" onClick={() => setMobileQueueOpen(false)}>
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xl w-full max-w-md h-[min(86dvh,640px)] max-h-[88dvh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
            {/* หัวหน้าต่าง */}
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-bold text-sm sm:text-[15px] text-slate-900 truncate">
                  คิวเอกสาร ({fileList.length})
                </h2>
                {fileList.length > 0 && (
                  <span className="text-[10.5px] font-semibold text-blue-900 bg-blue-50 border border-blue-200/70 rounded-md px-1.5 py-0.5 leading-none tabular-nums shrink-0">
                    วาง {placedBatchFiles.length}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {onPullPending && (
                  <button
                    type="button"
                    disabled={pullingPending}
                    onClick={handlePullPending}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-900 hover:bg-blue-950 text-white px-2.5 h-8 text-xs font-semibold whitespace-nowrap disabled:opacity-60 transition-colors"
                  >
                    {pullingPending ? (
                      <span className="w-3 h-3 rounded-full border-[1.5px] border-white/35 border-t-white animate-spin" />
                    ) : (
                      <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v12m0 0-4-4m4 4 4-4M4 18h16" />
                      </svg>
                    )}
                    <span>{pullingPending ? 'ดึง…' : 'ดึงรอตรวจ'}</span>
                  </button>
                )}
                {onPickDrive && (
                  <button
                    type="button"
                    onClick={() => { setMobileQueueOpen(false); onPickDrive(); }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 h-8 text-xs font-semibold whitespace-nowrap transition-colors ${
                      onPullPending
                        ? 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        : 'bg-blue-900 hover:bg-blue-950 text-white'
                    }`}
                  >
                    <DriveIcon />
                    <span className={onPullPending ? 'hidden min-[380px]:inline' : ''}>Drive</span>
                  </button>
                )}
                {onImportFiles && (
                  <button
                    type="button"
                    onClick={() => { setMobileQueueOpen(false); importRef.current?.click(); }}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
                    title="นำเข้า PDF"
                    aria-label="นำเข้าไฟล์ PDF จากเครื่อง"
                  >
                    <UploadPdfIcon />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileQueueOpen(false)}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 grid place-items-center text-lg leading-none"
                  aria-label="ปิด"
                >
                  ×
                </button>
              </div>
            </div>

            {/* แถบตัวกรอง + ล้างคิว */}
            {fileList.length > 0 && (
              <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1 overflow-x-auto thin-scroll">
                  {[
                    { id: 'all', label: `ทั้งหมด ${fileList.length}` },
                    { id: 'pending', label: `ค้าง ${pendingCount}` },
                    { id: 'placed', label: `วางแล้ว ${placedBatchFiles.length}` },
                    ...(missCount > 0 ? [{ id: 'miss', label: `ไม่พบ ${missCount}` }] : [])
                  ].map(tabOpt => (
                    <button
                      key={tabOpt.id}
                      type="button"
                      onClick={() => setQueueFilter(tabOpt.id as any)}
                      className={`shrink-0 rounded-lg px-2.5 h-7 text-[11px] font-medium whitespace-nowrap border tabular-nums transition-colors ${
                        queueFilter === tabOpt.id
                          ? 'bg-blue-900 border-blue-900 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100/70'
                      }`}
                    >
                      {tabOpt.label}
                    </button>
                  ))}
                </div>
                {onClearFiles && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileQueueOpen(false);
                      setConfirmDialog({
                        title: 'ยืนยันล้างคิวเอกสาร',
                        message: `นำไฟล์ทั้งหมด ${fileList.length} ไฟล์ออกจากคิวใช่หรือไม่?`,
                        confirmText: 'ล้างทั้งหมด',
                        tone: 'danger',
                        onConfirm: () => { setBoxes({}); setFileStatuses({}); setAutoFileStatus({}); setAutoFeedback({ status: 'idle' }); onClearFiles(); }
                      });
                    }}
                    className="shrink-0 text-[11px] font-semibold text-rose-600 hover:text-rose-700 px-1.5 h-7 rounded-lg hover:bg-rose-50 transition-colors"
                  >
                    ล้างคิว
                  </button>
                )}
              </div>
            )}

            {/* รายการไฟล์ */}
            <div className="flex-1 min-h-0 overflow-y-auto thin-scroll p-2.5 sm:p-3 space-y-1.5">
              {filteredQueue.length === 0 ? (
                <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4 text-slate-400 text-xs">
                  {fileList.length === 0 ? 'ยังไม่มีไฟล์ในคิว' : 'ไม่มีไฟล์ในหมวดนี้'}
                </div>
              ) : filteredQueue.map(({ f, i }) => {
                const st = fileStatuses[f.id];
                const hasB = !!boxes[f.id];
                const isReady = docCacheRef.current.has(f.id);
                const isMiss = !hasB && st !== 'saved' && st !== 'error' && autoFileStatus[f.id] === 'miss';
                const active = i === safeIdx;
                return (
                  <div
                    key={f.id}
                    className={`w-full rounded-xl border flex items-center gap-1 pr-1.5 transition-colors ${
                      active
                        ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                        : st === 'saved'
                          ? 'bg-blue-50/70 text-blue-950 border-blue-200'
                          : st === 'error'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : hasB
                              ? 'bg-emerald-50/70 text-emerald-900 border-emerald-200'
                              : isMiss
                                ? 'bg-amber-50/80 text-amber-900 border-amber-300'
                                : 'bg-white text-slate-700 border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setFileIdx(i);
                        setSigSelected(true);
                        setMobileQueueOpen(false);
                      }}
                      className="flex-1 min-w-0 text-left px-2.5 py-2.5 flex items-center gap-2.5"
                    >
                      <span className={`shrink-0 w-5.5 h-5.5 rounded-md text-[10.5px] font-bold grid place-items-center tabular-nums ${
                        active ? 'bg-white/20 text-white' : f.isLocal ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {i + 1}
                      </span>
                      <span className="flex-1 min-w-0 text-xs font-medium truncate">{f.name}</span>
                      {st === 'saved' ? (
                        <span className={`text-[10.5px] font-bold shrink-0 ${active ? 'text-white' : 'text-blue-900'}`}>✓</span>
                      ) : st === 'error' ? (
                        <span className={`text-[10.5px] font-bold shrink-0 ${active ? 'text-amber-200' : 'text-rose-600'}`}>!</span>
                      ) : hasB ? (
                        <span className={`text-[10px] shrink-0 ${active ? 'text-blue-200' : 'text-emerald-600'}`}>●</span>
                      ) : isMiss ? (
                        <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded leading-none shrink-0 ${active ? 'bg-amber-400 text-amber-950' : 'bg-amber-100 text-amber-800 border border-amber-200'}`}>ไม่พบ</span>
                      ) : !isReady ? (
                        <span className={`w-3 h-3 shrink-0 rounded-full border-[1.5px] animate-spin ${active ? 'border-white/30 border-t-white' : 'border-slate-200 border-t-blue-800'}`} />
                      ) : null}
                    </button>
                    {onRemoveFile && (
                      <button
                        type="button"
                        onClick={() => onRemoveFile(f.id)}
                        aria-label={`นำ ${f.name} ออก`}
                        className={`w-7 h-7 rounded-lg text-sm leading-none grid place-items-center shrink-0 transition-colors ${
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

            {/* แถบล่างสรุปสถานะ */}
            <div className="shrink-0 px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 text-[11px]">
              <span className={readyBatchCount >= fileList.length ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                {fileList.length === 0
                  ? 'เลือกไฟล์จาก Drive หรือนำเข้า PDF'
                  : readyBatchCount >= fileList.length
                    ? `พร้อมใช้งาน ${fileList.length} ไฟล์`
                    : `กำลังนำเข้า ${readyBatchCount}/${fileList.length}`}
              </span>
              <button
                type="button"
                onClick={() => setMobileQueueOpen(false)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-2.5 h-7 rounded-lg hover:bg-slate-200/60 transition-colors"
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
        );
      })()}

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

      {missedModalOpen && autoFeedback.missedNames && autoFeedback.missedNames.length > 0 && (
        <div className={modalWrap} onClick={() => setMissedModalOpen(false)}>
          <div className={modalCard} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-base text-slate-900 leading-tight">ไฟล์ที่ไม่พบคำค้นหา</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ไม่พบ &ldquo;{autoKeyword}&rdquo; จำนวน {autoFeedback.missedNames.length} ไฟล์
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMissedModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 grid place-items-center text-lg leading-none shrink-0"
                aria-label="ปิด"
              >
                ×
              </button>
            </div>
            <ul className="space-y-1 max-h-56 overflow-y-auto thin-scroll pr-0.5">
              {autoFeedback.missedNames.map((name, idx) => (
                <li
                  key={`${name}-${idx}`}
                  className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-2 text-xs text-amber-950"
                >
                  <span className="w-5 h-5 rounded-md bg-amber-100 text-amber-800 font-bold text-[10px] grid place-items-center shrink-0">
                    !
                  </span>
                  <span className="truncate">{name}</span>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-slate-500">
              ลองเลือกคำค้นหาอื่นจากปุ่ม ▾ หรือเปิดไฟล์นั้นเพื่อแตะวางลายเซ็นเอง
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className={ghostBtn} onClick={() => { setMissedModalOpen(false); setKeywordModalOpen(true); }}>
                เปลี่ยนคำค้นหา
              </button>
              <button type="button" className={primaryBtn} onClick={() => setMissedModalOpen(false)}>
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}

      {keywordModalOpen && (
        <div className="fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-3 sm:p-4" onClick={() => setKeywordModalOpen(false)}>
          <div
            className="bg-white rounded-2xl border border-slate-200/90 shadow-2xl w-full max-w-md h-[min(80dvh,560px)] max-h-[88dvh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* หัวหน้าต่าง */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-bold text-sm sm:text-[15px] text-slate-900 leading-tight truncate">
                  คำค้นหาสำหรับวางอัตโนมัติ
                </h2>
                <span className="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                  ({autoKeywords.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setKeywordModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 grid place-items-center text-lg leading-none shrink-0"
                aria-label="ปิด"
              >
                ×
              </button>
            </div>

            {/* รายการคำค้นหา */}
            <div className="flex-1 min-h-0 overflow-y-auto thin-scroll p-3 sm:p-4 space-y-1.5">
              {autoKeywords.map(kw => {
                const active = kw === autoKeyword;
                const isEditing = kw === editingKeyword;
                return (
                  <div
                    key={kw}
                    className={`flex items-center gap-1 rounded-xl border p-1.5 transition-colors ${
                      isEditing
                        ? 'bg-amber-50/90 border-amber-400 ring-1 ring-amber-300'
                        : active
                          ? 'bg-blue-50/80 border-blue-300'
                          : 'bg-white border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        selectAutoKeyword(kw);
                        setKeywordModalOpen(false);
                      }}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left px-2 h-9 rounded-lg"
                    >
                      <span className={`w-5 h-5 rounded-full grid place-items-center shrink-0 text-[11px] font-bold transition-colors ${
                        active
                          ? 'bg-blue-900 text-white'
                          : 'border border-slate-300 bg-white text-transparent'
                      }`}>
                        ✓
                      </span>
                      <span className={`text-[13px] truncate ${active ? 'font-semibold text-blue-950' : 'font-medium text-slate-800'}`}>
                        {kw}
                      </span>
                      {active && (
                        <span className="shrink-0 text-[10px] font-semibold text-blue-800 bg-blue-100/80 px-1.5 py-0.5 rounded-md leading-none">
                          ใช้อยู่
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditKeyword(kw)}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-amber-100/70 grid place-items-center shrink-0 transition-colors"
                      title={`แก้ไข "${kw}"`}
                      aria-label={`แก้ไข ${kw}`}
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
                      </svg>
                    </button>
                    {autoKeywords.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setConfirmDialog({
                          title: 'ยืนยันลบคำค้นหา',
                          message: `ต้องการลบ "${kw}" ใช่หรือไม่?`,
                          confirmText: 'ลบ',
                          tone: 'danger',
                          onConfirm: () => removeAutoKeyword(kw)
                        })}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 grid place-items-center shrink-0 transition-colors"
                        title={`ลบ "${kw}"`}
                        aria-label={`ลบ ${kw}`}
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 7h12m-9 0V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-7 0v12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V7" />
                        </svg>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* แถบเพิ่ม / แก้ไขด้านล่าง */}
            <form
              className="shrink-0 px-3.5 sm:px-4 py-3 border-t border-slate-200/80 bg-slate-50/70 space-y-1.5"
              onSubmit={e => {
                e.preventDefault();
                addAutoKeyword();
              }}
            >
              {editingKeyword !== null && (
                <div className="text-[11px] font-medium text-amber-800 truncate">
                  กำลังแก้ไข &ldquo;{editingKeyword}&rdquo;
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <input
                  ref={kwInputRef}
                  className={fieldCls + ' h-9 text-[13px]'}
                  placeholder={editingKeyword !== null ? 'แก้ไขคำค้นหา…' : 'เพิ่มคำค้นหาใหม่…'}
                  value={newKeyword}
                  onChange={e => setNewKeyword(e.target.value)}
                />
                {editingKeyword !== null && (
                  <button
                    type="button"
                    onClick={cancelEditKeyword}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium px-3 h-9 text-xs transition-colors whitespace-nowrap"
                  >
                    ยกเลิก
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!newKeyword.trim()}
                  className="inline-flex items-center justify-center rounded-xl bg-blue-900 hover:bg-blue-950 active:scale-[0.98] text-white font-semibold px-4 h-9 text-xs shadow-sm disabled:opacity-40 transition-all whitespace-nowrap"
                >
                  {editingKeyword !== null ? 'บันทึก' : 'เพิ่ม'}
                </button>
              </div>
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
              <button className={dangerBtn} onClick={() => { setBox(null); setAutoFeedback({ status: 'idle' }); setClearBoxConfirmOpen(false); }}>ยืนยันลบ</button>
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

      {pad && (() => {
        const sigCount = countSigs(sigList);
        const firstEmptyIdx = sigList.findIndex(x => !x);
        const activeDrawSlot =
          drawSlot !== null && drawSlot >= 0 && drawSlot < 3 && !sigList[drawSlot]
            ? drawSlot
            : firstEmptyIdx;
        const primarySlotIdx = getPrimarySigIdx(user, sigList);
        const selectedSlotIdx = pendingSig ? sigList.indexOf(pendingSig) : -1;
        return (
        <div className="fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            {/* หัวหน้าต่าง */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <h2 className="font-bold text-sm sm:text-[15px] text-slate-900 leading-tight truncate">
                ลายเซ็นและข้อความใต้ลายเซ็น
              </h2>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                disabled={optsSaving}
                onClick={requestClosePad}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 grid place-items-center text-lg leading-none shrink-0"
              >
                ×
              </button>
            </div>

            {/* เนื้อหา 2 คอลัมน์กระชับ */}
            <div className="flex-1 min-h-0 overflow-y-auto thin-scroll p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-4 items-start">
              {/* ซ้าย: ตัวอย่าง + ลายเซ็นที่บันทึก + กระดานวาด */}
              <div className="md:col-span-5 space-y-2.5 min-w-0">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] h-4">
                    <span className="font-semibold text-slate-600">ตัวอย่างลายเซ็นจริง</span>
                    {previewStamp && (
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {opts.matchKeywordSize ? 'ขนาดอัตโนมัติ' : `${opts.fontSize}px`}
                      </span>
                    )}
                  </div>
                  <div className="border border-slate-200/90 rounded-xl p-2 bg-slate-50/70 h-24 flex items-center justify-center overflow-hidden">
                    {previewStamp ? (
                      <img src={previewStamp} alt="ตัวอย่างลายเซ็น" className="max-h-20 max-w-full object-contain" />
                    ) : (
                      <span className="text-[11px] text-slate-400 text-center">
                        {sigCount < 3 ? 'กดช่องว่างด้านล่างเพื่อวาดลายเซ็น' : 'เลือกลายเซ็นด้านล่าง'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] h-5">
                    <span className="font-semibold text-slate-600">
                      ลายเซ็นที่บันทึกไว้ ({sigCount}/3)
                    </span>
                    {sigCount < 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (drawOpen) {
                            setDrawOpen(false);
                          } else {
                            setDrawSlot(activeDrawSlot >= 0 ? activeDrawSlot : firstEmptyIdx);
                            setPendingSig(null);
                            setDrawOpen(true);
                          }
                        }}
                        className={`text-[10.5px] font-semibold px-2 h-5 rounded-md border transition-colors whitespace-nowrap ${
                          drawOpen
                            ? 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                            : 'border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100'
                        }`}
                      >
                        {drawOpen ? 'ซ่อนกระดาน' : '+ วาด / อัปโหลด'}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2].map(idx => {
                      const item = sigList[idx];
                      const active = item
                        ? item === pendingSig
                        : pendingSig === null && drawOpen && idx === activeDrawSlot;
                      const isPrimary = Boolean(item) && idx === primarySlotIdx;
                      if (!item) {
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setDrawSlot(idx);
                              setPendingSig(null);
                              setDrawOpen(true);
                            }}
                            title={`วาดลายเซ็นในช่องที่ ${idx + 1}`}
                            className={`relative h-12 rounded-xl border border-dashed grid place-items-center text-[10px] font-medium transition-all overflow-hidden p-1 ${
                              active
                                ? 'border-blue-800 ring-2 ring-blue-800/20 bg-blue-50/70 text-blue-950 font-semibold'
                                : 'border-slate-300 bg-slate-50/70 text-slate-400 hover:border-blue-500 hover:text-blue-900 hover:bg-blue-50/30'
                            }`}
                          >
                            {drawnDraft && idx === activeDrawSlot ? (
                              <img src={drawnDraft} alt="แบบร่างที่วาด" className="max-h-full max-w-full object-contain opacity-90" />
                            ) : (
                              `+ วาด #${idx + 1}`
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
                          <span
                            className={`pointer-events-none absolute top-0.5 left-0.5 rounded px-1 text-[8px] font-bold leading-[13px] ${
                              isPrimary ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {isPrimary ? `#${idx + 1} · หลัก` : `#${idx + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setPendingSig(item);
                              setDrawOpen(false);
                            }}
                            className="w-full h-full flex items-center justify-center"
                            title={`กดเพื่อเลือกลายเซ็นช่องที่ ${idx + 1}`}
                          >
                            <img src={item} alt={`ลายเซ็น ${idx + 1}`} className="max-h-full max-w-full object-contain" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteSigIdx(idx)}
                            aria-label={`ลบลายเซ็นช่องที่ ${idx + 1}`}
                            className="absolute -top-1.5 -right-1.5 w-4.5 h-4.5 rounded-full bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] leading-none grid place-items-center shadow-sm"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* กระดานวาด: วาดและบันทึกเข้าช่องทันที */}
                {drawOpen && activeDrawSlot >= 0 && (
                  <div className="rounded-xl border border-blue-200/90 bg-blue-50/35 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] h-4">
                      <span className="font-semibold text-blue-950">
                        กระดานวาด · ช่อง #{activeDrawSlot + 1}
                      </span>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            canvas.current?.clear();
                            setDrawnDraft(null);
                            if (pendingSig === null) setPreviewStamp(undefined);
                          }}
                          className="text-[11px] font-medium text-slate-500 hover:text-rose-600"
                        >
                          ล้าง
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrawOpen(false)}
                          className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                        >
                          ซ่อน
                        </button>
                      </div>
                    </div>

                    <div
                      ref={padWrapRef}
                      className="relative w-full h-28 rounded-lg border border-blue-300/90 bg-white overflow-hidden ring-1 ring-blue-900/10"
                    >
                      <div className="pointer-events-none absolute inset-x-4 bottom-5 border-b border-dashed border-slate-200" />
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
                          className: 'relative block w-full h-full touch-none bg-transparent'
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 h-8 text-[11px] font-medium text-slate-700 cursor-pointer transition-colors">
                        <svg className="w-3.5 h-3.5 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0-4 4m4-4 4 4M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
                        </svg>
                        <span>อัปโหลด PNG</span>
                        <input
                          type="file"
                          accept="image/png"
                          aria-label="อัปโหลดไฟล์ PNG ลายเซ็น"
                          className="sr-only"
                          onChange={upload}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={!drawnDraft}
                        onClick={commitCurrentDrawing}
                        className="inline-flex items-center justify-center rounded-lg bg-blue-900 hover:bg-blue-950 active:scale-[0.98] text-white text-[11px] font-semibold px-3.5 h-8 shadow-xs disabled:opacity-40 transition-all whitespace-nowrap"
                      >
                        บันทึกลายเซ็น
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* ขวา: ตั้งค่าข้อความใต้ลายเซ็นแบบกระชับ */}
              <div className="md:col-span-7 space-y-2.5 min-w-0 md:border-l md:border-slate-100 md:pl-4">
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

                {/* ชื่อ-นามสกุล */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/45 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-blue-900 w-3.5 h-3.5 rounded"
                        checked={opts.showName}
                        onChange={e => setOpts({ ...opts, showName: e.target.checked })}
                      />
                      <span>แสดงชื่อ-นามสกุล</span>
                    </label>
                    {opts.showName && (
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          className="accent-blue-900 w-3.5 h-3.5 rounded"
                          checked={opts.nameParens}
                          onChange={e => setOpts({ ...opts, nameParens: e.target.checked })}
                        />
                        <span>ใส่วงเล็บ</span>
                      </label>
                    )}
                  </div>
                  {opts.showName && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        className={fieldCls + ' h-8 text-xs bg-white'}
                        placeholder="ชื่อ"
                        value={opts.firstName}
                        onChange={e => setOpts({ ...opts, firstName: e.target.value })}
                      />
                      <input
                        className={fieldCls + ' h-8 text-xs bg-white'}
                        placeholder="นามสกุล"
                        value={opts.lastName}
                        onChange={e => setOpts({ ...opts, lastName: e.target.value })}
                      />
                    </div>
                  )}
                </div>

                {/* บทบาท / วันที่ / เวลา (จัดรวมเป็นตารางกะทัดรัด) */}
                <div className="grid grid-cols-2 gap-1.5 text-[11.5px] text-slate-700">
                  <label className={`flex items-center gap-2 rounded-lg border px-2.5 h-8 cursor-pointer transition-colors ${
                    opts.showRole ? 'border-blue-200 bg-blue-50/40 text-blue-950 font-medium' : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}>
                    <input type="checkbox" className="accent-blue-900 w-3.5 h-3.5 shrink-0" checked={opts.showRole} onChange={e => setOpts({ ...opts, showRole: e.target.checked })} />
                    <span className="truncate">บทบาท ({ROLES[user.role]})</span>
                  </label>

                  <label className={`flex items-center gap-2 rounded-lg border px-2.5 h-8 cursor-pointer transition-colors ${
                    opts.showTime ? 'border-blue-200 bg-blue-50/40 text-blue-950 font-medium' : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}>
                    <input type="checkbox" className="accent-blue-900 w-3.5 h-3.5 shrink-0" checked={opts.showTime} onChange={e => setOpts({ ...opts, showTime: e.target.checked })} />
                    <span className="truncate">เวลา (15:10 น.)</span>
                  </label>

                  <div className={`col-span-2 flex items-center justify-between gap-2 rounded-lg border px-2.5 h-8 transition-colors ${
                    opts.showDate ? 'border-blue-200 bg-blue-50/40 text-blue-950 font-medium' : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}>
                    <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                      <input type="checkbox" className="accent-blue-900 w-3.5 h-3.5 shrink-0" checked={opts.showDate} onChange={e => setOpts({ ...opts, showDate: e.target.checked })} />
                      <span className="truncate">แสดงวันที่</span>
                    </label>
                    {opts.showDate && (
                      <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer shrink-0 pl-2 border-l border-blue-200/70">
                        <input type="checkbox" className="accent-blue-900 w-3.5 h-3.5 shrink-0" checked={opts.beYear} onChange={e => setOpts({ ...opts, beYear: e.target.checked })} />
                        <span>ปี พ.ศ.</span>
                      </label>
                    )}
                  </div>
                </div>

                {/* ข้อความเพิ่มเติม */}
                <input
                  className={fieldCls + ' h-8 text-xs'}
                  aria-label="ข้อความเพิ่มเติมใต้ลายเซ็น"
                  placeholder="ข้อความเพิ่มเติม (เช่น ผู้ตรวจสอบ)"
                  value={opts.extraText}
                  onChange={e => setOpts({ ...opts, extraText: e.target.value })}
                />

                {/* ขนาดอักษร */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700">ขนาดอักษรใต้ลายเซ็น</span>
                    <span className={`text-[10.5px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                      opts.matchKeywordSize
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-white border border-slate-200 text-blue-950'
                    }`}>
                      {opts.matchKeywordSize ? `อัตโนมัติ (${AUTO_MATCH_FONT_SIZE}px)` : `${opts.fontSize}px`}
                    </span>
                  </div>

                  <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-indigo-600 w-3.5 h-3.5 shrink-0"
                      checked={!!opts.matchKeywordSize}
                      onChange={e => setOpts({ ...opts, matchKeywordSize: e.target.checked })}
                    />
                    <span className="truncate font-medium text-indigo-900">
                      ปรับขนาดเท่าคำ "{detectedKw ? detectedKw.label : autoKeyword}" อัตโนมัติ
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

            {/* แถบปุ่มล่าง */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-slate-200/80 bg-gradient-to-b from-slate-50/70 to-white flex items-center justify-between gap-3">
              <div role="status" className="min-w-0 flex items-center gap-2 text-[11.5px]">
                {optsMsg ? (
                  <>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${
                      optsMsg.includes('ไม่สำเร็จ') || optsMsg.includes('เต็ม') ? 'bg-rose-500' : 'bg-emerald-500'
                    }`} />
                    <span className={`font-medium truncate ${
                      optsMsg.includes('ไม่สำเร็จ') || optsMsg.includes('เต็ม') ? 'text-rose-700' : 'text-emerald-800'
                    }`}>
                      {optsMsg}
                    </span>
                  </>
                ) : optsDirty || drawnDraft ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span className="font-medium text-slate-600 truncate">
                      มีการแก้ไขที่ยังไม่บันทึก
                    </span>
                  </>
                ) : selectedSlotIdx >= 0 ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-blue-800 shrink-0" />
                    <span className="font-medium text-slate-600 truncate">
                      ใช้งานลายเซ็นช่อง #{selectedSlotIdx + 1}
                    </span>
                  </>
                ) : (
                  <span />
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={optsSaving}
                  onClick={requestClosePad}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 text-xs font-medium px-4 h-9 disabled:opacity-40 transition-all whitespace-nowrap"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={optsSaving}
                  onClick={confirmSigModal}
                  className="inline-flex items-center justify-center rounded-xl bg-blue-900 hover:bg-blue-950 active:scale-[0.98] text-white text-xs font-semibold px-5 h-9 shadow-sm disabled:opacity-40 transition-all whitespace-nowrap"
                >
                  {optsSaving ? 'กำลังบันทึก…' : 'ตกลง'}
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}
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
