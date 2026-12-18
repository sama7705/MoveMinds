// A student chosen from the class list instead of by a Bluetooth device: by the teacher
// ("Open student view") or by the child holding their name in the Player panel. It is kept for
// this browser tab only and wins over the Bluetooth player until it is cleared.
import { createStore } from '../gesture/store';
import { readRaw, writeJSON } from '../lib/storage';

export interface ClassStudent {
  userId: string;
  name: string;
  avatar: string;
}

const KEY = 'movemind.classStudent';

function initial(): ClassStudent | null {
  const raw = readRaw<ClassStudent>('session', KEY);
  return raw && typeof raw === 'object' && typeof raw.userId === 'string' ? raw : null;
}

export const classSelection = createStore<{ student: ClassStudent | null }>({ student: initial() });

export function selectClassStudent(student: ClassStudent | null) {
  writeJSON('session', KEY, student);
  classSelection.set({ student });
}
