// Свои пресеты цвета (ЛОГИКА §46): набор чисел цвета под названием. Чистые функции, хранилище передаётся снаружи.
// Образец — «Свои раскладки» (layouts.js): та же коллекция в localStorage, те же исходы.

import { KEYS, STYLES, normalize, validateColor } from './color.js';
import { cleanName, NAME_MAX } from './layouts.js';

export const PRESETS_KEY = 'fk-color-presets';
export const PRESETS_MAX = 20;
export { NAME_MAX };

const fail = (code, message) => ({ ok: false, code, message });
const sameName = (a, b) => a.toLocaleLowerCase('ru') === b.toLocaleLowerCase('ru');
const RESERVED = ['Авто', ...STYLES.map((s) => s.label)];
const sameValues = (a, b) => {
  const x = normalize(a); const y = normalize(b); const ks = Object.keys(x);
  return ks.length === Object.keys(y).length && ks.every((k) => x[k] === y[k]);
};

// Что сохраняем: только ненулевые известные значения.
export const presetOf = (values) => normalize(values);

// Пригодна ли запись: непустой объект, ключи известные, числа в диапазоне.
export function validPreset(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const ks = Object.keys(v);
  return ks.length > 0 && ks.every((k) => KEYS.includes(k)) && validateColor(v).length === 0 && Object.keys(normalize(v)).length === ks.length;
}

// Чтение записи: испорченное целиком — пусто; плохие пресеты, повторы названий и лишнее сверх лимита отбрасываются.
export function parsePresets(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const out = [];
  for (const x of data) {
    if (out.length >= PRESETS_MAX) break;
    if (!x || typeof x.id !== 'string' || !x.id) continue;
    const name = cleanName(x.name);
    if (!name || name.length > NAME_MAX || RESERVED.some((r) => sameName(r, name)) || out.some((o) => sameName(o.name, name) || o.id === x.id)) continue;
    if (!validPreset(x.v)) continue;
    out.push({ id: x.id, name, v: { ...x.v } });
  }
  return out;
}

export const serializePresets = (list) => JSON.stringify(list.map(({ id, name, v }) => ({ id, name, v })));

// Подставляемое название «Мой пресет N»: первое свободное N.
export function nextPresetName(list) {
  for (let n = 1; ; n++) {
    const name = `Мой пресет ${n}`;
    if (!list.some((x) => sameName(x.name, name))) return name;
  }
}

// Сохранить значения фото. Исходы по §46.2 и §46.5; list не меняется, возвращается новый.
export function addPreset(list, values, rawName, id) {
  const v = presetOf(values);
  if (!Object.keys(v).length) return fail('empty', 'Сначала настройте цвет');
  const name = cleanName(rawName);
  if (!name) return fail('name-empty', 'Введите название');
  if (name.length > NAME_MAX) return fail('name-long', `Не длиннее ${NAME_MAX} знаков`);
  const twin = STYLES.find((s) => sameValues(s.v, v))?.label ?? list.find((x) => sameValues(x.v, v))?.name;
  if (twin) return fail('dupe', `Такой набор уже есть: «${twin}»`);
  if (list.length >= PRESETS_MAX) return fail('limit', `Не больше ${PRESETS_MAX} своих пресетов. Удалите ненужный`);
  if (RESERVED.some((r) => sameName(r, name)) || list.some((x) => sameName(x.name, name))) return fail('name-taken', 'Такое название уже есть');
  const item = { id, name, v };
  return { ok: true, list: [...list, item], item };
}

export function removePreset(list, id) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return fail('none', 'Такого пресета нет');
  return { ok: true, list: list.filter((x) => x.id !== id), item: list[i], index: i };
}

// Вернуть удалённый на прежнее место (кнопка «Вернуть»).
export function restorePreset(list, item, index) {
  if (list.length >= PRESETS_MAX || list.some((x) => x.id === item.id || sameName(x.name, item.name) || sameValues(x.v, item.v))) return fail('cannot', 'Вернуть не удалось');
  const next = [...list];
  next.splice(Math.min(Math.max(0, index), next.length), 0, item);
  return { ok: true, list: next };
}

// Какой свой пресет совпадает со значениями точно (id или null). skip — ключи, которые не сравниваются (флажок §48.2); пресет из одних пропущенных ключей не совпадает.
const without = (v, skip) => Object.fromEntries(Object.entries(normalize(v)).filter(([k]) => !skip.includes(k)));
export const matchPreset = (values, list, skip = []) => {
  const a = without(values, skip);
  if (!Object.keys(normalize(values)).length) return null;
  return list.find((x) => { const b = without(x.v, skip); return (!skip.length || Object.keys(b).length) && sameValues(a, b); })?.id ?? null;
};

// Хранилище: чтение и запись с исходом «не получилось» без исключений.
export function readPresets(storage) {
  try { return parsePresets(storage.getItem(PRESETS_KEY)); } catch { return []; }
}
export function writePresets(storage, list) {
  try { storage.setItem(PRESETS_KEY, serializePresets(list)); return true; } catch { return false; }
}

