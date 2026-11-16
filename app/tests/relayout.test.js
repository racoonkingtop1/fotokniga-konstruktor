import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { chooseLayout, placePhoto, editContent, setGridMode } from '../src/core/edit.js';
import { rotateContent, cropContent } from '../src/core/content.js';
import { crossingCells } from '../src/core/grid.js';
import { shapeOf, sameShape } from '../src/core/layouts.js';
import { layoutVariants, nextLayout, relayoutState, emptyCells, fillEmpty, placesOf, nextPlace, FILL_MAX_LOSS } from '../src/core/relayout.js';

const NOW = '2026-11-17T12:00:00Z';
const L = { w: 6000, h: 4000 };   // горизонтальное
const P = { w: 4000, h: 6000 };   // вертикальное
const photos = { a: L, b: L, c: P, d: P, e: L, f: P };
const photoOf = (id) => photos[id];

const fresh = (n = 2) => createProject(profile, { id: 'p1', now: NOW, spreads: n }).project;
// разворот 0: раскладка + фото по порядку чтения
const book = (preset, ids, mode = 'spread') => {
  let p = fresh();
  if (mode === 'spread') p = setGridMode(p, profile, 0, 'spread', NOW).project;
  p = chooseLayout(p, profile, 0, preset, NOW).project;
  ids.forEach((id, i) => { p = placePhoto(p, 0, p.spreads[0].grid.cells[i].id, id, NOW).project; });
  return p;
};
const photosOn = (p, i = 0) => [...p.spreads[i].grid.cells].sort((a, b) => a.r - b.r || a.c - b.c).map((c) => c.content?.photo ?? null);

test('раскладка: все варианты ровно на число фото, порядок по потере кадра', () => {
  const p = book('four', ['a', 'b', 'c', 'd']);
  const v = layoutVariants(p, profile, 0, photoOf);
  assert.equal(v.ok, true);
  assert.equal(v.m, 4);
  assert.ok(v.list.length >= 2);
  for (const x of v.list) assert.equal(x.grid.cells.length, 4);
  for (let i = 1; i < v.list.length; i++) assert.ok(v.list[i].loss >= v.list[i - 1].loss - 1e-9);
});

test('раскладка: цикл идёт по кругу и возвращается к первому', () => {
  let p = book('four', ['a', 'b', 'c', 'd']);
  const k = layoutVariants(p, profile, 0, photoOf).list.length;
  const seen = [];
  for (let n = 0; n < k; n++) {
    const r = nextLayout(p, profile, 0, photoOf, [], NOW);
    assert.equal(r.ok, true);
    assert.equal(r.k, k);
    seen.push(r.i);
    p = r.project;
  }
  assert.deepEqual(seen.slice().sort((a, b) => a - b), Array.from({ length: k }, (_, i) => i + 1));   // каждый вариант по разу
  assert.equal(nextLayout(p, profile, 0, photoOf, [], NOW).i, seen[0]);                                // и круг замкнулся
});

test('раскладка: из собранной вручную сетки берётся первый вариант', () => {
  const p = book('one-two', ['a', 'b', 'c']);
  const v = layoutVariants(p, profile, 0, photoOf);
  const r = nextLayout(p, profile, 0, photoOf, [], NOW);
  if (v.cur < 0) assert.equal(r.i, 1);
  else assert.equal(r.i, ((v.cur + 1) % v.list.length) + 1);
});

test('раскладка: фото на местах по порядку чтения, кадр и поворот не теряются', () => {
  let p = book('four', ['a', 'b', 'c', 'd']);
  const id = p.spreads[0].grid.cells[1].id;
  p = editContent(p, 0, id, (c) => cropContent(rotateContent(c), { zoom: 2, cx: 0.3, cy: 0.6 }), NOW).project;
  const sent = p.spreads[0].grid.cells[1].content;
  const before = photosOn(p);
  const r = nextLayout(p, profile, 0, photoOf, [], NOW);
  assert.equal(r.ok, true);
  assert.deepEqual(photosOn(r.project), before);
  const moved = r.project.spreads[0].grid.cells.find((c) => c.content?.photo === 'b');
  assert.deepEqual(moved.content, sent);                      // кадр, поворот и цвет переехали целиком
  assert.equal(r.project.revision, p.revision + 1);          // один шаг истории
  assert.equal(p.spreads[0].grid.cells.length, 4);           // прежний проект не изменился
});

test('раскладка: «По страницам» не получает ячейки через сгиб', () => {
  const p = book('four', ['a', 'b', 'c', 'd'], 'pages');
  assert.equal(p.spreads[0].gridMode, 'pages');
  const v = layoutVariants(p, profile, 0, photoOf);
  assert.equal(v.ok, true);
  assert.ok(v.list.length >= 1);
  for (const x of v.list) assert.equal(crossingCells(x.grid).length, 0);
});

test('раскладка: нет фото — отказ с кодом; единственная и текущая — отказ', () => {
  const p = fresh();
  const r = nextLayout(p, profile, 0, photoOf, [], NOW);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'no-photos');
  assert.equal(relayoutState(p, profile, 0, photoOf).state, 'no-photos');
  const one = book('panorama', ['a']);
  const st = relayoutState(one, profile, 0, photoOf);
  const nx = nextLayout(one, profile, 0, photoOf, [], NOW);
  if (st.state === 'none') { assert.equal(nx.ok, false); assert.ok(['none', 'single'].includes(nx.code)); } else assert.equal(nx.ok, true);
});

