import { useEffect, useRef, type RefObject } from 'react';
import { BODY, GESTURE } from '../config';
import { visibleConnections, isVisible } from '../gesture/bodySkeleton';
import { useGesture } from '../gesture/GestureContext';
import { useComfort } from '../settings/ComfortContext';
import { cn } from '../lib/cn';

// MediaPipe hand skeleton connections (21 landmarks).
const CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

/**
 * Draws the live body and hand skeletons over a camera <video> that uses `object-fit: cover`.
 * Landmarks are normalised to the full camera frame, but `cover` crops that frame, so we
 * apply the same scale + offset the browser uses. The canvas gets the same CSS mirror as
 * the video, so mirrored and un-mirrored previews stay aligned by construction.
 * Body points below BODY.minVisibility are skipped. The pointer landmark (index fingertip)
 * is highlighted in yellow. `compact` thins the strokes for the small docked preview.
 */
export function LandmarkOverlay({ videoRef, compact = false }: { videoRef: RefObject<HTMLVideoElement | null>; compact?: boolean }) {
  const { store } = useGesture();
  const { settings } = useComfort();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let lastHand: unknown = undefined;
    let lastBody: unknown = undefined;
    const k = compact ? 0.45 : 1;
    const draw = () => {
      const { landmarks, body } = store.get();
      if (landmarks === lastHand && body === lastBody) return;
      lastHand = landmarks;
      lastBody = body;
      const canvas = canvasRef.current;
      const video = videoRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      if ((!landmarks && !body) || !video?.videoWidth) return;

      const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
      const offX = (w - video.videoWidth * scale) / 2;
      const offY = (h - video.videoHeight * scale) / 2;
      const X = (x: number) => offX + x * video.videoWidth * scale;
      const Y = (y: number) => offY + y * video.videoHeight * scale;
      ctx.lineCap = 'round';

      if (body) {
        ctx.strokeStyle = 'rgba(132, 214, 255, 0.95)';
        ctx.lineWidth = 5 * k;
        for (const [a, b] of visibleConnections(body, BODY.minVisibility)) {
          ctx.beginPath();
          ctx.moveTo(X(body[a].x), Y(body[a].y));
          ctx.lineTo(X(body[b].x), Y(body[b].y));
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        body.forEach((l) => {
          if (!isVisible(l, BODY.minVisibility)) return;
          ctx.beginPath();
          ctx.arc(X(l.x), Y(l.y), 5 * k, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      if (landmarks) {
        const px = (i: number) => X(landmarks[i].x);
        const py = (i: number) => Y(landmarks[i].y);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4 * k;
        for (const [a, b] of CONNECTIONS) {
          ctx.beginPath();
          ctx.moveTo(px(a), py(a));
          ctx.lineTo(px(b), py(b));
          ctx.stroke();
        }
        landmarks.forEach((_, i) => {
          const tip = i === GESTURE.pointerLandmark;
          ctx.fillStyle = tip ? '#ffda70' : '#7c5bff';
          ctx.beginPath();
          ctx.arc(px(i), py(i), (tip ? 11 : 6) * k, 0, Math.PI * 2);
          ctx.fill();
          if (tip) {
            ctx.strokeStyle = '#50d35d';
            ctx.lineWidth = 3 * k;
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 4 * k;
          }
        });
      }
    };
    draw();
    return store.subscribe(draw);
  }, [store, videoRef, compact]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="landmark-overlay"
      className={cn('pointer-events-none absolute inset-0 h-full w-full', settings.mirror && '-scale-x-100')}
      aria-hidden
    />
  );
}
