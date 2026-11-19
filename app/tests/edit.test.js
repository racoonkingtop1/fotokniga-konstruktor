import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { placePhoto, clearCellAt, chooseLayout, setSpacing, setGridMode, usage } from '../src/core/edit.js';
import { createStore, HISTORY_LIMIT } from '../src/ui/store.js';

const NOW = '2026-10-26T12:00:00Z';
const fresh = () => {
  const { project } = createProject(profile, { id: 'p1', now: '2026-10-26T00:00:00Z' });
  return chooseLayout(project, profile, 0, 'four', NOW).project;
};
const cid = (p, k, i = 0) => p.spreads[i].grid.cells[k].id;

test('поставить фото: ячейка заполнена, исходный проект не тронут, ревизия выросла', () => {
  const p = fresh();
  const r = placePhoto(p, 0, cid(p, 0), 'a', NOW);
  assert.ok(r.ok);
  assert.equal(r.project.spreads[0].grid.cells[0].content.photo, 'a');
  assert.equal(p.spreads[0].grid.cells[0].content, null);
  assert.equal(r.project.revision, p.revision + 1);
  assert.equal(r.project.updatedAt, NOW);
});

test('поставить другое фото на занятую ячейку: прежнее возвращается в ленту', () => {
  const p0 = fresh();
  const p = placePhoto(p0, 0, cid(p0, 0), 'a', NOW).project;
  const r = placePhoto(p, 0, cid(p, 0), 'b', NOW);
  assert.deepEqual(r.freed, ['a']);
});

test('очистить ячейку: фото в ленту; пустую очищать можно без ошибки', () => {
  const p0 = fresh();
  const p = placePhoto(p0, 0, cid(p0, 1), 'a', NOW).project;
  const r = clearCellAt(p, 0, cid(p, 1), NOW);
  assert.deepEqual(r.freed, ['a']);
  assert.ok(clearCellAt(r.project, 0, cid(r.project, 1), NOW).ok);
});

test('нет разворота или ячейки — отказ с причиной', () => {
  const p = fresh();
  assert.equal(placePhoto(p, 99, 'x', 'a').code, 'range');
  assert.equal(placePhoto(p, 0, 'нет', 'a').reason, 'no-cell');
});

test('смена раскладки: лишние фото уходят в ленту, остальные по порядку чтения', () => {
  const p = fresh();
  p.spreads[0].grid.cells.forEach((c, i) => { c.content = { photo: 'f' + i }; });
  const r = chooseLayout(p, profile, 0, 'two-pages', NOW);
  assert.deepEqual(r.freed, ['f2', 'f3']);
  assert.deepEqual(r.project.spreads[0].grid.cells.map((c) => c.content.photo), ['f0', 'f1']);
});

test('панорама при «по страницам» (§52): режим переключается в той же правке, одна ревизия', () => {
  const p = fresh();
  assert.equal(p.spreads[0].gridMode, 'pages');
  p.spreads[0].grid.cells.forEach((c, i) => { c.content = { photo: 'f' + i }; });
  const r = chooseLayout(p, profile, 0, 'panorama', NOW);
  assert.ok(r.ok);
  assert.equal(r.switched, 1);
  assert.equal(r.project.spreads[0].gridMode, 'spread');
  assert.equal(r.project.spreads[0].grid.cells.length, 1);
  assert.equal(r.project.spreads[0].grid.cells[0].content.photo, 'f0');
  assert.deepEqual(r.freed, ['f1', 'f2', 'f3']);
  assert.equal(r.project.revision, p.revision + 1);
  assert.equal(p.spreads[0].gridMode, 'pages', 'исходный проект не тронут');
});

test('панорама при «на весь разворот»: режим не меняется, switched нет', () => {
  const p = setGridMode(fresh(), profile, 0, 'spread', NOW).project;
  const r = chooseLayout(p, profile, 0, 'panorama', NOW);
  assert.ok(r.ok);
  assert.equal(r.switched, undefined);
});

test('обычная раскладка при «по страницам» режим не трогает', () => {
  const r = chooseLayout(fresh(), profile, 0, 'six', NOW);
  assert.ok(r.ok);
  assert.equal(r.switched, undefined);
  assert.equal(r.project.spreads[0].gridMode, 'pages');
});

