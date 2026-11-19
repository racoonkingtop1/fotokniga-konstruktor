import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOutbox, reasonOf, reasonText, canAuto, shouldTry, sinceText, GAP_MS, SERVER_RETRIES } from '../src/core/outbox.js';
import { cardState } from '../src/core/projects.js';
import { createHome } from '../src/ui/home.js';
import { createYdFs } from '../src/core/ydfs.js';
import { yhomeKey } from '../src/core/storages.js';
import { buildNewBook } from '../src/core/newbook.js';
import { profile } from './helpers.js';
import { memDisk } from './memdisk.js';

// Этап Б1.3в (ЛОГИКА §51.17.1): очередь отправки в Яндекс.Диск.

function memStore() {
  const m = new Map();
  return { m, all: async () => [...m.values()].map((r) => JSON.parse(JSON.stringify(r))), put: async (r) => { m.set(r.id, JSON.parse(JSON.stringify(r))); }, del: async (id) => { m.delete(id); } };
}
const clock = (t0 = 1_000_000) => { let t = t0; const f = () => t; f.set = (v) => { t = v; }; f.add = (v) => { t += v; }; return f; };

test('причина по отказу записи: сеть, вход, место, сервер; остальное в очередь не идёт', () => {
  assert.equal(reasonOf({ ok: false, code: 'net', why: 'net' }), 'net');
  assert.equal(reasonOf({ ok: false, code: 'access', why: 'auth' }), 'auth');
  assert.equal(reasonOf({ ok: false, code: 'space', why: 'space' }), 'space');
  for (const why of ['server', 'timeout', 'busy', 'odd']) assert.equal(reasonOf({ ok: false, code: 'write', why }), 'server', why);
  for (const code of ['conflict', 'lost', 'versions', 'stopped']) assert.equal(reasonOf({ ok: false, code }), null, code);
  assert.equal(reasonOf({ ok: false, code: 'write' }), null, 'сбой записи без кода облака — не очередь');
  assert.equal(reasonOf({ ok: true }), null);
  assert.equal(reasonOf(null), null);
});

test('тексты причин и кто повторяет сам', () => {
  assert.equal(reasonText('net'), 'нет сети');
  assert.equal(reasonText('auth'), 'войдите в Яндекс.Диск снова');
  assert.equal(reasonText('server'), 'Яндекс.Диск не отвечает');
  assert.equal(reasonText('space'), 'в Яндекс.Диске не хватает места');
  assert.equal(canAuto({ reason: 'net', tries: 50 }), true);
  assert.equal(canAuto({ reason: 'auth', tries: 9 }), true);
  assert.equal(canAuto({ reason: 'space', tries: 1 }), false, 'место само не повторяется');
  assert.equal(canAuto({ reason: 'server', tries: 1 }), true);
  assert.equal(canAuto({ reason: 'server', tries: SERVER_RETRIES }), true, 'третий повтор ещё по таймеру');
  assert.equal(canAuto({ reason: 'server', tries: SERVER_RETRIES + 1 }), false, 'после трёх повторов только вручную');
  assert.equal(canAuto(null), false);
});

test('когда пробовать: события, возврат на вкладку не чаще раза в 30 с, кнопка всегда', () => {
  const rec = { reason: 'net', tries: 1, lastTry: 1000 };
  for (const t of ['online', 'timer', 'connect', 'open']) assert.equal(shouldTry(rec, t, 1001), true, t);
  assert.equal(shouldTry(rec, 'tab', 1000 + GAP_MS - 1), false);
  assert.equal(shouldTry(rec, 'tab', 1000 + GAP_MS), true);
  assert.equal(shouldTry(null, 'manual'), false, 'очереди нет — отправлять нечего');
  const space = { reason: 'space', tries: 1, lastTry: 0 };
  for (const t of ['online', 'timer', 'connect', 'open', 'tab']) assert.equal(shouldTry(space, t, 1e9), false, `место: ${t} само не шлёт`);
  assert.equal(shouldTry(space, 'manual'), true, 'после освобождения места — кнопка');
  const dead = { reason: 'server', tries: SERVER_RETRIES + 1, lastTry: 0 };
  assert.equal(shouldTry(dead, 'timer'), false);
  assert.equal(shouldTry(dead, 'manual'), true);
});

