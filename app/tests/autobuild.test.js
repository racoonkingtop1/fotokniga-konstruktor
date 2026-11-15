import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { usage, gridCtx } from '../src/core/edit.js';
import { sortPhotos } from '../src/core/photos.js';
import { validateGrid } from '../src/core/grid.js';
import { planBuild, runBuild, pickLayout, DENSITY } from '../src/core/autobuild.js';
import { reasonName } from '../src/core/snapshots.js';

const book = (n = 16, o = {}) => createProject(profile, { spreads: n, ...o }).project;
const ph = (i, w, h) => ({ id: `p${i}`, name: `IMG_${String(i).padStart(3, '0')}.jpg`, w, h, taken: i });
const land = (n, from = 0) => Array.from({ length: n }, (_, i) => ph(from + i, 3000, 2000));
const cellsOf = (s) => s.grid.cells.filter((c) => c.content?.photo != null).map((c) => c.content.photo);
const all = (p) => p.spreads.flatMap(cellsOf);
const run = (p, photos, way = 'empty', density = 'roomy') => runBuild(p, profile, planBuild(p, profile, photos, { way, density }));

test('равные сетки: два вертикальных рядом, горизонтальные при «Просторно» по одному', () => {
  const rng = DENSITY.roomy.pages;
  const a = pickLayout([ph(1, 2000, 3000), ph(2, 2000, 3000)], 0, 304, 203, rng);
  assert.deepEqual([a.m, a.rows, a.cols], [2, 1, 2]);
  const b = pickLayout([ph(1, 3000, 2000), ph(2, 3000, 2000)], 0, 304, 203, rng);
  assert.equal(b.m, 1);
});

test('плотно: четыре горизонтальных — 2×2; три горизонтальных — три строки', () => {
  const four = pickLayout(land(4), 0, 304, 203, DENSITY.dense.pages);
  assert.deepEqual([four.m, four.rows, four.cols], [4, 2, 2]);
  const three = pickLayout(land(3), 0, 304, 203, [3, 3]);
  assert.deepEqual([three.rows, three.cols], [3, 1]);
});

test('в очереди меньше нужного: берётся сколько осталось; пустая очередь — null', () => {
  assert.equal(pickLayout(land(1), 0, 304, 203, DENSITY.dense.pages).m, 1);
  assert.equal(pickLayout([], 0, 304, 203, [1, 2]), null);
});

test('минимум ячейки 20 мм не нарушается', () => {
  const r = pickLayout(land(12), 0, 60, 60, [12, 12]);
  assert.ok(!r || (60 / r.cols >= 20 && 60 / r.rows >= 20));
});

test('план «в пустые»: порядок очереди как в ленте', () => {
  const p = book(4);
  const photos = sortPhotos(land(6).reverse(), 'date');
  const plan = planBuild(p, profile, photos, { way: 'empty', density: 'roomy' });
  assert.equal(plan.queue, 6);
  assert.equal(plan.photosPlaced, 6);
  assert.equal(plan.notFit, 0);
  assert.deepEqual(plan.placed.flatMap((x) => x.regions.flatMap((r) => r.ids)), photos.map((x) => x.id));
});

test('сборка: порядок, допустимые сетки, исходный проект не меняется', () => {
  const p = book(16);
  const photos = land(10);
  const before = JSON.stringify(p);
  const r = run(p, photos);
  assert.ok(r.ok);
  assert.equal(JSON.stringify(p), before);
  assert.deepEqual(all(r.project), photos.map((x) => x.id));
  for (const s of r.project.spreads) assert.deepEqual(validateGrid(s.grid, gridCtx(profile, s)), []);
  assert.equal(r.project.revision, p.revision + 1);
  assert.equal(r.stats.photos, 10);
  assert.equal(r.stats.first, 0);
  for (const c of r.project.spreads[0].grid.cells) assert.deepEqual([c.content.fit, c.content.rot], ['cover', 0]);
});

test('на последней странице одно фото: вторая страница с одной пустой ячейкой', () => {
  const r = run(book(16), land(1));
  const s = r.project.spreads[0];
  assert.equal(s.grid.cells.length, 2);
  assert.equal(s.grid.cells.filter((c) => !c.content).length, 1);
});

