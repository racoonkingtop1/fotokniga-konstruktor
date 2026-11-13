// Смена формата готовой книги (ЛОГИКА §23): доступность, план для окна, пересчёт проекта одной записью.
// Чистые функции: профили приходят снаружи, автофокус — функцией focusOf.

import { spreadRange, spineMm, coverSize, workArea } from './profile.js';
import { validateGrid, MIN_CELL_MM, PRESETS, applyPreset, cellRects } from './grid.js';
import { validateProject } from './project.js';
import { spreadLayout } from './layout.js';
import { coverLayout } from './cover.js';
import { plural } from './plural.js';

const MM = { '1mm': '1 мм', '2mm': '2 мм' };
const label = (p) => p.label.replace('x', '×');
const spreadsWord = (n) => plural(n, 'разворот', 'разворота', 'разворотов');

// Можно ли сменить формат: { ok, layer, layerReset, spineFrom, spineTo } либо { ok: false, code, message }.
export function formatAvailability(project, target) {
  const n = project.spreads.length;
  const layerReset = target.spineMmByPages.maxSpreads[project.layer] === undefined;
  const layer = layerReset ? 'none' : project.layer;
  const range = spreadRange(target, layer);
  const base = layer === 'none' ? `В ${label(target)}` : `С прослойкой ${MM[layer]} в ${label(target)}`;
  if (n < range.min) { const short = `минимум ${range.min} ${spreadsWord(range.min)}, сейчас ${n}`; return { ok: false, code: 'min', message: `${base} ${short}`, short }; }
  if (n > range.max) { const short = `${layer === 'none' ? '' : `с прослойкой ${MM[layer]} `}не больше ${range.max} ${spreadsWord(range.max)}, сейчас ${n}`; return { ok: false, code: 'max', message: `${base} не больше ${range.max} ${spreadsWord(range.max)}, сейчас ${n}`, short }; }
  const spine = spineMm(target, layer, n);
  const size = spine.ok ? coverSize(target, spine.mm) : null;
  if (!spine.ok || !size.ok) return { ok: false, code: 'PROFILE', message: 'Для этого формата нет размера обложки в таблице Фабрики', short: 'нет размера обложки в таблице' };
  return { ok: true, layer, layerReset, spineFrom: project.cover.spineMm, spineTo: spine.mm };
}

const scaleRect = (r, ax, ay) => ({ x: r.x * ax, y: r.y * ay, w: r.w * ax, h: r.h * ay });
const aspect = (r) => r.w / r.h;
const changed = (a, b) => Math.abs(aspect(b) / aspect(a) - 1) > 0.01;

function gridOk(sp, profile) {
  const a = workArea(profile, sp.marginMm);
  if (validateGrid(sp.grid, { sizeMm: [a.w, a.h], minMm: MIN_CELL_MM, mode: sp.gridMode }).length) return false;
  return cellRects(sp.grid, a, sp.gapMm, sp.gutterMm ?? sp.gapMm).every((r) => r.w >= MIN_CELL_MM - 1e-6 && r.h >= MIN_CELL_MM - 1e-6);
}

// Ближайшая типовая раскладка для разворота: наименьшая с числом ячеек не меньше числа фото, иначе самая крупная подходящая.
function rebuildGrid(sp, profile) {
  const mode = sp.gridMode;
  const count = sp.grid.cells.filter((c) => c.content?.photo != null).length;
  const ok = PRESETS.filter((x) => !(x.spreadOnly && mode === 'pages'))
    .map((x) => ({ x, r: applyPreset(sp.grid, x.id, { mode }) }))
    .filter(({ r }) => r.ok && gridOk({ ...sp, grid: r.grid }, profile));
  if (!ok.length) return null;
  const fit = ok.filter(({ x }) => x.cells.length >= count).sort((a, b) => a.x.cells.length - b.x.cells.length)[0];
  return (fit ?? ok.sort((a, b) => b.x.cells.length - a.x.cells.length)[0]).r;
}

