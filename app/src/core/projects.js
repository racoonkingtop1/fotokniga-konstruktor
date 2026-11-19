// Страница «Все проекты» (ЛОГИКА §51.11): состояние карточки, поиск и сортировка, обход папок. Чистые функции: без браузера.

export const FIND_DEPTH = 3;       // сколько уровней вложенности смотрим при «Найти проекты в папке…»
export const FIND_MAX_DIRS = 500;  // и сколько папок всего

// Папки, куда не заходим: скрытые и служебные внутри проекта.
export const skipDir = (name) => {
  const n = String(name).toLowerCase();
  return n.startsWith('.') || n === 'photos' || n === '_убрано' || n === 'export';
};

// Состояние карточки. p — что узнал браузер без запроса прав:
//  { home: 'folder' | 'yandex' | 'browser', perm: 'granted' | 'prompt' | 'denied', gone, fileGone }.
// Возвращает { key, badge: [вид, подпись] | null, action: 'regain' | 'relocate' | null }.
export function cardState(rec, p = null) {
  if (rec.bad) return { key: 'bad', badge: ['bad', 'Не открыть'], action: null };
  if (rec.copy) return { key: 'copy', badge: ['info', 'Копия'], action: null };
  if (!p) return { key: 'wait', badge: null, action: null };
  if (p.home === 'folder') {
    if (p.gone) return { key: 'lost', badge: ['bad', 'Папка не найдена'], action: 'relocate' };
    if (p.perm !== 'granted') return { key: 'access', badge: ['warn', 'Нужен доступ'], action: 'regain' };
    return { key: 'ok', badge: null, action: null };
  }
  if (p.home === 'yandex') return p.perm !== 'granted' ? { key: 'cloud', badge: ['warn', 'Облако не подключено'], action: 'connect' } : rec.queued ? { key: 'queue', badge: ['warn', 'Не отправлено'], action: null } : { key: 'ok', badge: null, action: null };   // очередь отправки: §51.17.1, п. 6
  if (p.fileGone) return { key: 'nofile', badge: ['warn', 'Нет файла на диске'], action: null };
  return { key: 'ok', badge: null, action: null };
}

// Список для показа: поиск по названию (без регистра, подстрока) и сортировка.
export function viewList(list, q = '', sort = 'edit') {
  const s = String(q).trim().toLowerCase();
  const out = s ? list.filter((r) => String(r.title ?? '').toLowerCase().includes(s)) : [...list];
  if (sort === 'name') out.sort((a, b) => String(a.title ?? '').localeCompare(String(b.title ?? ''), 'ru', { numeric: true }));
  else out.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
  return out;
}

// Находки поиска: помечаем уже известные (по номеру книги); новые — те, что будут добавлены.
export function markFound(found, knownIds) {
  const seen = new Set();
  const rows = found.map((f) => {
    const dup = seen.has(f.id);
    seen.add(f.id);
    return { ...f, known: knownIds.has(f.id) || dup };
  });
  return { rows, fresh: rows.filter((r) => !r.known) };
}

// Проверка при «Указать место заново»: книга в выбранной папке — та же, что у проекта?
// found — { id, title } | null (нет проекта в папке).
export function relocateVerdict(rec, found) {
  if (!found) return { ok: false, message: 'В этой папке нет проекта. Проект — это папка с файлом пакет.json и подпапкой photos' };
  if (found.id !== rec.id) return { ok: false, message: `Это папка другого проекта: «${found.title}». Выберите папку проекта «${rec.title}»` };
  return { ok: true };
}

// Подпись формата карточки: «30×20» из «30x20».
export const fmtText = (f) => String(f ?? '').replace('x', '×');
