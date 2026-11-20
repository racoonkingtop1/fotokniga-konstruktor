// Открыть книгу по ссылке на папку в Яндекс.Диске (ЛОГИКА §56): разбор ссылки, адрес для конструктора, тексты, размеры. Чистые функции.

import { PUBLIC_RE } from './yandex.js';

export const YD_KEY = 'yd=';
export const BIG_BYTES = 500 * 1024 * 1024;

const NOT_LINK = 'Это не ссылка Яндекс.Диска. Вставьте адрес вида disk.yandex.ru/d/…';

// Ссылка из поля: { ok, url } | { ok:false, message }. Без сети.
export function parseYdLink(text) {
  const url = String(text ?? '').trim();
  return url.length <= 300 && PUBLIC_RE.test(url) ? { ok: true, url } : { ok: false, message: NOT_LINK };
}

// #yd=<закодированная ссылка>: null — не наша; { url } — подходит; { bad: true } — не ссылка Диска (в сеть не ходим).
export function parseYdHash(hash) {
  const h = String(hash ?? '').replace(/^#/, '');
  if (!h.startsWith(YD_KEY)) return null;
  let raw;
  try { raw = decodeURIComponent(h.slice(YD_KEY.length)); } catch { return { bad: true }; }
  const r = parseYdLink(raw);
  return r.ok ? { url: r.url } : { bad: true };
}

// Ссылка на конструктор, открывающую книгу (строка «Ссылка для конструктора» в «Поделиться»).
export const ydAppLink = (base, url) => `${String(base).replace(/#.*$/, '')}#${YD_KEY}${encodeURIComponent(url)}`;

export const YD_MSG = {
  notLink: NOT_LINK,
  stopped: 'Остановлено. Книга не открыта',
  busyNow: 'Сейчас идёт другая работа. Закончите её и откройте ссылку ещё раз',
  noProject: 'В этой папке нет проекта конструктора. Нужна ссылка на папку проекта',
  download: 'Не удалось скачать файлы по ссылке. Попробуйте ещё раз',
};

// Код ошибки клиента → { text, retry } (таблица §56.4). noDir: «или скачайте папку» только там, где есть выбор папки.
export function ydFail(code, { noDir = false } = {}) {
  switch (code) {
    case 'missing': return { text: 'Ссылка не работает: доступ закрыт или папку удалили. Попросите прислать новую', retry: false };
    case 'file': return { text: YD_MSG.noProject, retry: false };
    case 'net': case 'timeout': return { text: 'Нет связи с Яндекс.Диском. Ничего не открыто', retry: true };
    case 'limit': return { text: 'Яндекс.Диск ограничил скачивание по этой ссылке. Попробуйте позже', retry: true };
    case 'dl': return { text: noDir ? YD_MSG.download : `${YD_MSG.download} или скачайте папку с Диска и откройте её через «Открыть пакет»`, retry: true };
    default: return { text: 'Яндекс.Диск не отвечает. Повторите позже', retry: true };
  }
}

export function sizeText(bytes) {
  const f = (n, u) => `${n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ${u}`;
  return bytes >= 1073741824 ? f(bytes / 1073741824, 'ГБ') : f(Math.max(0.1, Math.round(bytes / 104857.6) / 10), 'МБ');
}

// Итог проверки для окна согласия: сколько фото из манифеста есть в папке и сколько это весит.
// listing — элементы photos/ ({name,size}); photos — манифест.photos (id → photos/имя).
export function summarize(photos, listing, maxFile) {
  const size = new Map(listing.filter((i) => !i.dir).map((i) => [i.name, i.size]));
  let count = 0, bytes = 0;
  for (const path of Object.values(photos)) {
    const n = path.slice(path.indexOf('/') + 1);
    if (!size.has(n) || size.get(n) > maxFile) continue;
    count++; bytes += size.get(n);
  }
  return { count, bytes, big: bytes > BIG_BYTES };
}
