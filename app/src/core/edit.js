// Правки разворота, которые вызывает интерфейс: каждая принимает проект и возвращает новый (старый не меняется)
// вместе со списком освобождённых фото. Сетку и её правила ведёт grid.js; здесь только привязка к развороту.

import { workArea } from './profile.js';
import { cellRects, PRESETS, applyPreset, applyShape, setContent, movePhoto, validateGrid, findCell, fillRegion, mergeCells, moveBorder, removeCell, compact, regionOfCell, splitAtFold, PAGE_REGIONS, MIN_CELL_MM } from './grid.js';
import { LIMITS, isHalfStep } from './project.js';
import { normalizeText, textId } from './text.js';

const fail = (code, message) => ({ ok: false, code, message });

export function gridCtx(profile, spread) {
  const a = workArea(profile, spread.marginMm);
  return { sizeMm: [a.w, a.h], minMm: MIN_CELL_MM, mode: spread.gridMode };
}

function touch(p, now) {
  p.revision += 1;
  p.updatedAt = now ?? new Date().toISOString();
  return p;
}

function onSpread(project, index, fn, now) {
  if (!project.spreads[index]) return fail('range', 'Нет такого разворота');
  const p = structuredClone(project);
  const r = fn(p.spreads[index]);
  if (!r.ok) return r;
  if (r.grid) p.spreads[index].grid = r.grid;
  return { ok: true, project: touch(p, now), freed: r.freed ?? [], ...(r.switched ? { switched: 1 } : {}) };
}

// На все развороты сразу (§37): fn(sp, index) как в onSpread. Всё или ничего: если хоть один отказал, проект не меняется,
// в ответе номера отказавших (bad, с единицы) и текст. post(p) — доп. правка книги (book.*) в той же ревизии.
const listNums = (a) => (a.length <= 5 ? a.join(', ') : `${a.slice(0, 5).join(', ')} и ещё ${a.length - 5}`).replace(/, (\d+)$/, ' и $1');
function onAll(project, fn, now, post) {
  if (!project.spreads.length) return fail('empty', 'Нет разворотов');
  const p = structuredClone(project);
  const bad = [];
  let first = null;
  const freed = [];
  let switched = 0;
  p.spreads.forEach((sp, i) => {
    const r = fn(sp, i);
    if (!r.ok) { bad.push(i + 1); first ??= r; return; }
    if (r.switched) switched += 1;
    if (r.grid) sp.grid = r.grid;
    freed.push(...(r.freed ?? []));
  });
  if (bad.length) {
    const where = bad.length === 1 ? 'развороте' : 'разворотах';
    const why = first.code ?? first.reason;
    const tail = why === 'min' ? `на ${where} ${listNums(bad)} ячейки станут меньше 20 мм` : `на ${where} ${listNums(bad)}: ${first.message ?? 'так сделать нельзя'}`;
    return { ...fail(why ?? 'all', `Не получилось: ${tail}. Ничего не изменено`), bad };
  }
  post?.(p);
  return { ok: true, project: touch(p, now), freed, ...(switched ? { switched } : {}) };
}

// Поставить фото в ячейку. Фото, которое там было, возвращается в ленту (freed).
export function placePhoto(project, index, cellId, photoId, now) {
  return onSpread(project, index, (sp) => setContent(sp.grid, cellId, { photo: photoId, fit: 'cover', rot: 0 }), now);
}

export function clearCellAt(project, index, cellId, now) {
  return onSpread(project, index, (sp) => setContent(sp.grid, cellId, null), now);
}

// Готовая раскладка «на весь разворот» в режиме «По страницам» (§52): режим переключается в той же правке,
// ячейки при этом не делятся (переход pages → spread их не трогает). switched — режим поменялся.
function presetFn(profile, presetId) {
  return (sp) => {
    const wide = PRESETS.find((x) => x.id === presetId)?.spreadOnly;
    const sw = wide && sp.gridMode === 'pages';
    if (sw) sp.gridMode = 'spread';
    const r = applyPreset(sp.grid, presetId, gridCtx(profile, sp));
    return r.ok && sw ? { ...r, switched: true } : r;
  };
}

