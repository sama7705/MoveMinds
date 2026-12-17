import { useEffect, useRef } from 'react';
import avatarImg from '../assets/avatar.png';
import handImg from '../assets/hand-cursor.png';
import { useCamera } from '../camera/CameraContext';
import { LandmarkOverlay } from './LandmarkOverlay';
import { useComfort } from '../settings/ComfortContext';
import { cn } from '../lib/cn';

/** Size shared with the layout so page content can reserve room for the dock. */
export const PREVIEW_SIZE = { width: '17.5rem', height: '9.75rem' };

/**
 * The one small “CAMERA LIVE” preview. Mounted once by AppLayout in the bottom-right dock,
 * so it keeps showing the same stream across every route without reattaching.
 * Live body + hand skeletons are drawn on top (compact strokes).
 * `data-dwell-block` stops the hand selecting anything hidden underneath it.
 */
export function CameraPreview() {
  const { stream } = useCamera();
  const { settings } = useComfort();
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => {});
  }, [stream]);

  return (
    <div
      data-dwell-block
      className="pointer-events-auto relative shrink-0 overflow-hidden rounded-3xl bg-lilac shadow-sm"
      style={PREVIEW_SIZE}
      aria-label={stream ? 'Your camera preview' : 'Camera is off'}
      role="img"
    >
      <video
        ref={videoRef}
        muted
        playsInline
        className={cn('h-full w-full object-cover', settings.mirror && '-scale-x-100', !stream && 'hidden')}
      />
      {stream && <LandmarkOverlay videoRef={videoRef} compact />}
      {!stream && (
        <div className="absolute inset-0" aria-hidden>
          <img src={avatarImg} alt="" className="absolute bottom-0 right-16 h-[7.5rem] w-[7.5rem] object-contain object-bottom" />
          <img src={handImg} alt="" className="absolute bottom-3 right-[10.5rem] h-14 w-14 object-contain" />
        </div>
      )}
      <span className="absolute left-4 top-3 text-[0.95rem] font-semibold tracking-wide text-muted drop-shadow-[0_1px_0_rgba(255,255,255,0.7)]">
        {stream ? 'CAMERA LIVE' : 'CAMERA OFF'}
      </span>
    </div>
  );
}
