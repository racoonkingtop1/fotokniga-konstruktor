import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveDir, moveBlock, moveFail, moveDone, movePubForm, movePubDone, moveWait, moveRunText, KEPT } from '../src/core/move.js';
import { createHome, folderSource } from '../src/ui/home.js';
import { createHomeSwitch } from '../src/ui/homeswitch.js';
import { createYdFs } from '../src/core/ydfs.js';
import { yhomeKey } from '../src/core/storages.js';
import { buildNewBook } from '../src/core/newbook.js';
import { profile } from './helpers.js';
import { memDisk } from './memdisk.js';

// Этап В (ЛОГИКА §51.18): «Перенести проект…» — решения и смена дома на подставных Диске и папке.
const K = (n, size, h = 'aa') => `${n}|${size}|${h}`;
const book = () => buildNewBook(profile, { title: 'Зарайск', layer: 'none', count: '16' }).project;

/* ---------- решения ---------- */
test('направление: из папки — в облако, из Яндекс.Диска — на диск', () => {
  assert.equal(moveDir('folder'), 'cloud');
  assert.equal(moveDir('yandex'), 'disk');
});

const ok = { readOnly: false, conflict: false, dir: 'cloud', access: 'ok', kind: 'folder', name: 'Зарайск', connected: true, canDir: true, wanted: 0 };

test('что мешает начать: только чтение, конфликт, нет папок, Диск не подключён, нет доступа', () => {
  assert.equal(moveBlock(ok), null);
  assert.equal(moveBlock({ ...ok, readOnly: true }).text, 'Книга открыта только для чтения');
  const c = moveBlock({ ...ok, conflict: true });
  assert.equal(c.text, 'Сначала решите, какая версия верна');
  assert.deepEqual(c.action, { act: 'home-resolve', label: 'Решить' });
  assert.equal(moveBlock({ ...ok, readOnly: true, conflict: true }).code, 'readonly', 'только чтение важнее конфликта');
  assert.equal(moveBlock({ ...ok, dir: 'disk', kind: 'yandex', canDir: false }).code, 'nodir');
  const off = moveBlock({ ...ok, connected: false });
  assert.equal(off.text, 'Яндекс.Диск не подключён');
  assert.equal(off.action.act, 'home-connect');
  const a = moveBlock({ ...ok, access: 'ask' });
  assert.equal(a.code, 'access');
  assert.match(a.text, /«Зарайск»/);
  assert.equal(a.action.act, 'home-regain');
});

test('с Яндекс.Диска на диск: подключён не нужен, пока все фото на странице; иначе просит подключить', () => {
  const yd = { ...ok, dir: 'disk', kind: 'yandex', connected: false };
  assert.equal(moveBlock(yd), null, 'все фото на странице: Диск не нужен');
  assert.equal(moveBlock({ ...yd, wanted: 3 }).text, 'Подключите Яндекс.Диск: не все фото на странице');
  assert.equal(moveBlock({ ...yd, access: 'ask' }).text, 'Подключите Яндекс.Диск: не все фото на странице', 'манифест не прочитан — как «не все фото»');
  const on = moveBlock({ ...yd, connected: true, access: 'offline' });
  assert.equal(on.text, 'Яндекс.Диск недоступен: не все фото на странице');
  assert.equal(on.action.label, 'Повторить');
});

test('ожидание загрузки: числа берутся из загрузчика', () => {
  assert.equal(moveWait(0, null), null);
  assert.deepEqual(moveWait(29, { i: 12, n: 41, st: 'run' }), { wait: true, text: 'Догружаю фото: 12 из 41', pc: 29, stopped: false });
  assert.equal(moveWait(29, { i: 12, n: 41, st: 'stop' }).stopped, true);
  assert.equal(moveWait(5, null).text, 'Догружаю фото…');
});

test('сбои: каждый говорит, что проект остался в прежнем месте', () => {
  assert.equal(moveFail({ code: 'stopped' }, 'cloud', 41).text, `Остановлено. ${KEPT}`);
  const sp = moveFail({ code: 'space', done: 19 }, 'disk', 41);
  assert.equal(sp.text, `Не хватило места: записано 19 из 41 фото. Выберите другую папку или освободите место. ${KEPT}`);
  assert.equal(sp.kind, 'bad');
  assert.equal(moveFail({ code: 'net', message: 'Нет сети. Проверьте подключение и повторите' }, 'cloud', 41).text, `Нет сети. Проверьте подключение и повторите. ${KEPT}`);
  assert.equal(moveFail({ code: 'space', message: 'В Яндекс.Диске не хватило места.' }, 'cloud', 41).text, `В Яндекс.Диске не хватило места. ${KEPT}`, 'точка в конце не двоится');
  assert.equal(moveFail({ code: 'write' }, 'disk', 3).text, `Не удалось записать. ${KEPT}`);
});

