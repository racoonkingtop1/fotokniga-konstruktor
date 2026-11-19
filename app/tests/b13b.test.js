import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPhotoCache, capBytes, readCapGb, writeCapGb, GB, CAPS_GB } from '../src/core/photocache.js';
import { createLoader, loadOrder, loadReport, loadSummary, cachedFetch } from '../src/core/loader.js';
import { projectsUsed, usedLine, clearedText, cacheLine } from '../src/core/storages.js';
import { createHome } from '../src/ui/home.js';
import { createYdFs } from '../src/core/ydfs.js';
import { yhomeKey } from '../src/core/storages.js';
import { buildNewBook } from '../src/core/newbook.js';
import { profile } from './helpers.js';
import { memDisk } from './memdisk.js';

// Этап Б1.3б (ЛОГИКА §51.16): кеш фото, загрузчик, «Занято проектами», открытие до прихода фото.

/* ---------- кеш ---------- */
function memCache({ cap = 100, protectKeys = [], quota = Infinity } = {}) {
  const idx = new Map(); const blobs = new Map(); let clock = 1; const wrote = [];
  const space = () => [...blobs.values()].reduce((n, b) => n + b.size, 0);
  const files = {
    async write(name, blob) { if (space() - (blobs.get(name)?.size ?? 0) + blob.size > quota) throw Object.assign(new Error('q'), { name: 'QuotaExceededError' }); blobs.set(name, blob); wrote.push(name); },
    async read(name) { return blobs.has(name) ? new File([blobs.get(name)], 'x') : null; },
    async remove(name) { blobs.delete(name); },
  };
  const index = { all: async () => [...idx.values()].map((r) => ({ ...r })), get: async (id) => (idx.has(id) ? { ...idx.get(id) } : null), put: async (r) => { idx.set(r.id, { ...r }); }, del: async (id) => { idx.delete(id); } };
  const prot = new Set(protectKeys);
  const c = createPhotoCache({ index, files, hash: async (k) => `h(${k})`, protect: () => prot, now: () => clock++, cap });
  return { c, idx, blobs, prot, wrote };
}
const blob = (n) => new Blob([new Uint8Array(n)]);

test('кеш: запись и чтение, «использовано» обновляется', async () => {
  const { c, idx } = memCache();
  assert.equal(await c.get('a'), null);
  assert.deepEqual(await c.put('a', blob(10)), { ok: true });
  const t1 = idx.get('a').used;
  const f = await c.get('a');
  assert.equal(f.size, 10);
  assert.ok(idx.get('a').used > t1, 'время использования выросло');
  assert.deepEqual(await c.status(), { total: 10, count: 1, cap: 100, over: false, kept: 0 });
});

test('кеш: запись в индексе без файла или с другим размером убирается', async () => {
  const { c, idx, blobs } = memCache();
  await c.put('a', blob(10));
  blobs.clear();
  assert.equal(await c.get('a'), null);
  assert.equal(idx.has('a'), false);
  await c.put('b', blob(10));
  blobs.set('h(b)', blob(7));
  assert.equal(await c.get('b'), null);
  assert.equal(idx.has('b'), false);
});

test('кеш: вытесняется то, чем давно не пользовались', async () => {
  const { c, idx } = memCache({ cap: 30 });
  await c.put('a', blob(10)); await c.put('b', blob(10)); await c.put('c', blob(10));
  await c.get('a');                        // a теперь свежее b
  await c.put('d', blob(10));              // 40 > 30: уходит b
  assert.deepEqual([...idx.keys()].sort(), ['a', 'c', 'd']);
});

test('кеш: фото открытой книги не вытесняются, даже когда книга больше потолка', async () => {
  const { c, idx } = memCache({ cap: 20, protectKeys: ['a', 'b', 'c'] });
  await c.put('x', blob(10));
  await c.put('a', blob(10)); await c.put('b', blob(10)); await c.put('c', blob(10));
  assert.deepEqual([...idx.keys()].sort(), ['a', 'b', 'c'], 'чужое вытеснено, своё осталось');
  const s = await c.status();
  assert.deepEqual([s.total, s.over, s.kept], [30, true, 30], 'кеш выше потолка и окно это знает');
});

