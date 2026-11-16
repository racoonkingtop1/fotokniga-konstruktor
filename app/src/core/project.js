// Проект книги: создание, число разворотов и корешок, проверка схемы, миграции.

import { spineMm, spreadRange, coverWidthDeltaPx, workArea } from './profile.js';
import { emptyGrid, validateGrid, MIN_CELL_MM } from './grid.js';
import { defaultCover, templateOf } from './cover.js';
import { FONTS, LIMITS as TEXT_LIMITS, textId } from './text.js';
import { validateColor, normalize as normalizeColor } from './color.js';
import { TILT } from './tilt.js';
import { validateDevs } from './rawdev.js';

export const SCHEMA = 6;
export const APP_ID = 'fotokniga';
export const LAYERS = ['none', '1mm', '2mm'];
export const DEFAULTS = { title: 'Новая фотокнига', layer: 'none', spreads: 16, bg: '#FFFFFF', marginMm: 0, gapMm: 1, gutterMm: 1, gridMode: 'pages' };
export const LIMITS = { marginMm: [0, 30], gapMm: [0, 20], gutterMm: [0, 20], titleLen: 80, nameLen: 60, photoIdLen: 200 };
// Зазоры кратны 0,5 мм (поля остаются целыми, как в макетах).
export const GAP_STEP = 0.5;
export const isHalfStep = (x) => Number.isFinite(x) && Math.abs(x * 2 - Math.round(x * 2)) < 1e-9;

let counter = 0;
const uid = (p) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;

function newSpread(book) {
  return { id: uid('s'), bg: null, marginMm: book.marginMm, gapMm: book.gapMm, gutterMm: book.gutterMm, gridMode: book.gridMode, grid: emptyGrid(), texts: [], awareFold: [] };
}

// Новая книга. Возвращает { ok, project } либо { ok: false, ... } из spineMm.
export function createProject(profile, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const spine = spineMm(profile, o.layer, o.spreads);
  if (!spine.ok) return spine;
  const now = opts.now ?? new Date().toISOString();
  const book = { bg: o.bg, marginMm: o.marginMm, gapMm: o.gapMm, gutterMm: o.gutterMm, gridMode: o.gridMode };
  return {
    ok: true,
    project: {
      app: APP_ID,
      schema: SCHEMA,
      id: opts.id ?? uid('p'),
      title: String(o.title).slice(0, LIMITS.titleLen),
      ...(opts.name === undefined ? {} : { name: String(opts.name).slice(0, LIMITS.nameLen) }),
      createdAt: now,
      updatedAt: now,
      revision: 0,
      profile: { id: profile.id, version: profile.version },
      format: profile.format,
      layer: o.layer,
      book,
      spreads: Array.from({ length: o.spreads }, () => newSpread(book)),
      cover: defaultCover('v7', spine.mm, { title: String(o.title).slice(0, LIMITS.titleLen), year: String(new Date(now).getFullYear()) }),
      photos: [],
    },
  };
}

// ---------- правила Фабрики изменились (§3, §36) ----------
// Книга создана по другой версии профиля того же формата.
export function profileDrift(project, profile) {
  return !!project.profile && project.profile.id === profile.id && project.profile.version !== profile.version;
}

// «Пересчитать»: корешок и версия профиля по текущим правилам. Нет значения в таблице — отказ без изменений.
export function applyProfileUpdate(project, profile, now) {
  const spine = spineMm(profile, project.layer, project.spreads.length);
  if (!spine.ok) return spine;
  const p = structuredClone(project);
  p.profile = { id: profile.id, version: profile.version };
  p.cover.spineMm = spine.mm;
  p.revision += 1;
  p.updatedAt = now ?? new Date().toISOString();
  return { ok: true, project: p, spineFrom: project.cover.spineMm, spineTo: spine.mm };
}

// ---------- число разворотов и корешок ----------
// План смены без применения: нужен диалог, только если корешок меняется.
export function planSpreadCount(project, profile, count, layer = project.layer) {
  const next = spineMm(profile, layer, count);
  if (!next.ok) return next;
  const from = project.cover.spineMm;
  return {
    ok: true,
    spineFrom: from,
    spineTo: next.mm,
    spineChanges: from !== next.mm,
    deltaPx: from !== next.mm ? coverWidthDeltaPx(profile, from, next.mm) : 0,
  };
}