export function chooseLayout(project, profile, index, presetId, now) {
  return onSpread(project, index, presetFn(profile, presetId), now);
}

// Та же раскладка на всех разворотах (§37). Для «на весь разворот» режим сетки ставится и у книги.
export function chooseLayoutAll(project, profile, presetId, now) {
  const wide = PRESETS.find((x) => x.id === presetId)?.spreadOnly;
  return onAll(project, presetFn(profile, presetId), now, wide ? (p) => { p.book.gridMode = 'spread'; } : undefined);
}

// Своя раскладка на всех разворотах (§37).
export function chooseMyLayoutAll(project, profile, shape, now) {
  return onAll(project, (sp) => applyShape(sp.grid, shape, gridCtx(profile, sp), { check: true }), now);
}

// Своя раскладка (§32): shape = { rows, cols, cells, spreadOnly }. Размер ячеек проверяется по полям и зазору разворота.
export function chooseMyLayout(project, profile, index, shape, now) {
  return onSpread(project, index, (sp) => applyShape(sp.grid, shape, gridCtx(profile, sp), { check: true }), now);
}

const KEYS = { marginMm: LIMITS.marginMm, gapMm: LIMITS.gapMm, gutterMm: LIMITS.gutterMm };
const HALF_KEYS = new Set(['gapMm', 'gutterMm']);
const fmtMm = (x) => String(x).replace('.', ',');

// Поля или зазор разворота (мм). Поля целые, зазоры кратны 0,5. Вне диапазона, не кратно шагу
// или так, что ячейка станет меньше 20 мм, — отказ без изменений.
function spacingFn(profile, key, value) {
  const range = KEYS[key];
  if (!range) return fail('key', 'Нечего менять');
  if (!Number.isFinite(value) || value < range[0] || value > range[1]) {
    return fail('range', `От ${fmtMm(range[0])} до ${fmtMm(range[1])} мм`);
  }
  if (HALF_KEYS.has(key) ? !isHalfStep(value) : !Number.isInteger(value)) {
    return fail('step', HALF_KEYS.has(key) ? 'Шаг 0,5 мм' : 'Поля меняются целыми миллиметрами');
  }
  return { ok: true, fn: (sp) => {
    sp[key] = value;
    const problems = validateGrid(sp.grid, gridCtx(profile, sp));
    const rects = cellRects(sp.grid, workArea(profile, sp.marginMm), sp.gapMm, sp.gutterMm ?? sp.gapMm);
    const tooSmall = rects.some((r) => r.w < MIN_CELL_MM - 1e-6 || r.h < MIN_CELL_MM - 1e-6);
    return problems.length || tooSmall ? fail('min', 'Ячейки получатся меньше 20 мм') : { ok: true };
  } };
}

export function setSpacing(project, profile, index, key, value, now) {
  const c = spacingFn(profile, key, value);
  return c.ok ? onSpread(project, index, c.fn, now) : c;
}

// Поля или зазор на всех разворотах и у книги (новые развороты наследуют). Отказ на любом развороте — ничего не меняется.
export function setSpacingAll(project, profile, key, value, now) {
  const c = spacingFn(profile, key, value);
  return c.ok ? onAll(project, c.fn, now, (p) => { p.book[key] = value; }) : c;
}

// Режим сетки разворота (§36). «На весь разворот» → «по страницам» делит ячейки, пересекающие сгиб: фото остаётся слева.
// divided — сколько ячеек поделено. Не поместилось (ячейки меньше 20 мм) — отказ без изменений.
function modeFn(profile, mode, count) {
  return (sp) => {
    if (sp.gridMode === mode) return { ok: true };
    let grid = null;
    if (mode === 'pages') {
      const s = splitAtFold(sp.grid, gridCtx(profile, sp));
      if (!s.ok) return s;
      grid = s.grid; count.divided += s.divided;
    }
    sp.gridMode = mode;
    const g = grid ?? sp.grid;
    const rects = cellRects(g, workArea(profile, sp.marginMm), sp.gapMm, sp.gutterMm ?? sp.gapMm);
    const small = rects.some((x) => x.w < MIN_CELL_MM - 1e-6 || x.h < MIN_CELL_MM - 1e-6);
    if (validateGrid(g, gridCtx(profile, sp)).length || small) return fail('min', 'Ячейки получатся меньше 20 мм');
    return { ok: true, grid };
  };
}

