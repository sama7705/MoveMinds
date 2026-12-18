import { moodStore } from "../face/mood";
import { useStoreSelector } from "../gesture/store";
import { gazeStore } from "../gaze/gazeStore";
import { cameraHelpersLabel, type EyeHelperState } from "./cameraHelpers";

/**
 * Heuristic evaluation H1 (visibility of system status) and privacy: whenever an optional
 * camera helper looks at the child's face, the header says so. Turned off in Comfort.
 */
export function CameraHelpersPill() {
  const mood = useStoreSelector(moodStore, (s) => s.enabled);
  const eye = useStoreSelector(gazeStore, (s): EyeHelperState =>
    s.enabled ? (s.calibration ? "on" : "uncalibrated") : "off",
  );
  const label = cameraHelpersLabel(mood, eye);
  if (!label) return null;
  return (
    <span
      data-testid="camera-helpers-pill"
      title="Optional camera helpers are on. Turn them off in Comfort."
      className="inline-flex items-center gap-2 rounded-full bg-sky-soft px-4 py-2 text-[0.95rem] font-semibold text-ink"
    >
      {label}
    </span>
  );
}
