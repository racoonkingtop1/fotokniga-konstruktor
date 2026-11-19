// Окно «Сохранить…» (ЛОГИКА §51.12): пресеты и решения для «Копии проекта». Чистые функции: без браузера.

import { plural } from './plural.js';
import { fileSafeName } from './filename.js';

export const PRESETS = [
  { id: 'print', icon: 'print', title: 'Для печати в Фабрику', sub: 'JPG 300 dpi, проверки, паспорт заказа' },
  { id: 'screen', icon: 'image', title: 'Для экрана', sub: 'Показать родным: JPG, PNG, PDF, WebP' },
  { id: 'copy', icon: 'folder', title: 'Копия проекта', sub: 'Данные и фото одной папкой: для архива и переезда' },
  { id: 'share', icon: 'share', title: 'Поделиться', sub: 'Пакет книги для другого человека или ссылка' },
];
export const DEFAULT_PRESET = 'print';
export const presetTitle = (id) => ({ print: 'Сохранить: для печати', screen: 'Сохранить: для экрана', copy: 'Сохранить: копия проекта', share: 'Сохранить: поделиться' }[id] ?? 'Сохранить');

export const COPY_SUFFIX = '_копия';
// Имя папки копии по умолчанию: <название книги>_копия.
export const copyName = (title) => `${String(title ?? '').trim() || 'Фотокнига'}${COPY_SUFFIX}`;

// Что делать с папкой, выбранной для копии (§51.12.3).
//  found: подпапка с нужным именем есть; isHome: это папка самого проекта;
//  pkg: { ok, book } — результат чтения пакет.json в ней; bookFile — файл книги, который записали бы мы.
// 'home' — нельзя; 'ask' — спросить «Обновить существующую / Сделать новую»; 'new' — создать под свободным именем.
export function copyDecision({ found, isHome = false, pkg = null, bookFile }) {
  if (isHome) return 'home';
  if (found && pkg?.ok && pkg.book === bookFile) return 'ask';
  return 'new';
}

// Сколько файлов войдёт и сколько без файлов: по списку ключей и признаку «файл есть».
export function copyScope(ids, has, sizeOf) {
  let ok = 0, miss = 0, bytes = 0;
  for (const id of ids) { if (has(id)) { ok++; bytes += sizeOf(id) || 0; } else miss++; }
  return { ok, miss, bytes };
}

const photos = (n) => `${n} ${plural(n, 'фото', 'фото', 'фото')}`;

// Итог записи копии: r — ответ дома (create/save): { ok, nothing?, wrote:{photos, book}, lost?, folder? }; mode: 'create' | 'update'.
export function copyOutcome(r, mode) {
  if (!r.ok) {
    if (r.code === 'stopped') return { kind: 'warn', text: mode === 'create' ? 'Остановлено. Папка не создана' : 'Остановлено. Копия осталась прежней' };
    if (r.code === 'space') return { kind: 'bad', text: mode === 'create' ? 'Не хватило места на диске. Копия не создана' : 'Не хватило места на диске. Копия осталась прежней' };
    if (r.code === 'access') return { kind: 'bad', text: 'Нет доступа к папке. Копия не создана' };
    return { kind: 'bad', text: mode === 'create' ? 'Не удалось записать копию. Папка не создана' : 'Не удалось обновить копию. Она осталась прежней' };
  }
  const lost = r.lost ? `. Для ${photos(r.lost)} нет файлов: в копию они не вошли` : '';
  const kind = r.lost ? 'warn' : 'ok';
  if (mode === 'create') return { kind, text: `Копия создана: папка «${r.folder}», ${photos(r.wrote.photos)}${lost}` };
  if (r.nothing) return { kind, text: `Копия «${r.folder}» уже актуальна: ничего не изменилось${lost}` };
  const parts = [];
  if (r.wrote.photos) parts.push(`новых фото: ${r.wrote.photos}`);
  if (r.wrote.book) parts.push('книга записана');
  return { kind, text: `Копия обновлена: ${parts.join(', ') || 'список фото обновлён'}${lost}` };
}

// Подпапка копии внутри выбранной: то же имя, что получил бы create.
export const copyFolderOf = (rawName) => fileSafeName(rawName);

// Этап Б0 (§51.2): облако без кода — папка внутри программы «Яндекс Диск» на компьютере.
export const DRIVE_TIP = 'Совет: выберите папку внутри «Яндекс Диск» на вашем компьютере, тогда проект появится в облаке сам';