export function setGridMode(project, profile, index, mode, now) {
  if (mode !== 'pages' && mode !== 'spread') return fail('mode', 'Нет такого режима');
  const sp0 = project.spreads[index];
  if (!sp0) return fail('range', 'Нет такого разворота');
  if (sp0.gridMode === mode) return { ok: true, project, freed: [], divided: 0, same: true };
  const count = { divided: 0 };
  const r = onSpread(project, index, modeFn(profile, mode, count), now);
  return r.ok ? { ...r, divided: count.divided } : r;
}

// Режим сетки на всех разворотах (§37); divided — сколько ячеек поделено по сгибу всего.
export function setGridModeAll(project, profile, mode, now) {
  if (mode !== 'pages' && mode !== 'spread') return fail('mode', 'Нет такого режима');
  if (!project.spreads.length) return fail('empty', 'Нет разворотов');
  if (project.spreads.every((sp) => sp.gridMode === mode)) return { ok: true, project, freed: [], divided: 0, same: true };
  const count = { divided: 0 };
  const r = onAll(project, modeFn(profile, mode, count), now, (p) => { p.book.gridMode = mode; });
  return r.ok ? { ...r, divided: count.divided } : r;
}

// Сколько раз каждое фото стоит в книге (развороты и обложка): Map(id → число).
export function usage(project) {
  const m = new Map();
  const add = (id) => m.set(id, (m.get(id) ?? 0) + 1);
  for (const s of project.spreads) {
    for (const c of s.grid.cells) if (c.content?.photo != null) add(c.content.photo);
  }
  for (const c of Object.values(project.cover?.slots ?? {})) if (c?.photo != null) add(c.photo);
  return m;
}

// Изменить содержимое ячейки с фото: at — номер разворота или 'cover' (тогда id — слот обложки), op — функция из content.js.
export function editContent(project, at, id, op, now) {
  if (at === 'cover') {
    const c = project.cover.slots?.[id];
    if (!c?.photo) return fail('no-photo', 'В ячейке нет фото');
    const p = structuredClone(project);
    p.cover.slots[id] = op(c);
    return { ok: true, project: touch(p, now), freed: [] };
  }
  return onSpread(project, at, (sp) => {
    const c = findCell(sp.grid, id);
    if (!c?.content) return fail('no-photo', 'В ячейке нет фото');
    return setContent(sp.grid, id, op(c.content));
  }, now);
}

// ---------- фон ----------
const HEX = /^#[0-9A-Fa-f]{6}$/;

// Фон одного разворота; color = null возвращает общий фон книги.
export function setSpreadBg(project, index, color, now) {
  if (color !== null && !HEX.test(color)) return fail('color', 'Цвет в формате #RRGGBB');
  return onSpread(project, index, (sp) => { sp.bg = color === null ? null : color.toUpperCase(); return { ok: true }; }, now);
}

// «Применить ко всем»: общий фон книги, собственные фоны разворотов сбрасываются.
export function setBookBg(project, color, now) {
  if (!HEX.test(color)) return fail('color', 'Цвет в формате #RRGGBB');
  const p = structuredClone(project);
  p.book.bg = color.toUpperCase();
  for (const s of p.spreads) s.bg = null;
  return { ok: true, project: touch(p, now), freed: [] };
}

// ---------- название книги ----------
// Тексты обложки, которые следуют за названием (follow), меняются вместе с ним.
export function setTitle(project, title, now) {
  const t = String(title).slice(0, LIMITS.titleLen).trim() || project.title;
  if (t === project.title) return { ok: true, project, freed: [] };
  const p = structuredClone(project);
  p.title = t;
  for (const b of Object.values(p.cover.texts ?? {})) if (b.follow) b.text = t;
  return { ok: true, project: touch(p, now), freed: [] };
}

