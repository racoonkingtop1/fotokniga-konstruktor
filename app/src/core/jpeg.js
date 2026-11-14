// Доводка JPG из canvas.toBlob до требований Фабрики: JFIF 300 × 300 dpi, профиль sRGB (APP2), проверка размера.
// Пиксели не трогаем и заново не кодируем: правятся только служебные сегменты до начала данных (SOS).

const SOI = 0xffd8;
const ICC_ID = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00];   // "ICC_PROFILE\0"
const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
const MAX_SEG = 65533;   // длина данных сегмента без двух байт длины

const u16 = (b, i) => (b[i] << 8) | b[i + 1];

// ---------- профиль sRGB (ICC v2, матрица + кривая из 1024 точек) ----------
const s15 = (x) => Math.round(x * 65536);
const srgbEotf = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const PRIMARIES = { rXYZ: [0.4360747, 0.2225045, 0.0139322], gXYZ: [0.3850649, 0.7168786, 0.0971045], bXYZ: [0.1430804, 0.0606169, 0.7141733] };
const WHITE_D50 = [0.9642, 1.0, 0.8249];

export const ICC_NAME = 'sRGB IEC61966-2.1';

export function iccSrgb() {
  const w32 = (a, v) => a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  const w16 = (a, v) => a.push((v >>> 8) & 255, v & 255);
  const sig = (a, s) => { for (const ch of s) a.push(ch.charCodeAt(0)); };
  const pad4 = (a) => { while (a.length % 4) a.push(0); };
  const xyz = (v) => { const a = []; sig(a, 'XYZ '); w32(a, 0); v.forEach((n) => w32(a, s15(n) >>> 0)); return a; };
  const desc = (() => {
    const a = []; sig(a, 'desc'); w32(a, 0);
    w32(a, ICC_NAME.length + 1); sig(a, ICC_NAME); a.push(0);
    w32(a, 0); w32(a, 0);          // unicode: код языка и длина
    w16(a, 0); a.push(0);          // scriptcode: код и длина
    for (let i = 0; i < 67; i++) a.push(0);
    return a;
  })();
  const text = (() => { const a = []; sig(a, 'text'); w32(a, 0); sig(a, 'Public Domain'); a.push(0); return a; })();
  const curve = (() => {
    const a = []; sig(a, 'curv'); w32(a, 0); w32(a, 1024);
    for (let i = 0; i < 1024; i++) w16(a, Math.round(srgbEotf(i / 1023) * 65535));
    return a;
  })();
  const tags = [['desc', desc], ['cprt', text], ['wtpt', xyz(WHITE_D50)], ['rXYZ', xyz(PRIMARIES.rXYZ)], ['gXYZ', xyz(PRIMARIES.gXYZ)], ['bXYZ', xyz(PRIMARIES.bXYZ)], ['rTRC', curve], ['gTRC', 'rTRC'], ['bTRC', 'rTRC']];
  const table = 4 + tags.length * 12;
  let off = 128 + table;
  const body = [];
  const where = {};
  const table12 = [];
  for (const [name, data] of tags) {
    if (typeof data === 'string') { table12.push([name, ...where[data]]); continue; }
    pad4(body);
    where[name] = [off + body.length, data.length];
    table12.push([name, off + body.length, data.length]);
    body.push(...data);
  }
  pad4(body);
  const total = 128 + table + body.length;
  const h = [];
  w32(h, total); w32(h, 0); w32(h, 0x02100000); sig(h, 'mntr'); sig(h, 'RGB '); sig(h, 'XYZ ');
  [2026, 1, 1, 0, 0, 0].forEach((n) => w16(h, n));
  sig(h, 'acsp'); sig(h, 'MSFT'); w32(h, 0); w32(h, 0); w32(h, 0); w32(h, 0); w32(h, 0); w32(h, 0);
  WHITE_D50.forEach((n) => w32(h, s15(n)));
  w32(h, 0);
  while (h.length < 128) h.push(0);
  const t = []; w32(t, tags.length);
  for (const [name, o, len] of table12) { sig(t, name); w32(t, o); w32(t, len); }
  return Uint8Array.from([...h, ...t, ...body]);
}

// ---------- разбор сегментов ----------
// Возвращает список сегментов до SOS: { marker, start, end } (start — на байте 0xFF, end — после данных сегмента).
function segments(b) {
  if (b.length < 4 || u16(b, 0) !== SOI) return null;
  const out = [];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i += 1; continue; }
    const len = u16(b, i + 2);
    if (len < 2 || i + 2 + len > b.length) return null;
    out.push({ marker: m, start: i, end: i + 2 + len });
    if (m === 0xda) return out;   // SOS: дальше сжатые данные
    i += 2 + len;
  }
  return null;
}