// Пересчёт проекта под целевой формат. focusOf(ключ фото) → { x, y } | null.
// photos: (id) => { w, h } | undefined — только чтобы посчитать фото с низким разрешением.
export function applyFormatChange(project, from, target, { focusOf = () => null, photos = null } = {}) {
  const av = formatAvailability(project, target);
  if (!av.ok) return av;
  const p = structuredClone(project);
  p.format = target.format;
  p.profile = { id: target.id, version: target.version };
  p.layer = av.layer;
  p.cover.spineMm = av.spineTo;
  p.revision += 1;
  p.updatedAt = new Date().toISOString();

  const stats = { photos: 0, rebuilt: [], moved: 0, freed: [], noFocus: 0, lowQuality: 0 };
  const [W0, H0] = from.spread.mm;
  const [W1, H1] = target.spread.mm;
  const reframe = (content) => {
    if (!content || content.photo == null || content.fit === 'contain' || content.crop || content.focus) return;
    if (photos && !photos(content.photo)) return;   // фото не найдено: содержимое не трогаем (§23.5.1)
    const f = focusOf(content.photo);
    if (f) content.focus = { x: f.x, y: f.y }; else stats.noFocus += 1;
  };

  p.spreads.forEach((sp, i) => {
    for (const t of sp.texts ?? []) if (t.rect) { t.rect = scaleRect(t.rect, W1 / W0, H1 / H0); stats.moved += 1; }
    const was = cellRects(sp.grid, workArea(from, sp.marginMm), sp.gapMm, sp.gutterMm ?? sp.gapMm);
    let rebuilt = false;
    if (!gridOk(sp, target)) {
      const r = rebuildGrid(sp, target);
      if (r) { sp.grid = r.grid; stats.freed.push(...r.freed); stats.rebuilt.push(i); rebuilt = true; }
    }
    const now = cellRects(sp.grid, workArea(target, sp.marginMm), sp.gapMm, sp.gutterMm ?? sp.gapMm);
    sp.grid.cells.forEach((c, k) => {
      if (c.content?.photo == null) return;
      if (c.content.fit !== 'contain' && (rebuilt || changed(was[k], now[k]))) stats.photos += 1;
      reframe(c.content);
    });
  });

  // обложка: рамки слотов до и после (по шаблону), тексты с ручным положением
  const noPhoto = () => undefined;
  const oldCover = coverLayout(project, from, noPhoto);
  const newCover = coverLayout(p, target, noPhoto);
  for (const c of newCover.cells) {
    const content = p.cover.slots?.[c.id];
    if (!content) continue;
    const o = oldCover.cells.find((x) => x.id === c.id);
    if (content.fit !== 'contain' && o && changed(o.rect, c.rect)) stats.photos += 1;
    reframe(content);
  }
  const ax = newCover.size.w / oldCover.size.w;
  const ay = newCover.size.h / oldCover.size.h;
  for (const [role, b] of Object.entries(p.cover.texts ?? {})) if (b.rect && role !== 'spine') { b.rect = scaleRect(b.rect, ax, ay); stats.moved += 1; }
  for (const b of p.cover.extra ?? []) if (b.rect) { b.rect = scaleRect(b.rect, ax, ay); stats.moved += 1; }

  const check = validateProject(p, target);
  if (!check.ok) return { ok: false, code: 'schema', message: 'Формат не сменился: книга не прошла проверку', errors: check.errors };

  if (photos) {
    const low = (cells) => cells.filter((c) => c.state === 'photo' && c.quality !== 'good').length;
    p.spreads.forEach((_, i) => { stats.lowQuality += low(spreadLayout(p, target, i, photos).cells); });
    stats.lowQuality += low(coverLayout(p, target, photos).cells);
  }
  return { ok: true, project: p, ...av, stats };
}

// План для окна подтверждения: цифры «было → стало» и итоговые строки. Книга не меняется.
export function planFormatChange(project, from, target) {
  const dry = applyFormatChange(project, from, target);
  if (!dry.ok) return dry;
  const oldSize = coverSize(from, dry.spineFrom);
  const newSize = coverSize(target, dry.spineTo);
  return {
    ok: true,
    from: { label: label(from), spreadMm: from.spread.mm, spreadPx: from.spread.px, coverPx: oldSize.ok ? [oldSize.widthPx, oldSize.heightPx] : null, spine: dry.spineFrom, layer: project.layer },
    to: { label: label(target), spreadMm: target.spread.mm, spreadPx: target.spread.px, coverPx: [newSize.widthPx, newSize.heightPx], spine: dry.spineTo, layer: dry.layer },
    layerReset: dry.layerReset,
    photos: dry.stats.photos,
    rebuilt: dry.stats.rebuilt.length,
    moved: dry.stats.moved,
    freed: dry.stats.freed.length,
    ready: project.cover.template === 'ready',
  };
}