test('запись очереди: сбой создаёт, повтор считает, успех стирает; перезагрузка (новый экземпляр) видит запись', async () => {
  const store = memStore(); const now = clock();
  const ob = createOutbox({ store, now });
  assert.equal(ob.count(), 0);
  assert.equal(ob.summary(), 'Всё отправлено');
  const r1 = await ob.fail('bk1', { title: 'Зарайск', reason: 'net', photos: ['a|1|x'], names: { 'a|1|x': 'a.jpg' } });
  assert.equal(r1.since, 1_000_000); assert.equal(r1.tries, 1);
  now.add(60_000);
  const r2 = await ob.fail('bk1', { title: 'Зарайск', reason: 'net', photos: ['a|1|x'] });
  assert.equal(r2.since, 1_000_000, 'since остаётся от первой неудачи');
  assert.equal(r2.tries, 2);
  assert.equal(r2.lastTry, 1_060_000);
  assert.deepEqual(store.m.get('bk1').photos, ['a|1|x'], 'запись лежит в хранилище');
  // «перезагрузка»
  const again = createOutbox({ store, now });
  assert.equal(await again.load(), 1);
  assert.equal(again.get('bk1').reason, 'net');
  assert.equal(again.get('bk1').title, 'Зарайск');
  assert.equal(again.summary(), '1 проект');
  assert.equal(await again.done('bk1'), true);
  assert.equal(again.count(), 0);
  assert.equal(store.m.size, 0, 'запись стёрта и в хранилище');
  assert.equal(await again.done('bk1'), false, 'второй раз стирать нечего');
});

test('попытки при 5xx: три повтора по таймеру, ручная отправка начинает счёт заново, новая причина тоже', async () => {
  const ob = createOutbox({ store: memStore(), now: clock() });
  let rec;
  for (let i = 0; i < SERVER_RETRIES + 1; i++) rec = await ob.fail('p', { title: 'П', reason: 'server' });
  assert.equal(rec.tries, SERVER_RETRIES + 1);
  assert.equal(canAuto(rec), false, 'автоповторы кончились');
  rec = await ob.fail('p', { title: 'П', reason: 'server', manual: true });
  assert.equal(rec.tries, 1);
  assert.equal(canAuto(rec), true, 'ручная отправка дала ещё три повтора');
  rec = await ob.fail('p', { title: 'П', reason: 'net' });
  assert.equal(rec.reason, 'net'); assert.equal(rec.tries, 1);
});

test('защита фото: ключи всех записей; после успеха и удаления защита снимается', async () => {
  const ob = createOutbox({ store: memStore(), now: clock() });
  await ob.fail('a', { title: 'А', reason: 'net', photos: ['k1', 'k2'] });
  await ob.fail('b', { title: 'Б', reason: 'space', photos: ['k2', 'k3'] });
  assert.deepEqual([...ob.protectedKeys()].sort(), ['k1', 'k2', 'k3']);
  await ob.done('a');
  assert.deepEqual([...ob.protectedKeys()].sort(), ['k2', 'k3'], 'k2 нужен ещё проекту Б');
  await ob.done('b');
  assert.equal(ob.protectedKeys().size, 0);
});

test('patch помечает «фото только в этой вкладке» и не считается новой неудачей', async () => {
  const ob = createOutbox({ store: memStore(), now: clock() });
  await ob.fail('a', { title: 'А', reason: 'server', photos: ['k'] });
  const r = await ob.patch('a', { tabOnly: true });
  assert.equal(r.tabOnly, true); assert.equal(r.tries, 1);
  assert.equal(await ob.patch('нет', { tabOnly: true }), null);
});

test('сбой хранилища не ломает очередь: она живёт в памяти вкладки', async () => {
  const bad = { all: async () => { throw new Error('x'); }, put: async () => { throw new Error('x'); }, del: async () => { throw new Error('x'); } };
  const ob = createOutbox({ store: bad, now: clock() });
  assert.equal(await ob.load(), 0);
  await ob.fail('a', { title: 'А', reason: 'net' });
  assert.equal(ob.has('a'), true);
  assert.equal(await ob.done('a'), true);
});

