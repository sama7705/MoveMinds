import { PoseLandmarker } from '@mediapipe/tasks-vision';
import { BODY, MEDIAPIPE } from '../config';
import type { BodyFrame, BodyLandmark, BodyTracker } from './types';
import { visionFileset } from './visionFileset';

const EMPTY: BodyFrame = { landmarks: null };

/** MediaPipe Pose Landmarker: 33 body landmarks for one person, from the shared camera video. */
export class MediaPipePoseTracker implements BodyTracker {
  private landmarker: PoseLandmarker | null = null;

  async init() {
    const fileset = await visionFileset();
    const create = (delegate: 'GPU' | 'CPU') =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MEDIAPIPE.poseModelUrl, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: BODY.confidence.detection,
        minPosePresenceConfidence: BODY.confidence.presence,
        minTrackingConfidence: BODY.confidence.tracking,
        outputSegmentationMasks: false,
      });
    try {
      this.landmarker = await create('GPU');
    } catch {
      this.landmarker = await create('CPU');
    }
  }

  detect(video: HTMLVideoElement, timestampMs: number): BodyFrame {
    if (!this.landmarker) return EMPTY;
    const raw = this.landmarker.detectForVideo(video, timestampMs).landmarks?.[0];
    if (!raw) return EMPTY;
    const landmarks: BodyLandmark[] = raw.map((l) => ({ x: l.x, y: l.y, z: l.z, visibility: l.visibility ?? 0 }));
    return { landmarks };
  }

  dispose() {
    this.landmarker?.close();
    this.landmarker = null;
  }
}
