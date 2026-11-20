import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createYandex, codeOfStatus, uploadTimeout, ydPath, YD_ROOT } from '../src/core/yandex.js';

const reply = (status, body, extra = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body, blob: async () => new Blob(['x']), ...extra });
// Подставной fetch: очередь ответов, журнал запросов.
function fake(...answers) {
  const log = [];
  const f = async (url, init = {}) => {
    log.push({ url, init });
    const a = answers.shift();
    if (a instanceof Error) throw a;
    return a;
  };
  return { f, log };
}
const yd = (...a) => { const m = fake(...a); return { y: createYandex({ token: 'СЕКРЕТ', fetch: m.f }), log: m.log }; };

test('исходы по коду ответа (таблица §51.7)', () => {
  assert.equal(codeOfStatus(401), 'auth');
  assert.equal(codeOfStatus(507), 'space');
  assert.equal(codeOfStatus(413), 'big');
  assert.equal(codeOfStatus(503), 'server');
  assert.equal(codeOfStatus(404), 'missing');
  assert.equal(codeOfStatus(429), 'busy');
  assert.equal(codeOfStatus(400), 'bad');
});

test('пути: внутри папки приложения, лишние слэши убраны', () => {
  assert.equal(ydPath('Книга', 'photos/001.jpg'), `${YD_ROOT}Книга/photos/001.jpg`);
  assert.equal(ydPath('/a/', '', 'b'), `${YD_ROOT}a/b`);
  assert.ok(uploadTimeout(0) >= 30000 && uploadTimeout(40 * 1048576) > uploadTimeout(1048576));
});

test('info: место на диске; токен идёт только в заголовке', async () => {
  const { y, log } = yd(reply(200, { total_space: 1000, used_space: 100, user: { display_name: 'П' } }));
  assert.deepEqual(await y.info(), { ok: true, total: 1000, used: 100, user: 'П' });
  assert.equal(log[0].init.headers.Authorization, 'OAuth СЕКРЕТ');
  assert.ok(!log[0].url.includes('СЕКРЕТ'));
});

test('info: 401, нет сети, таймаут, странный ответ', async () => {
  assert.deepEqual((await yd(reply(401, {})).y.info()).code, 'auth');
  assert.equal((await yd(new TypeError('Failed to fetch')).y.info()).code, 'net');
  assert.equal((await yd(reply(200, { что: 'то' })).y.info()).code, 'odd');
  assert.equal((await yd(reply(200, null, { json: async () => { throw new Error('bad'); } })).y.info()).code, 'odd');
  const slow = createYandex({ token: 't', timeout: 5, fetch: (u, i) => new Promise((_, rej) => i.signal.addEventListener('abort', () => rej(new Error('aborted')))) });
  assert.equal((await slow.info()).code, 'timeout');
});

test('mkdir: создана, уже есть, нет родителя; ensureDir идёт по частям', async () => {
  assert.deepEqual(await yd(reply(201, {})).y.mkdir('app:/A'), { ok: true, created: true });
  assert.deepEqual(await yd(reply(409, { error: 'DiskPathPointsToExistentDirectoryError' })).y.mkdir('app:/A'), { ok: true, created: false });
  assert.equal((await yd(reply(409, { error: 'DiskPathDoesntExistsError' })).y.mkdir('app:/A/B')).code, 'noparent');
  const { y, log } = yd(reply(201, {}), reply(409, { error: 'x' }), reply(201, {}));
  assert.equal((await y.ensureDir('app:/A/B/C')).ok, true);
  assert.deepEqual(log.map((l) => decodeURIComponent(l.url.split('path=')[1])), ['app:/A', 'app:/A/B', 'app:/A/B/C']);
});

test('upload: адрес, затем байты без Authorization; 507 и 413 различаются', async () => {
  const blob = new Blob(['hello']);
  const { y, log } = yd(reply(200, { href: 'https://uploader.example/put?id=1' }), reply(201, null));
  assert.equal((await y.upload('app:/A/1.jpg', blob)).ok, true);
  assert.ok(log[0].url.includes('overwrite=true'));
  assert.equal(log[1].init.method, 'PUT');
  assert.equal(log[1].init.headers, undefined, 'на адрес загрузки токен не отправляется');
  assert.equal((await yd(reply(200, { href: 'https://u/x' }), reply(507, null)).y.upload('app:/a', blob)).code, 'space');
  assert.equal((await yd(reply(200, { href: 'https://u/x' }), reply(413, null)).y.upload('app:/a', blob)).code, 'big');
  assert.equal((await yd(reply(409, { error: 'x' })).y.upload('app:/a', blob)).code, 'bad');
  assert.equal((await yd(reply(200, { href: 'http://небезопасно' })).y.upload('app:/a', blob)).code, 'odd');
  assert.equal((await yd(reply(200, { href: 'https://u/x' }), new TypeError('x')).y.upload('app:/a', blob)).code, 'net');
});

