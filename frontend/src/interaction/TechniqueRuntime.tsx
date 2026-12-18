// Starts and stops the recognition pipeline of the selected technique, so only what is needed runs:
//   hand:     nothing extra (hand-hold works in every mode)
//   skeleton: a /ws/gestures session (MediaPipe body landmarks → DollarPy on the server)
//   object:   the YOLO frame stream (/ws/vision); the skeleton session is not needed
import { useEffect, useRef } from 'react';
import { useCamera } from '../camera/CameraContext';
import { DEV_TOOLS, REALTIME_URL } from '../config';
import { useStoreSelector } from '../gesture/store';
import { useGestureEvents, useRealtime } from '../realtime/RealtimeContext';
import { VisionClient, visionUrl } from '../vision/VisionClient';
import { dispatch, interactionStore, onCommand } from './commands';

export function TechniqueRuntime() {
  const technique = useStoreSelector(interactionStore, (s) => s.technique);
  const { stream } = useCamera();
  const realtime = useRealtime();
  const status = useStoreSelector(realtime.store, (s) => s.status);
  const ownSession = useRef(false);

  // Skeleton: recognised gestures from the backend DollarPy classifier.
  useGestureEvents((e) => {
    if (e.classifier === 'dollarpy') dispatch({ name: e.name, technique: 'skeleton', score: e.score, details: e.details });
  });

  // Skeleton mode outside a game round: keep a landmark session open (a round opens its own).
  useEffect(() => {
    if (technique === 'skeleton' && status === 'idle') {
      const timer = setTimeout(() => {
        ownSession.current = true;
        realtime.beginSession({ technique: 'skeleton' });
      }, 0);
      return () => clearTimeout(timer);
    }
    if (technique !== 'skeleton' && ownSession.current && status !== 'idle' && status !== 'disabled') {
      ownSession.current = false;
      realtime.endSession();
    }
  }, [technique, status, realtime]);

  // Object mode: YOLO over the shared camera stream.
  useEffect(() => {
    const url = visionUrl(REALTIME_URL);
    if (technique !== 'object' || !stream || !url) return;
    const client = new VisionClient(url, stream, (g) =>
      dispatch({ name: g.name, technique: 'object', score: g.score, details: g.details }),
    );
    client.start();
    if (DEV_TOOLS) (window as unknown as Record<string, unknown>).__movemindVision = client;
    return () => client.stop();
  }, [technique, stream]);

  // DEVELOPMENT ONLY: inspection handle (accepted commands, current technique).
  useEffect(() => {
    if (!DEV_TOOLS) return;
    const log: unknown[] = [];
    (window as unknown as Record<string, unknown>).__movemindInteraction = { store: interactionStore, log, dispatch };
    return onCommand((r) => log.push(r));
  }, []);

  return null;
}
