import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyHome, homeFrom, hashText, planHomeSave, applyHomeSave, filesToRemove, nothingToWrite, scanHome, planAddFolder, tailOfKey } from '../src/core/home.js';
import { readManifest } from '../src/core/package.js';

const K = (path, size, h = 'aa') => `${path}|${size}|${h}`;
const proj = (...ids) => ids;
const meta = (sizes = {}) => (id) => ({ name: id.split('|')[0].split('/').pop(), size: sizes[id] ?? 100 });

test('первое сохранение копирует всё и нумерует файлы', () => {
  const m = emptyHome('Книга.fotokniga.json');
  const a = K('a/x.jpg', 100); const b = K('a/y.png', 200, 'bb');
  const p = planHomeSave(proj(a, b), m, [], () => true, meta());
  assert.deepEqual(p.copy.map((e) => e.file), ['photos/001.jpg', 'photos/002.png']);
  assert.equal(p.next, 3);
});

test('повторное сохранение без правок ничего не пишет', () => {
  let m = emptyHome('Б.fotokniga.json');
  const a = K('x.jpg', 100);
  const p1 = planHomeSave(proj(a), m, [], () => true, meta());
  m = applyHomeSave(m, p1, { bookHash: 'h1', savedAt: 1 });
  const p2 = planHomeSave(proj(a), m, ['001.jpg'], () => true, meta());
  assert.equal(p2.copy.length, 0);
  assert.equal(p2.keep.length, 1);
  assert.equal(nothingToWrite(m, p2, 'h1'), true);
  assert.equal(nothingToWrite(m, p2, 'h2'), false);
});

test('имя файла не меняется, новое фото берёт следующий номер', () => {
  let m = emptyHome('Б.fotokniga.json');
  const a = K('x.jpg', 100); const b = K('y.jpg', 120, 'bb');
  m = applyHomeSave(m, planHomeSave(proj(a), m, [], () => true, meta()), { bookHash: 'h', savedAt: 1 });
  const p = planHomeSave(proj(b, a), m, ['001.jpg'], () => true, meta());
  assert.deepEqual(p.copy.map((e) => e.file), ['photos/002.jpg']);
  assert.equal(m.photos[a], 'photos/001.jpg');
});

test('тот же снимок под другим путём не копируется второй раз', () => {
  let m = emptyHome('Б.fotokniga.json');
  const a = K('a/x.jpg', 100); const twin = K('b/x.jpg', 100);
  m = applyHomeSave(m, planHomeSave(proj(a), m, [], () => true, meta()), { bookHash: 'h', savedAt: 1 });
  const p = planHomeSave(proj(a, twin), m, ['001.jpg'], () => true, meta());
  assert.equal(p.copy.length, 0);
  assert.deepEqual(p.link, [{ id: twin, file: 'photos/001.jpg', name: 'x.jpg' }]);
  const m2 = applyHomeSave(m, p, { bookHash: 'h', savedAt: 2 });
  assert.equal(m2.photos[twin], 'photos/001.jpg');
});

test('файл пропал из папки: если фото есть у страницы — копируется заново, имя то же не гарантируется, но запись цела', () => {
  let m = emptyHome('Б.fotokniga.json');
  const a = K('x.jpg', 100);
  m = applyHomeSave(m, planHomeSave(proj(a), m, [], () => true, meta()), { bookHash: 'h', savedAt: 1 });
  const p = planHomeSave(proj(a), m, [], () => true, meta());
  assert.equal(p.copy.length, 1);
  assert.equal(p.keep.length, 0);
});

test('нет фото ни у страницы, ни в доме → lost; есть в доме без файла у страницы → не трогаем', () => {
  let m = emptyHome('Б.fotokniga.json');
  const a = K('x.jpg', 100); const b = K('y.jpg', 100, 'bb');
  m = applyHomeSave(m, planHomeSave(proj(a), m, [], () => true, meta()), { bookHash: 'h', savedAt: 1 });
  const p = planHomeSave(proj(a, b), m, ['001.jpg'], () => false, meta());
  assert.deepEqual(p.lost, [b]);
  assert.deepEqual(p.keep, [a]);
});

