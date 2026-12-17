import { FilesetResolver } from '@mediapipe/tasks-vision';
import { MEDIAPIPE } from '../config';

type Fileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

let fileset: Promise<Fileset> | null = null;

/** One WASM fileset shared by the hand and pose landmarkers. */
export function visionFileset(): Promise<Fileset> {
  fileset ??= FilesetResolver.forVisionTasks(MEDIAPIPE.wasmPath).catch((err) => {
    fileset = null; // allow a retry after a failed load
    throw err;
  });
  return fileset;
}
