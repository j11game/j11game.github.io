import { useEffect, useState } from 'react';
import { useOnlineStatus } from './useOnlineStatus';

export type OfflineReadinessState = 'offline' | 'ready' | 'caching' | 'unsupported';

/**
 * Tells travelers the truth: "ready" appears only once the worker is active, and it becomes active
 * only after every single file is stored.
 */
export function useOfflineReadiness(): { isOnline: boolean; state: OfflineReadinessState } {
  const isOnline = useOnlineStatus();
  const [stored, setStored] = useState<OfflineReadinessState>(() =>
    window.__pp ? 'ready' : 'serviceWorker' in navigator ? 'caching' : 'unsupported'
  );

  useEffect(() => {
    if (window.__pp || !('serviceWorker' in navigator)) return;
    let alive = true;
    navigator.serviceWorker.ready.then(() => alive && setStored('ready')).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return { isOnline, state: isOnline || stored !== 'ready' ? stored : 'offline' };
}
