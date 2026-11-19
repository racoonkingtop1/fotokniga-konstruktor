// Чтение фото в браузере: размер после EXIF-поворота, ключ, миниатюра, экранный предпросмотр по требованию.
// Решения (что брать, сколько можно) — в core/photos.js. Файлы остаются у пользователя; в памяти только уменьшенные копии.

import { contrastFocus } from '../core/focus.js';
import { dhash } from '../core/similar.js';
import { darkHist, DARK_SIZE } from '../core/darkness.js';
import { applyColor } from '../core/color.js';
import { readExifDate, bottomMeanLum, EXIF_READ_BYTES } from '../core/exif.js';
import { classifyFile, tooManyPixels, photoKey, importSummary, isNefName } from '../core/photos.js';
import { readNef, orientInfo, isJpegBytes } from '../core/nef.js';
import { developRaw } from './rawdev.js';
import { devErrorKind } from '../core/rawdev.js';

const THUMB_W = 240;
const PREVIEW_SIDE = 1400;
const PREVIEW_KEEP = 24;

const hex = (buf) => [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');

async function hashHead(file) {
  return hex(await crypto.subtle.digest('SHA-256', await file.slice(0, 65536).arrayBuffer()));
}

// Ключ фото по файлу и пути (для итога «Добавить фото из папки»: сравнить с уже известными без чтения целиком).
export const keyOfFile = async (file, path) => photoKey(path, file.size, await hashHead(file));

// Дата съёмки из EXIF (§31): «ГГГГ-ММ-ДД» или '' (не JPG, нет метки, неверная дата, сбой чтения).
async function shotOf(file) {
  try { return readExifDate(new Uint8Array(await file.slice(0, EXIF_READ_BYTES).arrayBuffer())); } catch { return ''; }
}

// Открыть файл как картинку с поворотом по EXIF. NEF (§42): берём встроенный JPEG, ориентацию — из тега NEF.
// Возвращает { bm, shot } (shot — только у NEF, у остальных пусто); у NEF без снимка бросает ошибку с noPreview.
async function openBitmap(file) {
  if (!isNefName(file.name)) return { bm: await createImageBitmap(file, { imageOrientation: 'from-image' }), shot: '' };
  const buf = new Uint8Array(await file.arrayBuffer());
  // §45.3: внутри .nef обычный JPEG — читаем как JPG.
  if (isJpegBytes(buf)) return { bm: await createImageBitmap(file, { imageOrientation: 'from-image' }), shot: await shotOf(file), jpg: true };
  const r = readNef(buf);
  if (!r.ok) throw Object.assign(new Error('в NEF нет полного снимка'), { noPreview: true });
  const raw = await createImageBitmap(new Blob([buf.subarray(r.jpeg.offset, r.jpeg.offset + r.jpeg.length)], { type: 'image/jpeg' }), { imageOrientation: 'none' });
  const o = orientInfo(r.orientation);
  if (!o.rot && !o.flip) return { bm: raw, shot: r.shot };
  const c = document.createElement('canvas');
  c.width = o.swap ? raw.height : raw.width;
  c.height = o.swap ? raw.width : raw.height;
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.rotate((o.rot * Math.PI) / 180);
  if (o.flip) g.scale(-1, 1);
  g.drawImage(raw, -raw.width / 2, -raw.height / 2);
  raw.close();
  return { bm: await createImageBitmap(c), shot: r.shot };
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

// Гистограмма яркости миниатюры 32×32 для «Темно для печати» (§33, §48.6): рисуем на белом, чтобы прозрачное не считалось чёрным; долю по порогу считает вызывающий. Сбой чтения — без значения.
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
    return darkHist(img.data);
  } catch { return null; }
}

