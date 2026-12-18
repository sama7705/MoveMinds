import { useEffect, useRef } from 'react';
import { useStoreSelector } from '../gesture/store';
import { visionStore } from './VisionClient';

/**
 * Draws the YOLO result on the camera preview: every detected object (box, label, confidence,
 * tracking ID), the locked object highlighted, and its centre trajectory. Coordinates are in the raw
 * camera frame; the canvas is mirrored together with the video by the parent.
 */
export function ObjectOverlay({ mirrored }: { mirrored: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const snap = useStoreSelector(visionStore, (s) => s);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const w = (canvas.width = canvas.clientWidth * devicePixelRatio);
    const h = (canvas.height = canvas.clientHeight * devicePixelRatio);
    const g = canvas.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    const px = devicePixelRatio;
    g.lineWidth = 2 * px;
    g.font = `${11 * px}px sans-serif`;

    for (const o of snap.objects) {
      const locked = o.id != null && o.id === snap.lockedId;
      const [x1, y1, x2, y2] = o.box;
      g.strokeStyle = locked ? '#22c55e' : '#facc15';
      g.lineWidth = (locked ? 3 : 2) * px;
      g.strokeRect(x1 * w, y1 * h, (x2 - x1) * w, (y2 - y1) * h);
      const text = `${o.label} ${(o.conf * 100).toFixed(0)}% #${o.id ?? '?'}${locked ? ' ✓' : ''}`;
      // Text is drawn un-mirrored so it stays readable when the canvas is flipped.
      g.save();
      const tx = mirrored ? w - x2 * w : x1 * w;
      if (mirrored) {
        g.translate(w, 0);
        g.scale(-1, 1);
      }
      const tw = g.measureText(text).width + 6 * px;
      g.fillStyle = locked ? '#22c55e' : '#facc15';
      g.fillRect(tx, Math.max(0, y1 * h - 15 * px), tw, 15 * px);
      g.fillStyle = '#1f1b3a';
      g.fillText(text, tx + 3 * px, Math.max(11 * px, y1 * h - 4 * px));
      g.restore();
    }

    if (snap.trail.length > 1) {
      g.strokeStyle = '#7c5bff';
      g.lineWidth = 3 * px;
      g.beginPath();
      snap.trail.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)));
      g.stroke();
      const [lx, ly] = snap.trail[snap.trail.length - 1];
      g.fillStyle = '#7c5bff';
      g.beginPath();
      g.arc(lx * w, ly * h, 4 * px, 0, Math.PI * 2);
      g.fill();
    }
  }, [snap, mirrored]);

  return <canvas ref={ref} aria-hidden data-testid="object-overlay" className={`pointer-events-none absolute inset-0 h-full w-full ${mirrored ? '-scale-x-100' : ''}`} />;
}
