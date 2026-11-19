import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { chooseLayout, chooseMyLayout, placePhoto } from '../src/core/edit.js';
import { PRESETS } from '../src/core/grid.js';
import {
  shapeOf, validShape, sameShape, spreadOnly, parseLayouts, serializeLayouts, nextName, addLayout, removeLayout, restoreLayout,
  readLayouts, writeLayouts, cleanName, LAYOUTS_MAX, LAYOUTS_KEY, NAME_MAX,
} from '../src/core/layouts.js';

import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
globalThis.window ??= { TIPS: req('../../design/tips.js'), ICONS: req('../../design/icons.js') };
const { layoutCards, myOf } = await import('../src/ui/panels.js');

const NOW = '2026-11-15T12:00:00Z';
const fresh = (layout = 'four') => chooseLayout(createProject(profile, { id: 'p', now: NOW }).project, profile, 0, layout, NOW).project;
const custom = { rows: [0.5, 0.5], cols: [0.5, 0.25, 0.25], cells: [[0, 0, 1, 1], [0, 1, 1, 2], [1, 0, 1, 1]] };   // не совпадает с готовыми, сгиб не пересекает
const gridOf = (shape) => ({ rows: shape.rows, cols: shape.cols, nextId: 9, cells: shape.cells.map(([r, c, rs, cs], i) => ({ id: `c${i}`, r, c, rs, cs, content: null })) });

test('форма сетки: только дорожки и ячейки в порядке чтения, без содержимого', () => {
  const base = fresh();
  const p = placePhoto(base, 0, base.spreads[0].grid.cells[0].id, 'a', NOW).project;
  const s = shapeOf(p.spreads[0].grid);
  assert.deepEqual(Object.keys(s), ['rows', 'cols', 'cells']);
  assert.deepEqual(s.cells, [[0, 0, 1, 1], [0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 1]]);
  assert.ok(validShape(s));
});

test('проверка формы: пустая, лишняя доля, выход за сетку, пересечение — отказ', () => {
  assert.equal(validShape(null), false);
  assert.equal(validShape({ rows: [1], cols: [0.5, 0.5], cells: [] }), false);
  assert.equal(validShape({ rows: [0.6], cols: [0.5, 0.5], cells: [[0, 0, 1, 1]] }), false);
  assert.equal(validShape({ rows: [1], cols: [0.5, 0.5], cells: [[0, 0, 1, 3]] }), false);
  assert.equal(validShape({ rows: [1], cols: [0.5, 0.5], cells: [[0, 0, 1, 2], [0, 1, 1, 1]] }), false);
  assert.equal(validShape({ rows: [1], cols: [0.5, 0.5], cells: [[0, 0, 1.5, 1]] }), false);
  assert.ok(validShape(custom));
});

test('«на весь разворот»: ячейка через сгиб', () => {
  assert.equal(spreadOnly(PRESETS.find((p) => p.id === 'panorama')), true);
  assert.equal(spreadOnly(PRESETS.find((p) => p.id === 'four')), false);
  assert.equal(spreadOnly(custom), false);
  assert.equal(spreadOnly({ rows: [1], cols: [0.4, 0.6], cells: [[0, 0, 1, 1], [0, 1, 1, 1]] }), true);
});

test('сохранить: название чистится, форма запоминается, исходный список не меняется', () => {
  const list = [];
  const r = addLayout(list, gridOf(custom), '  Моя   сетка ', 'm1');
  assert.ok(r.ok);
  assert.equal(r.item.name, 'Моя сетка');
  assert.deepEqual(r.item.cells, shapeOf(gridOf(custom)).cells);
  assert.equal(list.length, 0);
  assert.equal(cleanName(null), '');
});

