export type PointerSource = 'hand' | 'mouse' | 'none';

export interface Landmark {
  x: number;
  y: number;
  z: number;
}

/** Pointer position in viewport pixels. */
export interface PointerState {
  x: number;
  y: number;
  visible: boolean;
  source: PointerSource;
}

/**
 * none        – no hand seen yet since the camera started
 * detected    – hand is being tracked
 * lost        – hand disappeared (past the short grace period)
 * recalibrate – hand missing long enough that the child should reposition
 */
export type HandState = 'none' | 'detected' | 'lost' | 'recalibrate';

/** One tracker result. Landmark/point coordinates are normalised (0..1) in raw, un-mirrored camera space. */
export interface HandFrame {
  detected: boolean;
  landmarks: Landmark[] | null;
}

export type TrackerStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Anything that can turn a video frame into hand landmarks. */
export interface HandTracker {
  init(): Promise<void>;
  detect(video: HTMLVideoElement, timestampMs: number): HandFrame;
  dispose(): void;
}

/** Pose landmark: like a hand landmark plus MediaPipe's visibility estimate (0..1). */
export interface BodyLandmark extends Landmark {
  visibility: number;
}

/** One body tracker result: 33 landmarks in raw, un-mirrored camera space, or null when no body. */
export interface BodyFrame {
  landmarks: BodyLandmark[] | null;
}

/** none = never seen since the camera started, detected = shoulders visible, lost = gone past the grace period. */
export type BodyState = 'none' | 'detected' | 'lost';

/** Anything that can turn a video frame into body landmarks. */
export interface BodyTracker {
  init(): Promise<void>;
  detect(video: HTMLVideoElement, timestampMs: number): BodyFrame;
  dispose(): void;
}