test('итог: куда переехал, что пропущено, что осталось на прежнем месте', () => {
  const c = moveDone({ r: { wrote: { photos: 41 }, folder: 'Зарайск' }, dir: 'cloud', title: 'Зарайск', was: 'Зарайск' });
  assert.equal(c.lead, 'Проект «Зарайск» теперь в Яндекс.Диске: данные и 41 фото');
  assert.deepEqual(c.warns, []);
  assert.match(c.keep, /осталась в папке «Зарайск» на диске.*не обновляется.*Удалите её сами/);
  const d = moveDone({ r: { wrote: { photos: 40 }, folder: 'Зарайск_2', lost: 2, big: 1 }, dir: 'disk', title: 'Зарайск', was: 'Зарайск' });
  assert.equal(d.lead, 'Проект «Зарайск» теперь в папке «Зарайск_2»: данные и 40 фото');
  assert.deepEqual(d.warns, ['Для 2 фото нет файлов. В новый дом они не вошли', 'Слишком большие для хранилища, пропущены: 1']);
  assert.match(d.keep, /осталась в Яндекс.Диске \(папка «Зарайск»\).*«Из Яндекс.Диска…»/);
  assert.equal(moveRunText('cloud'), 'Отправляю фото в Яндекс.Диск');
  assert.equal(moveRunText('disk'), 'Копирую фото');
});

/* ---------- смена дома на подставных Диске и папке ---------- */
function memDir(name = 'root', log = []) {
  const files = new Map(); const dirs = new Map();
  const d = {
    kind: 'directory', name, files, dirs, log,
    async *entries() { for (const k of [...dirs.keys(), ...files.keys()]) yield [k, dirs.get(k) ?? files.get(k)]; },
    async getDirectoryHandle(n, o) { if (!dirs.has(n)) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); dirs.set(n, memDir(n, log)); } return dirs.get(n); },
    async getFileHandle(n, o) {
      if (!files.has(n)) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); files.set(n, { kind: 'file', name: n, data: null }); }
      const f = files.get(n);
      return { name: n, kind: 'file', async getFile() { return new File([f.data ?? ''], n); }, async createWritable() { return { async write(x) { if (log.failOn === n) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); f.data = x; log.push(`write ${n}`); }, async close() {}, async abort() {} }; } };
    },
    async removeEntry(n) { dirs.delete(n); files.delete(n); log.push(`remove ${n}`); },
  };
  return d;
}

function rig({ disk = memDisk() } = {}) {
  const store = new Map();
  const idb = { getHandle: async (k) => store.get(k) ?? null, putHandle: async (k, v) => { store.set(k, v); return { ok: true }; }, deleteHandle: async (k) => { store.delete(k); } };
  const ydfs = createYdFs({ client: () => disk.y, onAuth: () => {}, pause: async () => {} });
  const files = new Map();
  const lib = { has: (id) => files.has(id), fileOf: (id) => files.get(id), add: async () => ({ added: [], counts: {} }) };
  const metaOf = (id) => (files.has(id) ? { name: id.split('|')[0], size: files.get(id).size } : undefined);
  const ySource = {
    get: async (id) => { const r = await idb.getHandle(yhomeKey(id)); return r ? ydfs.dir([r.folder]) : null; },
    query: async () => 'granted', request: async () => 'granted',
    put: (id, dir) => idb.putHandle(yhomeKey(id), { kind: 'yandex', folder: dir.name }),
  };
  const sw = createHomeSwitch({ folder: createHome({ idb, lib, metaOf, source: folderSource(idb) }), yandex: createHome({ idb, lib, metaOf, source: ySource, kind: 'yandex' }), idb, yandexRoot: () => ydfs.root() });
  const put = (name, bytes) => { const id = K(name, bytes.length); files.set(id, new File([bytes], name)); return id; };
  return { sw, disk, store, put, files, ydfs };
}

