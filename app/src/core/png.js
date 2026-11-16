// PNG для экспорта (ЛОГИКА §43): картинку кодирует браузер, мы дописываем метки — разрешение (pHYs) и sRGB.
// Чистые функции над байтами.

import { crc32 } from './zip.js';

const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const rd32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const isPng = (b) => b.length >= 33 && SIG.every((v, i) => b[i] === v);

function chunk(type, data) {
  const t = [...type].map((c) => c.charCodeAt(0));
  const body = new Uint8Array(4 + data.length);
  body.set(t, 0); body.set(data, 4);
  return Uint8Array.from([...u32(data.length), ...body, ...u32(crc32(body))]);
}

// Список блоков: { type, start, end } (end — за CRC).
function chunks(b) {
  const out = [];
  let o = 8;
  while (o + 12 <= b.length) {
    const len = rd32(b, o);
    const type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
    const end = o + 12 + len;
    if (end > b.length) return null;
    out.push({ type, start: o, end });
    o = end;
    if (type === 'IEND') break;
  }
  return out;
}

// Вставляет sRGB и pHYs сразу после IHDR, прежние такие блоки убирает. dpi → точек на метр.
export function finishPng(b, { dpi }) {
  if (!isPng(b)) return { ok: false, message: 'Браузер вернул не PNG' };
  const list = chunks(b);
  if (!list || list[0]?.type !== 'IHDR' || list[list.length - 1].type !== 'IEND') return { ok: false, message: 'PNG повреждён' };
  const ppm = Math.round(dpi / 0.0254);
  const add = [chunk('sRGB', Uint8Array.of(0)), chunk('pHYs', Uint8Array.from([...u32(ppm), ...u32(ppm), 1]))];
  const keep = list.slice(1).filter((c) => c.type !== 'pHYs' && c.type !== 'sRGB');
  const parts = [b.subarray(0, 8), b.subarray(list[0].start, list[0].end), ...add, ...keep.map((c) => b.subarray(c.start, c.end))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return { ok: true, bytes: out, info: inspectPng(out) };
}

// Размер и разрешение (для проверки и тестов): { ok, width, height, dpi, srgb }.
export function inspectPng(b) {
  if (!isPng(b)) return { ok: false };
  const list = chunks(b);
  if (!list || list[0]?.type !== 'IHDR') return { ok: false };
  const h = list[0].start + 8;
  const phys = list.find((c) => c.type === 'pHYs');
  const dpi = phys ? Math.round(rd32(b, phys.start + 8) * 0.0254) : null;
  return { ok: list[list.length - 1].type === 'IEND', width: rd32(b, h), height: rd32(b, h + 4), dpi, srgb: list.some((c) => c.type === 'sRGB') };
}