test('убранное фото: ключ уходит из манифеста, файл — в _убрано только если помечен', () => {
  let m = emptyHome('Б.fotokniga.json');
  const a = K('x.jpg', 100); const b = K('y.jpg', 120, 'bb');
  m = applyHomeSave(m, planHomeSave(proj(a, b), m, [], () => true, meta()), { bookHash: 'h', savedAt: 1 });
  const p = planHomeSave(proj(a, b), m, ['001.jpg', '002.jpg'], () => true, meta(), new Set([b]));
  assert.deepEqual(p.drop, [b]);
  assert.deepEqual(filesToRemove(m, p, new Set([b])), ['002.jpg']);
  assert.deepEqual(filesToRemove(m, p, new Set()), []);
  const m2 = applyHomeSave(m, p, { bookHash: 'h', savedAt: 2 });
  assert.equal(m2.photos[b], undefined);
});

test('общий файл у двух ключей не уходит, пока на него ссылается оставшийся', () => {
  const m = { ...emptyHome('Б'), photos: { 'a|1|x': 'photos/001.jpg', 'b|1|x': 'photos/001.jpg' }, next: 2 };
  const p = planHomeSave(proj('a|1|x', 'b|1|x'), m, ['001.jpg'], () => true, meta({ 'a|1|x': 1, 'b|1|x': 1 }), new Set(['b|1|x']));
  assert.deepEqual(p.drop, ['b|1|x']);
  assert.deepEqual(filesToRemove(m, p, new Set(['b|1|x'])), []);
});

test('проверка папки: новые файлы и пропавшие фото', () => {
  const a = K('x.jpg', 100); const b = K('y.jpg', 120, 'bb');
  const m = { ...emptyHome('Б'), photos: { [a]: 'photos/001.jpg', [b]: 'photos/002.jpg' }, next: 3 };
  const r = scanHome(['001.jpg', '010.jpg', 'readme.txt', '.tmp', '009.JPG'], m, proj(a, b));
  assert.deepEqual(r.fresh, ['009.JPG', '010.jpg']);
  assert.deepEqual(r.gone, [b]);
});

test('итог добавления из папки: новые, уже есть, повторы', () => {
  const known = new Set([K('a/1.jpg', 10, 'h1')]);
  const found = [
    { id: K('a/1.jpg', 10, 'h1'), size: 10 },
    { id: K('b/2.jpg', 20, 'h2'), size: 20 },
    { id: K('b/2copy.jpg', 20, 'h2'), size: 20 },
    { id: K('c/1.jpg', 10, 'h1'), size: 10 },
    { id: K('b/3.jpg', 30, 'h3'), size: 30 },
  ];
  const r = planAddFolder(found, known);
  assert.equal(r.found, 5);
  assert.equal(r.had, 1);
  assert.equal(r.twins, 2);
  assert.equal(r.fresh.length, 2);
  assert.equal(r.bytes, 50);
});

test('манифест дома читается как пакет и несёт свои поля; чужие поля отбрасываются', () => {
  const m = { ...emptyHome('Б.fotokniga.json'), photos: { 'x|1|a': 'photos/001.jpg' }, sizes: { 'x|1|a': 5, bad: 'str' }, next: 2, bookHash: 'ab-1', revision: 3, savedAt: 9 };
  const r = readManifest(JSON.stringify({ ...m, evil: 1 }));
  assert.equal(r.ok, true);
  assert.equal(r.manifest.next, 2);
  assert.deepEqual(r.manifest.sizes, { 'x|1|a': 5 });
  assert.equal(r.manifest.evil, undefined);
});

test('пакет «Поделиться» без полей дома превращается в дом с верным next', () => {
  const r = readManifest(JSON.stringify({ kind: 'fotokniga-package', v: 1, book: 'Б.fotokniga.json', photos: { 'x|1|a': 'photos/003.jpg' } }));
  const h = homeFrom(r.manifest, ['003.jpg', '007.jpg']);
  assert.equal(h.next, 8);
});

test('список фото и имена хранятся в манифесте; ключ вне removed не теряется, даже если файла нет', () => {
  let m = emptyHome('Б');
  const a = K('IMG_1.jpg', 100);
  m = applyHomeSave(m, planHomeSave(proj(a), m, [], () => true, meta()), { bookHash: 'h', savedAt: 1 });
  assert.equal(m.names[a], 'IMG_1.jpg');
  const p = planHomeSave(proj(), m, [], () => false, meta());
  assert.deepEqual(p.drop, []);
  assert.equal(applyHomeSave(m, p, { bookHash: 'h', savedAt: 2 }).photos[a], 'photos/001.jpg');
});

test('хэш текста различает правки', () => {
  assert.notEqual(hashText('abc'), hashText('abd'));
  assert.equal(hashText('abc'), hashText('abc'));
  assert.equal(tailOfKey('a|b|1|2|ff'), '2|ff');
});