test('«в пустые»: заполненный разворот не трогается', () => {
  const first = run(book(3), land(2)).project;
  const filled = JSON.stringify(first.spreads[0].grid);
  const plan = planBuild(first, profile, land(6, 2), { way: 'empty', density: 'roomy' });
  assert.ok(!plan.placed.some((x) => x.at === 0));
  assert.equal(JSON.stringify(runBuild(first, profile, plan).project.spreads[0].grid), filled);
});

test('«заново»: развороты очищаются, обложка остаётся, её фото не в очереди', () => {
  const p = run(book(4), land(8)).project;
  const q = structuredClone(p);
  q.cover.slots = { ...(q.cover.slots ?? {}), full: { photo: 'p0', fit: 'cover', rot: 0 } };
  const plan = planBuild(q, profile, land(8), { way: 'all', density: 'dense' });
  assert.equal(plan.queue, 7);
  const r = runBuild(q, profile, plan);
  assert.ok(r.ok);
  assert.ok(!all(r.project).includes('p0'));
  assert.equal(all(r.project).length, 7);
  assert.deepEqual(r.project.cover, q.cover);
});

test('«заново»: лишние развороты пустые, фон и тексты остаются', () => {
  const p = book(5);
  p.spreads[4].bg = '#112233';
  p.spreads[4].texts = [{ id: 't1', text: 'Привет' }];
  const r = run(p, land(2), 'all');
  assert.equal(r.project.spreads[4].grid.cells.length, 0);
  assert.equal(r.project.spreads[4].bg, '#112233');
  assert.equal(r.project.spreads[4].texts.length, 1);
});

test('не хватает разворотов: добавляются в конец, корешок обновляется', () => {
  const p = book(3);
  const plan = planBuild(p, profile, land(40), { way: 'empty', density: 'roomy' });
  assert.ok(plan.added > 0);
  assert.equal(plan.spreadsAfter, 3 + plan.added);
  const r = runBuild(p, profile, plan);
  assert.ok(r.ok);
  assert.equal(r.project.spreads.length, plan.spreadsAfter);
  assert.equal(r.project.cover.spineMm, plan.spineTo);
  assert.equal(all(r.project).length, plan.photosPlaced);
});

test('предел корешка: лишние фото остаются в ленте', () => {
  const p = book(16);
  const plan = planBuild(p, profile, land(400), { way: 'empty', density: 'roomy' });
  assert.ok(plan.notFit > 0);
  assert.equal(plan.spreadsAfter, plan.spreadsLimit);
  const r = runBuild(p, profile, plan);
  assert.equal(r.project.spreads.length, plan.spreadsLimit);
  assert.equal(r.stats.notFit, plan.notFit);
  assert.equal(all(r.project).length + plan.notFit, 400);
});

test('фото без размера пропускаются и считаются', () => {
  const plan = planBuild(book(4), profile, [...land(3), ph(9, 0, 0), ph(10, undefined, undefined)], { way: 'empty', density: 'roomy' });
  assert.equal(plan.skipped, 2);
  assert.equal(plan.queue, 3);
});

test('исходы без сборки: всё уже в книге; в «заново» собирать нечего', () => {
  const photos = land(4);
  const p = run(book(4), photos).project;
  const a = planBuild(p, profile, photos, { way: 'empty', density: 'roomy' });
  assert.equal(a.reason, 'all-used');
  assert.equal(a.canRun, false);
  assert.deepEqual(runBuild(p, profile, a), { ok: false, code: 'nothing', message: 'Собирать нечего' });
  const q = structuredClone(p);
  q.cover.slots = Object.fromEntries(photos.map((x, i) => [`s${i}`, { photo: x.id, fit: 'cover', rot: 0 }]));
  const b = planBuild(q, profile, photos, { way: 'all', density: 'roomy' });
  assert.equal(b.reason, 'nothing');
  assert.equal(b.canRun, false);
});

test('плотность: число ячеек на разворот в допустимых пределах', () => {
  for (const d of ['roomy', 'medium', 'dense']) {
    const r = run(book(16), land(60), 'empty', d);
    const [lo, hi] = DENSITY[d].pages;
    for (const s of r.project.spreads.slice(0, 3)) {
      assert.ok(s.grid.cells.length >= lo * 2 && s.grid.cells.length <= hi * 2, `${d}: ${s.grid.cells.length}`);
    }
  }
});

