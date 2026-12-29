import { useEffect, useRef } from 'react';

/** Runs `record` once when a match ends in front of the player, not when a finished match is reopened. */
export function useResult(over: unknown, record: () => void) {
  const was = useRef(Boolean(over));
  useEffect(() => {
    if (over && !was.current) record();
    was.current = Boolean(over);
  }, [Boolean(over)]);
}
