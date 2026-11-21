// Скачивание по href без Referer (ЛОГИКА §59): заглушка ведёт себя как Яндекс — на хосте downloader без no-referrer «браузер» бросает TypeError.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createYandex, createYandexPublic } from '../src/core/yandex.js';
import { cloudWhy, projectsUsed } from '../src/core/storages.js';
import { loadReport } from '../src/core/loader.js';

const HREF = 'https://downloader.disk.yandex.ru/disk/abc?x=1';
const resp = (status, body, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: new Map(Object.entries(headers)), json: async () => body, blob: async () => new Blob([body ?? '']) });
function yandexFetch({ fileBody = 'ФОТО', apiStatus = 200, dlStatus = 200, dlThrows = false } = {}) {
  const log = [];
  const f = async (url, init = {}) => {
    log.push({ url, init });
    if (url.startsWith('https://cloud-api.')) return apiStatus === 200 ? resp(200, { href: HREF }) : resp(apiStatus, {});
    if (dlThrows || (new URL(url).hostname === 'downloader.disk.yandex.ru' && init.referrerPolicy !== 'no-referrer')) throw new TypeError('Failed to fetch');
    return resp(dlStatus, fileBody);
  };
  return { f, log };
}

test('скачивание: по href идёт no-referrer, без cookie и без Authorization', async () => {
  const { f, log } = yandexFetch();
  const r = await createYandex({ token: 't', fetch: f }).download('app:/A/1.jpg');
  assert.equal(r.ok, true);
  const g = log.find((e) => e.url === HREF);
  assert.equal(g.init.referrerPolicy, 'no-referrer');
  assert.equal(g.init.credentials, 'omit');
  assert.equal(g.init.headers, undefined);
  assert.ok(log[0].init.headers.Authorization);   // у API токен остаётся
});

test('скачивание: API ответил, а href не отдался → dl; API не ответил → net', async () => {
  assert.equal((await createYandex({ token: 't', fetch: yandexFetch({ dlThrows: true }).f }).download('p')).code, 'dl');
  assert.equal((await createYandex({ token: 't', fetch: yandexFetch({ dlStatus: 403 }).f }).download('p')).code, 'dl');
  assert.equal((await createYandex({ token: 't', fetch: yandexFetch({ dlStatus: 429 }).f }).download('p')).code, 'busy');
  const down = async () => { throw new TypeError('Failed to fetch'); };
  assert.equal((await createYandex({ token: 't', fetch: down }).download('p')).code, 'net');
});

test('скачивание: размер не совпал с размером на Диске → odd; совпал или неизвестен → ok', async () => {
  const mk = () => createYandex({ token: 't', fetch: yandexFetch({ fileBody: '12345' }).f });
  assert.equal((await mk().download('p', { size: 9 })).code, 'odd');
  assert.equal((await mk().download('p', { size: 5 })).ok, true);
  assert.equal((await mk().download('p')).ok, true);
});

test('публичный файл: no-referrer, при отказе href — dl, 403 — limit', async () => {
  const { f, log } = yandexFetch();
  const r = await createYandexPublic({ fetch: f }).file('https://disk.yandex.ru/d/x', '/a.jpg');
  assert.equal(r.ok, true);
  assert.equal(log.find((e) => e.url === HREF).init.referrerPolicy, 'no-referrer');
  assert.equal((await createYandexPublic({ fetch: yandexFetch({ dlThrows: true }).f }).file('https://disk.yandex.ru/d/x', '/a.jpg')).code, 'dl');
  assert.equal((await createYandexPublic({ fetch: yandexFetch({ dlStatus: 403 }).f }).file('https://disk.yandex.ru/d/x', '/a.jpg')).code, 'limit');
});

test('загрузка (PUT) на uploader тоже без Referer', async () => {
  const log = [];
  const f = async (url, init = {}) => { log.push({ url, init }); return url.startsWith('https://cloud-api.') ? resp(200, { href: 'https://uploader1.disk.yandex.net/u/1' }) : resp(201, null); };
  assert.equal((await createYandex({ token: 't', fetch: f }).upload('app:/A/1.jpg', new Blob(['x']))).ok, true);
  assert.equal(log[1].init.referrerPolicy, 'no-referrer');
  assert.equal(log[1].init.headers, undefined);
});

test('тексты: dl не выглядит как «нет сети»', async () => {
  assert.equal(cloudWhy('dl'), 'Яндекс.Диск не отдал файл. Повторите позже');
  assert.equal(cloudWhy('net'), 'Нет сети. Проверьте подключение и повторите');
  const r = await projectsUsed({ list: async () => ['A'], sizesOf: async () => { throw Object.assign(new Error('x'), { ydCode: 'dl' }); } });
  assert.equal(r.message, 'Не удалось посчитать: Яндекс.Диск не отдал файл');
  assert.equal(loadReport({ status: 'dl', done: 12, total: 41, missing: 0, broken: 0, big: 0 }).text, 'Яндекс.Диск не отдал фото. Загружено 12 из 41');
});