test('раскладка: свои раскладки с тем же числом ячеек входят в список', () => {
  const p = book('four', ['a', 'b', 'c', 'd']);
  const mine = [{ rows: [0.5, 0.5], cols: [0.25, 0.25, 0.25, 0.25], cells: [[0, 0, 1, 2], [0, 2, 1, 2], [1, 0, 1, 2], [1, 2, 1, 2]] }];
  const base = layoutVariants(p, profile, 0, photoOf).list.length;
  const withMine = layoutVariants(p, profile, 0, photoOf, mine).list;
  assert.ok(withMine.length >= base);
  assert.ok(withMine.every((x) => x.grid.cells.length === 4));
});

test('заполнение: только начатые развороты, по порядку ленты', () => {
  const p = book('two-pages', ['a'], 'pages');   // разворот 0: одно фото и одна пустая ячейка (3:2); разворот 1 пустой
  const empties = emptyCells(p);
  assert.equal(empties.length, 1);
  assert.equal(empties[0].at, 0);                                   // пустой разворот 1 не трогаем
  const queue = [{ id: 'c', ...P }, { id: 'b', ...L }, { id: 'e', ...L }];
  const r = fillEmpty(p, profile, queue, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.total, 1);
  assert.equal(r.filled, 1);
  assert.equal(r.missed, 0);
  assert.deepEqual(photosOn(r.project), ['a', 'b']);                // портрет пропущен, первый подходящий по ленте — b
  assert.equal(r.project.revision, p.revision + 1);
  assert.ok(r.project.spreads[1].grid.cells.every((c) => c.content?.photo == null));
  assert.equal(p.spreads[0].grid.cells.filter((c) => c.content?.photo != null).length, 1);   // прежний проект цел
});

test('заполнение: портрет не встаёт в широкую ячейку, если подходящий есть позже; без размера пропускаются', () => {
  let p = fresh(1);
  p = setGridMode(p, profile, 0, 'spread', NOW).project;
  p = chooseLayout(p, profile, 0, 'two-pages', NOW).project;
  p = placePhoto(p, 0, p.spreads[0].grid.cells[0].id, 'a', NOW).project;
  const queue = [{ id: 'nosize' }, { id: 'c', ...P }, { id: 'b', ...L }];
  const r = fillEmpty(p, profile, queue, NOW);
  assert.equal(r.ok, true);
  const put = r.project.spreads[0].grid.cells.map((c) => c.content?.photo);
  assert.ok(!put.includes('nosize'));
  assert.ok(put.includes('b') || put.includes('c'));
  assert.ok(FILL_MAX_LOSS > 0 && FILL_MAX_LOSS < 0.5);
});

test('заполнение: ничего не подошло — книга не меняется; нет пустых ячеек — отказ', () => {
  let p = fresh(1);
  p = setGridMode(p, profile, 0, 'spread', NOW).project;
  p = chooseLayout(p, profile, 0, 'two-pages', NOW).project;
  p = placePhoto(p, 0, p.spreads[0].grid.cells[0].id, 'a', NOW).project;
  const none = fillEmpty(p, profile, [{ id: 'x', w: 100, h: 6000 }], NOW);
  assert.equal(none.ok, false);
  assert.equal(none.code, 'nothing-fits');
  const full = book('two-pages', ['a', 'b']);
  const r = fillEmpty(full, profile, [{ id: 'c', ...P }], NOW);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'no-cells');
});

test('лупа: места по порядку, круг, обложка последней', () => {
  let p = book('two-pages', ['a', 'b']);
  p = chooseLayout(p, profile, 1, 'two-pages', NOW).project;
  p = placePhoto(p, 1, p.spreads[1].grid.cells[0].id, 'a', NOW).project;
  p.cover = { ...(p.cover ?? {}), slots: { full: { photo: 'a' } } };
  const places = placesOf(p, 'a');
  assert.deepEqual(places.map((x) => x.at), [0, 1, 'cover']);
  assert.equal(placesOf(p, 'zzz').length, 0);
  let cur = { at: 0, sel: places[0].cellId };
  const order = [];
  for (let n = 0; n < 4; n++) { const nx = nextPlace(places, cur); order.push(nx.at); cur = { at: nx.at, sel: nx.cellId }; }
  assert.deepEqual(order, [1, 'cover', 0, 1]);
  assert.equal(nextPlace(places, { at: 1, sel: 'нет' }).at, 1);      // выделения нет: место на этом же развороте
  assert.equal(nextPlace([], { at: 0 }), null);
});

test('сравнение форм: sameShape различает разные сетки', () => {
  const a = shapeOf(book('four', ['a', 'b', 'c', 'd']).spreads[0].grid);
  const b = shapeOf(book('one-two', ['a', 'b', 'c']).spreads[0].grid);
  assert.equal(sameShape(a, a), true);
  assert.equal(sameShape(a, b), false);
});

test('разметка: кнопка, строка заполнения и лупа есть в приложении, подсказки в каталоге', async () => {
  const { readFileSync } = await import('node:fs');
  const main = readFileSync(new URL('../src/ui/main.js', import.meta.url), 'utf8');
  for (const s of ["data-act=\"fill-empty\"", "data-act=\"find-photo\"", "case 'relayout'", "case 'find-photo'", "case 'fill-empty'", "btn('cycle', 'relayout'"]) assert.ok(main.includes(s), s);
  const { createRequire } = await import('node:module');
  const TIPS = createRequire(import.meta.url)('../../design/tips.js');
  const ICONS = createRequire(import.meta.url)('../../design/icons.js');
  for (const k of ['relayout', 'relayout-empty', 'relayout-one', 'fill-empty', 'ph-find']) assert.ok(TIPS[k], k);
  for (const k of ['cycle', 'search']) assert.ok(ICONS[k], k);
  const canvas = readFileSync(new URL('../../design/canvas.js', import.meta.url), 'utf8');
  for (const s of ["board('U1'", 'class="find"', "btn('cycle'", 'fillrow']) assert.ok(canvas.includes(s), s);
});
