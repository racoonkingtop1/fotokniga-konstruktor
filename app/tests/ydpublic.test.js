import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseYdLink, parseYdHash, ydAppLink, ydFail, sizeText, summarize, BIG_BYTES } from '../src/core/ydpublic.js';
import { createYandexPublic, trustedHref } from '../src/core/yandex.js';
import { openPackageYd, loadPackage } from '../src/ui/share.js';
import { MANIFEST } from '../src/core/package.js';
import { profileFor } from '../src/core/profile.js';

const here = dirname(fileURLToPath(import.meta.url));
const demo = join(here, '../demo/zarajsk-hq');
const catalog = JSON.parse(readFileSync(join(here, '../../profile/formats.json'), 'utf8'));
const profile = (f) => profileFor(catalog, f);
const LINK = 'https://disk.yandex.ru/d/Ab3kL9xQw2Zpm';

test('parseYdLink: только адреса Яндекс.Диска, пробелы срезаются, сеть не нужна', () => {
  assert.deepEqual(parseYdLink(`  ${LINK}\n`), { ok: true, url: LINK });
  assert.equal(parseYdLink('https://yadi.sk/d/abc').ok, true);
  for (const bad of ['', 'книга', 'http://disk.yandex.ru/d/a', 'https://example.com/d/a', 'https://disk.yandex.ru.evil.com/d/a', 'https://disk.yandex.ru/d/a b', 'javascript:alert(1)']) {
    const r = parseYdLink(bad);
    assert.equal(r.ok, false, bad);
    assert.match(r.message, /Это не ссылка Яндекс\.Диска/);
  }
});

test('#yd=: закодированная ссылка, чужое отклоняется, не наша — null', () => {
  assert.equal(parseYdHash('#book=x'), null);
  assert.equal(parseYdHash(''), null);
  assert.deepEqual(parseYdHash(`#yd=${encodeURIComponent(LINK)}`), { url: LINK });
  assert.deepEqual(parseYdHash('#yd=https%3A%2F%2Fexample.com%2Fa'), { bad: true });
  assert.deepEqual(parseYdHash('#yd=%E0%A4%A'), { bad: true });
  const a = ydAppLink('https://h/app/index.html#j=zzz', LINK);
  assert.equal(a, `https://h/app/index.html#yd=${encodeURIComponent(LINK)}`);
  assert.deepEqual(parseYdHash(a.slice(a.indexOf('#'))), { url: LINK });
});

test('тексты ошибок по коду (таблица §56.4)', () => {
  assert.match(ydFail('missing').text, /доступ закрыт или папку удалили/);
  assert.equal(ydFail('missing').retry, false);
  assert.match(ydFail('file').text, /нет проекта конструктора/);
  assert.match(ydFail('net').text, /Нет связи.*Ничего не открыто/);
  assert.equal(ydFail('timeout').text, ydFail('net').text);
  assert.match(ydFail('limit').text, /ограничил скачивание/);
  assert.match(ydFail('server').text, /не отвечает/);
  assert.match(ydFail('dl').text, /Открыть пакет/);
  assert.doesNotMatch(ydFail('dl', { noDir: true }).text, /Открыть пакет/);
});

test('размеры: МБ и ГБ, сводка по листингу', () => {
  assert.equal(sizeText(412 * 1048576), '412 МБ');
  assert.equal(sizeText(1.3 * 1073741824), '1,3 ГБ');
  const photos = { a: 'photos/1.jpg', b: 'photos/2.jpg', c: 'photos/3.jpg', d: 'photos/huge.jpg' };
  const list = [{ name: '1.jpg', size: 100 }, { name: '2.jpg', size: 200 }, { name: 'huge.jpg', size: 900 }, { name: 'photos', dir: true, size: 0 }];
  assert.deepEqual(summarize(photos, list, 500), { count: 2, bytes: 300, big: false });
  assert.equal(summarize({ a: 'photos/x.jpg' }, [{ name: 'x.jpg', size: BIG_BYTES + 1 }], 1e12).big, true);
});