test('download, list, stat, trash', async () => {
  const d = await yd(reply(200, { href: 'https://d/x' }), reply(200, null)).y.download('app:/A/1.jpg');
  assert.equal(d.ok, true); assert.ok(d.blob instanceof Blob);
  assert.equal((await yd(reply(404, {})).y.download('app:/нет')).code, 'missing');
  const l = await yd(reply(200, { _embedded: { items: [{ name: 'a', type: 'dir' }, { name: 'b.jpg', type: 'file', size: 5, md5: 'm' }] } })).y.list('app:/');
  assert.deepEqual(l.items, [{ name: 'a', dir: true, size: 0, md5: null, modified: null }, { name: 'b.jpg', dir: false, size: 5, md5: 'm', modified: null }]);
  assert.equal((await yd(reply(200, { _embedded: {} })).y.list('app:/')).code, 'odd');
  assert.equal((await yd(reply(200, { name: 'a', type: 'file', size: 3 })).y.stat('app:/a')).size, 3);
  const t = yd(reply(204, null));
  assert.equal((await t.y.trash('app:/a')).ok, true);
  assert.ok(t.log[0].url.includes('permanently=false'));
  assert.equal((await yd(reply(401, {})).y.trash('app:/a')).code, 'auth');
});

test('publish: открывает доступ и возвращает ссылку; токен не в адресе (§55.4)', async () => {
  const { y, log } = yd(reply(200, { href: 'x' }), reply(200, { public_url: 'https://disk.yandex.ru/d/Ab3kL9xQw2Zpm' }));
  assert.deepEqual(await y.publish('app:/Книга'), { ok: true, url: 'https://disk.yandex.ru/d/Ab3kL9xQw2Zpm' });
  assert.equal(log[0].init.method, 'PUT');
  assert.ok(log[0].url.includes('/resources/publish?path='));
  assert.ok(log.every((x) => !x.url.includes('СЕКРЕТ')));
});

test('publish: нет связи, 401, 404, странный ответ, чужой адрес — доступ не открыт', async () => {
  assert.equal((await yd(new TypeError('x')).y.publish('app:/К')).code, 'net');
  assert.equal((await yd(reply(401, {})).y.publish('app:/К')).code, 'auth');
  assert.equal((await yd(reply(404, {})).y.publish('app:/К')).code, 'missing');
  assert.equal((await yd(reply(503, {})).y.publish('app:/К')).code, 'server');
  assert.equal((await yd(reply(200, {}), reply(200, {})).y.publish('app:/К')).code, 'odd');
  assert.equal((await yd(reply(200, {}), reply(200, { public_url: 'https://evil.example/d/x' })).y.publish('app:/К')).code, 'odd');
  assert.equal((await yd(reply(200, {}), reply(200, { public_url: 'http://disk.yandex.ru/d/x' })).y.publish('app:/К')).code, 'odd');
});

test('publicUrl: закрыто — url null; открыто — ссылка', async () => {
  assert.deepEqual(await yd(reply(200, { name: 'К' })).y.publicUrl('app:/К'), { ok: true, url: null });
  assert.deepEqual(await yd(reply(200, { public_url: 'https://yadi.sk/d/abc' })).y.publicUrl('app:/К'), { ok: true, url: 'https://yadi.sk/d/abc' });
  assert.equal((await yd(reply(404, {})).y.publicUrl('app:/К')).code, 'missing');
});

test('unpublish: закрывает доступ, ошибки без исключений', async () => {
  const { y, log } = yd(reply(200, {}));
  assert.deepEqual(await y.unpublish('app:/Книга'), { ok: true });
  assert.ok(log[0].url.includes('/resources/unpublish?path='));
  assert.equal((await yd(new TypeError('x')).y.unpublish('app:/К')).code, 'net');
  assert.equal((await yd(reply(404, {})).y.unpublish('app:/К')).code, 'missing');
});
