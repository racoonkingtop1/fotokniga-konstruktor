import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHome } from '../src/ui/home.js';
import { createYdFs } from '../src/core/ydfs.js';
import { yhomeKey } from '../src/core/storages.js';
import { buildNewBook } from '../src/core/newbook.js';
import { profile } from './helpers.js';
import { memDisk } from './memdisk.js';

// Дом «Яндекс.Диск» целиком: тот же createHome, что у папки, поверх обёртки над подставным Диском (ЛОГИКА §51.14).
const K = (n, size, h = 'aa') => `${n}|${size}|${h}`;
const book = () => buildNewBook(profile, { title: 'Зарайск', layer: 'none', count: '16' }).project;

function setup({ disk = memDisk(), connected = true } = {}) {
  const store = new Map();
  const idb = { getHandle: async (k) => store.get(k) ?? null, putHandle: async (k, v) => { store.set(k, v); return { ok: true }; } };
  const state = { connected, expired: 0 };
  const ydfs = createYdFs({ client: () => (state.connected ? disk.y : null), onAuth: () => { state.expired++; }, pause: async () => {} });
  const files = new Map();   // ключ → File
  const lib = { has: (id) => files.has(id), fileOf: (id) => files.get(id), add: async () => ({ added: [], counts: {} }) };
  const metaOf = (id) => (files.has(id) ? { name: id.split('|')[0], size: files.get(id).size } : undefined);
  const source = {
    get: async (id) => { const r = await idb.getHandle(yhomeKey(id)); return r ? ydfs.dir([r.folder]) : null; },
    query: async () => (state.connected ? 'granted' : 'prompt'),
    request: async () => (state.connected ? 'granted' : 'denied'),
    put: (id, dir) => idb.putHandle(yhomeKey(id), { kind: 'yandex', folder: dir.name }),
  };
  const home = createHome({ idb, lib, metaOf, source, kind: 'yandex' });
  const put = (name, bytes) => { const id = K(name, bytes.length); files.set(id, new File([bytes], name)); return id; };
  return { home, disk, ydfs, state, put, store, files };
}

test('создать проект в Яндекс.Диске: папка, фото, книга, манифест; запись запомнена', async () => {
  const t = setup();
  const a = t.put('a.jpg', 'AAAA'); const b = t.put('b.jpg', 'BB');
  const r = await t.home.create(book(), [a, b], 'Зарайск', { id: 'bk1', parent: t.ydfs.root() });
  assert.equal(r.ok, true, r.message);
  assert.equal(r.folder, 'Зарайск');
  assert.equal(r.wrote.photos, 2);
  assert.deepEqual([...t.disk.files.keys()].sort(), ['app:/Зарайск/Зарайск.fotokniga.json', 'app:/Зарайск/photos/001.jpg', 'app:/Зарайск/photos/002.jpg', 'app:/Зарайск/ПРОЧТИ_МЕНЯ.txt', 'app:/Зарайск/пакет.json'].sort());
  assert.deepEqual(t.store.get('yhome:bk1'), { kind: 'yandex', folder: 'Зарайск' });
  assert.equal(t.home.info().kind, 'yandex');
  // порядок: фото, книга, манифест последним
  const ups = t.disk.log.filter((l) => l[0] === 'upload').map((l) => l[1]);
  assert.ok(ups.indexOf('app:/Зарайск/photos/002.jpg') < ups.indexOf('app:/Зарайск/Зарайск.fotokniga.json'));
  assert.ok(ups.indexOf('app:/Зарайск/Зарайск.fotokniga.json') < ups.indexOf('app:/Зарайск/пакет.json'));
});

test('повторное сохранение без правок ничего не отправляет; новое фото — только оно', async () => {
  const t = setup();
  const a = t.put('a.jpg', 'AAAA');
  const p = book();
  await t.home.create(p, [a], 'Книга', { id: 'bk1', parent: t.ydfs.root() });
  t.disk.log.length = 0;
  const same = await t.home.save(p, [a], {});
  assert.equal(same.ok && same.nothing, true);
  assert.equal(t.disk.log.some((l) => l[0] === 'upload'), false, 'ни одного байта не ушло');
  const c = t.put('c.jpg', 'CCC');
  const more = await t.home.save(p, [a, c], {});
  assert.equal(more.wrote.photos, 1);
  assert.deepEqual(t.disk.log.filter((l) => l[0] === 'upload').map((l) => l[1]).sort(), ['app:/Книга/photos/002.jpg', 'app:/Книга/пакет.json'].sort());
});

