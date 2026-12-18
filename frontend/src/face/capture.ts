// One still frame from the shared camera stream, as base64 JPEG (no data: prefix).
// The browser stays the only camera owner: the backend gets single frames, never the webcam.

const videos = new WeakMap<MediaStream, HTMLVideoElement>();

async function videoFor(stream: MediaStream): Promise<HTMLVideoElement> {
  let v = videos.get(stream);
  if (!v) {
    v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.srcObject = stream;
    videos.set(stream, v);
    await v.play().catch(() => undefined);
  }
  for (let i = 0; i < 40 && (v.readyState < 2 || !v.videoWidth); i++) await new Promise((r) => setTimeout(r, 50));
  return v;
}

/** DEVELOPMENT ONLY: a canvas used instead of the camera when the camera is blocked (simulated input). */
function devSource(): HTMLCanvasElement | null {
  return import.meta.env.DEV ? ((window as unknown as { __movemindFaceSource?: HTMLCanvasElement }).__movemindFaceSource ?? null) : null;
}

export async function captureJpeg(stream: MediaStream | null, width = 480, quality = 0.85): Promise<string | null> {
  const dev = devSource();
  let source: CanvasImageSource, w: number, h: number;
  if (dev) {
    [source, w, h] = [dev, dev.width, dev.height];
  } else {
    if (!stream) return null;
    const v = await videoFor(stream);
    if (!v.videoWidth) return null;
    [source, w, h] = [v, v.videoWidth, v.videoHeight];
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(width, w);
  canvas.height = Math.round((canvas.width * h) / w);
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? null;
}
