/**
 * Safe updates. The stored games are never deleted here: the service worker downloads the new
 * version next to the old one and only then says it is ready. Until that moment, and for ever if
 * the network is too weak, the player keeps the version they already have.
 */

declare const __APP_VERSION__: string;

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : 'dev';

const canUse =
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  location.protocol.startsWith('http') &&
  !import.meta.env.DEV;

let registration: ServiceWorkerRegistration | null = null;
let lastCheck = 0;
let applying = false;
/** The player pressed the update button: open the new version as soon as it is here */
let asked = false;
/** Nobody has touched this page yet, so opening the new version disturbs nothing */
let touched = false;
export const isUntouched = () => !touched;
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => (touched = true), { once: true, capture: true });
let replaced = false;
if (canUse) {
  // On the very first visit the worker takes over in the middle of it, which replaces nothing
  let had = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (applying) location.reload();
    else if (had) replaced = true;
    had = true;
  });
}

/** Another tab switched versions, so games not opened yet are gone from under this one. */
export const isReplaced = () => replaced;
const readyListeners = new Set<() => void>();

const announce = () => {
  // Without a controller this is the first visit, not an update.
  if (!registration?.waiting || !navigator.serviceWorker.controller) return;
  if (asked) applyUpdate();
  else readyListeners.forEach((fn) => fn());
};

/** A first visit on weak airport Wi-Fi may fail half way: keep trying while the page is open. */
let pause = 3000;
let timer = 0;
function tryAgain() {
  if (timer) return;
  timer = window.setTimeout(() => {
    timer = 0;
    void startUpdates();
  }, pause);
  pause = Math.min(pause + 2000, 20_000);
}

function watch(worker: ServiceWorker | null) {
  worker?.addEventListener('statechange', () => {
    if (worker.state === 'installed') announce();
    else if (worker.state === 'redundant' && !registration?.active) tryAgain();
  });
}

/** Calls `fn` when a new version is stored in full and can be opened, even offline. */
export function onUpdateReady(fn: () => void): () => void {
  readyListeners.add(fn);
  announce();
  return () => readyListeners.delete(fn);
}

export async function startUpdates(): Promise<void> {
  if (!canUse) return;
  try {
    registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration!.installing));
    announce();
    // This code only runs once the new version is in charge: the old one's files can go.
    if (await caches.has('pp-' + APP_VERSION)) for (const k of await caches.keys()) if (/^workbox|^google-fonts/.test(k)) void caches.delete(k);
    // Ask the browser not to throw the games away when the phone is short of space.
    void navigator.storage?.persist?.();
  } catch (e) {
    // Private mode or blocked storage: the site still works online. Anything else is the network.
    if ((e as Error).name !== 'SecurityError') tryAgain();
  }
}

/** A 24-byte check. Only a real difference starts a download. */
export async function checkForUpdate(force = false): Promise<'current' | 'loading' | 'offline'> {
  if (!canUse || !registration || !navigator.onLine) return 'offline';
  if (!force && Date.now() - lastCheck < 60_000) return 'current';
  asked ||= force;
  lastCheck = Date.now();
  try {
    const { v } = (await (await fetch('./v.json', { cache: 'no-store' })).json()) as { v?: string };
    if (!v || v === APP_VERSION) return 'current';
    await registration.update();
    announce();
    return 'loading';
  } catch {
    return 'offline';
  }
}

/**
 * Looks for a new version as long as the page is open. Started before the app is drawn: whatever breaks in there,
 * the version without the fault still gets in.
 */
export function keepFresh(): void {
  const check = () => {
    if (document.visibilityState === 'visible') void checkForUpdate();
  };
  void startUpdates().then(check);
  window.setInterval(check, 600_000);
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pocketplay:old', hurry);
}

/** This version cannot go on (it broke, or the other device is ahead of it, see TALK): the next one opens as soon as it is here. */
export function hurry(): void {
  const first = !asked;
  asked = true;
  announce();
  void checkForUpdate(first);
}

/** Switches to the version that is already stored. Saves are untouched. */
export function applyUpdate(): void {
  const next = registration?.waiting;
  if (!next) return;
  applying = true;
  sessionStorage.setItem('pp_updated', '1');
  next.postMessage('go');
}