test('кеш: нет места — вытесняем чужое и пишем; вытеснять нечего — отказ «space», запись в индексе не остаётся', async () => {
  const a = memCache({ cap: 1000, quota: 25 });
  await a.c.put('x', blob(10)); await a.c.put('y', blob(10));
  assert.deepEqual(await a.c.put('z', blob(10)), { ok: true }, 'x вытеснен ради z');
  assert.equal(a.idx.has('x'), false);
  const b = memCache({ cap: 1000, quota: 15, protectKeys: ['p'] });
  await b.c.put('p', blob(10));
  assert.deepEqual(await b.c.put('q', blob(10)), { ok: false, code: 'space' });
  assert.equal(b.idx.has('q'), false);
  assert.ok(b.idx.has('p'), 'защищённое цело');
});

test('кеш: «Очистить» оставляет защищённое и сообщает итог; смена потолка вытесняет лишнее', async () => {
  const { c, idx, prot } = memCache({ cap: 100, protectKeys: ['a'] });
  await c.put('a', blob(10)); await c.put('b', blob(20)); await c.put('c', blob(30));
  assert.equal(await c.setCap(40), 20, 'при потолке 40 убран самый давний чужой (b)');
  assert.deepEqual([...idx.keys()].sort(), ['a', 'c']);
  const r = await c.clear();
  assert.deepEqual(r, { removed: 30, kept: 10 });
  assert.deepEqual([...idx.keys()], ['a']);
  prot.clear();
  assert.deepEqual(await c.clear(), { removed: 10, kept: 0 });
  assert.deepEqual(await c.clear(), { removed: 0, kept: 0 });
});

test('потолок кеша: допустимые значения, чтение и запись настройки', () => {
  assert.deepEqual(CAPS_GB, [1, 3, 5, 10, 20]);
  assert.equal(capBytes(5), 5 * GB);
  assert.equal(capBytes(7), 3 * GB, 'чужое число — 3 ГБ');
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); } };
  assert.equal(readCapGb(st), 3);
  assert.equal(writeCapGb(st, 10), true);
  assert.equal(readCapGb(st), 10);
  assert.equal(writeCapGb(st, 4), false);
  mem.set('fk-cache-cap', 'мусор');
  assert.equal(readCapGb(st), 3);
  assert.equal(readCapGb({ getItem() { throw new Error('нет'); } }), 3);
  assert.equal(writeCapGb({ setItem() { throw new Error('нет'); } }, 5), false);
});

/* ---------- тексты «Хранилищ» ---------- */
test('«Хранилища»: строки кеша и проектов', () => {
  assert.equal(cacheLine(1.2 * GB, 3 * GB), '1,2 ГБ из 3 ГБ');
  assert.equal(cacheLine(4.1 * GB, 3 * GB), '4,1 ГБ из 3 ГБ');
  assert.equal(usedLine({ bytes: 3.1 * GB, count: 2, over: false }), '≈ 3,1 ГБ (2 проекта)');
  assert.equal(usedLine({ bytes: 5, count: 1, over: false }).endsWith('(1 проект)'), true);
  assert.equal(usedLine({ bytes: 0, count: 0, over: false }), 'нет проектов');
  assert.match(usedLine({ bytes: GB, count: 30, over: true }), /считаю первые 30/);
  assert.equal(clearedText({ removed: GB, kept: 5 }), 'Кеш очищен: убрано 1 ГБ. Фото открытой книги остались');
  assert.equal(clearedText({ removed: GB, kept: 0 }), 'Кеш очищен: убрано 1 ГБ');
  assert.equal(clearedText({ removed: 0, kept: 5 }), 'Убирать нечего: в кеше только фото открытой книги');
  assert.equal(clearedText({ removed: 0, kept: 0 }), 'Кеш пуст');
});