// Добавить разворот (в конец или на место index). Корешок обновляется в той же операции.
export function addSpread(project, profile, index = project.spreads.length) {
  const plan = planSpreadCount(project, profile, project.spreads.length + 1);
  if (!plan.ok) return plan;
  const p = structuredClone(project);
  p.spreads.splice(index, 0, newSpread(p.book));
  p.cover.spineMm = plan.spineTo;
  return { ok: true, project: p, plan, freed: [] };
}

// Дублировать разворот: копия встаёт сразу после него, содержимое то же (фото могут стоять в книге несколько раз),
// у копии новые id разворота и текстов. Число разворотов и корешок проверяются как при добавлении.
export function duplicateSpread(project, profile, index) {
  if (!Number.isInteger(index) || index < 0 || index >= project.spreads.length) return { ok: false, code: 'range', message: 'Нет такого разворота' };
  const plan = planSpreadCount(project, profile, project.spreads.length + 1);
  if (!plan.ok) return plan;
  const p = structuredClone(project);
  const copy = structuredClone(p.spreads[index]);
  copy.id = uid('s');
  const idMap = new Map();
  copy.texts = (copy.texts ?? []).map((t) => { const id = textId(); idMap.set(t.id, id); return { ...t, id }; });
  copy.awareFold = (copy.awareFold ?? []).map((id) => idMap.get(id)).filter(Boolean);
  p.spreads.splice(index + 1, 0, copy);
  p.cover.spineMm = plan.spineTo;
  return { ok: true, project: p, plan, freed: [], index: index + 1 };
}

// Удалить разворот: фото его ячеек возвращаются в ленту (freed).
export function removeSpread(project, profile, index) {
  if (index < 0 || index >= project.spreads.length) return { ok: false, code: 'range', message: 'Нет такого разворота' };
  const range = spreadRange(profile, project.layer);
  if (project.spreads.length - 1 < range.min) {
    return { ok: false, code: 'min', message: `Минимум ${range.min} ${range.min === 1 ? 'разворот' : 'разворота'} для этой прослойки` };
  }
  const plan = planSpreadCount(project, profile, project.spreads.length - 1);
  if (!plan.ok) return plan;
  const p = structuredClone(project);
  const [removed] = p.spreads.splice(index, 1);
  p.cover.spineMm = plan.spineTo;
  const freed = removed.grid.cells.filter((c) => c.content && c.content.photo != null).map((c) => c.content.photo);
  return { ok: true, project: p, plan, freed };
}

// Перенести разворот с места from на место to (ЛОГИКА §21.6). Меняется только порядок: содержимое, id, корешок, обложка остаются.
export function moveSpread(project, from, to) {
  const n = project.spreads.length;
  const ok = (i) => Number.isInteger(i) && i >= 0 && i < n;
  if (!ok(from) || !ok(to)) return { ok: false, code: 'range', message: 'Нет такого места' };
  if (from === to) return { ok: false, code: 'same', message: 'Разворот остался на месте' };
  const p = structuredClone(project);
  const [sp] = p.spreads.splice(from, 1);
  p.spreads.splice(to, 0, sp);
  return { ok: true, project: p, from, to };
}

// Смена прослойки. Если число разворотов вне нового диапазона — ничего не удаляем, сообщаем предел.
export function changeLayer(project, profile, layer) {
  const range = spreadRange(profile, layer);
  if (!range) return { ok: false, code: 'PROFILE', message: 'Неизвестная прослойка' };
  const n = project.spreads.length;
  if (n < range.min || n > range.max) {
    return { ok: false, code: 'P02', message: `Для этой прослойки можно от ${range.min} до ${range.max} разворотов`, range, excess: Math.max(0, n - range.max) };
  }
  const plan = planSpreadCount(project, profile, n, layer);
  if (!plan.ok) return plan;
  const p = structuredClone(project);
  p.layer = layer;
  p.cover.spineMm = plan.spineTo;
  return { ok: true, project: p, plan };
}

