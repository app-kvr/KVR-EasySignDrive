import { useEffect, useRef, useState } from 'react';
import SignaturePadCanvas, { type SignaturePadHandle } from './SignaturePadCanvas';

const primaryBtn = 'inline-flex items-center justify-center rounded-xl bg-blue-900 hover:bg-blue-950 active:scale-[0.98] text-white font-medium px-3.5 h-10 text-xs sm:text-sm shadow-sm disabled:opacity-40 whitespace-nowrap';
const ghostBtn = 'inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 font-medium px-3 h-10 text-xs sm:text-sm disabled:opacity-40 whitespace-nowrap';

interface SignatureModalProps {
  onSave: (dataUrl: string) => void;
  onClose: () => void;
}

export default function SignatureModal({ onSave, onClose }: SignatureModalProps) {
  const canvasRef = useRef<SignaturePadHandle | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [padSize, setPadSize] = useState({ width: 300, height: 160 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const sync = () => {
      const w = Math.max(200, Math.floor(el.clientWidth));
      const h = Math.max(120, Math.floor(el.clientHeight));
      setPadSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      if (typeof r.result === 'string') onSave(r.result);
    };
    r.readAsDataURL(f);
  };

  const handleConfirm = () => {
    if (canvasRef.current && !canvasRef.current.isEmpty()) {
      onSave(canvasRef.current.toDataURL());
    }
  };

  return (
    <div className="fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-3 sm:p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 sm:p-5 space-y-3 w-full max-w-sm max-h-[92dvh] overflow-y-auto thin-scroll" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-base text-slate-900">วาดหรืออัปโหลดลายเซ็น</h2>
          <button
            type="button"
            aria-label="ปิดหน้าต่าง"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 grid place-items-center text-lg leading-none shrink-0"
          >
            ×
          </button>
        </div>
        <div ref={wrapRef} className="w-full h-36 sm:h-40 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <SignaturePadCanvas
            ref={canvasRef}
            penColor="#0b2a6f"
            canvasProps={{
              width: padSize.width,
              height: padSize.height,
              className: 'block w-full h-full touch-none bg-white'
            }}
          />
        </div>
        <label className="block text-xs text-slate-600">
          หรืออัปโหลด PNG พื้นหลังโปร่งใส
          <input
            type="file"
            accept="image/png"
            onChange={handleUpload}
            className="block w-full mt-1 text-xs file:mr-2 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:px-3 file:py-1 file:text-xs file:font-medium hover:file:bg-slate-100"
          />
        </label>
        <div className="flex gap-2 justify-end pt-1">
          <button type="button" className={ghostBtn} onClick={() => canvasRef.current?.clear()}>
            ล้างกระดาน
          </button>
          <button type="button" className={primaryBtn} onClick={handleConfirm}>
            บันทึกลายเซ็น
          </button>
        </div>
      </div>
    </div>
  );
}