test('«Занято проектами»: сумма по манифестам, папка без пакет.json не считается, предел 30, сбой сети', async () => {
  const sizes = { A: { x: 100, y: 50 }, B: { z: 10 }, Печать: null };
  const r = await projectsUsed({ list: async () => ['A', 'B', 'Печать'], sizesOf: async (n) => sizes[n] });
  assert.deepEqual(r, { ok: true, bytes: 160, count: 2, over: false });
  const many = Array.from({ length: 35 }, (_, i) => `p${i}`);
  let asked = 0;
  const r2 = await projectsUsed({ list: async () => many, sizesOf: async () => { asked++; return { f: 1 }; } });
  assert.deepEqual([r2.count, r2.bytes, r2.over, asked], [30, 30, true, 30]);
  const r3 = await projectsUsed({ list: async () => ['A'], sizesOf: async () => { throw Object.assign(new Error('сеть'), { ydCode: 'net' }); } });
  assert.deepEqual(r3, { ok: false, message: 'Не удалось посчитать: нет сети' });
  const r4 = await projectsUsed({ list: async () => { throw Object.assign(new Error('x'), { ydCode: 'auth' }); }, sizesOf: async () => ({}) });
  assert.equal(r4.ok, false);
});

/* ---------- загрузчик ---------- */
const tick = () => new Promise((r) => setImmediate(r));
function gate() { let open; const p = new Promise((r) => { open = r; }); return { p, open }; }

test('порядок: открытый разворот → соседние → остальные; обложка — после разворотов', () => {
  const spreads = [['a'], ['b', 'c'], ['d'], ['e']];
  const keys = ['a', 'b', 'c', 'd', 'e', 'free1', 'cov'];
  const o = loadOrder(keys, { spreads, cover: ['cov'], cur: 2 });
  assert.deepEqual(o, ['d', 'e', 'b', 'c', 'a', 'cov', 'free1'].filter((k) => keys.includes(k)).sort((x, y) => o.indexOf(x) - o.indexOf(y)));
  assert.deepEqual(o.slice(0, 4), ['d', 'e', 'b', 'c'], 'сначала открытый, потом по удалению (после — перед)');
  assert.equal(o.at(-1), 'free1', 'неиспользованные фото в конце');
  assert.deepEqual(loadOrder(['a', 'cov'], { spreads, cover: ['cov'], cur: -1 }), ['cov', 'a'], 'на обложке — её фото первыми');
  assert.deepEqual(loadOrder(['x', 'x', 'y'], {}), ['x', 'y'], 'без повторов');
});

test('загрузчик: две загрузки одновременно, все приходят, итог посчитан', async () => {
  const gates = new Map(); let live = 0, peak = 0;
  const L = createLoader({
    fetchOne: async (k) => { live++; peak = Math.max(peak, live); gates.set(k, gate()); await gates.get(k).p; live--; return { ok: true, file: k }; },
    accept: async () => ({ ok: true }),
  });
  L.start(['a', 'b', 'c', 'd', 'e']);
  await tick();
  assert.equal(L.info().left, 5);
  assert.deepEqual([...gates.keys()], ['a', 'b'], 'качаются только две');
  gates.get('a').open(); await tick();
  assert.deepEqual([...gates.keys()], ['a', 'b', 'c']);
  for (const k of ['b', 'c', 'd', 'e']) { await tick(); gates.get(k)?.open(); await tick(); }
  await L.idle();
  assert.equal(peak, 2);
  assert.deepEqual([L.info().status, L.info().done, L.info().i, L.info().total], ['done', 5, 5, 5]);
  assert.equal(L.active(), false);
});

test('загрузчик: подъём ключей при переходе на другой разворот', async () => {
  const order = []; const gates = [];
  const L = createLoader({ fetchOne: async (k) => { order.push(k); const g = gate(); gates.push(g); await g.p; return { ok: true, file: k }; }, accept: async () => ({ ok: true }), concurrency: 1 });
  L.start(['a', 'b', 'c', 'd']);
  await tick();
  L.raise(['d', 'c']);
  gates.shift().open(); await tick();
  assert.deepEqual(order, ['a', 'd'], 'после a пошёл поднятый d');
  gates.shift().open(); await tick();
  assert.deepEqual(order, ['a', 'd', 'c']);
  L.raise(['a']);                       // a уже скачан: подъём ничего не ломает
  gates.shift().open(); await tick(); gates.shift()?.open(); await L.idle();
  assert.deepEqual(order, ['a', 'd', 'c', 'b']);
});