test('поля и зазор: в пределах 0…30 и 0…20; вне — отказ без изменений', () => {
  const p = fresh();
  assert.equal(setSpacing(p, profile, 0, 'marginMm', 5, NOW).project.spreads[0].marginMm, 5);
  assert.equal(setSpacing(p, profile, 0, 'gapMm', 2, NOW).project.spreads[0].gapMm, 2);
  assert.equal(setSpacing(p, profile, 0, 'marginMm', 31, NOW).code, 'range');
  assert.equal(setSpacing(p, profile, 0, 'gapMm', -1, NOW).code, 'range');
  assert.equal(setSpacing(p, profile, 0, 'gapMm', NaN, NOW).code, 'range');
  assert.equal(setSpacing(p, profile, 0, 'цвет', 1, NOW).code, 'key');
  assert.equal(p.spreads[0].marginMm, 0);
});

test('использование фото: сколько раз стоит в книге', () => {
  let p = fresh();
  p = placePhoto(p, 0, cid(p, 0), 'a', NOW).project;
  p = placePhoto(p, 0, cid(p, 1), 'a', NOW).project;
  assert.equal(usage(p).get('a'), 2);
  assert.equal(usage(p).get('b'), undefined);
});

test('история: правка → Ctrl+Z → Ctrl+Y; новая правка очищает «вперёд»', () => {
  const s = createStore(fresh());
  const p0 = s.get().project;
  const p1 = placePhoto(p0, 0, cid(p0, 0), 'a', NOW).project;
  s.commit(p1);
  assert.ok(s.canUndo() && !s.canRedo());
  s.undo();
  assert.equal(s.get().project, p0);
  assert.ok(s.canRedo());
  s.redo();
  assert.equal(s.get().project, p1);
  s.undo();
  s.commit(placePhoto(p0, 0, cid(p0, 1), 'b', NOW).project);
  assert.ok(!s.canRedo());
  assert.equal(s.undo(), true);
  assert.equal(s.undo(), false, 'дальше начала не уйти');
});

test('история: reset открывает другую книгу с чистой историей', () => {
  const s = createStore(fresh());
  const p0 = s.get().project;
  s.commit(placePhoto(p0, 0, cid(p0, 0), 'a', NOW).project);
  s.patch({ cur: 1, sel: 'c1' });
  const other = fresh();
  s.reset(other);
  assert.equal(s.get().project, other);
  assert.deepEqual([s.get().cur, s.get().sel, s.canUndo(), s.canRedo()], [0, null, false, false]);
});

test('история: в режиме «только чтение» проект не меняется, выбор — можно', () => {
  const s = createStore(fresh());
  const p0 = s.get().project;
  s.lock(true);
  s.commit(placePhoto(p0, 0, cid(p0, 0), 'a', NOW).project);
  s.preview(placePhoto(p0, 0, cid(p0, 0), 'a', NOW).project);
  assert.equal(s.get().project, p0);
  assert.deepEqual([s.canUndo(), s.undo(), s.redo()], [false, false, false]);
  s.patch({ sel: 'c1' });
  assert.equal(s.get().sel, 'c1');
  s.reset(fresh());
  s.lock(false);
  s.commit(placePhoto(s.get().project, 0, cid(s.get().project, 0), 'a', NOW).project);
  assert.ok(s.canUndo());
});

test('история: не больше 100 шагов; выбор и номер разворота в историю не идут', () => {
  const s = createStore(fresh());
  for (let i = 0; i < HISTORY_LIMIT + 20; i++) {
    s.commit(setSpacing(s.get().project, profile, 0, 'gapMm', i % 2 ? 2 : 3, NOW).project);
  }
  let n = 0;
  while (s.undo()) n++;
  assert.equal(n, HISTORY_LIMIT);
  s.patch({ sel: 'c1', cur: 3 });
  assert.equal(s.canRedo(), true, 'patch не трогает историю');
});

test('перенос фото между ячейками: обмен, переезд, отказ на «пустое место»', async () => {
  const { movePhotoAt } = await import('../src/core/edit.js');
  let p = fresh();
  p = placePhoto(p, 0, cid(p, 0), 'a', NOW).project;
  p = placePhoto(p, 0, cid(p, 1), 'b', NOW).project;
  const sw = movePhotoAt(p, 0, cid(p, 0), cid(p, 1), NOW);
  assert.deepEqual(sw.project.spreads[0].grid.cells.slice(0, 2).map((c) => c.content.photo), ['b', 'a']);
  const mv = movePhotoAt(p, 0, cid(p, 0), cid(p, 2), NOW);
  assert.equal(mv.project.spreads[0].grid.cells[0].content, null);
  assert.equal(mv.project.spreads[0].grid.cells[2].content.photo, 'a');
  assert.equal(movePhotoAt(p, 0, cid(p, 0), null, NOW).ok, false);
});

