import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHome } from '../src/ui/home.js';
import { createYdFs } from '../src/core/ydfs.js';
import { yhomeKey } from '../src/core/storages.js';
import { buildNewBook } from '../src/core/newbook.js';
import { sameBase, versionFile } from '../src/core/home.js';
import { profile } from './helpers.js';
import { memDisk } from './memdisk.js';

// Этап Б1.3а (ЛОГИКА §51.15): сверка версий, «Создать заново», очистка служебных папок. Два «устройства» — два дома на одном Диске.
const K = (n, size, h = 'aa') => `${n}|${size}|${h}`;
const book = () => buildNewBook(profile, { title: 'Зарайск', layer: 'none', count: '16' }).project;
const edit = (p, n = 1) => ({ ...p, note: n });

function device(disk) {
  const store = new Map();
  const idb = { getHandle: async (k) => store.get(k) ?? null, putHandle: async (k, v) => { store.set(k, v); return { ok: true }; } };
  const ydfs = createYdFs({ client: () => disk.y, onAuth: () => {}, pause: async () => {} });
  const files = new Map();
  const lib = { has: (id) => files.has(id), fileOf: (id) => files.get(id), add: async () => ({ added: [], counts: {} }) };
  const metaOf = (id) => (files.has(id) ? { name: id.split('|')[0], size: files.get(id).size } : undefined);
  const source = {
    get: async (id) => { const r = await idb.getHandle(yhomeKey(id)); return r ? ydfs.dir([r.folder]) : null; },
    query: async () => 'granted', request: async () => 'granted',
    put: (id, dir) => idb.putHandle(yhomeKey(id), { kind: 'yandex', folder: dir.name }),
  };
  const home = createHome({ idb, lib, metaOf, source, kind: 'yandex' });
  const put = (name, bytes) => { const id = K(name, bytes.length); files.set(id, new File([bytes], name)); return id; };
  return { home, ydfs, store, put };
}

// первое устройство создаёт проект, второе подключается к той же папке
async function two(disk = memDisk()) {
  const a = device(disk); const b = device(disk);
  const p = book();
  const ph = a.put('a.jpg', 'AAAA');
  const r = await a.home.create(p, [ph], 'Книга', { id: 'bk1', parent: a.ydfs.root() });
  assert.equal(r.ok, true, r.message);
  b.store.set(yhomeKey('bk1'), { kind: 'yandex', folder: 'Книга' });
  assert.equal((await b.home.attach('bk1')).access, 'ok');
  b.put('a.jpg', 'AAAA');
  return { a, b, p, ph, disk };
}

test('чистые функции: основа сверки и имя файла версии', () => {
  assert.equal(sameBase({ revision: 3, savedAt: 10 }, { revision: 3, savedAt: 10 }), true);
  assert.equal(sameBase({ revision: 3, savedAt: 10 }, { revision: 4, savedAt: 10 }), false);
  assert.equal(sameBase({ revision: 3, savedAt: 10 }, { revision: 3, savedAt: 11 }), false);
  assert.equal(sameBase({}, { revision: 0, savedAt: 0 }), true);
  assert.match(versionFile('Зарайск.fotokniga.json', 'облако', new Date(2026, 10, 20, 14, 5).getTime()), /^Зарайск_облако_20261120-1405\.fotokniga\.json$/);
});

test('сверка: чужая запись → конфликт, ничего не записано; совпало — запись идёт', async () => {
  const { a, b, p, disk } = await two();
  assert.equal((await b.home.save(edit(p, 1), [], {})).ok, true, 'второе устройство записало первым');
  disk.log.length = 0;
  const r = await a.home.save(edit(p, 2), [], {});
  assert.deepEqual([r.ok, r.code], [false, 'conflict']);
  assert.equal(r.theirs.revision, 2);
  assert.equal(disk.log.some((l) => l[0] === 'upload'), false, 'при конфликте ни одного байта не ушло');
  assert.equal([...disk.files.keys()].some((k) => k.includes('_версии')), false);
  // тот, кто писал последним, свою основу знает: его следующая запись проходит
  assert.equal((await b.home.save(edit(p, 3), [], {})).ok, true);
});

