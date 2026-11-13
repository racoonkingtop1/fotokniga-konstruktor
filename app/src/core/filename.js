// Имя файла из того, что ввёл человек (ЛОГИКА §10.1). Одна функция на все пути: подпапка, ZIP, JPG, файл проекта.
// Чистая функция: расширения добавляет вызывающий после очистки.

export const NAME_MAX = 60;
export const NAME_FALLBACK = 'Фотокнига';

const RESERVED = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
// Недопустимые в Windows, управляющие (в том числе C1), невидимые и переключатели направления письма, селекторы начертания, знаки вне основной плоскости (эмодзи).
const BAD = /[\\/:*?"<>|\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩︀-️﻿]|[\u{10000}-\u{10ffff}]/gu;

// ГОСТ 7.79, система Б; мягкий и твёрдый знаки опускаются.
const TR = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'c', ч: 'ch', ш: 'sh', щ: 'shh', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};
const translit = (s) => [...s].map((ch) => {
  const low = ch.toLowerCase();
  if (!(low in TR)) return ch;
  const t = TR[low];
  return ch === low ? t : t.charAt(0).toUpperCase() + t.slice(1);
}).join('');

const trim = (s) => s.replace(/_+/g, '_').replace(/^[_. ]+|[_. ]+$/g, '');

// Правила §10.1 по порядку. opts.translit — латиница вместо кириллицы (включается профилем, если Фабрика потребует).
export function fileSafeName(raw, { translit: lat = false } = {}) {
  let s = String(raw ?? '').normalize('NFC');
  if (lat) s = translit(s);
  s = s.replace(/[«»]/g, '').replace(/[—–]/g, '-');
  s = s.replace(BAD, '_').replace(/\s/g, '_');
  if (lat) s = s.replace(/[^\x20-\x7e]/g, '_');
  s = trim(trim(s).slice(0, NAME_MAX));
  if (!s) return NAME_FALLBACK;
  const dot = s.indexOf('.');
  const head = dot < 0 ? s : s.slice(0, dot);
  if (RESERVED.test(head)) s = `${head}_${dot < 0 ? '' : s.slice(dot)}`;
  return s;
}

// Что изменилось при очистке (коды для подсказки): space, chars, translit, cut. Пустой список — имя осталось как есть.
export function nameChanges(raw, opts) {
  const text = String(raw ?? '');
  if (fileSafeName(text, opts) === text) return [];
  const why = [];
  if (/\s/.test(text)) why.push('space');
  if (/[\\/:*?"<>|]/.test(text)) why.push('chars');
  if (opts?.translit && /[а-яё]/i.test(text)) why.push('translit');
  if (text.normalize('NFC').length > NAME_MAX) why.push('cut');
  return why;
}