// ---------- проверка схемы ----------
const HEX = /^#[0-9A-Fa-f]{6}$/;
const FITS = ['cover', 'contain'];
const ROTS = [0, 90, 180, 270];
const GRID_MODES = ['pages', 'spread'];
const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const inRange = (x, [lo, hi]) => finite(x) && x >= lo && x <= hi;
function checkGap(x, range, path, bad) {
  if (!inRange(x, range)) bad(path, 'число вне диапазона');
  else if (!isHalfStep(x)) bad(path, 'число не кратно 0,5 мм');
}

// Возвращает { ok, errors: [{ path: [...], message }] }; человеку путь показывает pathText.
export function validateProject(obj, profile) {
  const errors = [];
  const bad = (path, message) => errors.push({ path, message });
  const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  if (!isObj(obj)) { bad([], 'это не проект'); return { ok: false, errors }; }
  if (obj.app !== APP_ID) bad(['app'], 'это не файл фотокниги');
  if (!Number.isInteger(obj.schema)) bad(['schema'], 'нет версии схемы');
  if (typeof obj.title !== 'string' || obj.title.length > LIMITS.titleLen) bad(['title'], 'название длиннее 80 знаков или не строка');
  if (obj.name !== undefined && (typeof obj.name !== 'string' || obj.name.length > LIMITS.nameLen)) bad(['name'], 'имя проекта длиннее 60 знаков или не строка');
  if (!LAYERS.includes(obj.layer)) bad(['layer'], 'неизвестная прослойка');
  if (profile && obj.format !== profile.format) bad(['format'], 'формат книги не совпадает с профилем');
  if (!isObj(obj.book)) bad(['book'], 'нет настроек книги');
  else {
    if (!HEX.test(obj.book.bg ?? '')) bad(['book', 'bg'], 'цвет не в формате #RRGGBB');
    if (!inRange(obj.book.marginMm, LIMITS.marginMm)) bad(['book', 'marginMm'], 'число вне диапазона');
    checkGap(obj.book.gapMm, LIMITS.gapMm, ['book', 'gapMm'], bad);
    checkGap(obj.book.gutterMm, LIMITS.gutterMm, ['book', 'gutterMm'], bad);
    if (!GRID_MODES.includes(obj.book.gridMode)) bad(['book', 'gridMode'], 'неизвестный режим сетки');
  }
  if (!Array.isArray(obj.spreads) || obj.spreads.length < 1 || obj.spreads.length > 40) bad(['spreads'], 'разворотов должно быть от 1 до 40');
  else obj.spreads.forEach((s, i) => validateSpread(s, i, profile, bad, isObj));
  if (!isObj(obj.cover) || !finite(obj.cover.spineMm)) bad(['cover', 'spineMm'], 'нет корешка обложки');
  else validateCover(obj.cover, bad, isObj);
  if (!Array.isArray(obj.photos)) bad(['photos'], 'нет списка фото');
  if (obj.colors !== undefined) {
    if (!isObj(obj.colors)) bad(['colors'], 'правки цвета повреждены');
    else for (const [id, v] of Object.entries(obj.colors)) for (const e of validateColor(v)) bad(['colors', id, ...(e.key ? [e.key] : [])], e.message);
  }
  if (obj.devs !== undefined) {
    const meta = new Map((Array.isArray(obj.photos) ? obj.photos : []).map((p) => [p?.id, p]));
    for (const e of validateDevs(obj.devs, meta)) bad(['devs', ...(e.id ? [e.id] : [])], e.message);
  }
  return { ok: errors.length === 0, errors };
}

function validateText(b, path, bad, isObj) {
  if (!isObj(b) || typeof b.text !== 'string' || b.text.length > TEXT_LIMITS.len) return bad(path, 'текст длиннее 500 знаков или не строка');
  if (!FONTS.some((f) => f.id === b.font)) bad([...path, 'font'], 'неизвестный шрифт');
  if (!inRange(b.sizePt, TEXT_LIMITS.sizePt)) bad([...path, 'sizePt'], 'размер вне диапазона 6…200 pt');
  if (!inRange(b.line, TEXT_LIMITS.line)) bad([...path, 'line'], 'межстрочный вне диапазона 0,8…2');
  if (!inRange(b.tracking, TEXT_LIMITS.tracking)) bad([...path, 'tracking'], 'трекинг вне диапазона −50…500');
  if (!HEX.test(b.color ?? '')) bad([...path, 'color'], 'цвет не в формате #RRGGBB');
}