test('загрузка: мусорные записи отбрасываются, недостающие поля заполняются', async () => {
  const store = memStore();
  store.m.set('ok', { id: 'ok', title: 'Ок', since: 5, reason: 'net' });
  store.m.set('bad', { id: 'bad', title: 'Плохая', since: 5, reason: 'неведомо' });
  const ob = createOutbox({ store, now: clock() });
  assert.equal(await ob.load(), 1);
  assert.deepEqual(ob.get('ok').photos, []);
  assert.equal(ob.get('ok').tries, 1);
});

test('строки для «Настройки → Хранилища»: причина, время, повторы; порядок по началу', async () => {
  const now = clock(new Date(2026, 10, 19, 15, 0).getTime());
  const ob = createOutbox({ store: memStore(), now });
  await ob.fail('a', { title: 'Осенний Зарайск', reason: 'net' });
  now.add(60_000);
  for (let i = 0; i < 3; i++) await ob.fail('b', { title: 'Свадьба', reason: 'server' });
  const rows = ob.rows();
  assert.deepEqual(rows.map((r) => r.title), ['Осенний Зарайск', 'Свадьба']);
  assert.equal(rows[0].text, 'Нет сети · с 15:00');
  assert.equal(rows[1].text, 'Яндекс.Диск не отвечает · с 15:01 · 2 повтора');
  assert.equal(ob.summary(), '2 проекта');
});

test('«с какого времени»: сегодня, вчера, раньше', () => {
  const now = new Date(2026, 10, 19, 12, 0).getTime();
  assert.equal(sinceText(new Date(2026, 10, 19, 9, 5).getTime(), now), '09:05');
  assert.equal(sinceText(new Date(2026, 10, 18, 21, 5).getTime(), now), 'вчера 21:05');
  assert.equal(sinceText(new Date(2026, 10, 12, 9, 30).getTime(), now), '12.11 09:30');
  assert.equal(sinceText(0, now), '');
});

test('карточка проекта: «Не отправлено» только у проекта в облаке с правом; «Облако не подключено» важнее', () => {
  const ok = cardState({ queued: true }, { home: 'yandex', perm: 'granted' });
  assert.deepEqual([ok.key, ok.badge], ['queue', ['warn', 'Не отправлено']]);
  assert.equal(cardState({ queued: true }, { home: 'yandex', perm: 'prompt' }).key, 'cloud');
  assert.equal(cardState({ queued: false }, { home: 'yandex', perm: 'granted' }).key, 'ok');
  assert.equal(cardState({ queued: true }, { home: 'folder', perm: 'granted' }).key, 'ok', 'у папки очереди нет');
});

/* ---------- сквозное: дом в Яндекс.Диске отказывает → причина → очередь ---------- */
const K = (n, size) => `${n}|${size}|aa`;
function setup(fail = {}) {
  const disk = memDisk({ fail });
  const store = new Map();
  const idb = { getHandle: async (k) => store.get(k) ?? null, putHandle: async (k, v) => { store.set(k, v); return { ok: true }; } };
  const ydfs = createYdFs({ client: () => disk.y, onAuth: () => {}, pause: async () => {}, retries: 1 });
  const files = new Map();
  const lib = { has: (id) => files.has(id), fileOf: (id) => files.get(id), add: async () => ({ added: [], counts: {} }) };
  const metaOf = (id) => (files.has(id) ? { name: id.split('|')[0], size: files.get(id).size } : undefined);
  const source = { get: async (id) => { const r = await idb.getHandle(yhomeKey(id)); return r ? ydfs.dir([r.folder]) : null; }, query: async () => 'granted', request: async () => 'granted', put: (id, dir) => idb.putHandle(yhomeKey(id), { kind: 'yandex', folder: dir.name }) };
  const home = createHome({ idb, lib, metaOf, source, kind: 'yandex' });
  const put = (name, bytes) => { const id = K(name, bytes.length); files.set(id, new File([bytes], name)); return id; };
  return { home, disk, ydfs, put };
}
const book = () => buildNewBook(profile, { title: 'Зарайск', layer: 'none', count: '16' }).project;

