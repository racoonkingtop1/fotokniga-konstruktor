// Проявка RAW в браузере (ЛОГИКА §45): LibRaw в WebAssembly, лежит в vendor/libraw, работает в Worker.
// Модуль грузится при первой проявке. Проявки идут по очереди (память), текущую можно отменить.
import { rawSettings, rgbToRgba } from '../core/rawdev.js';

let mod = null;
let current = null;   // { raw }
let chain = Promise.resolve();
let epoch = 0;

async function load() {
  mod ??= import('../../vendor/libraw/index.js').catch((e) => { mod = null; throw e; });
  return (await mod).default;
}

async function run(file, half, token) {
  const LibRaw = await load();
  if (token !== epoch) throw Object.assign(new Error('cancelled'), { cancelled: true });
  const raw = new LibRaw();
  current = { raw };
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    await raw.open(buf, rawSettings(half));
    const d = await raw.imageData();
    if (!d || !d.width || !d.data) throw new Error('Проявка не вернула картинку');
    const c = document.createElement('canvas');
    c.width = d.width; c.height = d.height;
    c.getContext('2d').putImageData(new ImageData(rgbToRgba(d.data, d.width * d.height), d.width, d.height), 0, 0);
    return await createImageBitmap(c);
  } finally {
    current = null;
    raw.dispose();
  }
}

// → ImageBitmap. half — половинный размер (экран). Бросает ошибку; cancelled: true при отмене.
export function developRaw(file, half) {
  const token = epoch;
  const p = chain.then(() => run(file, half, token));
  chain = p.then(() => {}, () => {});
  return p;
}

// Остановить текущую и все ожидающие проявки.
export function cancelDevelop() {
  epoch++;
  try { current?.raw.dispose(); } catch { /* уже закрыто */ }
}
