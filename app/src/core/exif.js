// Дата съёмки из EXIF и подпись с датой (ЛОГИКА §31). Читаем только начало JPG; любой сбой — «даты нет».

export const EXIF_READ_BYTES = 131072;   // 128 КБ
export const MIN_YEAR = 1995;
export const CAPTION_DARK = '#202020';
export const CAPTION_LIGHT = '#FFFFFF';

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const pad = (n, l = 2) => String(n).padStart(l, '0');

// Дата в виде «ГГГГ-ММ-ДД» допустима: настоящий день календаря, год ≥ 1995, не позже завтрашнего дня.
export function validShot(s, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? ''));
  if (!m) return false;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (y < MIN_YEAR || mo < 1 || mo > 12 || d < 1) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return false;
  const limit = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return dt.getTime() <= limit;
}

// «2026:10:14 15:32:07» → «2026-10-14» или '' (нет или неверна).
export function normShot(raw, now = new Date()) {
  const m = /^\s*(\d{4})[:\-](\d{2})[:\-](\d{2})/.exec(String(raw ?? ''));
  if (!m) return '';
  const s = `${m[1]}-${m[2]}-${m[3]}`;
  return validShot(s, now) ? s : '';
}

// «2026-10-14» → «14 октября 2026»; '' если даты нет.
export function formatShot(s) {
  if (!validShot(s, new Date(8640000000000000 / 2))) return '';
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// Байты начала JPG → строка даты из EXIF («DateTimeOriginal», запасная «DateTimeDigitized») или ''.
export function readExifDate(bytes, now = new Date()) {
  try {
    const raw = findExifDate(bytes);
    return raw ? normShot(raw, now) : '';
  } catch { return ''; }
}

function findExifDate(b) {
  if (!b || b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return '';
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return '';
    const mk = b[i + 1];
    if (mk === 0xff) { i++; continue; }
    if (mk === 0xda || mk === 0xd9) return '';
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2) return '';
    if (mk === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66 && b[i + 8] === 0 && b[i + 9] === 0) {
      return fromTiff(b, i + 10, Math.min(b.length, i + 2 + len));
    }
    i += 2 + len;
  }
  return '';
}

function fromTiff(b, base, end) {
  if (base + 8 > end) return '';
  const le = b[base] === 0x49 && b[base + 1] === 0x49;
  if (!le && !(b[base] === 0x4d && b[base + 1] === 0x4d)) return '';
  const u16 = (p) => (p + 2 > end ? -1 : le ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1]);
  const u32 = (p) => (p + 4 > end ? -1 : le ? (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0 : ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0);
  if (u16(base + 2) !== 42) return '';
  const entries = (ifd) => {
    const out = new Map();
    const p = base + ifd;
    const n = u16(p);
    if (n < 0 || n > 512) return out;
    for (let k = 0; k < n; k++) {
      const e = p + 2 + k * 12;
      if (e + 12 > end) break;
      out.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 });
    }
    return out;
  };
  const ascii = (e) => {
    if (!e || e.type !== 2 || e.count < 10 || e.count > 64) return '';
    const p = e.count <= 4 ? e.at : base + u32(e.at);
    if (p < 0 || p + e.count > end) return '';
    let s = '';
    for (let k = 0; k < e.count && b[p + k]; k++) s += String.fromCharCode(b[p + k]);
    return s;
  };
  const ifd0 = entries(u32(base + 4));
  const ptr = ifd0.get(0x8769);
  if (!ptr) return '';
  const ex = entries(u32(ptr.at));
  return ascii(ex.get(0x9003)) || ascii(ex.get(0x9004));
}

// Средняя яркость нижней полосы (0..255) → цвет подписи: тёмная полоса — белый, светлая — тёмный.
export function captionColor(meanLum) {
  return Number.isFinite(meanLum) && meanLum >= 128 ? CAPTION_DARK : CAPTION_LIGHT;
}

// Средняя яркость нижних 15 % кадра по RGBA-пикселям (как в `getImageData`).
export function bottomMeanLum(rgba, w, h, share = 0.15) {
  const rows = Math.max(1, Math.round(h * share));
  let sum = 0, n = 0;
  for (let y = h - rows; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    sum += (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
    n++;
  }
  return n ? sum / n : NaN;
}
