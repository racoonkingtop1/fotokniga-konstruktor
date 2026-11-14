// Снимки проекта (ЛОГИКА §25): состав записи, имена, пределы, сравнение «сейчас → в снимке». Чистые функции: IndexedDB и окна — в слое интерфейса.

import { plural } from './plural.js';

export const LIMITS = { manual: 20, auto: 5, name: 40 };
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const two = (n) => String(n).padStart(2, '0');

// «14 ноя, 15:20»
export function whenShort(at) {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export const fmtLabel = (format) => String(format ?? '').replace('x', '×');
export const defaultName = (at) => `Снимок ${whenShort(at)}`;

// Имя авто-снимка по поводу: { kind: 'format', label } | { kind: 'spread', n } | { kind: 'restore', name }.
export function reasonName(r) {
  if (r.kind === 'format') return `До смены формата на ${r.label}`;
  if (r.kind === 'spread') return `До удаления разворота ${r.n}`;
  if (r.kind === 'build') return 'До автосборки';
  if (r.kind === 'restore') return `До возврата к «${r.name}»`.slice(0, LIMITS.name + 8);
  return 'Снимок';
}

// Имя, введённое человеком: пробелы по краям убираются, до 40 знаков, пустое заменяется именем по умолчанию.
export function cleanName(raw, at) {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.name).trim();
  return s || defaultName(at);
}

// Сериализация для сравнения «книга не отличается от снимка»: счётчик правок не считается.
export const fingerprint = (project) => JSON.stringify({ ...project, revision: 0 });

let seq = 0;
export const newSnapId = (at) => `s${at.toString(36)}${(seq++).toString(36)}`;

// Запись снимка. Проект копируется целиком, фото-файлы не входят (только ключи).
export function makeSnapshot({ project, bookId, at, name, auto = false, reason = '', thumb = null }) {
  return {
    id: newSnapId(at), bookId, at,
    name: auto ? name : cleanName(name, at), auto: !!auto, reason,
    spreads: project.spreads.length, format: project.format,
    project: structuredClone(project),
    ...(thumb ? { thumb } : {}),   // миниатюра первого разворота (jpeg data-URL, несколько КБ)
  };
}

// Новые сверху; при равном времени новее тот, кто записан позже (по id).
export const sortSnaps = (list) => [...list].sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));

export const counts = (list) => ({ manual: list.filter((x) => !x.auto).length, auto: list.filter((x) => x.auto).length });

// Запись читаема: есть всё нужное для строки списка и для возврата. Иначе строка «Снимок повреждён».
export function isReadable(x) {
  return !!x && typeof x.id === 'string' && Number.isFinite(x.at) && typeof x.name === 'string'
    && !!x.project && typeof x.project === 'object' && Array.isArray(x.project.spreads) && typeof x.project.format === 'string';
}

// Что делать при сохранении нового: { ok, drop: [id] } | { ok: false, code: 'limit' | 'dup', dup? }.
// list — снимки этой книги (любой порядок), snap — новый. Авто сверх предела вытесняет самый старый авто.
export function planSave(list, snap) {
  const sorted = sortSnaps(list.filter(isReadable));
  const last = sorted[0];
  if (last && fingerprint(last.project) === fingerprint(snap.project)) return { ok: false, code: 'dup', dup: last };
  const c = counts(list);
  if (!snap.auto) return c.manual >= LIMITS.manual ? { ok: false, code: 'limit' } : { ok: true, drop: [] };
  const autos = sorted.filter((x) => x.auto).reverse();   // старые первыми
  const over = Math.max(0, c.auto + 1 - LIMITS.auto);
  return { ok: true, drop: autos.slice(0, over).map((x) => x.id) };
}

// Подпись строки: «14 ноя, 15:20 · 14 разворотов · 25×25».
export const metaLine = (x) => `${whenShort(x.at)} · ${x.spreads} ${plural(x.spreads, 'разворот', 'разворота', 'разворотов')} · ${fmtLabel(x.format)}`;

const photosIn = (p) => {
  let n = 0;
  for (const sp of p.spreads) for (const c of sp.grid?.cells ?? []) if (c.content?.photo != null) n += 1;
  for (const c of Object.values(p.cover?.slots ?? {})) if (c?.photo != null) n += 1;
  return n;
};
const textsIn = (p) => (p.spreads.reduce((n, sp) => n + (sp.texts?.length ?? 0), 0)) + Object.keys(p.cover?.texts ?? {}).length;

// Таблица окна «Вернуться»: строки [название, сейчас, в снимке, различается].
export function compare(current, snap) {
  const p = snap.project;
  const rows = [
    ['Разворотов', String(current.spreads.length), String(p.spreads.length)],
    ['Формат', fmtLabel(current.format), fmtLabel(p.format)],
    ['Корешок', `${current.cover?.spineMm ?? '—'} мм`, `${p.cover?.spineMm ?? '—'} мм`],
    ['Фото в ячейках', String(photosIn(current)), String(photosIn(p))],
    ['Тексты', String(textsIn(current)), String(textsIn(p))],
  ];
  return rows.map(([k, a, b]) => ({ name: k, now: a, then: b, changed: a !== b }));
}

// Сколько фото снимка сейчас не в ленте (§5.3 «Фото не найдены»). has(id) — есть ли фото в ленте.
export function missingPhotos(project, has) {
  const ids = new Set();
  for (const sp of project.spreads) for (const c of sp.grid?.cells ?? []) if (c.content?.photo != null) ids.add(c.content.photo);
  for (const c of Object.values(project.cover?.slots ?? {})) if (c?.photo != null) ids.add(c.photo);
  let n = 0;
  for (const id of ids) if (!has(id)) n += 1;
  return n;
}

// Сообщение о неудаче авто-снимка к выполненному действию (§25.5). code: 'quota' | 'fail'.
export const autoFailText = (code) => (code === 'quota' ? 'Снимок перед этим не сохранён: не хватает места' : 'Снимок перед этим не сохранён');
