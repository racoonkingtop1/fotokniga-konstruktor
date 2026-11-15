// Автосборка книги (ЛОГИКА §28): фото из ленты раскладываются по разворотам черновиком.
// Чистые функции: план (без изменений книги) и сборка. Окно и кнопка — в ui/main.js.
// Раскладка каждой страницы — равная сетка «строк × столбцов», выбранная по пропорциям фото (наименьшая потеря кадра).

import { spreadRange } from './profile.js';
import { gridCtx, usage } from './edit.js';
import { emptyGrid, fillRegion, regionOfCell, validateGrid, PAGE_REGIONS, MIN_CELL_MM } from './grid.js';
import { addSpread, planSpreadCount } from './project.js';
import { dayKey } from './photos.js';

export const MAX_ROWS = 3;
export const MAX_COLS = 4;
export const WAYS = ['empty', 'all'];
// Сколько фото на страницу; в режиме «на весь разворот» вдвое больше.
export const DENSITY = {
  roomy: { label: 'Просторно', pages: [1, 2] },
  medium: { label: 'Средне', pages: [2, 3] },
  dense: { label: 'Плотно', pages: [3, 4] },
};
export const DENSITY_KEYS = Object.keys(DENSITY);

const EPS = 1e-9;
const hasSize = (p) => Number.isFinite(p?.w) && Number.isFinite(p?.h) && p.w > 0 && p.h > 0;
const ratioOf = (p) => p.w / p.h;

// Равные сетки на m ячеек, которые помещаются в область (ячейка не меньше minMm).
function templates(m, wMm, hMm, minMm) {
  const out = [];
  for (let rows = MAX_ROWS; rows >= 1; rows--) {   // при равной потере больше строк
    for (let cols = 1; cols <= MAX_COLS; cols++) {
      if (rows * cols !== m) continue;
      if (wMm / cols < minMm - EPS || hMm / rows < minMm - EPS) continue;
      out.push({ rows, cols });
    }
  }
  return out;
}

// Потеря кадра: среднее |ln(пропорции фото ÷ пропорции ячейки)|.
function lossOf(photos, tpl, wMm, hMm) {
  const cell = (wMm / tpl.cols) / (hMm / tpl.rows);
  return photos.reduce((s, p) => s + Math.abs(Math.log(ratioOf(p) / cell)), 0) / photos.length;
}

// Лучший вариант для области из очереди с позиции at: { m, rows, cols, loss } либо null.
export function pickLayout(queue, at, wMm, hMm, range, minMm = MIN_CELL_MM) {
  const remaining = queue.length - at;
  if (remaining <= 0) return null;
  let best = null;
  const consider = (m) => {
    const group = queue.slice(at, at + m);
    for (const tpl of templates(m, wMm, hMm, minMm)) {
      const loss = lossOf(group, tpl, wMm, hMm);
      if (!best || loss < best.loss - EPS) best = { m, rows: tpl.rows, cols: tpl.cols, loss };
    }
  };
  const seen = new Set();
  for (const n of range) {
    const m = Math.min(n, remaining);
    if (seen.has(m)) continue;
    seen.add(m);
    consider(m);
  }
  // нет подходящей сетки (например, осталось 5 фото на разворот): берём ближайшее меньшее число
  for (let m = Math.min(range[range.length - 1], remaining) - 1; !best && m >= 1; m--) consider(m);
  return best;
}

// Области разворота: страницы или весь разворот.
const regionsOf = (spread) => (spread.gridMode === 'pages'
  ? [['left', PAGE_REGIONS.left], ['right', PAGE_REGIONS.right]]
  : [['all', PAGE_REGIONS.all]]);

const emptySpread = (s) => !s.grid.cells.some((c) => c.content?.photo != null);

