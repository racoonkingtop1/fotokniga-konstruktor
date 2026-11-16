// Запись одного листа в JPG: отрисовка на одном повторно используемом холсте → toBlob → доводка байтов (300 dpi, sRGB).
// Исходы по таблице ЛОГИКИ §10: ошибки приходят как { code, ... } (см. core/printplan.js printOutcome).

import { drawSpread } from './render.js';
import { finishJpeg, verifyJpeg } from '../core/jpeg.js';

export const fail = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });

const nameOf = (id, metaOf) => metaOf(id)?.name ?? String(id).split('|')[0].split('/').pop();

// Все ли шрифты листа готовы: недогруженный шрифт в файл не попадёт (вместо букв была бы серая заглушка).
async function readyFonts(layout, fonts) {
  const names = [...new Set((layout.texts ?? []).filter((t) => !t.disabled && t.block.text.trim()).map((t) => t.block.font))];
  for (const n of names) {
    fonts.ensure(n);
    try { await document.fonts.load(`16px "${n}"`, 'АБВабв Abc'); } catch { /* состояние ниже */ }
    if (fonts.state(n) !== 'ok') throw fail('font', { font: n });
  }
}

// Самопроверка (ЛОГИКА §10.2): структура и профиль + файл открывается с теми же размерами. Не блокирует запись.
// Возвращает { issues: ['structure'|'icc'|'decode'], unchecked: bool, size }.
export async function selfCheck(bytes, job) {
  const { issues, size } = verifyJpeg(bytes);
  let unchecked = false;
  let bm = null;
  try {
    bm = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    if (bm.width !== job.width || bm.height !== job.height) issues.push('decode');
  } catch (e) {
    if (e?.name === 'InvalidStateError' || e?.name === 'EncodingError') issues.push('decode'); else unchecked = true;
  } finally { bm?.close(); }
  return { issues, unchecked, size };
}

export function createExporter({ profile, lib, fonts, metaOf }) {
  let canvas = null;

  // job: { kind, index, name, width, height }; layout — раскладка листа. Возвращает { bytes, info }.
  async function render(job, layout) {
    for (const c of layout.cells) {
      if (c.state === 'missing' || (c.state === 'photo' && !lib.has(c.photo))) throw fail('photo', { photo: nameOf(c.photo, metaOf), job });
    }
    await readyFonts(layout, fonts);
    canvas ??= document.createElement('canvas');
    const bitmaps = new Map();
    let out;
    try {
      for (const c of layout.cells) {
        if (c.state !== 'photo' || bitmaps.has(c.photo)) continue;
        let bm;
        try { bm = await lib.fullOf(c.photo); } catch { throw fail('memory', { job }); }
        if (!bm) throw fail('photo', { photo: nameOf(c.photo, metaOf), job });
        bitmaps.set(c.photo, bm);
      }
      canvas.width = job.width;
      canvas.height = job.height;
      const ctx = canvas.getContext('2d');
      if (!ctx || canvas.width !== job.width) throw fail('memory', { job });
      drawSpread(ctx, layout, (id) => bitmaps.get(id), metaOf, { fonts, onColorFail: () => { throw fail('memory', { job }); } });
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 1));
      if (!blob) throw fail('memory', { job });
      const done = finishJpeg(new Uint8Array(await blob.arrayBuffer()), { dpi: profile.dpi, width: job.width, height: job.height });
      if (!done.ok) throw fail('size', { job, detail: done.message });
      out = { bytes: done.bytes, info: done.info };
    } finally {
      for (const bm of bitmaps.values()) bm.close();
    }
    out.check = await selfCheck(out.bytes, job);   // после закрытия фото: лишней памяти не держим
    return out;
  }

  return {
    render,
    release() { if (canvas) { canvas.width = 1; canvas.height = 1; canvas = null; } },
  };
}