test('загрузчик: остановка и продолжение, пришедшее остаётся', async () => {
  const got = []; const gates = [];
  const L = createLoader({ fetchOne: async (k) => { const g = gate(); gates.push(g); await g.p; return { ok: true, file: k }; }, accept: async (k) => { got.push(k); return { ok: true }; }, concurrency: 1 });
  L.start(['a', 'b', 'c']);
  await tick();
  L.stop();
  assert.equal(L.info().status, 'stop');
  gates.shift().open(); await tick(); await tick();
  assert.deepEqual(got, ['a'], 'то, что уже качалось, дошло');
  assert.equal(gates.length, 0, 'новых загрузок не начато');
  assert.equal(L.pending('b'), true);
  assert.equal(loadReport(L.info()).text, 'Загрузка остановлена: 1 из 3');
  L.resume();
  await tick(); gates.shift().open(); await tick(); await tick(); gates.shift().open(); await L.idle();
  assert.deepEqual(got, ['a', 'b', 'c']);
  assert.equal(L.info().status, 'done');
});

test('загрузчик: нет сети и вход истёк останавливают, ключ остаётся в очереди, пришедшее цело', async () => {
  for (const [code, status, text] of [['net', 'net', /^Нет сети: загружено 1 из 3/], ['auth', 'auth', /войдите в него снова. Загружено 1 из 3/], ['timeout', 'server', /не отвечает. Загружено 1 из 3/]]) {
    let broken = false; const got = [];
    const L = createLoader({ fetchOne: async (k) => (k === 'b' && !broken ? { ok: false, code } : { ok: true, file: k }), accept: async (k) => { got.push(k); return { ok: true }; }, concurrency: 1 });
    L.start(['a', 'b', 'c']);
    await L.idle();
    assert.equal(L.info().status, status);
    assert.deepEqual(got, ['a']);
    assert.equal(L.pending('b'), true);
    assert.match(loadReport(L.info()).text, text);
    broken = true; L.resume(); await L.idle();
    assert.deepEqual(got, ['a', 'b', 'c']);
    assert.equal(L.info().status, 'done');
  }
  assert.equal(loadReport({ status: 'auth', done: 1, total: 3 }).action, 'connect');
  assert.equal(loadReport({ status: 'net', done: 1, total: 3 }).action, 'go');
  assert.equal(loadReport({ status: 'run', done: 1, total: 3 }), null);
});

test('загрузчик: файла нет в облаке, файл не читается, слишком большой — счёт и итог', async () => {
  const L = createLoader({
    fetchOne: async (k) => (k === 'gone' ? { ok: false, code: 'missing' } : { ok: true, file: k }),
    accept: async (k) => (k === 'bad' ? { ok: false, code: 'broken' } : k === 'huge' ? { ok: false, code: 'big' } : { ok: true }),
  });
  L.start(['ok1', 'gone', 'bad', 'huge', 'ok2']);
  await L.idle();
  const i = L.info();
  assert.deepEqual([i.done, i.missing, i.broken, i.big, i.i, i.status], [2, 1, 1, 1, 5, 'done']);
  const s = loadSummary(i);
  assert.equal(s.kind, 'warn');
  assert.match(s.text, /Из Яндекс.Диска подключено 2 фото/);
  assert.match(s.text, /В Яндекс.Диске нет файлов: 1/);
  assert.match(s.text, /Не удалось прочитать фото: 1/);
  assert.equal(loadSummary({ done: 4, cached: 4 }).text, 'Фото взяты из кеша');
  assert.equal(loadSummary({ done: 4, cached: 1 }).text, 'Из Яндекс.Диска подключено 4 фото');
});

test('загрузчик: закрытие проекта — запоздавший ответ не принимается', async () => {
  const g = gate(); const got = [];
  const L = createLoader({ fetchOne: async () => { await g.p; return { ok: true, file: 'x' }; }, accept: async (k) => { got.push(k); return { ok: true }; } });
  L.start(['a']);
  await tick();
  L.cancel();
  g.open(); await tick(); await tick();
  assert.deepEqual(got, []);
  assert.equal(L.info().status, 'idle');
  assert.equal(L.pending('a'), false);
});