function validateCover(c, bad, isObj) {
  const tpl = templateOf(c.template);
  if (!tpl) return bad(['cover', 'template'], 'неизвестный шаблон обложки');
  if (!HEX.test(c.bg ?? '')) bad(['cover', 'bg'], 'цвет не в формате #RRGGBB');
  if (c.plate !== undefined && !HEX.test(c.plate)) bad(['cover', 'plate'], 'цвет не в формате #RRGGBB');
  for (const [slot, content] of Object.entries(c.slots ?? {})) {
    if (!tpl.slots.includes(slot)) bad(['cover', 'slots', slot], 'нет такой зоны фото в шаблоне');
    else validateContent(content, ['cover', 'slots', slot], bad, isObj);
  }
  for (const [role, b] of Object.entries(c.texts ?? {})) validateText(b, ['cover', 'texts', role], bad, isObj);
  (c.extra ?? []).forEach((b, k) => validateText(b, ['cover', 'extra', k], bad, isObj));
}

function validateSpread(s, i, profile, bad, isObj) {
  const at = (...rest) => ['spreads', i, ...rest];
  if (!isObj(s)) return bad(at(), 'разворот не объект');
  (s.texts ?? []).forEach((b, k) => validateText(b, at('texts', k), bad, isObj));
  if (s.bg !== null && !HEX.test(s.bg ?? '')) bad(at('bg'), 'цвет не в формате #RRGGBB');
  if (!inRange(s.marginMm, LIMITS.marginMm)) bad(at('marginMm'), 'число вне диапазона');
  checkGap(s.gapMm, LIMITS.gapMm, at('gapMm'), bad);
  checkGap(s.gutterMm, LIMITS.gutterMm, at('gutterMm'), bad);
  if (!GRID_MODES.includes(s.gridMode)) bad(at('gridMode'), 'неизвестный режим сетки');
  const g = s.grid;
  if (!isObj(g) || !Array.isArray(g.rows) || !Array.isArray(g.cols) || !Array.isArray(g.cells)) return bad(at('grid'), 'сетка повреждена');
  if (![...g.rows, ...g.cols].every(finite)) return bad(at('grid'), 'в долях дорожек не число');
  const cellsOk = g.cells.every((c, k) => {
    const ok = isObj(c) && [c.r, c.c, c.rs, c.cs].every(Number.isInteger);
    if (!ok) bad(at('grid', 'cells', k), 'ячейка повреждена');
    return ok;
  });
  g.cells.forEach((c, k) => { if (isObj(c) && c.content) validateContent(c.content, at('grid', 'cells', k), bad, isObj); });
  if (cellsOk && profile && inRange(s.marginMm, LIMITS.marginMm)) {
    const a = workArea(profile, s.marginMm);
    const problems = validateGrid(g, { sizeMm: [a.w, a.h], minMm: MIN_CELL_MM, mode: s.gridMode });
    for (const m of problems) bad(at('grid'), m);
  }
}

function validateContent(c, path, bad, isObj) {
  if (!isObj(c) || typeof c.photo !== 'string' || c.photo.length === 0 || c.photo.length > LIMITS.photoIdLen) return bad([...path, 'photo'], 'нет ключа фото');
  if (c.fit !== undefined && !FITS.includes(c.fit)) bad([...path, 'fit'], 'неизвестная подгонка');
  if (c.rot !== undefined && !ROTS.includes(c.rot)) bad([...path, 'rot'], 'поворот только 0/90/180/270');
  if (c.tilt !== undefined && (!inRange(c.tilt, TILT) || Math.abs(c.tilt * 10 - Math.round(c.tilt * 10)) > 1e-6)) bad([...path, 'наклон'], 'число вне диапазона');
  if (c.crop !== undefined) {
    const k = c.crop;
    if (!isObj(k) || !inRange(k.zoom, [1, 4])) bad([...path, 'кадр'], 'число вне диапазона');
    else if (!inRange(k.cx, [0, 1]) || !inRange(k.cy, [0, 1])) bad([...path, 'кадр'], 'число вне диапазона');
  }
  if (c.focus != null && (!inRange(c.focus.x, [0, 1]) || !inRange(c.focus.y, [0, 1]))) bad([...path, 'фокус'], 'число вне диапазона');
}

