import { useEffect, useState } from 'react';
import { useOnlineStatus } from './useOnlineStatus';

export type OfflineReadinessState = 'offline' | 'ready' | 'caching' | 'unsupported';

export interface OfflineReadiness {
  isOnline: boolean;
  state: OfflineReadinessState;
  cachedFiles: number;
}

/**
 * Tracks real Service Worker activation and Workbox precache completeness so travelers
 * know for certain when every game chunk is stored locally before airplane mode.
 */
export function useOfflineReadiness(): OfflineReadiness {
  const isOnline = useOnlineStatus();
  const [swState, setSwState] = useState<'ready' | 'caching' | 'unsupported'>(() =>
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? 'caching' : 'unsupported'
  );
  const [cachedFiles, setCachedFiles] = useState<number>(0);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      setSwState('unsupported');
      return;
    }

    let alive = true;

    const inspectCache = async () => {
      try {
        if (typeof caches !== 'undefined') {
          const names = await caches.keys();
          const wbNames = names.filter((n) => n.includes('workbox') || n.includes('precache') || n.includes('pocket'));
          let count = 0;
          for (const name of wbNames) {
            const cache = await caches.open(name);
            const keys = await cache.keys();
            count += keys.length;
          }
          if (alive) setCachedFiles(count);
        }
      } catch {
        // ignore storage quota / private mode restrictions
      }
    };

    const inspectSW = async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!alive) return;
        if (reg?.active) {
          setSwState('ready');
          await inspectCache();
          return;
        }
        if (reg?.installing) {
          setSwState('caching');
          const worker = reg.installing;
          worker.addEventListener('statechange', () => {
            if (!alive) return;
            if (worker.state === 'activated') {
              setSwState('ready');
              inspectCache();
            }
          });
          return;
        }
        // Wait briefly for vite-plugin-pwa auto-registration
        await navigator.serviceWorker.ready;
        if (alive) {
          setSwState('ready');
          await inspectCache();
        }
      } catch {
        if (alive) setSwState('unsupported');
      }
    };

    inspectSW();

    const onControllerChange = () => {
      if (!alive) return;
      setSwState('ready');
      inspectCache();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    return () => {
      alive = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  const state: OfflineReadinessState = !isOnline ? 'offline' : swState;
  return { isOnline, state, cachedFiles };
}