test('сбой разбора файла (исключение) не ломает очередь', async () => {
  const L = createLoader({ fetchOne: async (k) => (k === 'a' ? Promise.reject(new Error('упало')) : { ok: true, file: k }), accept: async () => ({ ok: true }) });
  L.start(['a', 'b']);
  await L.idle();
  assert.deepEqual([L.info().done, L.info().broken, L.info().status], [1, 1, 'done']);
});

/* ---------- кеш + загрузка: ноль запросов к Диску, недокачанное не остаётся ---------- */
test('взятое из кеша не качается: ни одного запроса к Диску; скачанное сначала в кеш, потом странице', async () => {
  const { c, idx } = memCache({ cap: 1000 });
  let downloads = 0;
  const fetcher = cachedFetch({ cache: c, nameOf: (k) => `${k}.jpg`, download: async (k) => { downloads++; return { ok: true, file: new File([new Uint8Array(5)], 'cloud.jpg') }; } });
  const first = await fetcher('k1');
  assert.deepEqual([first.ok, first.cached, first.file.name, first.file.size, downloads], [true, undefined, 'k1.jpg', 5, 1]);
  assert.ok(idx.has('k1'), 'в кеше');
  const again = await fetcher('k1');
  assert.deepEqual([again.ok, again.cached, again.file.name, downloads], [true, true, 'k1.jpg', 1], 'второй раз сеть не тронута');
});

test('кеш не записался — фото всё равно открывается, о сбое сказано; сбой скачивания проходит как есть', async () => {
  const { c } = memCache({ cap: 1000, quota: 3 });
  const fails = [];
  const fetcher = cachedFetch({ cache: c, nameOf: (k) => k, onCacheFail: (code) => fails.push(code), download: async (k) => (k === 'bad' ? { ok: false, code: 'net' } : { ok: true, file: new File([new Uint8Array(9)], 'f.jpg') }) });
  const r = await fetcher('big');
  assert.deepEqual([r.ok, r.file.size, fails], [true, 9, ['space']]);
  assert.deepEqual(await fetcher('bad'), { ok: false, code: 'net' });
  const none = await cachedFetch({ cache: null, nameOf: (k) => k, download: async () => ({ ok: true, file: new File(['z'], 'f.jpg') }) })('q');
  assert.equal(none.ok, true, 'без кеша загрузка идёт как есть');
});

/* ---------- открытие облачного проекта до прихода фото ---------- */
const K = (n, size, h = 'aa') => `${n}|${size}|${h}`;
function device(disk, id = 'bk1') {
  const store = new Map();
  const idb = { getHandle: async (k) => store.get(k) ?? null, putHandle: async (k, v) => { store.set(k, v); return { ok: true }; } };
  const ydfs = createYdFs({ client: () => disk.y, onAuth: () => {}, pause: async () => {} });
  const files = new Map();
  const lib = { has: (x) => files.has(x), fileOf: (x) => files.get(x), add: async () => ({ added: [], counts: {} }) };
  const metaOf = (x) => (files.has(x) ? { name: x.split('|')[0], size: files.get(x).size } : undefined);
  const source = {
    get: async (x) => { const r = await idb.getHandle(yhomeKey(x)); return r ? ydfs.dir([r.folder]) : null; },
    query: async () => 'granted', request: async () => 'granted',
    put: (x, dir) => idb.putHandle(yhomeKey(x), { kind: 'yandex', folder: dir.name }),
  };
  const home = createHome({ idb, lib, metaOf, source, kind: 'yandex' });
  const put = (name, bytes) => { const key = K(name, bytes.length); files.set(key, new File([bytes], name)); return key; };
  return { home, ydfs, store, put, files };
}

