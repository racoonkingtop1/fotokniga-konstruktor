// Помощники макета (ЛОГИКА §50): «Другая раскладка», «Заполнить пустые ячейки», места фото для лупы.
// Чистые функции: проект приходит снаружи, возвращается новый (старый не меняется).

import { workArea } from './profile.js';
import { PRESETS, applyShape, cellRects } from './grid.js';
import { shapeOf, sameShape, spreadOnly as shapeSpreadOnly } from './layouts.js';
import { gridCtx } from './edit.js';
import { MAX_ROWS, MAX_COLS } from './autobuild.js';

export const FILL_MAX_LOSS = 0.35;   // §50.2: пропорции фото и ячейки отличаются не больше чем в 1,4 раза

const fail = (code, message) => ({ ok: false, code, message });
const hasSize = (p) => Number.isFinite(p?.w) && Number.isFinite(p?.h) && p.w > 0 && p.h > 0;
const touch = (p, now) => { p.revision += 1; p.updatedAt = now ?? new Date().toISOString(); return p; };

// Потеря кадра одной ячейки: |ln(пропорции фото ÷ пропорции ячейки)|; без размера фото потери нет.
function cellLoss(photo, rect, rot = 0) {
  if (!hasSize(photo) || !(rect.w > 0) || !(rect.h > 0)) return 0;
  const swap = rot === 90 || rot === 270;
  const r = (swap ? photo.h / photo.w : photo.w / photo.h);
  return Math.abs(Math.log(r / (rect.w / rect.h)));
}

const equalShape = (rows, cols) => ({
  rows: Array.from({ length: rows }, () => 1 / rows),
  cols: Array.from({ length: cols }, () => 1 / cols),
  cells: Array.from({ length: rows * cols }, (_, k) => [Math.floor(k / cols), k % cols, 1, 1]),
});

// Все раскладки ровно на m ячеек: готовые, свои, равные сетки (§50.1). mine — свои раскладки { rows, cols, cells }.
function shapesFor(m, mine) {
  const out = [];
  for (const p of PRESETS) if (p.cells.length === m) out.push({ rows: p.rows, cols: p.cols, cells: p.cells, spreadOnly: p.spreadOnly, src: 0 });
  for (const x of mine ?? []) if (x?.cells?.length === m) out.push({ rows: x.rows, cols: x.cols, cells: x.cells, spreadOnly: x.spreadOnly ?? shapeSpreadOnly(x), src: 1 });
  for (let r = MAX_ROWS; r >= 1; r--) for (let c = 1; c <= MAX_COLS; c++) {
    if (r * c !== m) continue;
    const s = equalShape(r, c);
    out.push({ ...s, spreadOnly: shapeSpreadOnly(s), src: 2 });
  }
  return out;
}

// Варианты раскладки разворота: { ok, m, list: [{ grid, loss }], cur } — cur: номер текущей сетки в списке или -1.
export function layoutVariants(project, profile, index, photoOf, mine = []) {
  const sp = project.spreads[index];
  if (!sp) return fail('range', 'Нет такого разворота');
  const m = sp.grid.cells.filter((c) => c.content?.photo != null).length;
  if (!m) return fail('no-photos', 'На развороте нет фото');
  const ctx = gridCtx(profile, sp);
  const area = workArea(profile, sp.marginMm);
  const list = [];
  for (const sh of shapesFor(m, mine)) {
    if (list.some((x) => sameShape(shapeOf(x.grid), shapeOf({ rows: sh.rows, cols: sh.cols, cells: sh.cells.map(([r, c, rs, cs]) => ({ r, c, rs, cs })) })))) continue;
    const r = applyShape(sp.grid, sh, ctx, { check: true });
    if (!r.ok || r.freed.length) continue;
    const rects = cellRects(r.grid, area, sp.gapMm, sp.gutterMm ?? sp.gapMm);
    const loss = r.grid.cells.reduce((s, c, i) => s + (c.content?.photo != null ? cellLoss(photoOf?.(c.content.photo), rects[i], c.content.rot ?? 0) : 0), 0) / m;
    list.push({ grid: r.grid, loss, src: sh.src });
  }
  // меньше потеря — раньше; при равной готовые, свои, равные сетки (порядок списка сохраняется)
  const order = list.map((x, k) => [x, k]).sort((a, b) => (a[0].loss - b[0].loss > 1e-9 ? 1 : b[0].loss - a[0].loss > 1e-9 ? -1 : a[0].src - b[0].src || a[1] - b[1]));
  const sorted = order.map(([x]) => x);
  const cur = sorted.findIndex((x) => sameShape(shapeOf(x.grid), shapeOf(sp.grid)));
  return { ok: true, m, list: sorted, cur };
}

