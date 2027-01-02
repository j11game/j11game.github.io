// The last gate before players get a version (npm run build): every game opens in a real browser, new and with what older versions saved.
// node scripts/check-start.mjs. Saves of older versions: node scripts/check-start.mjs <their dist> save  adds them to old-saves.json
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const here = import.meta.dirname, dist = path.resolve(process.argv[2] || path.join(here, '../dist')), file = path.join(here, 'old-saves.json'), saving = process.argv[3] === 'save';
const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
if (!exe) {
  console.log('check-start: no browser here, nothing was checked');
  process.exit(process.env.CI ? 1 : 0);
}
const solo = !fs.readdirSync(path.join(dist, 'assets')).some((f) => f.startsWith('ChessGame'));
const games = solo ? ['mork'] : [...new Set([...fs.readFileSync(path.join(here, '../src/types/arcade.ts'), 'utf8').matchAll(/^\s+id: '(\w+)'/gm)].map((m) => m[1]))];
const sets = saving ? [{ v: 'new', saves: {} }] : [{ v: 'new', saves: {} }, ...JSON.parse(fs.readFileSync(file, 'utf8'))];

const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml', json: 'application/json', webmanifest: 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const f = path.join(dist, new URL(q.url, 'http://x').pathname.replace(/^\/$/, '/index.html'));
  if (!f.startsWith(dist) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'Content-Type': types[f.split('.').pop()] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const site = `http://127.0.0.1:${server.address().port}/`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-start-'));
// No scores and no open tables from here: the servers cannot be reached
const browser = spawn(exe, ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--mute-audio', '--host-resolver-rules=MAP *.workers.dev 127.0.0.1:9', 'about:blank'], { stdio: 'ignore' });
const STATE = 'retro_arcade_80s_state_', fail = [], portFile = path.join(home, 'DevToolsActivePort');
const stop = async () => {
  browser.kill();
  server.close();
  await sleep(500);
  try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the system clears it */ }
};
for (let i = 0; i < 150 && !fs.existsSync(portFile); i++) await sleep(200);
const [port, way] = fs.readFileSync(portFile, 'utf8').split('\n');
const ws = new WebSocket(`ws://127.0.0.1:${port}${way.trim()}`), waiting = new Map(), faults = new Map();
await new Promise((r) => (ws.onopen = r));
let n = 0;
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) waiting.get(m.id)?.(m.result);
  else if (m.method === 'Runtime.exceptionThrown') faults.get(m.sessionId)?.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
};
const call = (method, params, sessionId) => new Promise((r) => (waiting.set(++n, r), ws.send(JSON.stringify({ id: n, method, params, sessionId }))));

const jobs = sets.flatMap(({ v, saves }) => games.filter((game) => v === 'new' || STATE + game in saves).map((game) => ({ v, saves, game }))), got = {};
const total = jobs.length;
const work = async () => {
  for (let job; (job = jobs.shift()); ) {
    const { v, saves, game } = job, { browserContextId } = await call('Target.createBrowserContext', {});
    const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId, width: 1000, height: 700 });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true }), bad = [];
    faults.set(sessionId, bad);
    const see = async (expression) => (await call('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result?.value;
    await call('Page.enable', {}, sessionId);
    await call('Runtime.enable', {}, sessionId);
    await call('Page.addScriptToEvaluateOnNewDocument', { source: `if (!localStorage.length) for (const [k, x] of Object.entries(${JSON.stringify(saves)})) localStorage.setItem(k, x);` }, sessionId);
    await call('Page.navigate', { url: `${site}#${game}` }, sessionId);
    const drawn = `!document.querySelector('[data-oops]') && !document.querySelector('[data-wait]') && (document.getElementById('root')?.innerText || '').length > 20`;
    let ok = false;
    for (let i = 0; i < 60 && !ok; i++) (await sleep(200), (ok = await see(drawn)));
    // The first picture, and the first move of a computer player
    await sleep(1200);
    ok = (await see(drawn)) && !bad.length;
    if (!ok) fail.push(`${game} with the save of ${v}: ${bad[0] || 'nothing was drawn'}`);
    if (saving) Object.assign(got, JSON.parse(await see(`JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k]) => /^pocketplay_rules_|_state_/.test(k))))`)));
    await call('Target.closeTarget', { targetId });
  }
};
await Promise.race([Promise.all([work(), work(), work(), work()]), sleep(170_000).then(() => fail.push('took too long'))]);
await stop();
if (saving) {
  const v = JSON.parse(fs.readFileSync(path.join(dist, 'v.json'), 'utf8')).v, had = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  // Only what this version stored in another form than the ones before it
  const form = (x) => JSON.stringify(x, (_, y) => (Array.isArray(y) ? 0 : y && typeof y === 'object' ? y : typeof y));
  for (const [k, x] of Object.entries(got)) if (had.some(({ v: w, saves }) => w !== v && saves[k] && form(JSON.parse(saves[k])) === form(JSON.parse(x)))) delete got[k];
  fs.writeFileSync(file, `[\n${[...had.filter((x) => x.v !== v), { v, saves: got }].map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
}
console.log(fail.length ? `FAIL\n${fail.join('\n')}` : `PASS ${total} starts: ${games.length} games, saves of ${sets.map((s) => s.v).join(', ')}`);
process.exit(fail.length ? 1 : 0);