test('открытие: проект доступен до прихода фото, загрузка берёт недостающее и ничего не теряет при быстром сохранении', async () => {
  const disk = memDisk();
  const a = device(disk); const b = device(disk);
  const book = buildNewBook(profile, { title: 'Зарайск', layer: 'none', count: '16' }).project;
  const ids = ['1.jpg', '2.jpg', '3.jpg'].map((n, i) => a.put(n, 'x'.repeat(4 + i)));
  const made = await a.home.create(book, ids, 'Книга', { id: 'bk1', parent: a.ydfs.root() });
  assert.equal(made.ok, true, made.message);

  b.store.set(yhomeKey('bk1'), { kind: 'yandex', folder: 'Книга' });
  const at = await b.home.attach('bk1');
  assert.equal(at.access, 'ok', 'проект открылся, не дожидаясь фото');
  assert.equal(b.files.size, 0);
  const want = b.home.wanted();
  assert.deepEqual([...want].sort(), [...ids].sort(), 'недостающие — все три');

  // скачивается только по запросу: пока ничего не качали, файлов с Диска не запрошено
  assert.equal(disk.log.filter((l) => l[0] === 'download' && l[1].includes('/photos/')).length, 0);
  const got = await b.home.download(ids[0]);
  assert.equal(got.ok, true);
  assert.equal(got.file.size, 4);
  assert.equal(b.home.fileNameOf(ids[0]).endsWith('1.jpg'), true);
  b.files.set(ids[0], got.file);                          // фото пришло на страницу

  // быстрое сохранение во время загрузки: в списке одно фото, остальные ключи манифеста остаются
  const r = await b.home.save({ ...book, note: 2 }, [ids[0]], {});
  assert.equal(r.ok, true, r.message);
  const m = b.home.manifest();
  assert.deepEqual(Object.keys(m.photos).sort(), [...ids].sort(), 'ничего не стёрто');
  assert.equal(b.home.wanted().length, 2);

  // файла нет в облаке — код «missing»; нет сети — «net»
  const lost = Object.values(m.photos)[1];
  disk.files.delete(`app:/Книга/${lost}`);
  const miss = await b.home.download(ids[1]);
  assert.deepEqual(miss, { ok: false, code: 'missing' });
  const bad = device(memDisk({ fail: { stat: () => 'net' } }));
  assert.equal(bad.home.wanted().length, 0, 'дом без доступа ничего не просит');
});

test('загрузка проекта целиком: загрузчик + дом + кеш; повторное открытие — из кеша без запросов к Диску', async () => {
  const disk = memDisk();
  const a = device(disk); const b = device(disk);
  const book = buildNewBook(profile, { title: 'Зарайск', layer: 'none', count: '16' }).project;
  const ids = ['1.jpg', '2.jpg', '3.jpg', '4.jpg'].map((n, i) => a.put(n, 'y'.repeat(3 + i)));
  assert.equal((await a.home.create(book, ids, 'Книга', { id: 'bk1', parent: a.ydfs.root() })).ok, true);
  b.store.set(yhomeKey('bk1'), { kind: 'yandex', folder: 'Книга' });
  await b.home.attach('bk1');

  const { c } = memCache({ cap: 1000 });
  const run = async () => {
    const arrived = [];
    const L = createLoader({
      fetchOne: cachedFetch({ cache: c, nameOf: (k) => b.home.fileNameOf(k), download: (k) => b.home.download(k) }),
      accept: async (k, f) => { arrived.push([k, f.size]); b.files.set(k, f); return { ok: true }; },
    });
    L.start(loadOrder(b.home.wanted(), { spreads: [], cover: [], cur: 0 }));
    await L.idle();
    return { arrived, info: L.info() };
  };
  const dl = () => disk.log.filter((l) => l[0] === 'download' && l[1].includes('/photos/')).length;
  const r1 = await run();
  assert.deepEqual([r1.arrived.length, r1.info.cached, r1.info.status, dl()], [4, 0, 'done', 4]);
  b.files.clear();                                   // «другое открытие»: страница пуста, кеш остался
  const before = dl();
  const r2 = await run();
  assert.deepEqual([r2.arrived.length, r2.info.cached, dl() - before], [4, 4, 0], 'все четыре из кеша, Диск не тронут');
  assert.equal(loadSummary(r2.info).text, 'Фото взяты из кеша');
});
