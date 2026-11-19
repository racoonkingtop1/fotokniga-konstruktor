import test from 'node:test';
import assert from 'node:assert/strict';
import { cardState, viewList, markFound, relocateVerdict, skipDir, fmtText } from '../src/core/projects.js';

test('состояние карточки: папка готова, нужен доступ, не найдена', () => {
  assert.equal(cardState({}, { home: 'folder', perm: 'granted' }).key, 'ok');
  const a = cardState({}, { home: 'folder', perm: 'prompt' });
  assert.deepEqual([a.key, a.action], ['access', 'regain']);
  const l = cardState({}, { home: 'folder', perm: 'granted', gone: true });
  assert.deepEqual([l.key, l.action], ['lost', 'relocate']);
  assert.equal(cardState({}, { home: 'folder', perm: 'prompt', gone: true }).key, 'lost');
});

test('состояние карточки: браузер, файл пропал, копия, повреждена, считается', () => {
  assert.equal(cardState({}, { home: 'browser' }).key, 'ok');
  assert.equal(cardState({}, { home: 'browser', fileGone: true }).key, 'nofile');
  assert.equal(cardState({ copy: true }, { home: 'browser' }).key, 'copy');
  assert.equal(cardState({ bad: true }, null).key, 'bad');
  assert.equal(cardState({}, null).badge, null);
});

test('поиск без регистра и сортировка', () => {
  const l = [{ title: 'Свадьба', savedAt: 1 }, { title: 'Осенний Зарайск', savedAt: 3 }, { title: 'Дача', savedAt: 2 }];
  assert.deepEqual(viewList(l, 'зар').map((r) => r.title), ['Осенний Зарайск']);
  assert.deepEqual(viewList(l, '', 'edit').map((r) => r.title), ['Осенний Зарайск', 'Дача', 'Свадьба']);
  assert.deepEqual(viewList(l, '', 'name').map((r) => r.title), ['Дача', 'Осенний Зарайск', 'Свадьба']);
  assert.equal(viewList(l, 'море').length, 0);
  assert.equal(l[0].title, 'Свадьба', 'исходный список не меняется');
});

test('находки: известные и повторы по номеру книги не добавляются', () => {
  const r = markFound([{ id: 'a' }, { id: 'b' }, { id: 'b' }, { id: 'c' }], new Set(['a']));
  assert.deepEqual(r.fresh.map((x) => x.id), ['b', 'c']);
  assert.equal(r.rows[0].known, true);
  assert.equal(r.rows[2].known, true);
});

test('«Указать место заново»: та же книга, другая, пусто', () => {
  const rec = { id: 'p1', title: 'Зарайск' };
  assert.equal(relocateVerdict(rec, { id: 'p1', title: 'Зарайск' }).ok, true);
  const o = relocateVerdict(rec, { id: 'p2', title: 'Карелия' });
  assert.equal(o.ok, false);
  assert.match(o.message, /другого проекта: «Карелия»/);
  assert.match(o.message, /проекта «Зарайск»/);
  assert.match(relocateVerdict(rec, null).message, /нет проекта/);
});

test('служебные папки пропускаются', () => {
  for (const n of ['photos', 'Photos', '_убрано', 'export', '.git']) assert.equal(skipDir(n), true, n);
  assert.equal(skipDir('Зарайск'), false);
  assert.equal(fmtText('30x20'), '30×20');
});