test('адрес загрузки: только https и хосты Яндекса', () => {
  assert.equal(trustedHref('https://downloader.disk.yandex.ru/disk/abc'), true);
  assert.equal(trustedHref('https://s1.storage.yandex.net/x'), true);
  for (const bad of ['http://downloader.disk.yandex.ru/x', 'https://evil.com/x', 'https://yandex.ru.evil.com/x', 'https://notyandex.ru/x', 'javascript:1', '']) assert.equal(trustedHref(bad), false, bad);
});

const reply = (status, body, extra = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body, blob: async () => new Blob(['данные']), ...extra });
function fake(...answers) {
  const log = [];
  const f = async (url, init = {}) => { log.push({ url, init }); const a = answers.shift(); if (a instanceof Error) throw a; return a; };
  return { y: createYandexPublic({ fetch: f }), log };
}

test('createYandexPublic.list: страницы, без токена, ссылка параметром public_key', async () => {
  const page = (n, from = 0) => ({ _embedded: { items: Array.from({ length: n }, (_, i) => ({ name: `f${from + i}`, type: 'file', size: 5 })) } });
  const { y, log } = fake(reply(200, page(200)), reply(200, page(3, 200)));
  const r = await y.list(LINK, '/photos');
  assert.equal(r.ok, true);
  assert.equal(r.items.length, 203);
  assert.match(log[0].url, /\/public\/resources\?public_key=https%3A%2F%2Fdisk\.yandex\.ru%2Fd%2FAb3kL9xQw2Zpm&path=%2Fphotos&limit=200&offset=0/);
  assert.match(log[1].url, /offset=200/);
  for (const q of log) { assert.equal(q.init.headers, undefined); assert.equal(q.init.credentials, 'omit'); }
});

test('createYandexPublic.list: исходы', async () => {
  assert.equal((await fake(reply(404, {})).y.list(LINK)).code, 'missing');
  assert.equal((await fake(reply(403, {})).y.list(LINK)).code, 'limit');
  assert.equal((await fake(reply(429, {})).y.list(LINK)).code, 'busy');
  assert.equal((await fake(reply(503, {})).y.list(LINK)).code, 'server');
  assert.equal((await fake(new TypeError('x')).y.list(LINK)).code, 'net');
  assert.equal((await fake(reply(200, { type: 'file' })).y.list(LINK)).code, 'file');
  assert.equal((await fake(reply(200, { nothing: 1 })).y.list(LINK)).code, 'odd');
});

test('createYandexPublic.file: адрес загрузки у API, байты без заголовков; чужой адрес отвергается', async () => {
  const ok = { href: 'https://downloader.disk.yandex.ru/d/1' };
  const { y, log } = fake(reply(200, ok), reply(200, null));
  const r = await y.file(LINK, '/photos/1.jpg');
  assert.equal(r.ok, true);
  assert.match(log[0].url, /public\/resources\/download\?public_key=.*&path=%2Fphotos%2F1\.jpg/);
  assert.equal(log[1].url, 'https://downloader.disk.yandex.ru/d/1');
  assert.equal(log[1].init.headers, undefined);
  assert.equal((await fake(reply(200, { href: 'https://evil.com/x' })).y.file(LINK, '/a')).code, 'odd');
  assert.equal((await fake(reply(200, ok), reply(500, null)).y.file(LINK, '/a')).code, 'dl');
  assert.equal((await fake(reply(200, ok), new TypeError('cors')).y.file(LINK, '/a')).code, 'dl');
  assert.equal((await fake(reply(200, ok), reply(403, null)).y.file(LINK, '/a')).code, 'limit');
  assert.equal((await fake(reply(404, {})).y.file(LINK, '/a')).code, 'missing');
});

// Подставной «публичный Диск» из готовой книги demo/zarajsk-hq.
const PHOTOS = readdirSync(join(demo, 'photos'));
function disk({ drop = [], failPhoto = null } = {}) {
  const names = PHOTOS.filter((n) => !drop.includes(n));
  const root = readdirSync(demo).filter((n) => statSync(join(demo, n)).isFile()).map((n) => ({ name: n, dir: false, size: statSync(join(demo, n)).size }));
  const calls = [];
  return {
    calls,
    photoCalls: () => calls.filter((p) => p.startsWith('/photos')).length,
    async list(_k, path) {
      if (path === '/') return { ok: true, items: [...root, { name: 'photos', dir: true, size: 0 }] };
      return { ok: true, items: names.map((n) => ({ name: n, dir: false, size: statSync(join(demo, 'photos', n)).size })) };
    },
    async file(_k, path) {
      calls.push(path);
      if (failPhoto && path.includes(failPhoto)) return { ok: false, code: 'dl' };
      return { ok: true, blob: new Blob([readFileSync(join(demo, path))]) };
    },
  };
}
const lib = { add: async (list, known, cb) => { list.forEach((_, i) => cb?.(i + 1, list.length)); return { added: list.map((x) => ({ id: `${x.path}|k`, name: x.file.name })), counts: {} }; } };

