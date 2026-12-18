import { useEffect, useRef } from 'react';
import { registerHandlers, type CommandHandlers } from './commands';

/** Gives the calling page the gesture commands (both techniques) while it is mounted. */
export function useGestureCommands(handlers: CommandHandlers) {
  const reg = useRef<ReturnType<typeof registerHandlers> | null>(null);
  useEffect(() => {
    reg.current = registerHandlers(handlers);
    return () => reg.current?.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Latest closures every render (handlers read current page state).
  reg.current?.update(handlers);
}
