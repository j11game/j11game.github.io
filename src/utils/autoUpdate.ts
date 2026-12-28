/**
 * Ultra-lightweight (~35 bytes per check) version-based auto-updater for PocketPlay.
 *
 * Strategy:
 * - Fetches `./version.json` with `cache: 'no-store'` ONLY when online.
 * - Throttled strictly to once every 30 minutes (`CHECK_INTERVAL_MS`) so the browser
 *   never spams requests or burns mobile data.
 * - When a newer version string is detected, triggers `registration.update()` on the
 *   Service Worker so Workbox downloads only changed chunks in the background,
 *   then notifies the UI with a subtle non-intrusive refresh toast.
 */

const STORAGE_VERSION_KEY = 'pocketplay_app_version';
const STORAGE_LAST_CHECK_KEY = 'pocketplay_last_update_check';
const CHECK_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

export interface UpdateCheckResult {
  hasUpdate: boolean;
  version: string | null;
}

export async function checkForLightweightUpdate(force = false): Promise<UpdateCheckResult> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    return { hasUpdate: false, version: null };
  }

  try {
    const now = Date.now();
    if (!force) {
      const lastCheck = Number(localStorage.getItem(STORAGE_LAST_CHECK_KEY) || '0');
      if (lastCheck && now - lastCheck < CHECK_INTERVAL_MS) {
        return { hasUpdate: false, version: localStorage.getItem(STORAGE_VERSION_KEY) };
      }
    }

    localStorage.setItem(STORAGE_LAST_CHECK_KEY, String(now));

    const res = await fetch(`./version.json?t=${Math.floor(now / 60000)}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) return { hasUpdate: false, version: null };
    const data = (await res.json()) as { v?: string };
    const remoteVersion = typeof data?.v === 'string' ? data.v.trim() : '';
    if (!remoteVersion) return { hasUpdate: false, version: null };

    const localVersion = localStorage.getItem(STORAGE_VERSION_KEY);
    if (!localVersion) {
      // First visit: store current version quietly with zero reload banner
      localStorage.setItem(STORAGE_VERSION_KEY, remoteVersion);
      return { hasUpdate: false, version: remoteVersion };
    }

    if (remoteVersion !== localVersion) {
      // Tell Service Worker to quietly fetch only changed asset chunks
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update().catch(() => {});
      }
      return { hasUpdate: true, version: remoteVersion };
    }

    return { hasUpdate: false, version: remoteVersion };
  } catch {
    // Offline or blocked network: silently stay on cached offline build
    return { hasUpdate: false, version: null };
  }
}

export async function applyPendingUpdate(newVersion: string): Promise<void> {
  try {
    localStorage.setItem(STORAGE_VERSION_KEY, newVersion);
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      await reg?.update().catch(() => {});
    }
  } catch {
    // ignore
  }
  window.location.reload();
}