// ---------- имя проекта (для файлов на диске, §10.1) ----------
// Хранится как введено (края без пробелов, до 60 знаков); пустое допустимо — тогда файлы называются «Фотокнига».
export function setName(project, name, now) {
  const n = String(name ?? '').slice(0, LIMITS.nameLen).trim();
  if (n === project.name) return { ok: true, project, freed: [] };
  const p = structuredClone(project);
  p.name = n;
  return { ok: true, project: touch(p, now), freed: [] };
}

// ---------- текст на развороте и на обложке ----------
// at — номер разворота или 'cover' (свободные тексты обложки лежат в cover.extra; тексты шаблона — в cover.texts).
export const SPREAD_TEXT_MAX = 20;

const listOf = (p, at) => (at === 'cover' ? (p.cover.extra ??= []) : p.spreads[at]?.texts ? p.spreads[at].texts : (p.spreads[at].texts = []));
const exists = (project, at) => (at === 'cover' ? !!project.cover : !!project.spreads[at]);

// Новый свободный текст. opts: { text, rect, font, sizePt, color, align } — что не задано, берётся по умолчанию (по центру страницы).
export function addTextAt(project, profile, at, opts = {}, now) {
  if (!exists(project, at)) return fail('range', 'Нет такого разворота');
  const list = at === 'cover' ? project.cover.extra ?? [] : project.spreads[at].texts ?? [];
  if (list.length >= SPREAD_TEXT_MAX) return fail('max', `Не больше ${SPREAD_TEXT_MAX} свободных текстов`);
  const [W, H] = at === 'cover' ? [project.cover.spineMm + profile.cover.baseMm, profile.cover.heightMm] : profile.spread.mm;
  const w = at === 'cover' ? 120 : 200;
  const h = 40;
  const rect = opts.rect ?? { x: (W - w) / 2, y: (H - h) / 2, w, h };
  const block = normalizeText({ id: textId(), text: 'Текст', font: 'Cormorant Garamond', sizePt: 36, color: '#202020', ...opts });
  block.rect = { ...rect };
  const p = structuredClone(project);
  listOf(p, at).push(block);
  return { ok: true, project: touch(p, now), freed: [], id: block.id };
}
export const addSpreadText = (project, profile, index, now) => addTextAt(project, profile, index, {}, now);

export function updateSpreadText(project, index, id, patch, now) {
  if (!exists(project, index)) return fail('range', 'Нет такого разворота');
  const p = structuredClone(project);
  const list = listOf(p, index);
  const at = list.findIndex((b) => b.id === id);
  if (at < 0) return fail('no-text', 'Текст не найден');
  const was = list[at];
  const next = normalizeText({ ...was, ...patch });
  next.rect = patch.rect ? { ...was.rect, ...patch.rect } : was.rect;
  list[at] = next;
  return { ok: true, project: touch(p, now), freed: [] };
}

export function removeSpreadText(project, index, id, now) {
  if (!exists(project, index)) return fail('range', 'Нет такого разворота');
  const p = structuredClone(project);
  const list = listOf(p, index);
  if (!list.some((b) => b.id === id)) return fail('no-text', 'Текст не найден');
  const rest = list.filter((b) => b.id !== id);
  if (index === 'cover') p.cover.extra = rest; else p.spreads[index].texts = rest;
  return { ok: true, project: touch(p, now), freed: [] };
}

// Пары шрифтов (глобальная настройка): первый — для названия обложки, второй — для остальных текстов книги.
export const FONT_PAIRS = [
  { id: 'classic', title: 'Классика', heading: 'Cormorant Garamond', body: 'Lora' },
  { id: 'magazine', title: 'Журнальная', heading: 'Playfair Display', body: 'Montserrat' },
  { id: 'script', title: 'Рукописная', heading: 'Marck Script', body: 'Jost' },
  { id: 'minimal', title: 'Минимализм', heading: 'Jost', body: 'Montserrat' },
];