test('сверка: нечего писать — не сверяем, «Уже сохранено»', async () => {
  const { a, b, p } = await two();
  await b.home.save(edit(p, 1), [], {});
  const r = await a.home.save(p, [], {});
  assert.equal(r.ok && r.nothing, true);
});

test('«Оставить здесь»: облачная книга уходит в _версии до записи, чужие ключи манифеста целы', async () => {
  const { a, b, p, disk } = await two();
  const extra = b.put('x.jpg', 'XXXXX');
  const theirs = edit(p, 'чужая');
  assert.equal((await b.home.save(theirs, [b.put('a.jpg', 'AAAA'), extra], {})).ok, true);
  const mine = edit(p, 'моя');
  const r = await a.home.save(mine, [], { resolve: 'mine' });
  assert.equal(r.ok, true, r.message);
  assert.equal(r.replaced, true);
  const ver = [...disk.files.keys()].filter((k) => k.startsWith('app:/Книга/_версии/'));
  assert.equal(ver.length, 1);
  assert.match(ver[0], /Книга_облако_\d{8}-\d{4}\.fotokniga\.json$/);
  assert.equal(JSON.parse(await disk.files.get(ver[0]).text()).note, 'чужая');
  assert.equal(JSON.parse(await disk.files.get('app:/Книга/Книга.fotokniga.json').text()).note, 'моя');
  const m = JSON.parse(await disk.files.get('app:/Книга/пакет.json').text());
  assert.ok(Object.keys(m.photos).includes(extra), 'ключ чужого фото остался в манифесте');
});

test('«Оставить здесь»: копию сохранить не удалось — ничего не заменено', async () => {
  const disk = memDisk({ fail: { upload: (p) => (p.includes('/_версии/') ? 'server' : null) } });
  const { a, b, p } = await two(disk);
  await b.home.save(edit(p, 'чужая'), [], {});
  const before = await disk.files.get('app:/Книга/Книга.fotokniga.json').text();
  const r = await a.home.save(edit(p, 'моя'), [], { resolve: 'mine' });
  assert.deepEqual([r.ok, r.code], [false, 'versions']);
  assert.equal(r.message, 'Не удалось сохранить прежнюю версию в «_версии»: ничего не заменено');
  assert.equal(await disk.files.get('app:/Книга/Книга.fotokniga.json').text(), before);
});

test('«Взять из облака»: что лежит в проекте, своя книга в _версии, основа сменилась', async () => {
  const { a, b, p, disk } = await two();
  await b.home.save(edit(p, 'чужая'), [], {});
  const t = await a.home.fetchTheirs();
  assert.equal(t.ok, true);
  assert.equal(t.revision, 2);
  assert.equal(t.spreads, p.spreads.length);
  assert.equal(JSON.parse(t.text).note, 'чужая');
  assert.equal((await a.home.keepMine(edit(p, 'моя'))).ok, true);
  const ver = [...disk.files.keys()].filter((k) => k.includes('/_версии/'));
  assert.match(ver[0], /Книга_здесь_/);
  assert.equal(JSON.parse(await disk.files.get(ver[0]).text()).note, 'моя');
  a.home.rebase(t.m);
  assert.equal((await a.home.save(JSON.parse(t.text), [], {})).nothing, true, 'книга совпала с облачной');
  assert.equal((await a.home.save(edit(p, 'дальше'), [], {})).ok, true, 'после смены основы конфликта нет');
});

