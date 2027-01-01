/**
 * The flight file: every game in one HTML file, for a phone that never opened the site.
 * Nothing extra is downloaded for it. It is folded together on this phone from the files already
 * stored for offline play, and it can carry an invitation, so whoever opens it lands in the room.
 */
import { APP_VERSION } from './autoUpdate';
import { SOLO } from './storage';

export const FLIGHT_FILE_NAME = SOLO ? 'Mork.html' : 'PocketPlay.html';

interface Pack {
  js: Record<string, string>;
  main: string;
  css: string;
}

declare global {
  interface Window {
    /** Set only inside a flight file: the packed games and the invitation they came with. */
    __pp?: { data: string; invite: string };
  }
}

export const flightInvite = (): string | null => window.__pp?.invite || null;

const toB64 = (buf: ArrayBuffer) => {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return btoa(s);
};

async function packGames(): Promise<string> {
  if (window.__pp) return window.__pp.data;
  const cache = await caches.open('pp-' + APP_VERSION);
  const pack: Pack = { js: {}, main: '', css: '' };
  const fonts: Record<string, string> = {};
  for (const req of await cache.keys()) {
    const name = req.url.split('/').pop()!;
    const res = (await cache.match(req))!;
    if (name.endsWith('.js')) {
      // Modules inside the file find each other by name, through an import map.
      pack.js[name] = (await res.text()).replace(/(["'`])\.\/([\w.-]+\.js)\1/g, '$1pp/$2$1');
    } else if (name.endsWith('.css')) pack.css = await res.text();
    else if (name.endsWith('.woff2')) fonts[name] = toB64(await res.arrayBuffer());
    else if (!name) pack.main = /src="[^"]*?([\w.-]+\.js)"/.exec(await res.text())?.[1] || '';
  }
  if (!pack.main || !pack.js[pack.main]) throw new Error('not stored yet');
  pack.css = pack.css.replace(/url\(([^)]*?)([\w.-]+\.woff2)["']?\)/g, (all, _p, n: string) =>
    fonts[n] ? `url(data:font/woff2;base64,${fonts[n]})` : all
  );
  const zipped = new Blob([JSON.stringify(pack)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return toB64(await new Response(zipped).arrayBuffer());
}

/** Runs inside the flight file. Kept as plain text so it does not depend on the app. */
const BOOT = `(async()=>{
try{localStorage.length}catch(e){const m={};Object.defineProperty(window,'localStorage',{value:{getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{m[k]=''+v},removeItem:k=>{delete m[k]}}})}
const d=document.getElementById('d').textContent;window.__pp={data:d,invite:INVITE};
const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));
const p=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).json();
const s=document.createElement('style');s.textContent=p.css;document.head.append(s);
const i={};for(const n in p.js)i['pp/'+n]=URL.createObjectURL(new Blob([p.js[n]],{type:'text/javascript'}));
const m=document.createElement('script');m.type='importmap';m.textContent=JSON.stringify({imports:i});document.head.append(m);
document.getElementById('root').textContent='';
const r=document.createElement('script');r.type='module';r.textContent='import '+JSON.stringify('pp/'+p.main);document.body.append(r);
})().catch(e=>{document.getElementById('n').textContent+=' ('+e.message+')'})`;

const NOTE =
  'PocketPlay… إذا ضلت هالجملة ظاهرة، افتح الملف بمتصفح Chrome. الآيفون ما بيشغّل الألعاب من ملف: لازم يفتح الموقع مرة وحدة بوجود إنترنت.' +
  '<br><br>If this text stays, open the file in Chrome. iPhones cannot run games from a file: open the site once while online.';

export async function buildFlightFile(invite = ''): Promise<File> {
  const data = await packGames();
  const end = '</' + 'script>';
  const html =
    '<!doctype html><html lang="ar"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">' +
    '<meta name="theme-color" content="#0f1d1a"><title>PocketPlay</title>' +
    '<body class="theme-botanical antialiased select-none overflow-x-hidden" style="background:#0f1d1a;color:#f3efe6">' +
    `<div id="root"><p id="n" dir="auto" style="padding:2em;font:16px/1.7 system-ui">${NOTE}</p></div>` +
    `<script type="text/plain" id="d">${data}${end}` +
    `<script>${BOOT.replace('INVITE', JSON.stringify(invite).replace(/</g, '\\u003c'))}${end}`;
  return new File([html], FLIGHT_FILE_NAME, { type: 'text/html' });
}

export async function shareFlightFile(file: File): Promise<'shared' | 'saved' | 'cancelled'> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'PocketPlay' });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return 'saved';
}