test('сохранить: отказы — пустая сетка, название пустое/длинное/занятое (без учёта регистра), лимит, дубликат формы', () => {
  const g = gridOf(custom);
  assert.equal(addLayout([], { cells: [], rows: [1], cols: [1] }, 'x', 'a').code, 'empty');
  assert.equal(addLayout([], g, '   ', 'a').code, 'name-empty');
  assert.equal(addLayout([], g, 'я'.repeat(NAME_MAX + 1), 'a').code, 'name-long');
  assert.ok(addLayout([], g, 'я'.repeat(NAME_MAX), 'a').ok);
  const one = addLayout([], g, 'Сетка', 'a').list;
  const other = gridOf({ rows: [1], cols: [0.3, 0.7], cells: [[0, 0, 1, 1], [0, 1, 1, 1]] });
  assert.equal(addLayout(one, other, 'сЕтКа', 'b').code, 'name-taken');
  assert.equal(addLayout(one, other, 'Другая', 'b').ok, true);
  const dupe = addLayout(one, g, 'Новая', 'b');
  assert.equal(dupe.code, 'dupe');
  assert.equal(dupe.message, 'Такая раскладка уже есть: «Сетка»');
  const preset = addLayout([], gridOf(PRESETS.find((p) => p.id === 'six')), 'Шесть2', 'b');
  assert.equal(preset.code, 'dupe');
  assert.equal(preset.message, 'Такая раскладка уже есть: «Шесть»');
  const full = Array.from({ length: LAYOUTS_MAX }, (_, i) => ({ id: `i${i}`, name: `Н${i}`, rows: [1], cols: [0.3, 0.7], cells: [[0, 0, 1, 1], [0, 1, 1, 1]] }));
  const lim = addLayout(full, g, 'Ещё', 'z');
  assert.equal(lim.code, 'limit');
  assert.equal(lim.message, 'Не больше 12 своих раскладок. Удалите ненужную');
});

test('название по умолчанию: первое свободное «Моя раскладка N»', () => {
  assert.equal(nextName([]), 'Моя раскладка 1');
  assert.equal(nextName([{ name: 'Моя раскладка 1' }, { name: 'моя раскладка 2' }]), 'Моя раскладка 3');
  assert.equal(nextName([{ name: 'Моя раскладка 2' }]), 'Моя раскладка 1');
});

test('удалить и вернуть на прежнее место; вернуть нельзя, если название занято', () => {
  const a = { id: 'a', name: 'А', ...custom }, b = { id: 'b', name: 'Б', ...custom }, c = { id: 'c', name: 'В', ...custom };
  const del = removeLayout([a, b, c], 'b');
  assert.deepEqual(del.list.map((x) => x.id), ['a', 'c']);
  assert.equal(restoreLayout(del.list, del.item, del.index).list.map((x) => x.id).join(), 'a,b,c');
  assert.equal(restoreLayout([...del.list, { id: 'z', name: 'б', ...custom }], del.item, del.index).ok, false);
  assert.equal(removeLayout([a], 'нет').ok, false);
});

test('чтение записи: мусор — пусто; испорченные, повторы и лишнее сверх лимита отбрасываются', () => {
  assert.deepEqual(parseLayouts(null), []);
  assert.deepEqual(parseLayouts('{не json'), []);
  assert.deepEqual(parseLayouts('{"a":1}'), []);
  const good = { id: 'g', name: 'Хорошая', ...custom };
  const raw = JSON.stringify([good, { id: 'bad', name: 'Битая', rows: [1], cols: [1], cells: [[0, 0, 5, 5]] }, { ...good, id: 'g2' }, { id: 'n', name: '', ...custom }, 7, null]);
  assert.deepEqual(parseLayouts(raw).map((x) => x.id), ['g']);
  const many = Array.from({ length: 20 }, (_, i) => ({ id: `i${i}`, name: `Н${i}`, ...custom }));
  assert.equal(parseLayouts(JSON.stringify(many)).length, LAYOUTS_MAX);
  assert.deepEqual(parseLayouts(serializeLayouts([good])), [good]);
});

test('хранилище: чтение и запись; сбой не бросает исключений', () => {
  const mem = new Map();
  const ok = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) };
  const good = { id: 'g', name: 'Хорошая', ...custom };
  assert.equal(writeLayouts(ok, [good]), true);
  assert.ok(mem.has(LAYOUTS_KEY));
  assert.deepEqual(readLayouts(ok), [good]);
  const broken = { getItem() { throw new Error('нет'); }, setItem() { throw new Error('нет'); } };
  assert.equal(writeLayouts(broken, [good]), false);
  assert.deepEqual(readLayouts(broken), []);
});

