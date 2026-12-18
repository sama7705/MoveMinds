import { API_URL } from '../config';
import type { SessionResult } from '../game/session';
import type { ProgressApi, SavedComfort, StudentContext } from '../learning/LearningController';
import type { LearnerProgress } from '../learning/rules';

/**
 * Sends a finished session to the FastAPI backend when one is configured (VITE_API_URL, or the
 * local backend in development). Without it the app runs fully offline; a failed request never interrupts play.
 */
export async function saveSession(result: SessionResult): Promise<void> {
  if (!API_URL) return;
  try {
    await fetch(`${API_URL}/api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result),
    });
  } catch (err) {
    console.warn('[MoveMind] Could not save session to backend', err);
  }
}

/** Learning progress per UserID, stored by the backend in SQLite (see backend/app/progress.py). */
export const progressApi: ProgressApi | null = API_URL
  ? {
      async load(userId) {
        const res = await fetch(`${API_URL}/api/players/${encodeURIComponent(userId)}`);
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`progress load failed: ${res.status}`);
        const body = (await res.json()) as { progress: Partial<LearnerProgress>; comfort: SavedComfort | null };
        return { progress: body.progress, comfort: body.comfort };
      },
      async loadContext(userId) {
        const res = await fetch(`${API_URL}/api/context/${encodeURIComponent(userId)}`);
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`context load failed: ${res.status}`);
        return (await res.json()) as StudentContext;
      },
      async savePlayer(learner, record) {
        await fetch(`${API_URL}/api/players/${encodeURIComponent(learner.userId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: learner.name, avatar: learner.avatar, comfort: record.comfort, progress: record.progress }),
        });
      },
      async saveRound(learner, round) {
        await fetch(`${API_URL}/api/players/${encodeURIComponent(learner.userId)}/rounds`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: learner.name, avatar: learner.avatar, ...round }),
        });
      },
    }
  : null;