// Что в файле: размеры, плотность, профиль, режим кодирования, подвыборка цвета.
export function inspectJpeg(b) {
  const segs = segments(b);
  if (!segs) return { ok: false, message: 'Это не JPG или файл повреждён' };
  const info = { ok: true, width: 0, height: 0, dpiX: 0, dpiY: 0, unit: 0, hasIcc: false, baseline: false, components: 0, subsampling: '' };
  for (const s of segs) {
    const d = s.start + 4;
    if (s.marker === 0xe0 && b[d] === 0x4a && b[d + 1] === 0x46 && b[d + 2] === 0x49 && b[d + 3] === 0x46) {
      info.unit = b[d + 7]; info.dpiX = u16(b, d + 8); info.dpiY = u16(b, d + 10);
    }
    if (s.marker === 0xe2 && ICC_ID.every((v, k) => b[d + k] === v)) info.hasIcc = true;
    if (SOF.has(s.marker)) {
      info.baseline = s.marker === 0xc0;
      info.height = u16(b, d + 1); info.width = u16(b, d + 3);
      info.components = b[d + 5];
      if (info.components === 3) {
        const f = (k) => b[d + 6 + k * 3 + 1];
        const y = f(0), cb = f(1), cr = f(2);
        info.subsampling = cb === 0x11 && cr === 0x11 ? (y === 0x11 ? '4:4:4' : y === 0x21 ? '4:2:2' : y === 0x22 ? '4:2:0' : 'другая') : 'другая';
      }
    }
  }
  return info;
}

// Профиль из сегментов APP2 (куски по порядку) или null.
function readIcc(b, segs) {
  const parts = [];
  for (const s of segs) {
    const d = s.start + 4;
    if (s.marker === 0xe2 && ICC_ID.every((v, k) => b[d + k] === v)) parts.push({ n: b[d + ICC_ID.length], total: b[d + ICC_ID.length + 1], data: b.subarray(d + ICC_ID.length + 2, s.end) });
  }
  if (!parts.length || parts.some((p) => p.total !== parts.length)) return null;
  parts.sort((x, y) => x.n - y.n);
  if (parts.some((p, k) => p.n !== k + 1)) return null;
  const out = new Uint8Array(parts.reduce((n, p) => n + p.data.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p.data, o); o += p.data.length; }
  return out;
}

const ascii = (a, i, s) => [...s].every((ch, k) => a[i + k] === ch.charCodeAt(0));

// Самопроверка готового файла (ЛОГИКА §10.2, проверки 2, 3, 5). Возвращает { issues: ['structure'|'icc'], size }.
export function verifyJpeg(b) {
  const issues = [];
  const segs = segments(b);
  const info = segs ? inspectJpeg(b) : null;
  const closed = b.length > 4 && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
  if (!segs || !info?.ok || !info.width || !info.height || !closed) issues.push('structure');
  const icc = segs ? readIcc(b, segs) : null;
  const iccOk = icc && icc.length >= 132
    && ((icc[0] << 24 | icc[1] << 16 | icc[2] << 8 | icc[3]) >>> 0) === icc.length
    && ascii(icc, 36, 'acsp') && ascii(icc, 16, 'RGB ')
    && [...icc.keys()].some((i) => ascii(icc, i, 'sRGB'));
  if (!iccOk) issues.push('icc');
  return { issues, size: b.length };
}

const be16 = (n) => [(n >> 8) & 255, n & 255];

// Привести JPG к требованиям: плотность dpi × dpi, профиль sRGB; проверить размер в пикселях.
export function finishJpeg(b, { dpi, width, height, icc = iccSrgb() }) {
  const segs = segments(b);
  if (!segs) return { ok: false, message: 'Браузер вернул не JPG' };
  const before = inspectJpeg(b);
  if (!before.baseline) return { ok: false, message: 'JPG получился не baseline' };
  if (before.width !== width || before.height !== height) {
    return { ok: false, message: `Размер ${before.width}×${before.height} вместо ${width}×${height}` };
  }
  const keep = [];
  for (const s of segs) {
    if (s.marker === 0xda) break;
    const d = s.start + 4;
    if (s.marker === 0xe0 && b[d] === 0x4a && b[d + 1] === 0x46 && b[d + 2] === 0x49 && b[d + 3] === 0x46) { continue; }
    if (s.marker === 0xe2 && ICC_ID.every((v, k) => b[d + k] === v)) continue;
    keep.push(s);
  }
  const jfif = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 2, 1, ...be16(dpi), ...be16(dpi), 0, 0];
  const chunks = Math.ceil(icc.length / (MAX_SEG - ICC_ID.length - 2));
  const per = MAX_SEG - ICC_ID.length - 2;
  const app2 = [];
  for (let k = 0; k < chunks; k++) {
    const part = icc.subarray(k * per, Math.min(icc.length, (k + 1) * per));
    app2.push(0xff, 0xe2, ...be16(part.length + ICC_ID.length + 2 + 2), ...ICC_ID, k + 1, chunks, ...part);
  }
  const sos = segs.find((s) => s.marker === 0xda);
  const tail = b.subarray(sos.start);
  const head = keep.map((s) => b.subarray(s.start, s.end));
  const size = 2 + jfif.length + app2.length + head.reduce((n, p) => n + p.length, 0) + tail.length;
  const out = new Uint8Array(size);
  let o = 0;
  out.set([0xff, 0xd8], o); o += 2;
  out.set(jfif, o); o += jfif.length;
  out.set(app2, o); o += app2.length;
  for (const p of head) { out.set(p, o); o += p.length; }
  out.set(tail, o);
  const after = inspectJpeg(out);
  if (!after.ok || after.width !== width || after.height !== height || after.dpiX !== dpi || after.dpiY !== dpi || !after.hasIcc) {
    return { ok: false, message: 'После доводки у JPG не те параметры' };
  }
  return { ok: true, bytes: out, info: after };
}