test('живая правка: промежуточные виды не попадают в историю, итог — одним шагом', () => {
  const p = fresh();
  const st = createStore(p);
  const v = (n) => ({ ...structuredClone(p), title: `v${n}` });
  st.preview(v(1)); st.preview(v(2)); st.preview(v(3));
  assert.equal(st.get().project.title, 'v3');
  assert.equal(st.canUndo(), true);
  st.commit(v(3));
  assert.equal(st.undo(), true);
  assert.equal(st.get().project.title, p.title);   // один шаг назад возвращает состояние до всей правки
  assert.equal(st.canUndo(), false);
});

test('живая правка: отмена до закрепления возвращает исходный проект без записи в историю', () => {
  const p = fresh();
  const st = createStore(p);
  st.preview({ ...structuredClone(p), title: 'x' });
  st.cancelPreview();
  assert.equal(st.get().project.title, p.title);
  assert.equal(st.canUndo(), false);
});

test('имя проекта: хранится как введено, без краёв, до 60 знаков; пустое допустимо', async () => {
  const { setName } = await import('../src/core/edit.js');
  const { validateProject } = await import('../src/core/project.js');
  const { stripUnknown } = await import('../src/core/savefile.js');
  const p = createProject(profile, { spreads: 2 }).project;
  assert.equal('name' in p, false);
  assert.ok(validateProject(p, profile).ok, 'старый проект без name открывается');
  const r = setName(p, '  Осенний Зарайск  ');
  assert.equal(r.project.name, 'Осенний Зарайск');
  assert.equal(p.name, undefined, 'исходный проект не тронут');
  assert.equal(setName(r.project, 'Осенний Зарайск').project, r.project, 'то же имя — без правки');
  assert.equal(setName(r.project, 'я'.repeat(100)).project.name.length, 60);
  assert.equal(setName(r.project, '').project.name, '');
  assert.ok(validateProject(setName(r.project, '').project, profile).ok);
  assert.equal(validateProject({ ...r.project, name: 5 }, profile).ok, false);
  assert.equal(stripUnknown(r.project).name, 'Осенний Зарайск', 'имя доходит в ссылке');
});

test('режим сетки: на весь разворот → по страницам делит панораму по сгибу, фото слева; можно вернуть', () => {
  const p0 = fresh();
  const s = setGridMode(p0, profile, 0, 'spread', NOW);
  assert.ok(s.ok);
  assert.equal(s.divided, 0);
  assert.equal(s.project.spreads[0].gridMode, 'spread');
  let p = chooseLayout(s.project, profile, 0, 'panorama', NOW).project;
  p = placePhoto(p, 0, cid(p, 0), 'a', NOW).project;
  const r = setGridMode(p, profile, 0, 'pages', NOW);
  assert.ok(r.ok);
  assert.equal(r.divided, 1);
  const sp = r.project.spreads[0];
  assert.equal(sp.gridMode, 'pages');
  assert.deepEqual(sp.grid.cells.map((c) => c.content?.photo ?? null).sort(), ['a', null]);
  assert.equal(p.spreads[0].gridMode, 'spread');   // исходный проект не тронут
  assert.equal(r.project.revision, p.revision + 1);
});

test('режим сетки: тот же режим — ничего не меняется; неизвестный режим и разворот — отказ', () => {
  const p = fresh();
  const same = setGridMode(p, profile, 0, 'pages', NOW);
  assert.ok(same.ok && same.same);
  assert.equal(same.project, p);
  assert.equal(setGridMode(p, profile, 0, 'x', NOW).code, 'mode');
  assert.equal(setGridMode(p, profile, 99, 'spread', NOW).code, 'range');
});

test('режим сетки: «по страницам» без панорам не делит ничего', () => {
  const p = setGridMode(fresh(), profile, 0, 'spread', NOW).project;
  const r = setGridMode(p, profile, 0, 'pages', NOW);
  assert.ok(r.ok);
  assert.equal(r.divided, 0);
});