// Правка цвета фото (§40): одна запись на фото, нули не пишутся; пустая запись удаляется. Возвращает новый проект.
export function setPhotoColor(project, photoId, values) {
  const p = structuredClone(project);
  const n = normalizeColor(values);
  const colors = { ...(p.colors ?? {}) };
  if (Object.keys(n).length) colors[photoId] = n; else delete colors[photoId];
  if (Object.keys(colors).length) p.colors = colors; else delete p.colors;
  return p;
}
export const colorOf = (project, photoId) => (project.colors && project.colors[photoId]) || null;

// Путь к полю человеческим языком: «Разворот 3 → ячейка 2 → кадр: число вне диапазона».
export function pathText(err) {
  const parts = [];
  const p = err.path;
  for (let i = 0; i < p.length; i++) {
    if (p[i] === 'spreads' && typeof p[i + 1] === 'number') { parts.push(`Разворот ${p[i + 1] + 1}`); i += 1; }
    else if (p[i] === 'cells' && typeof p[i + 1] === 'number') { parts.push(`ячейка ${p[i + 1] + 1}`); i += 1; }
    else if (p[i] === 'grid') continue;
    else parts.push(String(p[i]));
  }
  return parts.length ? `${parts.join(' → ')}: ${err.message}` : err.message;
}

// ---------- миграции ----------
// MIGRATIONS[n] переводит схему n в n+1.
// 1→2 (12.11.2026): «зазор у сгиба» gutterMm = прежний gapMm, внешний вид не меняется.
// Старый зазор мог быть не кратен 0,5 (например, 0,7): округляем до ближайших 0,5, чтобы файл открылся.
const toHalf = (x) => (Number.isFinite(x) ? Math.round(x * 2) / 2 : x);
export const MIGRATIONS = {
  // 2→3 (16.11.2026): появилось поле colors (правки цвета); данные не меняются, схема поднимается, чтобы старая версия открыла такую книгу только для чтения.
  // 3→4 (16.11.2026): новые ключи цвета (wh, bl, tsh, thi, cla, vig, bw); данные не меняются.
  // 4→5 (16.11.2026): свободный поворот фото content.tilt; данные не меняются.
  // 5→6 (16.11.2026): источник снимка у NEF, поле devs (проявка RAW, §45); данные не меняются.
  5: (p) => p,
  4: (p) => p,
  3: (p) => p,
  2: (p) => p,
  1: (p) => {
    if (p.book && typeof p.book === 'object') { p.book.gapMm = toHalf(p.book.gapMm); p.book.gutterMm = p.book.gapMm; }
    for (const s of Array.isArray(p.spreads) ? p.spreads : []) {
      if (s && typeof s === 'object') { s.gapMm = toHalf(s.gapMm); s.gutterMm = s.gapMm; }
    }
    return p;
  },
};

export function migrate(obj, migrations = MIGRATIONS, current = SCHEMA) {
  if (obj === null || typeof obj !== 'object' || obj.app !== APP_ID || !Number.isInteger(obj.schema) || obj.schema < 1) {
    return { ok: false, message: 'Это не файл фотокниги или у него нет версии' };
  }
  if (obj.schema > current) return { ok: true, readOnly: true, project: obj, from: obj.schema, to: obj.schema };
  let p = structuredClone(obj);
  const from = p.schema;
  while (p.schema < current) {
    const step = migrations[p.schema];
    if (!step) return { ok: false, message: `Нет шага миграции со схемы ${p.schema}` };
    const was = p.schema;
    p = step(p);
    p.schema = was + 1;
  }
  return { ok: true, readOnly: false, project: p, from, to: current, migrated: from !== current };
}