export function createLibrary() {
  const files = new Map();      // id → File (в памяти страницы)
  const thumbs = new Map();     // id → ImageBitmap (малая копия, всегда)
  const previews = new Map();   // id → ImageBitmap (≈1400 px, по требованию, не больше PREVIEW_KEEP)
  const pending = new Map();
  let devs = new Set();            // id фото с включённой проявкой RAW (§45)
  const devFails = new Map();      // id → причина, почему проявка не вышла
  const prints = new Map();     // id → отпечаток кадра (только в памяти страницы, §29)
  const dark = new Map();       // id → гистограмма яркости миниатюры, 256 чисел (только в памяти страницы, §33, §48.6)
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
    // Забыть фото в памяти (его файл остаётся в папке проекта и вернётся при открытии проекта).
    forget(ids) { for (const id of ids) { files.delete(id); thumbs.get(id)?.close?.(); thumbs.delete(id); previews.get(id)?.close?.(); previews.delete(id); prints.delete(id); dark.delete(id); } },

    // Добавить файлы. Возвращает { added: [meta], counts, text }. known — множество уже известных ключей.
    async add(list, known, onProgress) {
      const counts = { added: 0, dupes: 0, skipped: 0, heic: 0, big: 0, huge: 0, broken: 0, nef: 0, noPreview: [], jpgAsNef: [] };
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
        let bm, nefShot, asJpg;
        try {
          ({ bm, shot: nefShot, jpg: asJpg } = await openBitmap(file));
        } catch (e) {
          if (e?.noPreview) counts.noPreview.push(file.name); else counts.broken++;
          continue;
        }
        if (tooManyPixels(bm.width, bm.height)) { bm.close(); counts.huge++; continue; }
        const nef = isNefName(file.name) && !asJpg;
        const meta = { id, name: file.name, path, w: bm.width, h: bm.height, size: file.size, taken: file.lastModified, shot: isNefName(file.name) ? nefShot : await shotOf(file) };
        if (nef) meta.nef = true; else if (asJpg) { meta.nef = false; counts.jpgAsNef.push(file.name); }
        await keepThumb(id, bm);
        bm.close();
        files.set(id, file);
        counts.added++;
        if (nef) counts.nef++;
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
      let bm, nefShot, asJpg;
      try { ({ bm, shot: nefShot, jpg: asJpg } = await openBitmap(file)); } catch (e) { return { ok: false, message: e?.noPreview ? 'внутри NEF нет полного снимка, сохраните как JPG' : 'файл повреждён или не картинка' }; }
      if (tooManyPixels(bm.width, bm.height)) { bm.close(); return { ok: false, message: 'картинка больше 100 Мп' }; }
      const meta = { id, name: file.name, path: file.name, w: bm.width, h: bm.height, size: file.size, taken: file.lastModified, shot: isNefName(file.name) ? nefShot : await shotOf(file) };
      if (isNefName(file.name)) meta.nef = !asJpg;
      await keepThumb(id, bm);
      bm.close();
      files.set(id, file);
      return { ok: true, id, meta };
    },

    // Фото в полном размере для записи JPG: не кэшируется, закрывает вызывающий (bitmap.close()).
    // У фото с включённой проявкой (§45) — проявка в полном размере; сбой: снимок камеры, причина попадает в devFails.
    async fullOf(id) {
      const file = files.get(id);
      if (!file) return undefined;
      if (devs.has(id)) {
        try { return await developRaw(file, false); } catch (e) {
          if (devErrorKind(e) === 'cancel') throw e;
          devFails.set(id, devErrorKind(e));
        }
      }
      return (await openBitmap(file)).bm;
    },

    // Какие фото проявляются (id из проекта). У сменившихся предпросмотр сбрасывается; возвращает их id.
    syncDevs(ids) {
      const next = new Set(ids);
      const changed = [];
      for (const id of new Set([...devs, ...next])) if (devs.has(id) !== next.has(id)) changed.push(id);
      devs = next;
      for (const id of changed) { previews.get(id)?.close(); previews.delete(id); devFails.delete(id); }
      return changed;
    },
    // Поставить признак проявки без сброса предпросмотра (после tryDevelop / useCamera).
    setDev(id, on) { if (on) devs.add(id); else devs.delete(id); },
    // Сбои проявки при чтении: id → 'memory' | 'unsupported' | 'module'.
    devFailOf: (id) => devFails.get(id),
    takeDevFails() { const n = [...devFails.entries()]; devFails.clear(); return n; },

    // Проверка перед включением (§45.4): проявка в половинном размере, результат идёт в предпросмотр.
    // → { ok: true } | { ok: false, kind }.
    async tryDevelop(id) {
      const file = files.get(id);
      if (!file) return { ok: false, kind: 'unsupported' };
      try {
        const bm = await developRaw(file, true);
        const small = await createImageBitmap(scaled(bm, PREVIEW_SIDE));
        bm.close();
        previews.get(id)?.close();
        previews.set(id, small);
        devFails.delete(id);
        return { ok: true };
      } catch (e) { return { ok: false, kind: devErrorKind(e) }; }
    },
    // Снимок камеры в предпросмотр (выключение проявки).
    async useCamera(id) {
      const file = files.get(id);
      if (!file) return;
      const { bm } = await openBitmap(file);
      const small = await createImageBitmap(scaled(bm, PREVIEW_SIDE));
      bm.close();
      previews.get(id)?.close();
      previews.set(id, small);
    },

    // Предпросмотр для основного холста: загружается один раз, лишние старые выгружаются.
    async ensurePreview(id, keep = new Set()) {
      if (previews.has(id)) return previews.get(id);
      if (pending.has(id)) return pending.get(id);
      const file = files.get(id);
      if (!file) return undefined;
      const p = (async () => {
        let bm;
        if (devs.has(id)) {
          try { bm = await developRaw(file, true); } catch (e) { if (devErrorKind(e) !== 'cancel') devFails.set(id, devErrorKind(e)); }
        }
        bm ??= (await openBitmap(file)).bm;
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