test('openPackageYd: проверка даёт название, число и размер фото; затем loadPackage читает всё', async () => {
  const d = disk();
  const src = await openPackageYd(LINK, { client: d, profile });
  assert.equal(src.ok, true);
  assert.ok(src.title.length > 0);
  assert.equal(src.summary.count, 35);
  assert.ok(src.summary.bytes > 0);
  assert.equal(d.photoCalls(), 0, 'фото до согласия не качаются');
  const r = await loadPackage(src, { lib, known: new Set(), profile });
  assert.equal(r.ok, true);
  assert.equal(r.added.length, 35);
});

test('openPackageYd: нет файла в папке = «не найдено», в сеть за ним не ходим', async () => {
  const d = disk({ drop: [PHOTOS[0], PHOTOS[1]] });
  const src = await openPackageYd(LINK, { client: d, profile });
  assert.equal(src.ok, true);
  assert.equal(src.summary.count, 33);
  const r = await loadPackage(src, { lib, known: new Set(), profile });
  assert.equal(r.ok, true);
  assert.equal(r.added.length, 33);
  assert.equal(d.photoCalls(), 33);
});

test('openPackageYd: сбой скачивания фото — книга не открывается, текст «не удалось скачать»', async () => {
  const src = await openPackageYd(LINK, { client: disk({ failPhoto: PHOTOS[3] }), profile });
  const r = await loadPackage(src, { lib, known: new Set(), profile });
  assert.equal(r.ok, false);
  assert.match(r.message, /Не удалось скачать файлы по ссылке/);
});

test('openPackageYd: остановка — ничего не открывается, сообщение «Остановлено»', async () => {
  let stop = false;
  const d = disk();
  const src = await openPackageYd(LINK, { client: d, profile, stopped: () => stop });
  assert.equal(src.ok, true);
  stop = true;
  const r = await loadPackage(src, { lib, known: new Set(), profile });
  assert.equal(r.ok, false);
  assert.equal(r.stopped, true);
  assert.match(r.message, /Остановлено\. Книга не открыта/);
  assert.equal(d.photoCalls(), 0);
  const s2 = await openPackageYd(LINK, { client: disk(), profile, stopped: () => true });
  assert.equal(s2.code, 'stopped');
});

test('openPackageYd: папка без пакета, не тот kind, ошибки Диска', async () => {
  const none = { list: async () => ({ ok: true, items: [{ name: 'a.txt', dir: false, size: 1 }] }), file: async () => ({ ok: false, code: 'odd' }) };
  const a = await openPackageYd(LINK, { client: none, profile });
  assert.equal(a.ok, false);
  assert.match(a.message, /нет проекта конструктора/);
  const other = { list: async () => ({ ok: true, items: [{ name: MANIFEST, dir: false, size: 9 }] }), file: async () => ({ ok: true, blob: new Blob(['{"kind":"x"}']) }) };
  assert.match((await openPackageYd(LINK, { client: other, profile })).message, /нет проекта конструктора/);
  const gone = { list: async () => ({ ok: false, code: 'missing' }) };
  const g = await openPackageYd(LINK, { client: gone, profile });
  assert.equal(g.retry, false);
  assert.match(g.message, /Ссылка не работает/);
  const net = { list: async () => ({ ok: false, code: 'timeout' }) };
  assert.equal((await openPackageYd(LINK, { client: net, profile })).retry, true);
  const huge = { list: async () => ({ ok: true, items: [{ name: MANIFEST, dir: false, size: 6 * 1024 * 1024 }] }), file: async () => { throw new Error('не должно'); } };
  assert.match((await openPackageYd(LINK, { client: huge, profile })).message, /слишком большой/);
});