// проект в папке «Книга» на подставном диске
async function inFolder(t, ids, name = 'Книга') {
  const parent = memDir('Мои проекты');
  const r = await t.sw.create(book(), ids, name, { id: 'bk1', parent });
  assert.equal(r.ok, true, r.message);
  return parent;
}

test('из папки в Яндекс.Диск: новый дом решает yhome, манифест с нуля, старая папка не читается и не пишется', async () => {
  const t = rig();
  const a = t.put('a.jpg', 'AAAA'); const b = t.put('b.jpg', 'BB');
  const parent = await inFolder(t, [a, b]);
  assert.equal(t.sw.kind(), 'folder');
  assert.equal(t.store.has(yhomeKey('bk1')), false);
  const before = parent.log.length;
  const r = await t.sw.create(book(), [a, b], 'Книга', { id: 'bk1', kind: 'yandex' });
  assert.equal(r.ok, true, r.message);
  assert.equal(r.folder, 'Книга');
  assert.equal(r.wrote.photos, 2);
  assert.equal(t.sw.kind(), 'yandex');
  assert.deepEqual(t.store.get(yhomeKey('bk1')), { kind: 'yandex', folder: 'Книга' });
  assert.ok(t.store.has('home:bk1'), 'запись прежней папки осталась');
  assert.equal(parent.log.length, before, 'в старую папку ничего не писали');
  assert.deepEqual([...t.disk.files.keys()].sort(), ['app:/Книга/Книга.fotokniga.json', 'app:/Книга/photos/001.jpg', 'app:/Книга/photos/002.jpg', 'app:/Книга/ПРОЧТИ_МЕНЯ.txt', 'app:/Книга/пакет.json'].sort());
  assert.equal(t.sw.manifest().revision, 1, 'счёт правок нового дома начался заново');
});

test('с Яндекс.Диска на диск: новый дом — папка, запись yhome стёрта, Диск остаётся нетронутым', async () => {
  const t = rig();
  const a = t.put('a.jpg', 'AAAA'); const b = t.put('b.jpg', 'BB');
  const first = await t.sw.create(book(), [a, b], 'Зарайск', { id: 'bk1', kind: 'yandex' });
  assert.equal(first.ok, true, first.message);
  assert.equal(t.sw.kind(), 'yandex');
  const diskBefore = JSON.stringify([...t.disk.files.keys()].sort());
  t.disk.log.length = 0;
  const parent = memDir('Диск D');
  const r = await t.sw.create(book(), [a, b], 'Зарайск', { id: 'bk1', parent });
  assert.equal(r.ok, true, r.message);
  assert.equal(t.sw.kind(), 'folder');
  assert.equal(t.store.has(yhomeKey('bk1')), false, 'иначе дом остался бы облачным');
  assert.equal(t.store.get('home:bk1').name, 'Зарайск');
  assert.equal(parent.dirs.get('Зарайск').dirs.get('photos').files.size, 2);
  assert.equal(JSON.stringify([...t.disk.files.keys()].sort()), diskBefore, 'на Диске ничего не менялось');
  assert.equal(t.disk.log.some((l) => ['upload', 'trash', 'move', 'download'].includes(l[0])), false, 'Диск не читали и не писали');
});

test('сбой записи в Яндекс.Диск: дом прежний, yhome не появилась, недописанная папка убрана', async () => {
  const disk = memDisk({ fail: { upload: (p) => (p.endsWith('002.jpg') ? 'net' : null) } });
  const t = rig({ disk });
  const a = t.put('a.jpg', 'AAAA'); const b = t.put('b.jpg', 'BB');
  await inFolder(t, [a, b]);
  const r = await t.sw.create(book(), [a, b], 'Книга', { id: 'bk1', kind: 'yandex' });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'net');
  assert.equal(t.sw.kind(), 'folder', 'дом прежний');
  assert.equal(t.store.has(yhomeKey('bk1')), false);
  assert.equal([...disk.files.keys()].some((f) => f.startsWith('app:/Книга/')), false, 'недописанное убрано');
  assert.equal(moveFail(r, 'cloud', 2).text.endsWith(KEPT), true);
});

