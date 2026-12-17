import type { BodyLandmark } from './types';

/**
 * MediaPipe Pose landmark indices. "Left"/"right" are the person's own sides, so in the raw
 * (un-mirrored) camera image the person's left shoulder appears on the image's right.
 */
export const BODY_LANDMARK = {
  nose: 0,
  leftEyeInner: 1, leftEye: 2, leftEyeOuter: 3,
  rightEyeInner: 4, rightEye: 5, rightEyeOuter: 6,
  leftEar: 7, rightEar: 8,
  mouthLeft: 9, mouthRight: 10,
  leftShoulder: 11, rightShoulder: 12,
  leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16,
  leftPinky: 17, rightPinky: 18,
  leftIndex: 19, rightIndex: 20,
  leftThumb: 21, rightThumb: 22,
  leftHip: 23, rightHip: 24,
  leftKnee: 25, rightKnee: 26,
  leftAnkle: 27, rightAnkle: 28,
  leftHeel: 29, rightHeel: 30,
  leftFootIndex: 31, rightFootIndex: 32,
} as const;

export type BodyLandmarkName = keyof typeof BODY_LANDMARK;

export const BODY_LANDMARK_COUNT = 33;

/** Skeleton edges (same topology as MediaPipe's POSE_CONNECTIONS). */
export const BODY_CONNECTIONS: [number, number][] = [
  // face
  [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8], [9, 10],
  // torso
  [11, 12], [11, 23], [12, 24], [23, 24],
  // arms and hands
  [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  // legs and feet
  [23, 25], [25, 27], [27, 29], [27, 31], [29, 31],
  [24, 26], [26, 28], [28, 30], [28, 32], [30, 32],
];

export const isVisible = (l: BodyLandmark | undefined, minVisibility: number) => !!l && l.visibility >= minVisibility;

/** True when every anchor landmark (by default both shoulders) is confidently visible. */
export function isBodyTracked(landmarks: BodyLandmark[] | null, minVisibility: number, anchors: readonly number[]): boolean {
  return !!landmarks && landmarks.length === BODY_LANDMARK_COUNT && anchors.every((i) => isVisible(landmarks[i], minVisibility));
}

/** Skeleton edges whose two ends are both visible enough to draw. */
export function visibleConnections(landmarks: BodyLandmark[], minVisibility: number): [number, number][] {
  return BODY_CONNECTIONS.filter(([a, b]) => isVisible(landmarks[a], minVisibility) && isVisible(landmarks[b], minVisibility));
}

/** Named view of a pose, e.g. for logs or future movement classification. Invisible points are null. */
export function namedBodyLandmarks(landmarks: BodyLandmark[], minVisibility: number): Record<BodyLandmarkName, BodyLandmark | null> {
  const out = {} as Record<BodyLandmarkName, BodyLandmark | null>;
  for (const [name, i] of Object.entries(BODY_LANDMARK) as [BodyLandmarkName, number][]) {
    out[name] = isVisible(landmarks[i], minVisibility) ? landmarks[i] : null;
  }
  return out;
}
