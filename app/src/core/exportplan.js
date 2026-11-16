// План экспорта книги в разных форматах (ЛОГИКА §43): что сохраняем, как называются файлы, какого размера, тексты исходов.
// «Для печати» (§10) не меняется и живёт в printplan.js; здесь только окно «Экспорт…».

import { printJobs, baseName, rawNameOf } from './printplan.js';
import { coverSize } from './profile.js';
import { plural } from './plural.js';

export const SCREEN_PX = 2400;          // «Для экрана»: длинная сторона листа
export const FORMATS = ['jpg', 'png', 'pdf', 'webp'];
export const FORMAT_INFO = {
  jpg: { label: 'JPG', sub: 'Для печати и обмена', mime: 'image/jpeg', tip: 'export-jpg' },
  png: { label: 'PNG', sub: 'Без потерь, файлы большие', mime: 'image/png', tip: 'export-png' },
  pdf: { label: 'PDF', sub: 'Одним файлом, страница на лист', mime: 'application/pdf', tip: 'export-pdf' },
  webp: { label: 'WebP', sub: 'Лёгкий, для интернета', mime: 'image/webp', tip: 'export-webp' },
};
export const QUALITY = { full: { jpg: 1, webp: 0.9 }, screen: { jpg: 0.92, webp: 0.9 } };

const files = (n) => `${n} ${plural(n, 'файл', 'файла', 'файлов')}`;
const swapExt = (name, ext) => name.replace(/\.[^.]+$/, `.${ext}`);

// Нужно ли предупреждение «Фабрика принимает только JPG 300 dpi» (§43.1): всё, кроме JPG полного размера.
export const needsWarning = (format, size) => !(format === 'jpg' && size === 'full');

// opts: { scope: 'all'|'one', cur (номер разворота, -1 — обложка), format, size: 'full'|'screen', name }.
// Возвращает { ok, jobs, pdfName? }. job: { kind, index, name, width, height, wMm, hMm, dpi }.
export function exportJobs(project, profile, { scope = 'all', cur = 0, format = 'jpg', size = 'full', name = rawNameOf(project) } = {}) {
  const one = scope === 'one';
  const r = printJobs(project, profile, one ? { spreads: cur >= 0 ? [cur] : [], cover: cur < 0, name } : { spreads: 'all', cover: true, name });
  if (!r.ok) return r;
  const ext = format === 'pdf' ? 'jpg' : format;
  const jobs = r.jobs.map((j) => {
    const mm = j.kind === 'cover' ? coverSize(profile, project.cover.spineMm) : { widthMm: profile.spread.mm[0], heightMm: profile.spread.mm[1] };
    const k = size === 'screen' ? Math.min(1, SCREEN_PX / Math.max(j.width, j.height)) : 1;
    const width = Math.round(j.width * k); const height = Math.round(j.height * k);
    return { ...j, name: swapExt(j.name, ext), width, height, wMm: mm.widthMm, hMm: mm.heightMm, dpi: size === 'full' ? profile.dpi : Math.max(1, Math.round(width / (mm.widthMm / 25.4))) };
  });
  return { ok: true, jobs, ...(format === 'pdf' ? { pdfName: `${baseName(name, profile)}.pdf` } : {}) };
}

// Сводка выбора для подписи под переключателем «Что».
export function scopeNote(project, scope, cur) {
  if (scope === 'all') { const n = project.spreads.length; return `Обложка и ${n} ${plural(n, 'разворот', 'разворота', 'разворотов')}`; }
  return cur < 0 ? 'Открытая обложка' : `Разворот ${cur + 1}`;
}

// Итог по таблице §43.4. r: { code, done, total, k?, name?, index?, photo?, font?, file?, folder?, pdf? }.
export function exportOutcome(r) {
  const sheet = r.index < 0 ? 'обложку' : `лист ${r.index + 1}`;
  switch (r.code) {
    case 'ok': return { kind: 'ok', text: r.pdf ? `Сохранён ${r.file}` : `Сохранено ${files(r.total)}${r.folder ? ` в папку ${r.folder}` : ''}` };
    case 'cancel': return { kind: 'warn', text: r.pdf ? 'Остановлено. Файл PDF не создан' : `Остановлено на листе ${r.k}, готово ${files(r.done)}` };
    case 'space': return { kind: 'bad', text: r.pdf ? 'Не удалось записать PDF: не хватило места на диске' : `Не хватило места на диске. Готово ${files(r.done)}` };
    case 'access': return { kind: 'bad', text: 'Нет доступа к папке' };
    case 'write': return { kind: 'bad', text: `Не удалось записать ${r.name}: запись отклонена. Готово ${files(r.done)}` };
    case 'memory': return { kind: 'bad', text: `Лист ${r.index + 1} не удалось собрать: не хватило памяти. Выберите «Для экрана»`.replace('Лист 0', 'Обложку') };
    case 'photo': return { kind: 'bad', text: `Фото ${r.photo} стало недоступно` };
    case 'font': return { kind: 'bad', text: `Шрифт ${r.font} не загрузился` };
    case 'format': return { kind: 'bad', text: `Этот браузер не умеет ${r.label}` };
    default: return { kind: 'bad', text: `Не удалось собрать ${sheet}` };
  }
}