// Что получится, ничего не меняя. opts: { way: 'empty' | 'all', density: 'roomy' | 'medium' | 'dense', byDay: bool }.
// byDay (§35): страница не смешивает дни съёмки; новый день начинается с новой страницы.
// photos — фото ленты в том порядке, как их видит человек (sortPhotos).
export function planBuild(project, profile, photos, opts = {}) {
  const way = WAYS.includes(opts.way) ? opts.way : 'empty';
  const dens = DENSITY[opts.density] ?? DENSITY.roomy;
  const range = spreadRange(profile, project.layer);
  const max = range ? range.max : project.spreads.length;
  const coverIds = new Set(Object.values(project.cover?.slots ?? {}).filter((c) => c?.photo != null).map((c) => c.photo));
  const used = usage(project);
  const base = way === 'all' ? photos.filter((p) => !coverIds.has(p.id)) : photos.filter((p) => !used.has(p.id));
  const queue = base.filter(hasSize);
  const skipped = base.length - queue.length;
  const targets = project.spreads.map((s, i) => i).filter((i) => way === 'all' || emptySpread(project.spreads[i]));

  const byDay = !!opts.byDay;
  const days = queue.map(dayKey);
  // Конец дня, с которого начинается очередь с позиции i (первый кадр другого дня или конец очереди).
  const dayEnd = (i) => { let k = i + 1; while (k < queue.length && days[k] === days[i]) k++; return k; };

  const placed = [];   // { at: номер разворота | null (новый), regions: [{ key, rows, cols, ids }] }
  let qi = 0;
  const fillOne = (spreadLike, at) => {
    const sizeMm = gridCtx(profile, spreadLike).sizeMm;
    const pages = spreadLike.gridMode === 'pages';
    const k = pages ? 1 : 2;
    const rng = dens.pages.map((x) => x * k);
    const regions = [];
    for (const [key, r] of regionsOf(spreadLike)) {
      const w = (r.x1 - r.x0) * sizeMm[0];
      const h = (r.y1 - r.y0) * sizeMm[1];
      const pick = qi < queue.length ? pickLayout(byDay ? queue.slice(0, dayEnd(qi)) : queue, qi, w, h, rng) : null;
      if (!pick) {
        // очередь кончилась на первой странице: вторая получает одну пустую ячейку (§28.3 п.6)
        if (key === 'right') regions.push({ key, rows: 1, cols: 1, ids: [] });
        continue;
      }
      regions.push({ key, rows: pick.rows, cols: pick.cols, ids: queue.slice(qi, qi + pick.m).map((p) => p.id) });
      qi += pick.m;
    }
    if (regions.length) placed.push({ at, regions });
  };
  for (const i of targets) {
    if (qi >= queue.length) break;
    fillOne(project.spreads[i], i);
  }
  let count = project.spreads.length;
  while (qi < queue.length && count < max) {
    fillOne({ marginMm: project.book.marginMm, gridMode: project.book.gridMode }, null);
    count += 1;
  }
  const added = placed.filter((x) => x.at === null).length;
  const finalCount = project.spreads.length + added;
  const photosPlaced = qi;
  const spine = added ? planSpreadCount(project, profile, finalCount) : { ok: true, spineChanges: false, deltaPx: 0 };
  return {
    ok: true,
    way,
    queue: queue.length,
    skipped,
    photosPlaced,
    notFit: queue.length - photosPlaced,
    spreadsUsed: placed.length,
    spreadsAfter: finalCount,
    spreadsLimit: max,
    added,
    spineFrom: spine.spineFrom ?? project.cover.spineMm,
    spineTo: spine.spineTo ?? project.cover.spineMm,
    spineChanges: !!spine.spineChanges,
    deltaPx: spine.deltaPx ?? 0,
    placed,
    // «В пустые»: все фото уже в книге; «Заново»: кроме обложки ничего нет
    reason: queue.length || skipped ? null : (way === 'all' ? 'nothing' : 'all-used'),
    canRun: photosPlaced > 0,
  };
}

const near = (a, b) => Math.abs(a - b) < 1e-6;

// Равная сетка региона с фото по порядку чтения.
function buildGrid(profile, spread, regions) {
  const ctx = gridCtx(profile, spread);
  let grid = emptyGrid();
  const regionOf = Object.fromEntries(regionsOf(spread));
  for (const r of regions) {
    const reg = regionOf[r.key];
    const res = fillRegion(grid, reg, r.rows, r.cols, ctx);
    if (!res.ok) return res;
    grid = res.grid;
    const cells = grid.cells
      .map((c) => ({ c, g: regionOfCell(grid, c) }))
      .filter((x) => x.g.x0 > reg.x0 - 1e-6 && x.g.x1 < reg.x1 + 1e-6 && x.g.y0 > reg.y0 - 1e-6 && x.g.y1 < reg.y1 + 1e-6)
      .sort((a, b) => a.g.y0 - b.g.y0 || a.g.x0 - b.g.x0);
    r.ids.forEach((id, i) => { if (cells[i]) cells[i].c.content = { photo: id, fit: 'cover', rot: 0 }; });
  }
  const problems = validateGrid(grid, ctx);
  if (problems.length) return { ok: false, message: problems[0] };
  return { ok: true, grid };
}

// Сборка по плану. Возвращает { ok, project, stats } одной правкой; прежний проект не меняется.
export function runBuild(project, profile, plan, now) {
  if (!plan?.canRun) return { ok: false, code: 'nothing', message: 'Собирать нечего' };
  let p = project;
  for (let k = 0; k < plan.added; k++) {
    const r = addSpread(p, profile);
    if (!r.ok) return r;
    p = r.project;
  }
  p = structuredClone(p);
  let fresh = 0;
  const done = new Set();
  const spreadAt = (item) => (item.at === null ? project.spreads.length + fresh++ : item.at);
  for (const item of plan.placed) {
    const i = spreadAt(item);
    const g = buildGrid(profile, p.spreads[i], item.regions);
    if (!g.ok) return { ok: false, code: 'grid', message: g.message ?? 'Раскладка не получилась' };
    p.spreads[i].grid = g.grid;
    done.add(i);
  }
  // «Заново»: остальные развороты очищаются (фон, поля, зазоры, режим, тексты остаются)
  if (plan.way === 'all') {
    p.spreads.forEach((s, i) => { if (!done.has(i)) s.grid = emptyGrid(); });
  }
  p.revision += 1;
  p.updatedAt = now ?? new Date().toISOString();
  const first = Math.min(...done);
  return {
    ok: true,
    project: p,
    stats: { spreads: plan.spreadsUsed, photos: plan.photosPlaced, notFit: plan.notFit, added: plan.added, first },
  };
}