test('новое фото не ушло из-за сети: дом отдаёт причину, фото числятся неотправленными, потом уходят', async () => {
  let down = false;
  const t = setup({ upload: () => (down ? 'net' : null) });
  const a = t.put('a.jpg', 'AAAA');
  const p = book();
  assert.equal((await t.home.create(p, [a], 'Книга', { id: 'bk1', parent: t.ydfs.root() })).ok, true);
  const b = t.put('b.jpg', 'BBB');
  assert.deepEqual(t.home.unsent([a, b]), [b], 'в проекте нет только нового фото');
  down = true;
  const r = await t.home.save(p, [a, b], {});
  assert.equal(r.ok, false);
  assert.equal(reasonOf(r), 'net');
  assert.deepEqual(t.home.unsent([a, b]), [b], 'после сбоя фото всё ещё не в облаке');
  down = false;
  const again = await t.home.save(p, [a, b], {});
  assert.equal(again.ok, true);
  assert.equal(again.wrote.photos, 1);
  assert.deepEqual(t.home.unsent([a, b]), []);
});

test('сбой записи на Диске: 5xx → server, нет места → space, вход истёк → auth', async () => {
  for (const [code, want] of [['server', 'server'], ['timeout', 'server'], ['space', 'space'], ['auth', 'auth']]) {
    let on = false;
    const t = setup({ upload: () => (on ? code : null) });
    const a = t.put('a.jpg', 'AAAA');
    const p = book();
    await t.home.create(p, [a], 'Книга', { id: 'bk1', parent: t.ydfs.root() });
    const b = t.put('b.jpg', 'BBB');
    on = true;
    const r = await t.home.save(p, [a, b], {});
    assert.equal(r.ok, false, code);
    assert.equal(reasonOf(r), want, `${code} → ${want}`);
  }
});

test('«Уже сохранено»: после успешной записи без правок очередь стирают', async () => {
  const t = setup();
  const a = t.put('a.jpg', 'AAAA');
  const p = book();
  await t.home.create(p, [a], 'Книга', { id: 'bk1', parent: t.ydfs.root() });
  const ob = createOutbox({ store: memStore(), now: clock() });
  await ob.fail('bk1', { title: 'Книга', reason: 'net', photos: [] });
  const r = await t.home.save(p, [a], {});
  assert.equal(r.ok && r.nothing, true);
  await ob.done('bk1');
  assert.equal(ob.count(), 0);
});

/* ---------- кеш: неотправленные фото не вытесняются ---------- */
import { createPhotoCache } from '../src/core/photocache.js';
function tinyCache(protect, cap) {
  const idx = new Map(); const blobs = new Map(); let c = 1;
  const files = { write: async (n, b) => { blobs.set(n, b); }, read: async (n) => (blobs.has(n) ? new File([blobs.get(n)], 'x') : null), remove: async (n) => { blobs.delete(n); } };
  const index = { all: async () => [...idx.values()], get: async (id) => idx.get(id) ?? null, put: async (r) => { idx.set(r.id, { ...r }); }, del: async (id) => { idx.delete(id); } };
  return { cache: createPhotoCache({ index, files, hash: async (k) => `h(${k})`, protect, now: () => c++, cap }), idx };
}
const bl = (n) => new Blob([new Uint8Array(n)]);

test('фото из очереди остаются в кеше при вытеснении и уходят из-под защиты после отправки', async () => {
  const ob = createOutbox({ store: memStore(), now: clock() });
  const { cache, idx } = tinyCache(() => new Set([...ob.protectedKeys()]), 100);
  await ob.fail('p', { title: 'П', reason: 'net', photos: ['q1'] });
  await cache.put('q1', bl(60));       // неотправленное, самое старое
  await cache.put('x2', bl(60));       // чужое: вместе 120 > 100, вытесняется обычное, а не очередь
  assert.deepEqual([...idx.keys()].sort(), ['q1']);
  assert.ok(await cache.get('q1'), 'файл на месте');
  await ob.done('p');                  // отправлено: защита снята
  await cache.put('x3', bl(60));
  assert.deepEqual([...idx.keys()], ['x3'], 'теперь q1 — обычное фото кеша и вытесняется');
});
