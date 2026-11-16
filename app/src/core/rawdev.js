// Проявка RAW из NEF (ЛОГИКА §45). Здесь решения без браузера: кому доступна проявка, какие параметры, как назвать сбой.
import { isNefName } from './photos.js';

// Фото из настоящего NEF (JPG под именем NEF помечается nef: false при импорте).
export const canDevelop = (meta) => !!meta && isNefName(meta.name ?? '') && meta.nef !== false;

export const devOf = (project, id) => (project.devs && project.devs[id] === 'raw' ? 'raw' : 'cam');

// Включить/выключить проявку у списка фото. Возвращает новый проект; пустой devs не хранится.
export function setPhotoDev(project, ids, on) {
  const p = structuredClone(project);
  const devs = { ...(p.devs ?? {}) };
  for (const id of ids) { if (on) devs[id] = 'raw'; else delete devs[id]; }
  if (Object.keys(devs).length) p.devs = devs; else delete p.devs;
  return p;
}

export function validateDevs(devs, metaById) {
  const errors = [];
  if (devs === null || typeof devs !== 'object' || Array.isArray(devs)) return [{ id: '', message: 'источники снимков повреждены' }];
  for (const [id, v] of Object.entries(devs)) {
    if (v !== 'raw') errors.push({ id, message: 'неверный источник снимка' });
    else if (metaById && metaById.has(id) && !canDevelop(metaById.get(id))) errors.push({ id, message: 'проявка у файла не из NEF' });
  }
  return errors;
}

// Параметры LibRaw (§45.4): баланс белого камеры, sRGB, 8 бит, качество AHD; на экран — половинный размер.
export const rawSettings = (half) => ({ useCameraWb: true, outputColor: 1, outputBps: 8, userQual: 3, halfSize: !!half, noAutoBright: false });

// Тип сбоя по тексту ошибки: 'cancel' | 'memory' | 'module' | 'unsupported'.
export function devErrorKind(err) {
  const t = `${err?.name ?? ''} ${err?.message ?? err ?? ''}`.toLowerCase();
  if (err?.cancelled || /disposed|cancel/.test(t)) return 'cancel';
  if (/memory|alloc|rangeerror|oom|abort\(/.test(t)) return 'memory';
  if (/failed to fetch|import|module|worker|networkerror|load failed|404/.test(t)) return 'module';
  return 'unsupported';
}

export function devMessage(kind, name = '') {
  const n = name ? `${name}: ` : '';
  if (kind === 'module') return 'Проявка недоступна: не загрузился модуль. Используется снимок камеры';
  if (kind === 'memory') return `${n}не хватило памяти, взят снимок камеры`;
  return `${n}проявка не получилась (камера или сжатие не поддерживаются). Взят снимок камеры`;
}

// Итог экспорта: сколько фото из NEF ушло без проявки (память, сбой).
export const devExportNote = (n) => (n ? `${n} фото из NEF проявлено не полностью: взят снимок камеры` : '');

// RGB 8 бит (по 3 байта) → RGBA для ImageData.
export function rgbToRgba(rgb, pixels) {
  const out = new Uint8ClampedArray(pixels * 4);
  for (let i = 0, j = 0; i < pixels * 3; i += 3, j += 4) { out[j] = rgb[i]; out[j + 1] = rgb[i + 1]; out[j + 2] = rgb[i + 2]; out[j + 3] = 255; }
  return out;
}
