// Модель сетки разворота: rows[], cols[] (доли, сумма 1) и cells[] {id, r, c, rs, cs, content}.
// Все операции чистые: возвращают новую сетку и список освобождённых фото, входную не меняют.
// content: null или объект с полем photo (id фото); сетка его содержимое не разбирает.
//
// ctx = { sizeMm: [ширина, высота] рабочей области, minMm: 20, mode: 'pages' | 'spread' }

const EPS = 1e-9;
const FOLD_EPS = 1e-6;
export const SNAP_RANGE = 0.015;
export const MIN_CELL_MM = 20;

const AXES = {
  v: { pos: 'c', span: 'cs', tracks: 'cols', size: 0 }, // вертикальная линия делит по столбцам
  h: { pos: 'r', span: 'rs', tracks: 'rows', size: 1 },
};

const clone = (g) => structuredClone(g);
const fail = (reason, message) => ({ ok: false, reason, message });

function cum(tracks) {
  const out = [0];
  for (const t of tracks) out.push(out[out.length - 1] + t);
  return out;
}

function freedOf(cells) {
  return cells.filter((c) => c.content && c.content.photo != null).map((c) => c.content.photo);
}

function readingOrder(cells) {
  return [...cells].sort((a, b) => a.r - b.r || a.c - b.c);
}

export function emptyGrid() {
  return { rows: [1], cols: [0.5, 0.5], cells: [], nextId: 1 };
}

export function findCell(grid, id) {
  return grid.cells.find((c) => c.id === id);
}

// Индекс границы столбцов, лежащей на сгибе (x = 0,5), либо -1.
export function foldBorder(grid) {
  const p = cum(grid.cols);
  for (let k = 1; k < p.length - 1; k++) if (Math.abs(p[k] - 0.5) < FOLD_EPS) return k;
  return -1;
}

export function crossesFold(grid, cell) {
  const p = cum(grid.cols);
  return p[cell.c] < 0.5 - FOLD_EPS && p[cell.c + cell.cs] > 0.5 + FOLD_EPS;
}

export function crossingCells(grid) {
  return grid.cells.filter((c) => crossesFold(grid, c));
}

// ---------- проверка целостности ----------
export function validateGrid(grid, ctx) {
  const problems = [];
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  for (const [name, tracks, size] of [['rows', grid.rows, ctx.sizeMm[1]], ['cols', grid.cols, ctx.sizeMm[0]]]) {
    if (!tracks.length) problems.push(`${name}: нет дорожек`);
    if (Math.abs(sum(tracks) - 1) > 1e-6) problems.push(`${name}: сумма долей не равна 1`);
    if (tracks.some((t) => !(t > 1e-9))) problems.push(`${name}: пустая дорожка`);
  }
  const seen = new Set();
  for (const c of grid.cells) {
    if (c.r < 0 || c.c < 0 || c.rs < 1 || c.cs < 1 || c.r + c.rs > grid.rows.length || c.c + c.cs > grid.cols.length) {
      problems.push(`ячейка ${c.id}: выходит за сетку`);
      continue;
    }
    for (let r = c.r; r < c.r + c.rs; r++) {
      for (let k = c.c; k < c.c + c.cs; k++) {
        const key = `${r}:${k}`;
        if (seen.has(key)) problems.push(`ячейка ${c.id}: пересекается с другой`);
        seen.add(key);
      }
    }
  }
  // минимум относится к ячейке, а не к дорожке: дорожка между границами разных ячеек может быть уже, если ячейки её перекрывают
  const px = cum(grid.cols);
  const py = cum(grid.rows);
  for (const c of grid.cells) {
    if (c.r + c.rs > grid.rows.length || c.c + c.cs > grid.cols.length) continue;
    const w = (px[c.c + c.cs] - px[c.c]) * ctx.sizeMm[0];
    const h = (py[c.r + c.rs] - py[c.r]) * ctx.sizeMm[1];
    if (w < ctx.minMm - 1e-6 || h < ctx.minMm - 1e-6) problems.push(`ячейка ${c.id}: меньше ${ctx.minMm} мм`);
  }
  if (ctx.mode === 'pages') {
    if (foldBorder(grid) === -1) problems.push('сгиб не лежит на границе столбцов');
    if (crossingCells(grid).length) problems.push('ячейка пересекает сгиб');
  }
  return problems;
}