// Меняет семейства шрифтов всех текстов книги: размеры, цвета и положение не трогает. Одна отмена возвращает всё.
export function applyFontPair(project, pairId, now) {
  const pair = FONT_PAIRS.find((x) => x.id === pairId);
  if (!pair) return fail('pair', 'Нет такой пары шрифтов');
  const p = structuredClone(project);
  for (const [role, b] of Object.entries(p.cover.texts ?? {})) b.font = role === 'title' ? pair.heading : pair.body;
  for (const b of p.cover.extra ?? []) b.font = pair.body;
  for (const sp of p.spreads) for (const b of sp.texts ?? []) b.font = pair.body;
  return { ok: true, project: touch(p, now), freed: [] };
}

// «Осознанно»: текст у сгиба помечен как задуманный (предупреждение W05 не показывается).
export function setAwareFold(project, index, id, on, now) {
  const sp = project.spreads[index];
  if (!sp) return fail('range', 'Нет такого разворота');
  const p = structuredClone(project);
  const set = new Set(p.spreads[index].awareFold ?? []);
  if (on) set.add(id); else set.delete(id);
  p.spreads[index].awareFold = [...set];
  return { ok: true, project: touch(p, now), freed: [] };
}

// Перенести фото между ячейками: на занятую — обмен, на пустую — переезд.
export function movePhotoAt(project, index, fromId, toId, now) {
  return onSpread(project, index, (sp) => movePhoto(sp.grid, fromId, toId), now);
}

// ---------- любая сетка ----------
// target: 'all' | 'left' | 'right' | { cell: id }. В режиме «по страницам» 'all' означает «на каждой странице».
function fillFn(profile, target, rows, cols) {
  return (sp) => {
    const ctx = gridCtx(profile, sp);
    let regions;
    if (target?.cell) {
      const c = findCell(sp.grid, target.cell);
      if (!c) return fail('no-cell', 'Ячейка не найдена');
      regions = [regionOfCell(sp.grid, c)];
    } else if (target === 'all' && sp.gridMode === 'pages') regions = [PAGE_REGIONS.left, PAGE_REGIONS.right];
    else if (PAGE_REGIONS[target]) regions = [PAGE_REGIONS[target]];
    else return fail('target', 'Нечего менять');
    let g = sp.grid;
    const freed = [];
    for (const region of regions) {
      const r = fillRegion(g, region, rows, cols, ctx);
      if (!r.ok) return r;
      g = r.grid;
      freed.push(...r.freed);
    }
    if (validateGrid(g, ctx).length) return fail('min', 'Ячейки получатся меньше 20 мм');
    return { ok: true, grid: g, freed };
  };
}

export function fillGrid(project, profile, index, target, rows, cols, now) {
  return onSpread(project, index, fillFn(profile, target, rows, cols), now);
}

// Та же сетка на всех разворотах (§37): в режиме «по страницам» на каждой странице каждого разворота.
export function fillGridAll(project, profile, rows, cols, now) {
  return onAll(project, fillFn(profile, 'all', rows, cols), now);
}

// Объединить ячейки (соседние, вместе образуют прямоугольник).
export function mergeCellsAt(project, profile, index, ids, now) {
  return onSpread(project, index, (sp) => {
    const r = mergeCells(sp.grid, ids, gridCtx(profile, sp));
    return r.ok ? { ok: true, grid: compact(r.grid), freed: r.freed } : r;
  }, now);
}

// Двигать границу b по оси axis ('v' — между столбцами, 'h' — между строками) в положение target (доля 0…1).
export function moveBorderAt(project, profile, index, axis, b, target, opts, now) {
  return onSpread(project, index, (sp) => moveBorder(sp.grid, axis, b, target, gridCtx(profile, sp), opts), now);
}

// Убрать ячейку: на её месте остаётся пустое место; фото уходит в ленту.
export function removeCellAt(project, profile, index, cellId, now) {
  return onSpread(project, index, (sp) => {
    const r = removeCell(sp.grid, cellId);
    return r.ok ? { ok: true, grid: compact(r.grid), freed: r.freed } : r;
  }, now);
}