// Следующая раскладка по кругу: { ok, project, i (с единицы), k } либо отказ ('no-photos' | 'none' | 'single').
export function nextLayout(project, profile, index, photoOf, mine, now) {
  const v = layoutVariants(project, profile, index, photoOf, mine);
  if (!v.ok) return v;
  const k = v.list.length;
  if (!k) return fail('none', `Других раскладок для ${v.m} фото нет`);
  if (k === 1 && v.cur === 0) return fail('single', `Других раскладок для ${v.m} фото нет`);
  const at = v.cur < 0 ? 0 : (v.cur + 1) % k;
  const p = structuredClone(project);
  p.spreads[index].grid = v.list[at].grid;
  return { ok: true, project: touch(p, now), i: at + 1, k };
}

// Состояние кнопки для разворота: { state: 'ok' | 'no-photos' | 'none', m }.
export function relayoutState(project, profile, index, photoOf, mine) {
  const v = layoutVariants(project, profile, index, photoOf, mine);
  if (!v.ok) return { state: 'no-photos', m: 0 };
  if (!v.list.length || (v.list.length === 1 && v.cur === 0)) return { state: 'none', m: v.m };
  return { state: 'ok', m: v.m };
}

// Пустые ячейки на начатых разворотах (где уже есть хотя бы одно фото), в порядке книги и чтения.
export function emptyCells(project) {
  const out = [];
  project.spreads.forEach((sp, at) => {
    if (!sp.grid.cells.some((c) => c.content?.photo != null)) return;
    [...sp.grid.cells].sort((a, b) => a.r - b.r || a.c - b.c).forEach((c) => { if (c.content?.photo == null) out.push({ at, cellId: c.id }); });
  });
  return out;
}

// Заполнение (§50.2). queue — неиспользованные фото в порядке ленты ({ id, w, h }).
export function fillEmpty(project, profile, queue, now) {
  const todo = emptyCells(project);
  if (!todo.length) return fail('no-cells', 'Пустых ячеек нет');
  const rest = queue.filter(hasSize);
  const p = structuredClone(project);
  let filled = 0;
  for (const sp of p.spreads) {
    const mine = todo.filter((t) => p.spreads[t.at] === sp);
    if (!mine.length) continue;
    const rects = cellRects(sp.grid, workArea(profile, sp.marginMm), sp.gapMm, sp.gutterMm ?? sp.gapMm);
    for (const t of mine) {
      const ci = sp.grid.cells.findIndex((c) => c.id === t.cellId);
      const k = rest.findIndex((ph) => cellLoss(ph, rects[ci]) <= FILL_MAX_LOSS);
      if (k < 0) continue;
      sp.grid.cells[ci].content = { photo: rest[k].id, fit: 'cover', rot: 0 };
      rest.splice(k, 1);
      filled += 1;
    }
  }
  if (!filled) return { ok: false, code: 'nothing-fits', message: 'Подходящих по форме фото нет', total: todo.length, filled: 0, missed: todo.length };
  return { ok: true, project: touch(p, now), filled, total: todo.length, missed: todo.length - filled };
}

// Места фото (§50.3): ячейки разворотов по порядку (внутри по чтению), затем слоты обложки.
export function placesOf(project, photoId) {
  const out = [];
  project.spreads.forEach((sp, at) => {
    [...sp.grid.cells].sort((a, b) => a.r - b.r || a.c - b.c).forEach((c) => { if (c.content?.photo === photoId) out.push({ at, cellId: c.id }); });
  });
  for (const [slot, c] of Object.entries(project.cover?.slots ?? {})) if (c?.photo === photoId) out.push({ at: 'cover', cellId: slot });
  return out;
}

// Следующее место по кругу: cur = { at: номер разворота | 'cover', sel }. Нет совпадения — первое место не раньше текущего разворота.
export function nextPlace(places, cur) {
  if (!places.length) return null;
  const i = places.findIndex((x) => x.at === cur?.at && x.cellId === cur?.sel);
  if (i >= 0) return { ...places[(i + 1) % places.length], i: (i + 1) % places.length };
  const rank = (a) => (a === 'cover' ? Infinity : a);
  const j = places.findIndex((x) => rank(x.at) >= rank(cur?.at ?? 0));
  const at = j < 0 ? 0 : j;
  return { ...places[at], i: at };
}