test('сбой записи на диск (нет места): дом остаётся облачным, yhome цела, новая папка убрана', async () => {
  const t = rig();
  const a = t.put('a.jpg', 'AAAA'); const b = t.put('b.jpg', 'BB');
  await t.sw.create(book(), [a, b], 'Зарайск', { id: 'bk1', kind: 'yandex' });
  const parent = memDir('Диск D');
  parent.log.failOn = '002.jpg';
  const r = await t.sw.create(book(), [a, b], 'Зарайск', { id: 'bk1', parent });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'space');
  assert.equal(r.done, 1);
  assert.equal(moveFail(r, 'disk', 2).text, `Не хватило места: записано 1 из 2 фото. Выберите другую папку или освободите место. ${KEPT}`);
  assert.equal(t.sw.kind(), 'yandex');
  assert.deepEqual(t.store.get(yhomeKey('bk1')), { kind: 'yandex', folder: 'Зарайск' });
  assert.equal(t.store.has('home:bk1'), false, 'запись о папке не появилась');
  assert.equal(parent.dirs.has('Зарайск'), false, 'недописанная папка убрана');
});

test('остановка: ничего не меняется', async () => {
  const t = rig();
  const a = t.put('a.jpg', 'AAAA'); const b = t.put('b.jpg', 'BB');
  await inFolder(t, [a, b]);
  let n = 0;
  const r = await t.sw.create(book(), [a, b], 'Книга', { id: 'bk1', kind: 'yandex', stopped: () => ++n > 1 });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'stopped');
  assert.equal(t.sw.kind(), 'folder');
  assert.equal(t.store.has(yhomeKey('bk1')), false);
});

test('имя занято в Яндекс.Диске — папка получает _2; книга и ключи фото не меняются', async () => {
  const t = rig();
  const a = t.put('a.jpg', 'AAAA');
  const other = await t.sw.create(book(), [a], 'Книга', { id: 'bk0', kind: 'yandex' });
  assert.equal(other.folder, 'Книга');
  await inFolder(t, [a]);
  const r = await t.sw.create(book(), [a], 'Книга', { id: 'bk1', kind: 'yandex' });
  assert.equal(r.ok, true, r.message);
  assert.equal(r.folder, 'Книга_2');
  assert.deepEqual(Object.keys(t.sw.manifest().photos), [a], 'ключ фото прежний');
});

test('фото без файла в новый дом не входит и считается: «Для K фото нет файлов»', async () => {
  const t = rig();
  const a = t.put('a.jpg', 'AAAA');
  const ghost = K('нет.jpg', 9);
  await inFolder(t, [a]);
  const r = await t.sw.create(book(), [a, ghost], 'Книга', { id: 'bk1', kind: 'yandex' });
  assert.equal(r.ok, true, r.message);
  assert.equal(r.wrote.photos, 1);
  assert.equal(r.lost, 1);
  assert.deepEqual(moveDone({ r, dir: 'cloud', title: 'Зарайск', was: 'Книга' }).warns, ['Для 1 фото нет файлов. В новый дом они не вошли']);
});

test('Диск не подключён: перенос в облако не начинается, дом прежний', async () => {
  const t = rig();
  t.sw = createHomeSwitch({ folder: createHome({ idb: { getHandle: async () => null, putHandle: async () => ({ ok: true }), deleteHandle: async () => {} }, lib: { has: () => true, fileOf: () => new File(['x'], 'x') }, metaOf: () => undefined, source: folderSource({ getHandle: async () => null, putHandle: async () => ({ ok: true }) }) }), yandex: createHome({ idb: {}, lib: {}, metaOf: () => undefined, kind: 'yandex' }), idb: { getHandle: async () => null, deleteHandle: async () => {} }, yandexRoot: () => null });
  const r = await t.sw.create(book(), [], 'Книга', { id: 'bk1', kind: 'yandex' });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'access');
  assert.equal(t.sw.kind(), 'folder');
});

test('§55.8: напоминание об открытом доступе только при переносе из облака на диск', () => {
  assert.match(movePubForm(true, 'disk'), /открыт доступ по ссылке.*ссылка продолжит работать/);
  assert.match(movePubDone(true, 'disk', 'Зарайск'), /«Зарайск» остался открытым.*Закройте его в Яндекс.Диске/);
  for (const pub of [false, null, undefined]) { assert.equal(movePubForm(pub, 'disk'), ''); assert.equal(movePubDone(pub, 'disk', 'А'), ''); }
  assert.equal(movePubForm(true, 'cloud'), '');
  assert.equal(movePubDone(true, 'cloud', 'А'), '');
});
