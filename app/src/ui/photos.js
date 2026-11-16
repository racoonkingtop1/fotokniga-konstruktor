// Чтение фото в браузере: размер после EXIF-поворота, ключ, миниатюра, экранный предпросмотр по требованию.
// Решения (что брать, сколько можно) — в core/photos.js. Файлы остаются у пользователя; в памяти только уменьшенные копии.

import { contrastFocus } from '../core/focus.js';
import { dhash } from '../core/similar.js';
import { darkShare, DARK_SIZE } from '../core/darkness.js';
import { applyColor } from '../core/color.js';
import { readExifDate, bottomMeanLum, EXIF_READ_BYTES } from '../core/exif.js';
import { classifyFile, tooManyPixels, photoKey, importSummary } from '../core/photos.js';

const THUMB_W = 240;
const PREVIEW_SIDE = 1400;
const PREVIEW_KEEP = 24;

const hex = (buf) => [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');

async function hashHead(file) {
  return hex(await crypto.subtle.digest('SHA-256', await file.slice(0, 65536).arrayBuffer()));
}

// Дата съёмки из EXIF (§31): «ГГГГ-ММ-ДД» или '' (не JPG, нет метки, неверная дата, сбой чтения).
async function shotOf(file) {
  try { return readExifDate(new Uint8Array(await file.slice(0, EXIF_READ_BYTES).arrayBuffer())); } catch { return ''; }
}

function scaled(bm, maxSide) {
  const k = Math.min(1, maxSide / Math.max(bm.width, bm.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bm.width * k));
  c.height = Math.max(1, Math.round(bm.height * k));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bm, 0, 0, c.width, c.height);
  return c;
}