export const newPresetId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// Что сохранится: «6 из 15 значений» и первые значения для окна сохранения.
export function presetSummary(values, label, fmt, limit = 4) {
  const v = presetOf(values); const ks = KEYS.filter((k) => v[k] !== undefined);
  const first = ks.slice(0, limit).map((k) => `${label[k]} ${k === 'bw' ? '' : fmt(k, v[k])}`.trim());
  return { count: ks.length, total: KEYS.length, text: first.join(', ') + (ks.length > limit ? ', …' : '') };
}

/* ---------- окно «Настройки» (ЛОГИКА §48.2) ---------- */

// Значения, которые флажок «не менять экспозицию и баланс белого» оставляет у фото.
export const KEEP_KEYS = ['exp', 'temp', 'tint'];

const twinOf = (list, v, exceptId) => STYLES.find((s) => sameValues(s.v, v))?.label ?? list.find((x) => x.id !== exceptId && sameValues(x.v, v))?.name;
const nameError = (list, id, rawName) => {
  const name = cleanName(rawName);
  if (!name) return fail('name-empty', 'Введите название');
  if (name.length > NAME_MAX) return fail('name-long', `Не длиннее ${NAME_MAX} знаков`);
  if (RESERVED.some((r) => sameName(r, name)) || list.some((x) => x.id !== id && sameName(x.name, name))) return fail('name-taken', 'Такое название уже есть');
  return { ok: true, name };
};

// Переименовать: правила те же, что при сохранении; своё же название с другим регистром разрешено.
export function renamePreset(list, id, rawName) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return fail('none', 'Такого пресета нет');
  const r = nameError(list, id, rawName);
  if (!r.ok) return r;
  const item = { ...list[i], name: r.name };
  return { ok: true, list: list.map((x) => (x.id === id ? item : x)), item, before: list[i] };
}

// Заменить значения пресета числами фото. before — прежняя запись для «Вернуть».
export function replacePreset(list, id, values) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return fail('none', 'Такого пресета нет');
  const v = presetOf(values);
  if (!Object.keys(v).length) return fail('empty', 'Сначала настройте цвет');
  if (sameValues(list[i].v, v)) return fail('same', 'Значения те же, менять нечего');
  const twin = twinOf(list, v, id);
  if (twin) return fail('dupe', `Такой набор уже есть: «${twin}»`);
  const item = { ...list[i], v };
  return { ok: true, list: list.map((x) => (x.id === id ? item : x)), item, before: list[i], index: i };
}

// Вернуть прежние значения после замены.
export function unreplacePreset(list, before) {
  const i = list.findIndex((x) => x.id === before.id);
  if (i < 0 || twinOf(list, before.v, before.id)) return fail('cannot', 'Вернуть не удалось');
  return { ok: true, list: list.map((x) => (x.id === before.id ? before : x)) };
}

// Сдвиг на одну строку: dir −1 вверх, +1 вниз.
export function movePreset(list, id, dir) {
  const i = list.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return fail('edge', 'Дальше двигать некуда');
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return { ok: true, list: next };
}

// Файл переноса (§48.2): без внутренних id.
export const EXPORT_FORMAT = 'fk-color-presets';
export const IMPORT_MAX_BYTES = 200 * 1024;
export const exportPresets = (list) => JSON.stringify({ format: EXPORT_FORMAT, v: 1, items: list.map(({ name, v }) => ({ name, v })) }, null, 2);

// Загрузка: только добавляет в конец. Пропускает занятое название, набор-двойник, лишнее сверх лимита, негодные записи.
export function importPresets(list, raw, newId) {
  if (typeof raw !== 'string' || raw.length > IMPORT_MAX_BYTES) return fail('format', 'Это не файл пресетов');
  let data;
  try { data = JSON.parse(raw); } catch { return fail('format', 'Это не файл пресетов'); }
  if (!data || data.format !== EXPORT_FORMAT || data.v !== 1 || !Array.isArray(data.items)) return fail('format', 'Это не файл пресетов');
  let next = list;
  const skipped = { taken: 0, dupe: 0, limit: 0, bad: 0 };
  let added = 0;
  for (const x of data.items) {
    if (!x || typeof x.name !== 'string' || !validPreset(x.v)) { skipped.bad++; continue; }
    if (next.length >= PRESETS_MAX) { skipped.limit++; continue; }
    const r = addPreset(next, x.v, x.name, newId());
    if (r.ok) { next = r.list; added++; continue; }
    if (r.code === 'name-taken') skipped.taken++;
    else if (r.code === 'dupe') skipped.dupe++;
    else skipped.bad++;
  }
  const total = skipped.taken + skipped.dupe + skipped.limit + skipped.bad;
  const why = [[skipped.taken, 'название занято'], [skipped.dupe, 'такой набор уже есть'], [skipped.limit, `больше ${PRESETS_MAX}`], [skipped.bad, 'запись не годится']].filter(([n]) => n).map(([n, t]) => `${t} ${n}`);
  const text = `Добавлено ${added}${total ? `, пропущено ${total}: ${why.join(', ')}` : ''}`;
  return { ok: true, list: next, added, skipped, text };
}

// Какие значения встанут фото при применении пресета: с флажком экспозиция и баланс белого остаются у фото.
export function presetValues(preset, current, keep) {
  if (!keep) return { ...preset };
  const out = { ...preset };
  const cur = normalize(current);
  for (const k of KEEP_KEYS) { delete out[k]; if (cur[k] !== undefined) out[k] = cur[k]; }
  return out;
}
