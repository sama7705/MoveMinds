import { useEffect, useState } from 'react';
import { API_URL } from '../config';
import type { ClassStudent } from './classSelection';

/** Students registered on the server, reloaded each time `open` becomes true. Empty when offline. */
export function useClassList(open: boolean): ClassStudent[] {
  const [list, setList] = useState<ClassStudent[]>([]);
  useEffect(() => {
    if (!open || !API_URL) return;
    let live = true;
    fetch(`${API_URL}/api/class`)
      .then((r) => (r.ok ? (r.json() as Promise<ClassStudent[]>) : []))
      .then((l) => live && setList(l))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [open]);
  return list;
}