test('после перезагрузки: дом находится по записи, манифест читается из облака', async () => {
  const t = setup();
  const a = t.put('a.jpg', 'AAAA');
  await t.home.create(book(), [a], 'Книга', { id: 'bk1', parent: t.ydfs.root() });
  const again = createHome({ idb: { getHandle: async (k) => t.store.get(k) ?? null }, lib: { has: () => false }, metaOf: () => undefined, source: { get: async (id) => t.ydfs.dir([(await t.store.get(yhomeKey(id))).folder]), query: async () => 'granted', request: async () => 'granted', put: async () => {} }, kind: 'yandex' });
  const i = await again.attach('bk1');
  assert.equal(i.access, 'ok');
  assert.equal(i.name, 'Книга');
  assert.deepEqual(Object.keys(again.manifest().photos), [a]);
});

test('не подключён: доступ «нужен», запись отказывает с понятным текстом; подключили, но в папке не проект — «не найден»', async () => {
  const t = setup({ connected: false });
  const a = t.put('a.jpg', 'AAAA');
  t.store.set('yhome:bk1', { kind: 'yandex', folder: 'Книга' });
  const i = await t.home.attach('bk1');
  assert.equal(i.access, 'ask');
  const s = await t.home.save(book(), [a], {});
  assert.deepEqual([s.ok, s.code, s.message], [false, 'access', 'Подключите Яндекс.Диск в «Настройках»']);
  assert.equal((await t.home.regain()).ok, false);
  t.disk.dirs.add('app:/Книга');
  await t.disk.y.upload('app:/Книга/пакет.json', new Blob(['{}']));
  t.state.connected = true;
  assert.equal((await t.home.regain()).ok, false, 'пакет.json пустой: не проект — Диск доступен, но папка не наша');
});

test('нет сети при записи: понятная причина, дом остаётся доступным; вход истёк при записи — доступ «нужен»', async () => {
  const disk = memDisk();
  const t = setup({ disk });
  const a = t.put('a.jpg', 'AAAA');
  const p = book();
  await t.home.create(p, [a], 'Книга', { id: 'bk1', parent: t.ydfs.root() });
  const c = t.put('c.jpg', 'CCC');
  const y = disk.y.upload;
  disk.y.upload = async () => ({ ok: false, code: 'net' });
  const net = await t.home.save(p, [a, c], {});
  assert.deepEqual([net.ok, net.code, net.message], [false, 'net', 'Нет сети. Проверьте подключение и повторите']);
  assert.equal(t.home.info().access, 'ok');
  disk.y.upload = async () => ({ ok: false, code: 'auth' });
  const auth = await t.home.save(p, [a, c], {});
  assert.deepEqual([auth.ok, auth.code, auth.message], [false, 'access', 'Войдите в Яндекс.Диск снова']);
  assert.equal(t.home.info().access, 'ask');
  assert.ok(t.state.expired >= 1, 'настройки узнают, что вход истёк');
  disk.y.upload = y;
});

test('файл больше лимита пропускается, остальные идут; не хватило места — понятный отказ', async () => {
  const disk = memDisk({ fail: { upload: (p) => (p.endsWith('/001.jpg') ? 'big' : null) } });
  const t = setup({ disk });
  const a = t.put('a.jpg', 'AAAA'); const b = t.put('b.jpg', 'BB');
  const r = await t.home.create(book(), [a, b], 'Книга', { id: 'bk1', parent: t.ydfs.root() });
  assert.equal(r.ok, true);
  assert.equal(r.big, 1);
  assert.equal(r.wrote.photos, 1);
  const full = setup({ disk: memDisk({ fail: { upload: (p) => (p.includes('photos') ? 'space' : null) } }) });
  const f = await full.home.create(book(), [full.put('a.jpg', 'AAAA')], 'Книга', { id: 'bk2', parent: full.ydfs.root() });
  assert.deepEqual([f.ok, f.code, f.message], [false, 'space', 'В хранилище не хватает места']);
  assert.equal(full.disk.dirs.has('app:/Книга'), false, 'недописанный проект убран');
});