test('проект пропал при записи: исход «не найден»; «Создать заново» — то же имя, а при занятом _2; запись о доме после успеха', async () => {
  const { a, p, ph, disk } = await two();
  for (const k of [...disk.files.keys()]) disk.files.delete(k);
  disk.dirs.delete('app:/Книга');
  const lost = await a.home.save(edit(p, 5), [ph], {});
  assert.deepEqual([lost.ok, lost.code, lost.message], [false, 'lost', 'Проект не найден в Яндекс.Диске']);
  assert.equal(a.home.info().access, 'lost');
  const again = await a.home.create(edit(p, 5), [ph], 'Книга', { id: 'bk1', parent: a.ydfs.root() });
  assert.equal(again.ok, true, again.message);
  assert.equal(again.folder, 'Книга');
  assert.equal(a.home.info().access, 'ok');
  // старая папка вернулась из корзины: новая получает _2, запись о доме смотрит на новую
  const c = await a.home.create(edit(p, 6), [ph], 'Книга', { id: 'bk1', parent: a.ydfs.root() });
  assert.equal(c.folder, 'Книга_2');
  assert.deepEqual(a.store.get('yhome:bk1'), { kind: 'yandex', folder: 'Книга_2' });
});

test('«Создать заново»: сбой — запись о доме прежняя, недописанная папка в корзине', async () => {
  const disk = memDisk();
  const a = device(disk);
  const p = book();
  const ph = a.put('a.jpg', 'AAAA');
  a.store.set('yhome:bk1', { kind: 'yandex', folder: 'Старая' });
  disk.y.upload = async () => ({ ok: false, code: 'net' });
  const r = await a.home.create(p, [ph], 'Старая', { id: 'bk1', parent: a.ydfs.root() });
  assert.equal(r.ok, false);
  assert.deepEqual(a.store.get('yhome:bk1'), { kind: 'yandex', folder: 'Старая' });
  assert.equal(disk.dirs.has('app:/Старая'), false);
});

test('очистка: счёт, удаление по одному (в облаке — в корзину), _версии по галочке, частичный сбой', async () => {
  const { a, b, p, ph, disk } = await two();
  const z = a.put('z.jpg', 'ZZ');
  await a.home.save(p, [ph, z], {});
  a.home.markRemoved([z], true);
  const s = await a.home.save(edit(p, 1), [ph, z], {});
  assert.equal(s.trashed, 1);
  await b.home.attach('bk1');
  assert.equal((await b.home.save(edit(p, 'чужая'), [], {})).ok, true);
  // конфликт отдаёт копию в _версии
  await a.home.save(edit(p, 2), [ph], { resolve: 'mine' });
  const c = await a.home.trashCount();
  assert.deepEqual([c.n, c.bytes, c.versions], [1, 2, 1]);
  const r1 = await a.home.emptyTrash({ removed: true });
  assert.deepEqual([r1.ok, r1.done, r1.total], [true, 1, 1]);
  assert.equal([...disk.files.keys()].some((k) => k.includes('_убрано')), false);
  assert.equal([...disk.files.keys()].some((k) => k.includes('_версии')), true, '_версии без галочки не трогаем');
  const r2 = await a.home.emptyTrash({ removed: false, versions: true });
  assert.equal(r2.ok, true);
  assert.equal([...disk.files.keys()].some((k) => k.includes('_версии')), false);
  assert.deepEqual(await a.home.trashCount(), { n: 0, bytes: 0, versions: 0 });
});

test('очистка: сбой на втором файле — «убрано 1 из 2», остальное осталось', async () => {
  const { a, p, ph, disk } = await two();
  const x = a.put('x.jpg', 'XX'); const y = a.put('y.jpg', 'YYY');
  await a.home.save(p, [ph, x, y], {});
  a.home.markRemoved([x, y], true);
  await a.home.save(edit(p, 1), [ph, x, y], {});
  assert.equal((await a.home.trashCount()).n, 2);
  const t = disk.y.trash;
  let n = 0;
  disk.y.trash = async (path) => (++n === 2 ? { ok: false, code: 'auth' } : t(path));
  const r = await a.home.emptyTrash({ removed: true });
  assert.deepEqual([r.ok, r.done, r.total], [false, 1, 2]);
  assert.equal((await a.home.trashCount()).n, 1);
});
