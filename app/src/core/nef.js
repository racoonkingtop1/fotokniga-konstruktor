// Файлы .NEF уровня 1 (ЛОГИКА §42): достаём встроенный полноразмерный JPEG, ориентацию и дату съёмки из TIFF-структуры.
// Чистые функции над байтами; любой сбой — «снимка нет», исключений наружу не бросаем.

import { normShot } from './exif.js';

export const NEF_SMALL_SIDE = 2000;   // длинная сторона встроенного снимка меньше — совет W (§42.3)

const MAX_IFDS = 64;                  // защита от петель в цепочках блоков

// Читатель TIFF: { le, u16, u32 } над байтами b.
function reader(b) {
  if (!b || b.length < 16) return null;
  const le = b[0] === 0x49 && b[1] === 0x49;
  if (!le && !(b[0] === 0x4d && b[1] === 0x4d)) return null;
  const u16 = (p) => (p < 0 || p + 2 > b.length ? -1 : le ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1]);
  const u32 = (p) => (p < 0 || p + 4 > b.length ? -1 : le ? (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0 : ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0);
  if (u16(2) !== 42) return null;
  return { le, u16, u32 };
}

// Блок IFD по смещению → { tags: Map(tag → { type, count, at, value }), next }.
function ifdAt(r, b, off) {
  const n = r.u16(off);
  if (n < 0 || n > 1024 || off + 2 + n * 12 + 4 > b.length) return null;
  const tags = new Map();
  for (let k = 0; k < n; k++) {
    const e = off + 2 + k * 12;
    const type = r.u16(e + 2);
    const count = r.u32(e + 4);
    // значение короткое (SHORT/LONG, один элемент) читаем сразу
    const value = count === 1 && type === 3 ? r.u16(e + 8) : count === 1 && type === 4 ? r.u32(e + 8) : null;
    tags.set(r.u16(e), { type, count, at: e + 8, value });
  }
  return { tags, next: r.u32(off + 2 + n * 12) };
}

// Строка ASCII из значения тега (для даты).
function asciiOf(r, b, t) {
  if (!t || t.type !== 2 || t.count < 10 || t.count > 64) return '';
  const p = t.count <= 4 ? t.at : r.u32(t.at);
  if (p < 0 || p + t.count > b.length) return '';
  let s = '';
  for (let k = 0; k < t.count && b[p + k]; k++) s += String.fromCharCode(b[p + k]);
  return s;
}

// Байты NEF → { ok, jpeg: { offset, length }, orientation (1..8), shot ('ГГГГ-ММ-ДД' или '') } либо { ok: false }.
// Берётся самый большой из встроенных JPEG: прямые теги 0x201/0x202 в IFD0, IFD1 и во вложенных блоках (SubIFD 0x14A).
export function readNef(b, now = new Date()) {
  try {
    const r = reader(b);
    if (!r) return { ok: false };
    const seen = new Set();
    const queue = [r.u32(4)];
    let best = null;
    let orientation = 1;
    let shot = '';
    let guard = 0;
    while (queue.length && guard++ < MAX_IFDS) {
      const off = queue.shift();
      if (off < 8 || seen.has(off)) continue;
      seen.add(off);
      const ifd = ifdAt(r, b, off);
      if (!ifd) continue;
      const t = ifd.tags;
      if (off === r.u32(4)) {
        const o = t.get(0x112)?.value;
        if (o >= 1 && o <= 8) orientation = o;
      }
      const start = t.get(0x201)?.value;
      const len = t.get(0x202)?.value;
      if (start > 0 && len > 4 && start + len <= b.length && b[start] === 0xff && b[start + 1] === 0xd8 && (!best || len > best.length)) best = { offset: start, length: len };
      const sub = t.get(0x14a);
      if (sub) {
        if (sub.count === 1) queue.push(sub.value ?? r.u32(sub.at));
        else if (sub.count <= 8) { const p = r.u32(sub.at); for (let k = 0; k < sub.count; k++) queue.push(r.u32(p + k * 4)); }
      }
      const ex = t.get(0x8769);
      if (ex && !shot) {
        const exif = ifdAt(r, b, ex.value ?? r.u32(ex.at));
        if (exif) shot = normShot(asciiOf(r, b, exif.tags.get(0x9003)) || asciiOf(r, b, exif.tags.get(0x9004)), now);
      }
      if (ifd.next > 0) queue.push(ifd.next);
    }
    return best ? { ok: true, jpeg: best, orientation, shot } : { ok: false };
  } catch { return { ok: false }; }
}

// Ориентация TIFF (1..8) → поворот по часовой (0/90/180/270), зеркало по горизонтали, смена сторон.
export function orientInfo(o) {
  switch (o) {
    case 2: return { rot: 0, flip: true, swap: false };
    case 3: return { rot: 180, flip: false, swap: false };
    case 4: return { rot: 180, flip: true, swap: false };
    case 5: return { rot: 270, flip: true, swap: true };   // сначала зеркало по горизонтали, затем поворот
    case 6: return { rot: 90, flip: false, swap: true };
    case 7: return { rot: 90, flip: true, swap: true };
    case 8: return { rot: 270, flip: false, swap: true };
    default: return { rot: 0, flip: false, swap: false };
  }
}

export const isSmallPreview = (w, h) => Math.max(w, h) < NEF_SMALL_SIDE;

// Файл с именем .nef, внутри которого обычный JPEG (начинается с FF D8): читаем как JPG (ЛОГИКА §45.3).
export const isJpegBytes = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
