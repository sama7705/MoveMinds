import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEV_TOOLS, REALTIME_URL } from '../config';
import { useGesture } from '../gesture/GestureContext';
import { createStore, useStoreSelector, type Store } from '../gesture/store';
import { GestureSocket, type SocketStats, type SocketStatus } from './GestureSocket';
import { LandmarkStreamer } from './LandmarkStreamer';
import { newSessionId, type EventData, type GestureEventMessage, type MovementMessage } from './protocol';

export interface RealtimeSnapshot {
  /** 'disabled' = no backend URL configured; the app runs entirely locally. */
  status: SocketStatus | 'disabled';
  sessionId: string | null;
  lastGesture: GestureEventMessage | null;
  /** Most recent movement verdicts (newest first), for developer diagnostics only. */
  movements: MovementMessage[];
  classifiers: { name: string; implemented: boolean }[];
}

interface RealtimeContextValue {
  store: Store<RealtimeSnapshot>;
  /** Opens a new session (new id + connection) and starts streaming landmarks. */
  beginSession(context?: Record<string, string>): void;
  endSession(): void;
  sendEvent(name: string, data?: EventData): void;
  /** Gesture events from the backend classifiers. Returns an unsubscribe function. */
  onGesture(listener: (event: GestureEventMessage) => void): () => void;
  stats(): SocketStats | null;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

const initial: RealtimeSnapshot = { status: REALTIME_URL ? 'idle' : 'disabled', sessionId: null, lastGesture: null, movements: [], classifiers: [] };

/**
 * Optional link to the backend. Gesture selection and scrolling stay entirely in the browser;
 * this only mirrors landmarks to the server and relays its gesture events back. If the backend
 * is down the socket keeps retrying in the background and nothing else is affected.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { feed } = useGesture();
  const [store] = useState(() => createStore<RealtimeSnapshot>(initial));
  const socketRef = useRef<GestureSocket | null>(null);
  const streamerRef = useRef<LandmarkStreamer | null>(null);
  const cleanupRef = useRef<(() => void)[]>([]);
  const gestureListeners = useRef(new Set<(e: GestureEventMessage) => void>());
  /** Events sent while a session is starting (before its socket exists); handed to the new socket. */
  const earlyEvents = useRef<[string, EventData | undefined][]>([]);

  const endSession = useCallback(() => {
    cleanupRef.current.forEach((fn) => fn());
    cleanupRef.current = [];
    streamerRef.current?.stop();
    socketRef.current?.close();
    streamerRef.current = socketRef.current = null;
    earlyEvents.current = [];
    store.set({ status: REALTIME_URL ? 'idle' : 'disabled', sessionId: null, classifiers: [] });
  }, [store]);

  const beginSession = useCallback(
    (context: Record<string, string> = {}) => {
      const early = earlyEvents.current;
      endSession();
      if (!REALTIME_URL) return;
      const socket = new GestureSocket({ url: REALTIME_URL, sessionId: newSessionId(), context });
      const streamer = new LandmarkStreamer(feed, (frames) => socket.sendFrames(frames));
      socketRef.current = socket;
      streamerRef.current = streamer;
      store.set({ sessionId: socket.sessionId, lastGesture: null, movements: [], status: socket.status });
      cleanupRef.current.push(
        socket.onStatus((status) => store.set({ status })),
        socket.onMessage((msg) => {
          if (msg.type === 'welcome') store.set({ classifiers: msg.classifiers });
          if (msg.type === 'movement') store.set({ movements: [msg, ...store.get().movements].slice(0, 12) });
          if (msg.type === 'gesture') {
            store.set({ lastGesture: msg });
            gestureListeners.current.forEach((l) => l(msg));
          }
        }),
      );
      socket.connect();
      streamer.start();
      early.forEach(([name, data]) => socket.sendEvent(name, data)); // held until the server welcomes the session
    },
    [endSession, feed, store],
  );

  useEffect(() => endSession, [endSession]);

  const value = useMemo<RealtimeContextValue>(
    () => ({
      store,
      beginSession,
      endSession,
      sendEvent: (name, data) => {
        if (socketRef.current) socketRef.current.sendEvent(name, data);
        else if (REALTIME_URL && earlyEvents.current.length < 20) earlyEvents.current.push([name, data]);
      },
      onGesture: (listener) => {
        gestureListeners.current.add(listener);
        return () => gestureListeners.current.delete(listener);
      },
      stats: () => socketRef.current?.stats ?? null,
    }),
    [store, beginSession, endSession],
  );

  // DEVELOPMENT ONLY: inspection handle for tests and the console.
  useEffect(() => {
    if (!DEV_TOOLS) return;
    (window as unknown as Record<string, unknown>).__movemindRealtime = { ...value, socket: () => socketRef.current };
  }, [value]);

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used inside RealtimeProvider');
  return ctx;
}

export function useRealtimeStatus() {
  const { store } = useRealtime();
  return useStoreSelector(store, (s) => s.status);
}

/**
 * Runs a realtime session for the lifetime of the calling component (e.g. one game round).
 * Start is deferred one tick so React StrictMode's mount → unmount → mount in development
 * does not open and immediately close a connection.
 */
export function useRealtimeSession(context: Record<string, string>) {
  const { beginSession, endSession } = useRealtime();
  const key = JSON.stringify(context);
  useEffect(() => {
    const timer = setTimeout(() => beginSession(JSON.parse(key) as Record<string, string>), 0);
    return () => {
      clearTimeout(timer);
      endSession();
    };
  }, [key, beginSession, endSession]);
}

/** Subscribes to backend gesture events for the lifetime of the calling component. */
export function useGestureEvents(listener: (event: GestureEventMessage) => void) {
  const { onGesture } = useRealtime();
  const ref = useRef(listener);
  ref.current = listener;
  useEffect(() => onGesture((e) => ref.current(e)), [onGesture]);
}
