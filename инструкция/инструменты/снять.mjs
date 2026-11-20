// Съёмка экранов по сценариям. Запуск: node инструкция/инструменты/снять.mjs [имя-сценария ...]
// Без зависимостей: Chrome по протоколу DevTools, WebSocket из Node 22, статический сервер на встроенном http.
// Снимки: инструкция/экраны/снимки/<имя>.png. Сцены без чужих фото: фото рисуются здесь же (градиенты).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { ROOT, PROJECT } from './читать.mjs';

const APP = path.join(PROJECT, 'app');
const OUT = path.join(ROOT, 'экраны', 'снимки');
const SCEN = path.join(ROOT, 'экраны', 'сценарии');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
if (!CHROME) { console.error('Не найден Chrome или Edge'); process.exit(1); }

// --- статический сервер ---
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.ttf': 'font/ttf' };
const srv = http.createServer((req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  // дизайн-система лежит рядом с app
  if (u.startsWith('/__photos/')) { const f = path.join(photoDir, path.basename(u)); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'image/png' }); return fs.createReadStream(f).pipe(res); }
  const base = u.startsWith('/design/') || u.startsWith('/profile/') || u.startsWith('/fonts/') ? PROJECT : APP;
  const p = path.join(base, u);
  if (!p.startsWith(base) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] ?? 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

// --- фото для сцен: простые градиенты (PNG без зависимостей) ---
function crc32(buf) { let c, crc = ~0; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
function png(w, h, f) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const [r, g, b] = f(x / w, y / h); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; } }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const photoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fk-photos-'));
const photoFiles = [];
for (let i = 0; i < 12; i++) {
  const hue = (i * 31) % 360, p = path.join(photoDir, `IMG_${String(2600 + i)}.png`);
  const hsl = (h, s, l) => { const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0) * 255, f(8) * 255, f(4) * 255].map(Math.round); };
  fs.writeFileSync(p, png(2400, 1600, (x, y) => hsl((hue + x * 60) % 360, 0.55, 0.32 + 0.4 * (1 - y) * (0.6 + 0.4 * x))));
  photoFiles.push(p.replaceAll('\\', '/'));
}

// --- Chrome и протокол ---
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fk-chrome-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, [`--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`, '--headless=new', '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const pg = list.find((t) => t.type === 'page');
      if (pg) return pg.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error('Chrome не отвечает');
}
const ws = new WebSocket(await connect());
await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'ошибка скрипта'); return r.result.value; };
await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('DOM.enable');

const q = (s) => JSON.stringify(s);
const findJs = (text) => `(()=>{const t=${q(text)}.toLowerCase();const all=[...document.querySelectorAll('button,[data-act],[role=tab],[role=menuitem],a,label')].filter(e=>e.offsetParent!==null||e.getClientRects().length);return all.find(e=>(e.getAttribute('aria-label')||e.textContent||'').trim().toLowerCase().replace(/\\s+/g,' ').includes(t))})()`;

async function step(s, name) {
  if (s.size) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: s.size[0], height: s.size[1], deviceScaleFactor: 1, mobile: s.size[0] < 768 });
    if (Object.keys(s).length === 1) return;
  }
  if (s.go) { await cdp('Page.navigate', { url: BASE + s.go }); await sleep(s.wait ?? 1500); return; }
  if (s.eval) { await ev(s.eval); return; }
  if (s.clearStorage) { await ev('localStorage.clear();sessionStorage.clear();(async()=>{for(const d of await indexedDB.databases())indexedDB.deleteDatabase(d.name)})()'); return; }
  if (s.click) { const ok = await ev(`(()=>{const e=[...document.querySelectorAll(${q(s.click)})].find(x=>!${q(s.text ?? '')}||(x.getAttribute('aria-label')||x.textContent||'').trim().includes(${q(s.text ?? '')}));if(!e)return false;e.click();return true})()`); if (!ok) throw new Error(`${name}: нет элемента ${s.click}`); await sleep(s.wait ?? 350); return; }
  if (s.clickText) { const ok = await ev(`(()=>{const e=${findJs(s.clickText)};if(!e)return false;e.click();return true})()`); if (!ok) throw new Error(`${name}: нет кнопки «${s.clickText}»`); await sleep(s.wait ?? 350); return; }
  if (s.type) { await ev(`(()=>{const e=document.querySelector(${q(s.type.sel)});e.focus();e.value=${q(s.type.text)};e.dispatchEvent(new Event('input',{bubbles:true}));})()`); await sleep(200); return; }
  if (s.files) {
    const { root } = await cdp('DOM.getDocument');
    const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: s.files.sel });
    if (!nodeId) throw new Error(`${name}: нет поля файлов ${s.files.sel}`);
    await cdp('DOM.setFileInputFiles', { nodeId, files: photoFiles.slice(0, s.files.count ?? 12) });
    await sleep(s.wait ?? 2500); return;
  }
  if (s.drop) {
    const n = s.drop.count ?? 12;
    await ev(`(async()=>{const dt=new DataTransfer();for(let i=0;i<${n};i++){const name='IMG_'+(2600+i)+'.png';const b=await (await fetch('/__photos/'+name)).blob();dt.items.add(new File([b],name,{type:'image/png'}));}document.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));})()`);
    await sleep(s.wait ?? 3000); return;
  }
  if (s.key) { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: s.key, code: s.key, windowsVirtualKeyCode: s.key === 'Escape' ? 27 : 0 }); await sleep(400); return; }
  if (s.pause) { await sleep(s.pause); return; }
  if (s.dump) { console.log(await ev(`[...document.querySelectorAll('button,[data-act],input,[role=tab]')].filter(e=>e.getClientRects().length).map(e=>(e.dataset.act||e.id||e.tagName)+' : '+(e.getAttribute('aria-label')||e.textContent||e.placeholder||'').trim().split(String.fromCharCode(10)).join(' ').slice(0,40)).join(' ## ')`)); return; }
  if (s.shot) {
    let clip;
    if (s.box) clip = { x: s.box[0], y: s.box[1], width: s.box[2], height: s.box[3], scale: 1 };
    if (s.clip) {
      const r = await ev(`(()=>{const e=document.querySelector(${q(s.clip)});if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})()`);
      if (!r) throw new Error(`${name}: нет области ${s.clip}`);
      const pad = s.pad ?? 8; clip = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.width + 2 * pad, height: r.height + 2 * pad, scale: 1 };
    }
    const { data } = await cdp('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, s.shot + '.png'), Buffer.from(data, 'base64'));
    console.log('снимок', s.shot);
    return;
  }
  throw new Error(`${name}: неизвестный шаг ${JSON.stringify(s)}`);
}

const want = process.argv.slice(2);
const files = fs.readdirSync(SCEN).filter((f) => f.endsWith('.json') && (!want.length || want.includes(f.replace(/\.json$/, ''))));
console.log("сценариев:", files.length);
let failed = 0;
for (const f of files) {
  const sc = JSON.parse(fs.readFileSync(path.join(SCEN, f), 'utf8'));
  try {
    for (const s of sc.шаги) await step(s, sc.имя ?? f);
  } catch (e) { failed++; console.error(`Сценарий ${f}: ${e.message}`); }
}
ws.close(); chrome.kill(); srv.close();
fs.rmSync(photoDir, { recursive: true, force: true });
setTimeout(() => { try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {} process.exit(failed ? 1 : 0); }, 800);
