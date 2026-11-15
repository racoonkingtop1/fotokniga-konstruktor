// Свои раскладки (ЛОГИКА §32): форма сетки под названием. Чистые функции, без DOM и без обращения к браузеру кроме переданного хранилища.

import { PRESETS } from './grid.js';

export const LAYOUTS_KEY = 'fk-layouts';
export const LAYOUTS_MAX = 12;
export const NAME_MAX = 24;
const EPS = 1e-6;

const fail = (code, message) => ({ ok: false, code, message });
const cum = (a) => a.reduce((o, x) => (o.push(o[o.length - 1] + x), o), [0]);
const near = (a, b) => Math.abs(a - b) < EPS;

// Название: пробелы по краям убираются, внутри схлопываются.
export const cleanName = (raw) => String(raw ?? '').replace(/\s+/g, ' ').trim();
const sameName = (a, b) => a.toLocaleLowerCase('ru') === b.toLocaleLowerCase('ru');

// Форма сетки: только дорожки и ячейки в порядке чтения (§32.1).
export function shapeOf(grid) {
  const cells = [...grid.cells].sort((a, b) => a.r - b.r || a.c - b.c).map((c) => [c.r, c.c, c.rs, c.cs]);
  return { rows: [...grid.rows], cols: [...grid.cols], cells };
}

// Пригодна ли запись как форма: числа, суммы долей, ячейки внутри сетки и без пересечений.
export function validShape(s) {
  if (!s || !Array.isArray(s.rows) || !Array.isArray(s.cols) || !Array.isArray(s.cells)) return false;
  if (!s.rows.length || !s.cols.length || !s.cells.length) return false;
  if (s.rows.length > 10 || s.cols.length > 15 || s.cells.length > 150) return false;
  for (const t of [...s.rows, ...s.cols]) if (!Number.isFinite(t) || !(t > 1e-9)) return false;
  if (!near(s.rows.reduce((a, b) => a + b, 0), 1) || !near(s.cols.reduce((a, b) => a + b, 0), 1)) return false;
  const seen = new Set();
  for (const cell of s.cells) {
    if (!Array.isArray(cell) || cell.length !== 4 || !cell.every(Number.isInteger)) return false;
    const [r, c, rs, cs] = cell;
    if (r < 0 || c < 0 || rs < 1 || cs < 1 || r + rs > s.rows.length || c + cs > s.cols.length) return false;
    for (let i = r; i < r + rs; i++) for (let k = c; k < c + cs; k++) {
      if (seen.has(`${i}:${k}`)) return false;
      seen.add(`${i}:${k}`);
    }
  }
  return true;
}

export function sameShape(a, b) {
  const eq = (x, y) => x.length === y.length && x.every((v, i) => near(v, y[i]));
  return eq(a.rows, b.rows) && eq(a.cols, b.cols) && a.cells.length === b.cells.length
    && a.cells.every((c, i) => c.every((v, k) => v === b.cells[i][k]));
}

// Пересекает ли какая-то ячейка сгиб (x = 0,5): такая раскладка только «на весь разворот».
export function spreadOnly(s) {
  const p = cum(s.cols);
  return s.cells.some(([, c, , cs]) => p[c] < 0.5 - EPS && p[c + cs] > 0.5 + EPS);
}

// Чтение записи: испорченное целиком — пусто; отдельные испорченные раскладки отбрасываются; лишнее сверх лимита и повторы названий тоже.
export function parseLayouts(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const out = [];
  for (const x of data) {
    if (out.length >= LAYOUTS_MAX) break;
    if (!x || typeof x.id !== 'string' || !x.id) continue;
    const name = cleanName(x.name);
    if (!name || name.length > NAME_MAX || out.some((o) => sameName(o.name, name) || o.id === x.id)) continue;
    const shape = { rows: x.rows, cols: x.cols, cells: x.cells };
    if (!validShape(shape)) continue;
    out.push({ id: x.id, name, ...shape });
  }
  return out;
}

export const serializeLayouts = (list) => JSON.stringify(list.map(({ id, name, rows, cols, cells }) => ({ id, name, rows, cols, cells })));

// Подставляемое название «Моя раскладка N»: первое свободное N.
export function nextName(list) {
  for (let n = 1; ; n++) {
    const name = `Моя раскладка ${n}`;
    if (!list.some((x) => sameName(x.name, name))) return name;
  }
}

// Сохранить форму текущей сетки. Исходы по §32.3–32.4; list не меняется, возвращается новый.
export function addLayout(list, grid, rawName, id) {
  if (!grid?.cells?.length) return fail('empty', 'В развороте нет ячеек');
  const name = cleanName(rawName);
  if (!name) return fail('name-empty', 'Введите название');
  if (name.length > NAME_MAX) return fail('name-long', `Не длиннее ${NAME_MAX} знаков`);
  const shape = shapeOf(grid);
  const twin = PRESETS.find((p) => sameShape(p, shape)) ?? list.find((x) => sameShape(x, shape));
  if (twin) return fail('dupe', `Такая раскладка уже есть: «${twin.title ?? twin.name}»`);
  if (list.length >= LAYOUTS_MAX) return fail('limit', `Не больше ${LAYOUTS_MAX} своих раскладок. Удалите ненужную`);
  if (list.some((x) => sameName(x.name, name))) return fail('name-taken', 'Такое название уже есть');
  const item = { id, name, ...shape };
  return { ok: true, list: [...list, item], item };
}

export function removeLayout(list, id) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return fail('none', 'Такой раскладки нет');
  return { ok: true, list: list.filter((x) => x.id !== id), item: list[i], index: i };
}

// Вернуть удалённую на прежнее место (кнопка «Вернуть»).
export function restoreLayout(list, item, index) {
  if (list.length >= LAYOUTS_MAX || list.some((x) => x.id === item.id || sameName(x.name, item.name))) return fail('cannot', 'Вернуть не удалось');
  const next = [...list];
  next.splice(Math.min(Math.max(0, index), next.length), 0, item);
  return { ok: true, list: next };
}

// Хранилище: чтение и запись с исходом «не получилось» без исключений.
export function readLayouts(storage) {
  try { return parseLayouts(storage.getItem(LAYOUTS_KEY)); } catch { return []; }
}

export function writeLayouts(storage, list) {
  try { storage.setItem(LAYOUTS_KEY, serializeLayouts(list)); return true; } catch { return false; }
}

export const newLayoutId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