// ---------- геометрия ----------
// Прямоугольники ячеек в мм от левого верхнего угла файла.
// Половина зазора отходит от каждой из двух соседних ячеек; у внешнего края зазора нет.
// Вертикальная граница на сгибе (x = 0,5) ведётся зазором у сгиба gutterMm (по умолчанию равен gapMm);
// ячейка через сгиб зазора у сгиба не имеет, потому что границы там нет.
export function cellRects(grid, area, gapMm, gutterMm = gapMm) {
  const px = cum(grid.cols);
  const py = cum(grid.rows);
  const half = gapMm / 2;
  const halfX = (k) => (Math.abs(px[k] - 0.5) < FOLD_EPS ? gutterMm / 2 : half);
  return grid.cells.map((c) => {
    const x0 = area.x + px[c.c] * area.w + (c.c > 0 ? halfX(c.c) : 0);
    const x1 = area.x + px[c.c + c.cs] * area.w - (c.c + c.cs < grid.cols.length ? halfX(c.c + c.cs) : 0);
    const y0 = area.y + py[c.r] * area.h + (c.r > 0 ? half : 0);
    const y1 = area.y + py[c.r + c.rs] * area.h - (c.r + c.rs < grid.rows.length ? half : 0);
    return { id: c.id, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  });
}

// Есть ли ячейка, чей край лежит на сгибе: только тогда «Зазор у сгиба» что-то меняет.
export function hasFoldEdge(grid) {
  const px = cum(grid.cols);
  const on = (k) => k > 0 && k < px.length - 1 && Math.abs(px[k] - 0.5) < FOLD_EPS;
  return grid.cells.some((c) => on(c.c) || on(c.c + c.cs));
}

// ---------- готовые раскладки ----------
const third = 1 / 3;
export const PRESETS = [
  { id: 'two-pages', title: 'Две страницы', spreadOnly: false, rows: [1], cols: [0.5, 0.5], cells: [[0, 0, 1, 1], [0, 1, 1, 1]] },
  { id: 'panorama', title: 'Одна на разворот', spreadOnly: true, rows: [1], cols: [1], cells: [[0, 0, 1, 1]] },
  { id: 'four', title: 'Четыре поровну', spreadOnly: false, rows: [0.5, 0.5], cols: [0.5, 0.5], cells: [[0, 0, 1, 1], [0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 1]] },
  { id: 'one-two', title: 'Одно и два', spreadOnly: false, rows: [0.5, 0.5], cols: [0.5, 0.5], cells: [[0, 0, 2, 1], [0, 1, 1, 1], [1, 1, 1, 1]] },
  { id: 'six', title: 'Шесть', spreadOnly: false, rows: [third, third, third], cols: [0.5, 0.5], cells: [[0, 0, 1, 1], [0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 1], [2, 0, 1, 1], [2, 1, 1, 1]] },
  { id: 'big-small', title: 'Большое и малые', spreadOnly: false, rows: [0.5, 0.5], cols: [0.5, 0.25, 0.25], cells: [[0, 0, 2, 1], [0, 1, 1, 1], [0, 2, 1, 1], [1, 1, 1, 1], [1, 2, 1, 1]] },
];

// Замена сетки раскладкой: фото переносятся по порядку чтения, лишние освобождаются.
export function applyPreset(grid, presetId, ctx) {
  const p = PRESETS.find((x) => x.id === presetId);
  if (!p) return fail('unknown', 'Нет такой раскладки');
  return applyShape(grid, p, ctx);
}

// Та же замена по готовой форме { rows, cols, cells, spreadOnly }; для своих раскладок (§32) форма проверяется на размер ячеек.
export function applyShape(grid, p, ctx, { check = false } = {}) {
  if (p.spreadOnly && ctx.mode === 'pages') return fail('spread-only', 'Эта раскладка работает только в режиме «на весь разворот»');
  const queue = readingOrder(grid.cells).filter((c) => c.content && c.content.photo != null).map((c) => c.content);
  let nextId = grid.nextId;
  const cells = p.cells.map(([r, c, rs, cs]) => ({ id: `c${nextId++}`, r, c, rs, cs, content: queue.shift() ?? null }));
  const next = { rows: [...p.rows], cols: [...p.cols], cells, nextId };
  if (check && validateGrid(next, ctx).length) return fail('min', `Ячейки получатся меньше ${ctx.minMm} мм`);
  return { ok: true, grid: next, freed: queue.map((x) => x.photo) };
}

// ---------- вспомогательное: деление дорожки ----------
function splitTrack(grid, axis, i, leftFrac) {
  const { pos, span, tracks } = AXES[axis];
  const t = grid[tracks][i];
  grid[tracks].splice(i, 1, leftFrac, t - leftFrac);
  for (const c of grid.cells) {
    if (c[pos] > i) c[pos] += 1;
    else if (c[pos] + c[span] > i) c[span] += 1;
  }
}

// ---------- разделить ячейку ----------
export function splitCell(grid, id, axis, ctx) {
  const g = clone(grid);
  const cell = findCell(g, id);
  if (!cell) return fail('no-cell', 'Ячейка не найдена');
  const { pos, span, tracks, size } = AXES[axis];
  const newCell = { id: `c${g.nextId++}`, r: cell.r, c: cell.c, rs: cell.rs, cs: cell.cs, content: null };
  if (cell[span] === 1) {
    const i = cell[pos];
    const half = g[tracks][i] / 2;
    if (half * ctx.sizeMm[size] < ctx.minMm - EPS) return fail('min', `Меньше ${ctx.minMm} мм делить нельзя`);
    splitTrack(g, axis, i, half);
    cell[span] = 1; // splitTrack растянул цель на две дорожки
    newCell[pos] = i + 1;
    newCell[span] = 1;
  } else {
    const p = cum(g[tracks]);
    const mid = (p[cell[pos]] + p[cell[pos] + cell[span]]) / 2;
    let best = cell[pos] + 1;
    for (let k = cell[pos] + 1; k < cell[pos] + cell[span]; k++) if (Math.abs(p[k] - mid) < Math.abs(p[best] - mid)) best = k;
    newCell[pos] = best;
    newCell[span] = cell[pos] + cell[span] - best;
    cell[span] = best - cell[pos];
  }
  g.cells.push(newCell);
  return { ok: true, grid: g, freed: [], newId: newCell.id };
}

// ---------- объединить ----------
export function mergeCells(grid, ids, ctx) {
  const cells = ids.map((id) => findCell(grid, id));
  if (cells.length < 2 || cells.some((c) => !c)) return fail('few', 'Выберите хотя бы две соседние ячейки');
  const r0 = Math.min(...cells.map((c) => c.r));
  const c0 = Math.min(...cells.map((c) => c.c));
  const r1 = Math.max(...cells.map((c) => c.r + c.rs));
  const c1 = Math.max(...cells.map((c) => c.c + c.cs));
  const area = cells.reduce((s, c) => s + c.rs * c.cs, 0);
  if (area !== (r1 - r0) * (c1 - c0)) {
    return fail('not-rect', 'Эти ячейки нельзя объединить: получится не прямоугольник. Выберите соседние ячейки');
  }
  const p = cum(grid.cols);
  if (ctx.mode === 'pages' && p[c0] < 0.5 - FOLD_EPS && p[c1] > 0.5 + FOLD_EPS) {
    return fail('fold', 'В режиме «по страницам» ячейка не может пересекать сгиб');
  }
  const ordered = readingOrder(cells);
  const keep = ordered[0];
  const g = clone(grid);
  const kept = findCell(g, keep.id);
  const dropped = ordered.slice(1);
  Object.assign(kept, { r: r0, c: c0, rs: r1 - r0, cs: c1 - c0 });
  g.cells = g.cells.filter((c) => !dropped.some((d) => d.id === c.id));
  return { ok: true, grid: g, freed: freedOf(dropped) };
}

// ---------- удалить дорожку ----------
export function deleteTrack(grid, axis, index, ctx) {
  const { pos, span, tracks } = AXES[axis];
  const n = grid[tracks].length;
  if (n < 2 || index < 0 || index >= n) return fail('last', 'В сетке должна остаться хотя бы одна дорожка');
  // кому достанется освободившаяся доля: сосед по ту же сторону сгиба
  let lo = 0;
  let hi = n - 1;
  if (axis === 'v' && ctx.mode === 'pages') {
    const k = foldBorder(grid);
    if (index < k) hi = k - 1;
    else lo = k;
  }
  if (hi - lo < 1) return fail('fold', 'На странице должен остаться хотя бы один столбец');
  const receiver = index - 1 >= lo ? index - 1 : index + 1;
  const g = clone(grid);
  g[tracks][receiver] += g[tracks][index];
  g[tracks].splice(index, 1);
  const removed = [];
  const kept = [];
  for (const c of g.cells) {
    if (c[pos] <= index && index < c[pos] + c[span]) {
      if (c[span] === 1) { removed.push(c); continue; }
      c[span] -= 1;
    } else if (c[pos] > index) c[pos] -= 1;
    kept.push(c);
  }
  g.cells = kept;
  return { ok: true, grid: g, freed: freedOf(removed) };
}

// ---------- перетащить границу ----------
const NICE = (() => {
  const s = new Set();
  for (let n = 2; n <= 6; n++) for (let k = 1; k < n; k++) s.add(Math.round((k / n) * 1e9) / 1e9);
  return [...s].sort((a, b) => a - b);
})();

// b — номер границы: между дорожкой b-1 и b. target — желаемая позиция границы (доля 0…1).
export function moveBorder(grid, axis, b, target, ctx, opts = {}) {
  const { tracks, size } = AXES[axis];
  const n = grid[tracks].length;
  if (b < 1 || b > n - 1) return fail('no-border', 'Такой границы нет');
  if (axis === 'v' && ctx.mode === 'pages' && b === foldBorder(grid)) return fail('fold', 'Сгиб двигать нельзя');
  const p = cum(grid[tracks]);
  const minFrac = ctx.minMm / ctx.sizeMm[size];
  const { pos: posKey, span: spanKey } = AXES[axis];
  let lo = p[b - 1] + EPS;
  let hi = p[b + 1] - EPS;
  // ячейки, у которых на этой границе край, не должны стать меньше минимума
  for (const c of grid.cells) {
    if (c[posKey] + c[spanKey] === b) lo = Math.max(lo, p[c[posKey]] + minFrac);
    if (c[posKey] === b) hi = Math.min(hi, p[c[posKey] + c[spanKey]] - minFrac);
  }
  if (lo > hi + EPS) return fail('min', 'Меньше нельзя');
  let pos = target;
  let snappedTo = null;
  if (opts.snap !== false) {
    let best = null;
    for (const v of NICE) if (Math.abs(v - target) <= SNAP_RANGE && (best === null || Math.abs(v - target) < Math.abs(best - target))) best = v;
    if (best !== null && best >= lo - EPS && best <= hi + EPS) { pos = best; snappedTo = best; }
  }
  pos = Math.min(hi, Math.max(lo, pos));
  const g = clone(grid);
  g[tracks][b - 1] = pos - p[b - 1];
  g[tracks][b] = p[b + 1] - pos;
  return { ok: true, grid: g, freed: [], snappedTo };
}

// ---------- любая сетка: заливка области строками × столбцами ----------
const BORDER_EPS = 1e-7;

// Индекс границы по её положению (доля), либо -1.
function borderAt(g, axis, frac) {
  const p = cum(g[AXES[axis].tracks]);
  return p.findIndex((x) => Math.abs(x - frac) < BORDER_EPS);
}

// Граница в положении frac: если её нет, ближайшая дорожка делится. Возвращает индекс границы.
function insertBorder(g, axis, frac) {
  const have = borderAt(g, axis, frac);
  if (have !== -1) return have;
  const { tracks } = AXES[axis];
  const p = cum(g[tracks]);
  const i = p.findIndex((x, k) => k < p.length - 1 && x < frac && frac < p[k + 1]);
  splitTrack(g, axis, i, frac - p[i]);
  return i + 1;
}

// Убирает границы, на которых нет ни одного края ячейки (кроме сгиба): лишние дорожки сливаются.
export function compact(grid) {
  const g = clone(grid);
  for (const axis of ['v', 'h']) {
    const { pos, span, tracks } = AXES[axis];
    for (let k = g[tracks].length - 1; k >= 1; k--) {
      const p = cum(g[tracks]);
      if (axis === 'v' && Math.abs(p[k] - 0.5) < FOLD_EPS) continue;
      if (g.cells.some((c) => c[pos] === k || c[pos] + c[span] === k)) continue;
      g[tracks][k - 1] += g[tracks][k];
      g[tracks].splice(k, 1);
      for (const c of g.cells) {
        if (c[pos] >= k) c[pos] -= 1;
        else if (c[pos] + c[span] > k) c[span] -= 1;
      }
    }
  }
  return g;
}

// Положение ячейки в долях: { x0, x1, y0, y1 }.
export function regionOfCell(grid, cell) {
  const px = cum(grid.cols);
  const py = cum(grid.rows);
  return { x0: px[cell.c], x1: px[cell.c + cell.cs], y0: py[cell.r], y1: py[cell.r + cell.rs] };
}

export const PAGE_REGIONS = { all: { x0: 0, x1: 1, y0: 0, y1: 1 }, left: { x0: 0, x1: 0.5, y0: 0, y1: 1 }, right: { x0: 0.5, x1: 1, y0: 0, y1: 1 } };

// Область region (доли) заменяется равной сеткой rows × cols. Фото из ячеек области идут в новые по порядку чтения,
// лишние освобождаются. Ячейки, которые область только задевает (например, панорама через сгиб), убираются вместе с фото.
// Это общая операция: «разделить ячейку на 3×2», «на странице 2 строки и 4 столбца», «на всём развороте 5×5».
export function fillRegion(grid, region, rows, cols, ctx) {
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1) return fail('count', 'Строк и столбцов должно быть не меньше одного');
  const w = (region.x1 - region.x0) * ctx.sizeMm[0] / cols;
  const h = (region.y1 - region.y0) * ctx.sizeMm[1] / rows;
  if (w < ctx.minMm - EPS || h < ctx.minMm - EPS) return fail('min', `Ячейки получатся меньше ${ctx.minMm} мм`);
  const g = clone(grid);
  const xs = Array.from({ length: cols + 1 }, (_, k) => region.x0 + ((region.x1 - region.x0) * k) / cols);
  const ys = Array.from({ length: rows + 1 }, (_, k) => region.y0 + ((region.y1 - region.y0) * k) / rows);
  xs.forEach((x) => insertBorder(g, 'v', x));
  ys.forEach((y) => insertBorder(g, 'h', y));
  const ix = xs.map((x) => borderAt(g, 'v', x));
  const iy = ys.map((y) => borderAt(g, 'h', y));
  const touched = g.cells.filter((c) => c.c < ix[cols] && c.c + c.cs > ix[0] && c.r < iy[rows] && c.r + c.rs > iy[0]);
  const inside = touched.filter((c) => c.c >= ix[0] && c.c + c.cs <= ix[cols] && c.r >= iy[0] && c.r + c.rs <= iy[rows]);
  const queue = readingOrder(inside).filter((c) => c.content && c.content.photo != null).map((c) => c.content);
  const dropped = touched.filter((c) => !inside.includes(c));
  g.cells = g.cells.filter((c) => !touched.includes(c));
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < cols; k++) {
      g.cells.push({ id: `c${g.nextId++}`, r: iy[j], c: ix[k], rs: iy[j + 1] - iy[j], cs: ix[k + 1] - ix[k], content: queue.shift() ?? null });
    }
  }
  const freed = [...queue.map((x) => x.photo), ...freedOf(dropped)];
  return { ok: true, grid: compact(g), freed, dropped: dropped.length };
}

