import { HandLandmarker } from '@mediapipe/tasks-vision';
import { MEDIAPIPE } from '../config';
import type { HandFrame, HandTracker } from './types';
import { visionFileset } from './visionFileset';

const EMPTY: HandFrame = { detected: false, landmarks: null };

export class MediaPipeHandTracker implements HandTracker {
  private landmarker: HandLandmarker | null = null;

  async init() {
    const fileset = await visionFileset();
    const create = (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MEDIAPIPE.modelUrl, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
      });
    try {
      this.landmarker = await create('GPU');
    } catch {
      this.landmarker = await create('CPU');
    }
  }

  detect(video: HTMLVideoElement, timestampMs: number): HandFrame {
    if (!this.landmarker) return EMPTY;
    const landmarks = this.landmarker.detectForVideo(video, timestampMs).landmarks?.[0];
    return landmarks ? { detected: true, landmarks } : EMPTY;
  }

  dispose() {
    this.landmarker?.close();
    this.landmarker = null;
  }
}
