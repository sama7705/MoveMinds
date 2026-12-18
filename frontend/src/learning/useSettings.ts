import { useEffect, useState } from 'react';
import { API_URL } from '../config';

export interface SystemSettings {
  allowGuest: boolean;
  schoolName: string;
}

/** System settings managed by the admin (null while loading or when the backend is offline). */
export function useSettings(): SystemSettings | null {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  useEffect(() => {
    if (!API_URL) return;
    let live = true;
    fetch(`${API_URL}/api/settings`)
      .then((r) => (r.ok ? (r.json() as Promise<SystemSettings>) : null))
      .then((s) => live && setSettings(s))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return settings;
}