// Отпечаток для «Похожих кадров» (§29): миниатюра → 9×8 серых пикселей → 64 бита. Сбой чтения — без отпечатка.
function printOf(bm) {
  try {
    const c = document.createElement('canvas');
    c.width = 9;
    c.height = 8;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(bm, 0, 0, 9, 8);
    const d = g.getImageData(0, 0, 9, 8).data;
    const gray = new Array(72);
    for (let i = 0; i < 72; i++) gray[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
    return dhash(gray);
  } catch { return null; }
}

// Доля почти чёрных пикселей по миниатюре (§33): рисуем на белом, чтобы прозрачное не считалось чёрным. Сбой чтения — без значения.
export function darkOf(bm, color = null) {
  try {
    const c = document.createElement('canvas');
    c.width = DARK_SIZE;
    c.height = DARK_SIZE;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff';
    g.fillRect(0, 0, DARK_SIZE, DARK_SIZE);
    g.imageSmoothingQuality = 'high';
    g.drawImage(bm, 0, 0, DARK_SIZE, DARK_SIZE);
    const img = g.getImageData(0, 0, DARK_SIZE, DARK_SIZE);
    if (color) applyColor(img.data, color, { w: DARK_SIZE, h: DARK_SIZE, skipClarity: true });   // W12 считается по фото после правок цвета (§40.8)
    return darkShare(img.data);
  } catch { return null; }
}

export function createLibrary() {
  const files = new Map();      // id → File (в памяти страницы)
  const thumbs = new Map();     // id → ImageBitmap (малая копия, всегда)
  const previews = new Map();   // id → ImageBitmap (≈1400 px, по требованию, не больше PREVIEW_KEEP)
  const pending = new Map();
  const prints = new Map();     // id → отпечаток кадра (только в памяти страницы, §29)
  const dark = new Map();       // id → доля почти чёрных пикселей, % (только в памяти страницы, §33)
  const keepThumb = async (id, bm) => {
    const t = await createImageBitmap(scaled(bm, THUMB_W));
    thumbs.set(id, t);
    const fp = printOf(t);
    if (fp) prints.set(id, fp);
    const dk = darkOf(t);
    if (dk !== null) dark.set(id, dk);
  };
  return {
    thumbOf: (id) => thumbs.get(id),
    prints,
    dark,
    // Автофокус по малой копии (ЛОГИКА §23.5.1): { x, y } в долях фото либо null (нет копии, однотонный снимок, сбой).
    focusOf(id) {
      const bm = thumbs.get(id);
      if (!bm) return null;
      try {
        const c = scaled(bm, 64);
        const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
        const lum = new Uint8Array(c.width * c.height);
        for (let i = 0; i < lum.length; i++) lum[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
        return contrastFocus(lum, c.width, c.height);
      } catch { return null; }
    },
    // Средняя яркость нижней полосы ячейки по малой копии (§31.2): 0..255, NaN если копии нет. frac — доли ячейки { x, y, w, h } на фото.
    bottomLumOf(id, area) {
      const bm = thumbs.get(id);
      if (!bm) return NaN;
      try {
        const c = document.createElement('canvas');
        c.width = bm.width;
        c.height = bm.height;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(bm, 0, 0);
        const x0 = Math.max(0, Math.floor(area.x * c.width)), x1 = Math.min(c.width, Math.ceil((area.x + area.w) * c.width));
        const y0 = Math.max(0, Math.floor(area.y * c.height)), y1 = Math.min(c.height, Math.ceil((area.y + area.h) * c.height));
        if (x1 <= x0 || y1 <= y0) return NaN;
        const d = g.getImageData(x0, y0, x1 - x0, y1 - y0);
        return bottomMeanLum(d.data, d.width, d.height, 1);
      } catch { return NaN; }
    },
    previewOf: (id) => previews.get(id),
    has: (id) => files.has(id),
    fileOf: (id) => files.get(id),

    // Добавить файлы. Возвращает { added: [meta], counts, text }. known — множество уже известных ключей.
    async add(list, known, onProgress) {
      const counts = { added: 0, dupes: 0, skipped: 0, heic: 0, big: 0, huge: 0, broken: 0 };
      const added = [];
      let done = 0;
      for (const { file, path } of list) {
        onProgress?.(++done, list.length);
        const kind = classifyFile(file.name, file.size);
        if (kind === 'skip') { counts.skipped++; continue; }
        if (kind === 'heic') { counts.heic++; continue; }
        if (kind === 'big') { counts.big++; continue; }
        const id = photoKey(path, file.size, await hashHead(file));
        if (known.has(id) || files.has(id)) { counts.dupes++; continue; }
        let bm;
        try {
          bm = await createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch {
          counts.broken++;
          continue;
        }
        if (tooManyPixels(bm.width, bm.height)) { bm.close(); counts.huge++; continue; }
        const meta = { id, name: file.name, path, w: bm.width, h: bm.height, size: file.size, taken: file.lastModified, shot: await shotOf(file) };
        await keepThumb(id, bm);
        bm.close();
        files.set(id, file);
        counts.added++;
        added.push(meta);
      }
      return { added, counts, text: importSummary(counts) };
    },

    // Один файл готовой обложки (ЛОГИКА §7.5): читается как обычное фото. Возвращает { ok, id, meta? } (meta — только если файл новый)
    // либо { ok: false, message } с причиной для баннера «Не удалось прочитать файл обложки: …».
    async addCover(file, known) {
      const e = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
      if (['pdf', 'tif', 'tiff'].includes(e)) return { ok: false, message: 'Этот формат не читается. Сохраните обложку как JPG или PNG' };
      const kind = classifyFile(file.name, file.size);
      if (kind === 'heic') return { ok: false, message: 'HEIC в этом браузере не открывается. Сохраните обложку как JPG или PNG' };
      if (kind === 'skip') return { ok: false, message: 'Этот формат не читается. Сохраните обложку как JPG или PNG' };
      if (kind === 'big') return { ok: false, message: 'файл больше 80 МБ' };
      const id = photoKey(file.name, file.size, await hashHead(file));
      if (known.has(id) || files.has(id)) return { ok: true, id };
      let bm;
      try { bm = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { return { ok: false, message: 'файл повреждён или не картинка' }; }
      if (tooManyPixels(bm.width, bm.height)) { bm.close(); return { ok: false, message: 'картинка больше 100 Мп' }; }
      const meta = { id, name: file.name, path: file.name, w: bm.width, h: bm.height, size: file.size, taken: file.lastModified, shot: await shotOf(file) };
      await keepThumb(id, bm);
      bm.close();
      files.set(id, file);
      return { ok: true, id, meta };
    },

    // Фото в полном размере для записи JPG: не кэшируется, закрывает вызывающий (bitmap.close()).
    fullOf(id) {
      const file = files.get(id);
      return file ? createImageBitmap(file, { imageOrientation: 'from-image' }) : Promise.resolve(undefined);
    },

    // Предпросмотр для основного холста: загружается один раз, лишние старые выгружаются.
    async ensurePreview(id, keep = new Set()) {
      if (previews.has(id)) return previews.get(id);
      if (pending.has(id)) return pending.get(id);
      const file = files.get(id);
      if (!file) return undefined;
      const p = (async () => {
        const bm = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const small = await createImageBitmap(scaled(bm, PREVIEW_SIDE));
        bm.close();
        previews.set(id, small);
        for (const [k, v] of previews) {
          if (previews.size <= PREVIEW_KEEP) break;
          if (k !== id && !keep.has(k)) { v.close(); previews.delete(k); }
        }
        pending.delete(id);
        return small;
      })();
      pending.set(id, p);
      return p;
    },
  };
}

// Файлы из перетаскивания или папки → [{ file, path }].
export async function filesFromDrop(dt) {
  const out = [];
  const walk = async (entry, prefix) => {
    if (entry.isFile) {
      const file = await new Promise((res, rej) => entry.file(res, rej));
      out.push({ file, path: prefix + entry.name });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const e of batch) await walk(e, `${prefix}${entry.name}/`);
      }
    }
  };
  const items = [...(dt.items ?? [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (items.length) for (const e of items) await walk(e, '');
  else for (const f of dt.files ?? []) out.push({ file: f, path: f.name });
  return out;
}

// Папка из системного выбора (Chromium): рекурсивно.
export async function filesFromDirectory(handle) {
  const out = [];
  const walk = async (dir, prefix) => {
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'file') out.push({ file: await h.getFile(), path: prefix + name });
      else await walk(h, `${prefix}${name}/`);
    }
  };
  await walk(handle, `${handle.name}/`);
  return out;
}
