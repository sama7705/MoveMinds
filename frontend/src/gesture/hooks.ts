import { useCallback, useEffect, useId, useRef } from 'react';
import { useCamera } from '../camera/CameraContext';
import { useComfort } from '../settings/ComfortContext';
import { DWELL_ATTR } from './DwellEngine';
import { useGesture } from './GestureContext';
import { useStoreSelector } from './store';

/**
 * Makes any element a hold-to-select target.
 * Spread `targetProps` on the element and attach `ref`; `progress` (0..1) drives the fill UI.
 * `trigger` fires it immediately — only used for the developer click fallback and adult steps.
 */
export function useDwellTarget(onSelect: () => void, { disabled = false }: { disabled?: boolean } = {}) {
  const id = useId();
  const { engine, store } = useGesture();
  const cb = useRef(onSelect);
  cb.current = onSelect;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const ref = useCallback(
    (el: HTMLElement | null) => {
      if (el) engine.register(id, { el, onSelect: () => cb.current(), disabled: disabledRef.current });
      else engine.unregister(id);
    },
    [engine, id],
  );

  useEffect(() => engine.setDisabled(id, disabled), [engine, id, disabled]);

  const progress = useStoreSelector(store, (s) => (s.dwell.targetId === id ? s.dwell.progress : 0));
  const hovered = useStoreSelector(store, (s) => s.dwell.targetId === id);
  const trigger = useCallback(() => engine.trigger(id, performance.now()), [engine, id]);

  return { ref, progress, hovered, trigger, targetProps: { [DWELL_ATTR]: id } };
}

export type TrackingState =
  | 'camera-off'
  | 'starting'
  | 'tracker-error'
  | 'looking'
  | 'detected'
  | 'lost'
  | 'recalibrate'
  | 'dev';

/** One summary of camera + tracker + hand presence, used by the status pill, banner and setup checklist. */
export function useTrackingState(): TrackingState {
  const { status } = useCamera();
  const { settings } = useComfort();
  const { store } = useGesture();
  const handState = useStoreSelector(store, (s) => s.handState);
  const visible = useStoreSelector(store, (s) => s.pointer.visible);
  const tracker = useStoreSelector(store, (s) => s.trackerStatus);

  if (settings.devMode) return 'dev';
  if (status !== 'active') return status === 'requesting' ? 'starting' : 'camera-off';
  if (tracker === 'error') return 'tracker-error';
  if (tracker !== 'ready') return 'starting';
  if (visible) return 'detected';
  if (handState === 'recalibrate') return 'recalibrate';
  if (handState === 'lost') return 'lost';
  return 'looking';
}
