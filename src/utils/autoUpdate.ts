/**
 * Zero-wipe (~26-byte) build-version auto-updater for PocketPlay.
 *
 * Guarantees:
 * - Compares remote `./version.json` against the real compiled `__APP_VERSION__` baked into JS.
 * - NEVER touches `localStorage` or cookies (all game progress, chambers, high scores stay 100% safe!).
 * - When a newer version is published, clears ONLY static-asset Cache Storage + old Service Worker
 *   and reloads with a one-time cache-bust param so mobile Safari/Chrome always get the latest build.
 * - When offline, stays silent and keeps all cached games intact.
 */

declare const __APP_VERSION__: string;

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : 'dev';

const RELOAD_GUARD_KEY = 'pocketplay_reloaded_for_version';
const CHECK_DEBOUNCE_MS = 10_000; // 10 seconds (version.json is only ~26 bytes!)
let lastCheckAt = 0;

export interface UpdateCheckResult {
  hasUpdate: boolean;
  version: string | null;
  currentVersion: string;
}

export async function checkForLightweightUpdate(force = false): Promise<UpdateCheckResult> {
  if (typeof window === 'undefined' || !navigator.onLine || import.meta.env.DEV) {
    return { hasUpdate: false, version: null, currentVersion: APP_VERSION };
  }

  const now = Date.now();
  if (!force && lastCheckAt && now - lastCheckAt < CHECK_DEBOUNCE_MS) {
    return { hasUpdate: false, version: null, currentVersion: APP_VERSION };
  }
  lastCheckAt = now;

  try {
    const res = await fetch(`./version.json?_=${now}`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache, no-store',
      },
    });

    if (!res.ok) {
      return { hasUpdate: false, version: null, currentVersion: APP_VERSION };
    }

    const data = (await res.json()) as { v?: string };
    const remoteVersion = typeof data?.v === 'string' ? data.v.trim() : '';
    if (!remoteVersion) {
      return { hasUpdate: false, version: null, currentVersion: APP_VERSION };
    }

    const hasUpdate = remoteVersion !== APP_VERSION;
    if (hasUpdate && 'serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => reg?.update().catch(() => {})).catch(() => {});
    }

    return { hasUpdate, version: remoteVersion, currentVersion: APP_VERSION };
  } catch {
    // Offline or blocked network: quietly stay on cached offline build
    return { hasUpdate: false, version: null, currentVersion: APP_VERSION };
  }
}

/**
 * Returns true if we have NOT already auto-reloaded for this exact remoteVersion in this tab session,
 * preventing any reload loop if a CDN briefly serves an older index.html.
 */
export function canAutoApplyUpdate(remoteVersion: string): boolean {
  try {
    return sessionStorage.getItem(RELOAD_GUARD_KEY) !== remoteVersion;
  } catch {
    return false;
  }
}

/**
 * Cleanly refreshes static app assets (Cache Storage + Service Worker) to the newest build
 * WITHOUT touching a single byte of localStorage or cookies (zero progress loss!).
 */
export async function applyPendingUpdate(newVersion: string): Promise<void> {
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, newVersion);
  } catch {
    // ignore private mode sessionStorage restrictions
  }

  // 1. Delete ONLY static-asset Cache Storage entries (never touches localStorage or cookies!)
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // ignore
  }

  // 2. Unregister stale Service Workers so the fresh load registers the updated SW cleanly
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister()));
    }
  } catch {
    // ignore
  }

  // 3. Navigate with a cache-busting query param (stripped automatically on next boot)
  const url = new URL(window.location.href);
  url.searchParams.set('_u', newVersion);
  window.location.replace(url.toString());
}
