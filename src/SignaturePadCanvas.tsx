import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export interface SignaturePadHandle {
  clear: () => void;
  isEmpty: () => boolean;
  toDataURL: (type?: string, encoderOptions?: number) => string;
}

interface SignaturePadCanvasProps {
  penColor?: string;
  onEnd?: () => void;
  canvasProps?: {
    width?: number;
    height?: number;
    className?: string;
  };
}

interface Point {
  x: number;
  y: number;
}

const SignaturePadCanvas = forwardRef<SignaturePadHandle, SignaturePadCanvasProps>(
  function SignaturePadCanvas({ penColor = '#0b2a6f', onEnd, canvasProps }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokesRef = useRef<Point[][]>([]);
    const activeStrokeRef = useRef<Point[] | null>(null);
    const drawingRef = useRef(false);
    const onEndRef = useRef(onEnd);
    onEndRef.current = onEnd;

    const width = Math.max(100, Math.floor(canvasProps?.width || 300));
    const height = Math.max(80, Math.floor(canvasProps?.height || 140));

    const redraw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale(dpr, dpr);
      ctx.strokeStyle = penColor;
      ctx.fillStyle = penColor;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.4;

      for (const pts of strokesRef.current) {
        if (!pts.length) continue;
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, 1.3, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const midX = (pts[i].x + pts[i + 1].x) / 2;
          const midY = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
    };

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      redraw();
    }, [width, height, penColor]);

    useImperativeHandle(ref, () => ({
      clear() {
        strokesRef.current = [];
        activeStrokeRef.current = null;
        drawingRef.current = false;
        redraw();
      },
      isEmpty() {
        return strokesRef.current.length === 0;
      },
      toDataURL(type = 'image/png', encoderOptions?: number) {
        const canvas = canvasRef.current;
        if (!canvas) return '';
        return canvas.toDataURL(type, encoderOptions);
      },
    }));

    const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
      const rect = e.currentTarget.getBoundingClientRect();
      const scaleX = width / (rect.width || width);
      const scaleY = height / (rect.height || height);
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const pt = getPoint(e);
      const stroke: Point[] = [pt];
      strokesRef.current.push(stroke);
      activeStrokeRef.current = stroke;
      drawingRef.current = true;
      redraw();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current || !activeStrokeRef.current) return;
      e.preventDefault();
      const pt = getPoint(e);
      const stroke = activeStrokeRef.current;
      const prev = stroke[stroke.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.2) {
        stroke.push(pt);
        redraw();
      }
    };

    const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current) return;
      e.preventDefault();
      try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch {}
      drawingRef.current = false;
      activeStrokeRef.current = null;
      onEndRef.current?.();
    };

    return (
      <canvas
        ref={canvasRef}
        className={canvasProps?.className || 'block w-full h-full touch-none bg-white cursor-crosshair'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      />
    );
  }
);

export default SignaturePadCanvas;