// ---------- фото в ячейках ----------
export function setContent(grid, id, content) {
  const g = clone(grid);
  const c = findCell(g, id);
  if (!c) return fail('no-cell', 'Ячейка не найдена');
  const freed = c.content && c.content.photo != null && (!content || content.photo !== c.content.photo) ? [c.content.photo] : [];
  c.content = content;
  return { ok: true, grid: g, freed };
}

export function clearCell(grid, id) {
  return setContent(grid, id, null);
}

// Перенос: на занятую ячейку — обмен, на пустую — переезд. Целевой ячейки нет («пустое место») — отказ.
export function movePhoto(grid, fromId, toId) {
  const g = clone(grid);
  const a = findCell(g, fromId);
  const b = toId == null ? null : findCell(g, toId);
  if (!a || !a.content) return fail('no-source', 'В ячейке нет фото');
  if (!b) return fail('no-cell', 'Сюда фото поставить нельзя');
  if (a.id === b.id) return { ok: true, grid: g, freed: [] };
  [a.content, b.content] = [b.content, a.content];
  return { ok: true, grid: g, freed: [] };
}

// Удалить ячейку: на её месте остаётся «пустое место», фото уходит в ленту.
export function removeCell(grid, id) {
  const c = findCell(grid, id);
  if (!c) return fail('no-cell', 'Ячейка не найдена');
  const g = clone(grid);
  g.cells = g.cells.filter((x) => x.id !== id);
  return { ok: true, grid: g, freed: freedOf([c]) };
}

// ---------- «на весь разворот» → «по страницам» ----------
// Делает сгиб границей столбцов и делит ячейки, которые его пересекают: фото остаётся слева.
export function splitAtFold(grid, ctx) {
  const g = clone(grid);
  let k = foldBorder(g);
  if (k === -1) {
    const p = cum(g.cols);
    const i = p.findIndex((v, idx) => idx < g.cols.length && v < 0.5 && p[idx + 1] > 0.5);
    const left = 0.5 - p[i];
    const right = p[i + 1] - 0.5;
    if (left * ctx.sizeMm[0] < ctx.minMm - EPS || right * ctx.sizeMm[0] < ctx.minMm - EPS) {
      return fail('min', `Сгиб делит столбец на части меньше ${ctx.minMm} мм`);
    }
    splitTrack(g, 'v', i, left);
    k = i + 1;
  }
  let divided = 0;
  for (const c of [...g.cells]) {
    if (c.c < k && c.c + c.cs > k) {
      g.cells.push({ id: `c${g.nextId++}`, r: c.r, c: k, rs: c.rs, cs: c.c + c.cs - k, content: null });
      c.cs = k - c.c;
      divided += 1;
    }
  }
  return { ok: true, grid: g, freed: [], divided };
}