test('применить свою раскладку: фото по порядку чтения, лишние в ленту, один шаг', () => {
  let p = fresh('four');
  for (let i = 0; i < 4; i++) p = placePhoto(p, 0, p.spreads[0].grid.cells[i].id, `f${i}`, NOW).project;
  const r = chooseMyLayout(p, profile, 0, { ...custom, spreadOnly: false }, NOW);
  assert.ok(r.ok);
  assert.deepEqual(r.project.spreads[0].grid.cells.map((c) => c.content?.photo), ['f0', 'f1', 'f2']);
  assert.deepEqual(r.freed, ['f3']);
  assert.equal(r.project.revision, p.revision + 1);
  assert.equal(p.spreads[0].grid.cells.length, 4);
});

test('применить: через сгиб в режиме «по страницам» — отказ; ячейка меньше 20 мм — отказ, разворот не меняется', () => {
  const p = fresh('four');
  assert.equal(p.spreads[0].gridMode, 'pages');
  assert.equal(chooseMyLayout(p, profile, 0, { rows: [1], cols: [1], cells: [[0, 0, 1, 1]], spreadOnly: true }, NOW).reason, 'spread-only');
  const tiny = { rows: [0.99, 0.01], cols: [0.5, 0.5], cells: [[0, 0, 1, 1], [0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 1]], spreadOnly: false };
  const r = chooseMyLayout(p, profile, 0, tiny, NOW);
  assert.equal(r.ok, false);
  assert.equal(r.message, 'Ячейки получатся меньше 20 мм');
  assert.equal(p.spreads[0].grid.cells.length, 4);
});

test('карточки: свои после готовых, в «только чтение» отключены, раскладка через сгиб в «по страницам» отключена', () => {
  const sp = fresh('four').spreads[0];
  const my = [{ id: 'm1', name: 'Моя <1>', ...custom }, { id: 'm2', name: 'Панорама', rows: [1], cols: [1], cells: [[0, 0, 1, 1]] }];
  const html = layoutCards(sp, my).html;
  assert.ok(html.indexOf('data-preset') < html.indexOf('data-my="m1"'));
  assert.ok(html.includes('Мои раскладки · 2 из 12'));
  assert.ok(html.includes('Моя &lt;1&gt;'), 'название экранируется');
  assert.ok(/data-my="m2"[^>]*aria-disabled="true"/.test(html), 'через сгиб в режиме «по страницам»');
  assert.ok(!/data-my="m1"[^>]*aria-disabled/.test(html));
  const ro = layoutCards(sp, my, true).html;
  assert.ok(/data-my="m1"[^>]*aria-disabled="true"/.test(ro));
  assert.ok(/data-act="my-del"[^>]*aria-disabled="true"/.test(ro));
  assert.equal(layoutCards(sp).html.includes('data-my'), false);
});

test('текущая раскладка опознаётся и среди своих', () => {
  const my = [{ id: 'm1', name: 'Своя', ...custom }];
  assert.equal(myOf(gridOf(custom), my), 'm1');
  assert.equal(myOf(gridOf(PRESETS[0]), my), undefined);
  assert.ok(sameShape(shapeOf(gridOf(custom)), custom));
});

test('свои раскладки: окно, действия и кнопки есть в приложении', () => {
  const main = readFileSync(new URL('../src/ui/main.js', import.meta.url), 'utf8');
  const panels = readFileSync(new URL('../src/ui/panels.js', import.meta.url), 'utf8');
  for (const k of ["'my-save'", "'my-ok'", "'my-del'", "'my-restore'", "'mylayout'", 'chooseMyLayout', 'readLayouts', 'writeLayouts', 'Браузер не даёт сохранить раскладку']) assert.ok(main.includes(k), k);
  for (const k of ['data-act="my-save"', 'data-act="my-del"', 'data-my=', "tip('my-save')", "tip('my-del')"]) assert.ok(panels.includes(k), k);
});

test('«Одна на разворот» в списке готовых раскладок в любом режиме сетки, вторым номером (§52)', () => {
  const { project } = createProject(profile, { id: 'p52', now: '2026-11-19T00:00:00Z' });
  for (const mode of ['pages', 'spread']) {
    const sp = structuredClone(project.spreads[0]);
    sp.gridMode = mode;
    const html = layoutCards(sp).html;
    const ids = [...html.matchAll(/data-preset="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(ids.length, PRESETS.length, mode);
    assert.equal(ids[1], 'panorama', mode);
    assert.ok(!html.includes('data-preset="panorama" data-fid="pr-panorama" aria-disabled'), 'карточка не отключена');
  }
});