test('режим «на весь разворот»: одна область, сетка допустима', () => {
  const p = book(4, { gridMode: 'spread' });
  const plan = planBuild(p, profile, land(10), { way: 'empty', density: 'roomy' });
  assert.ok(plan.placed.every((x) => x.regions.length === 1 && x.regions[0].key === 'all'));
  const r = runBuild(p, profile, plan);
  assert.ok(r.ok);
  for (const s of r.project.spreads) assert.deepEqual(validateGrid(s.grid, gridCtx(profile, s)), []);
  assert.deepEqual(all(r.project), land(10).map((x) => x.id));
});

test('после сборки каждое фото в книге один раз', () => {
  const r = run(book(8), land(20), 'empty', 'medium');
  for (const n of usage(r.project).values()) assert.equal(n, 1);
});

test('имя снимка «До автосборки»', () => {
  assert.equal(reasonName({ kind: 'build' }), 'До автосборки');
});

// §35: «Каждый день с новой страницы»
const shotPh = (i, shot) => ({ id: `p${i}`, name: `IMG_${String(i).padStart(3, '0')}.jpg`, w: 2000, h: 3000, taken: 0, shot });
const regionsDays = (plan, photos) => {
  const day = Object.fromEntries(photos.map((x) => [x.id, x.shot]));
  return plan.placed.flatMap((x) => x.regions.map((r) => r.ids.map((id) => day[id])));
};

test('по дням: страница не смешивает дни, одиночное фото дня остаётся на своей странице', () => {
  const photos = [shotPh(1, '2024-05-01'), shotPh(2, '2024-05-01'), shotPh(3, '2024-05-01'), shotPh(4, '2024-05-02'), shotPh(5, '2024-05-02'), shotPh(6, '2024-05-02')];
  const p = book(16);
  const off = regionsDays(planBuild(p, profile, photos, { way: 'empty', density: 'roomy' }), photos);
  assert.ok(off.some((r) => new Set(r).size > 1), 'без переключателя дни смешиваются');
  const plan = planBuild(p, profile, photos, { way: 'empty', density: 'roomy', byDay: true });
  const on = regionsDays(plan, photos);
  assert.ok(on.every((r) => new Set(r).size === 1), 'дни не смешиваются');
  assert.deepEqual(on.map((r) => r.length), [2, 1, 2, 1]);
  assert.equal(plan.photosPlaced, 6);
});

test('по дням: порядок очереди сохраняется, выключено — как раньше, день берётся из файла без EXIF', () => {
  const photos = [shotPh(1, '2024-05-01'), shotPh(2, '2024-05-02'), shotPh(3, '2024-05-02')];
  const p = book(16);
  const ids = (pl) => pl.placed.flatMap((x) => x.regions.flatMap((r) => r.ids));
  const plan = planBuild(p, profile, photos, { way: 'empty', density: 'roomy', byDay: true });
  assert.deepEqual(ids(plan), ['p1', 'p2', 'p3']);
  assert.deepEqual(planBuild(p, profile, photos, { way: 'empty', density: 'roomy', byDay: false }), planBuild(p, profile, photos, { way: 'empty', density: 'roomy' }));
  const noExif = [{ ...shotPh(1, ''), taken: new Date(2024, 4, 1, 9).getTime() }, { ...shotPh(2, ''), taken: new Date(2024, 4, 1, 20).getTime() }, { ...shotPh(3, ''), taken: new Date(2024, 4, 2, 9).getTime() }];
  const onFile = planBuild(p, profile, noExif, { way: 'empty', density: 'roomy', byDay: true });
  assert.deepEqual(onFile.placed.flatMap((x) => x.regions.map((r) => r.ids.length)), [2, 1]);
});

test('по дням: плотно — день из двух фото не добирает чужих', () => {
  const photos = [shotPh(1, '2024-05-01'), shotPh(2, '2024-05-01'), shotPh(3, '2024-05-02'), shotPh(4, '2024-05-02'), shotPh(5, '2024-05-02')];
  const plan = planBuild(book(16), profile, photos, { way: 'empty', density: 'dense', byDay: true });
  assert.ok(regionsDays(plan, photos).every((r) => new Set(r).size === 1));
  assert.equal(plan.photosPlaced, 5);
});
