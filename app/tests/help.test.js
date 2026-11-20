import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openHelp, HELP_PATH, HELP_MSG } from '../src/core/help.js';
import { RELEASES } from '../src/core/releases.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PAGE = path.join(here, '..', 'help', 'index.html');
const SRC = path.join(here, '..', '..', 'инструкция');
const hasSource = fs.existsSync(path.join(SRC, 'карта.json'));
const BASE = 'http://127.0.0.1:8777/index.html#book=x';

test('openHelp: страница на месте — новая вкладка, связь с окном закрыта', async () => {
  const calls = []; const win = { opener: 'app' };
  const r = await openHelp({ base: BASE, fetchFn: async (u, o) => { calls.push(['fetch', u, o]); return { ok: true }; }, openFn: (u, t) => { calls.push(['open', u, t]); return win; } });
  assert.equal(r, 'ok');
  assert.equal(calls[0][1], 'http://127.0.0.1:8777/' + HELP_PATH);
  assert.equal(calls[0][2].method, 'HEAD');
  assert.equal(calls[0][2].credentials, 'omit');
  assert.deepEqual(calls[1], ['open', 'http://127.0.0.1:8777/' + HELP_PATH, '_blank']);
  assert.equal(win.opener, null);
});

test('openHelp: адрес без параметров и хэша (данные книги не уходят)', async () => {
  let url = '';
  await openHelp({ base: 'http://localhost/app/?x=1#yd=secret', fetchFn: async (u) => { url = u; return { ok: true }; }, openFn: () => ({}) });
  assert.equal(url, 'http://localhost/app/' + HELP_PATH);
});

test('openHelp: нет страницы (404, сбой сети) — missing, вкладка не открывается', async () => {
  let opened = 0;
  const openFn = () => { opened++; return {}; };
  assert.equal(await openHelp({ base: BASE, fetchFn: async () => ({ ok: false }), openFn }), 'missing');
  assert.equal(await openHelp({ base: BASE, fetchFn: async () => { throw new Error('net'); }, openFn }), 'missing');
  assert.equal(opened, 0);
});

test('openHelp: браузер не открыл вкладку — blocked', async () => {
  assert.equal(await openHelp({ base: BASE, fetchFn: async () => ({ ok: true }), openFn: () => null }), 'blocked');
});

test('тексты сообщений', () => {
  assert.equal(HELP_MSG.missing, 'Инструкция не нашлась. Обновите приложение');
  assert.match(HELP_MSG.blocked, /всплывающие окна/);
});

test('страница инструкции: на месте, версия приложения, без скриптов и внешних адресов', () => {
  assert.ok(fs.existsSync(PAGE), 'нет app/help/index.html: node инструкция/инструменты/собрать.mjs');
  const html = fs.readFileSync(PAGE, 'utf8');
  assert.ok(html.length < 8 * 1024 * 1024, 'страница больше 8 МБ');
  assert.ok(html.includes(`<title>Инструкция · версия ${RELEASES[0].v}</title>`), 'версия в странице не равна версии приложения: пересоберите');
  assert.ok(!/<script/i.test(html), 'в странице есть скрипт');
  assert.ok(!/(?:src|href)="https?:/i.test(html), 'в странице есть внешний адрес');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(m[1]), `ссылка на несуществующий якорь #${m[1]}`);
});

test('страница инструкции совпадает со сборкой из тем', { skip: !hasSource && 'папки инструкция нет' }, async () => {
  const { build } = await import('../../инструкция/инструменты/собрать.mjs');
  const norm = (s) => s.replace(/\r\n/g, '\n');
  assert.equal(norm(fs.readFileSync(PAGE, 'utf8')), norm(build().html), 'страница устарела: node инструкция/инструменты/собрать.mjs');
});

test('в карте инструкции у каждой темы есть файл и есть в странице', { skip: !hasSource && 'папки инструкция нет' }, () => {
  const map = JSON.parse(fs.readFileSync(path.join(SRC, 'карта.json'), 'utf8'));
  const html = fs.readFileSync(PAGE, 'utf8');
  for (const ch of map.chapters) for (const t of ch.темы) assert.ok(html.includes(`<article id="${t.id}"`), `темы ${t.id} нет в странице`);
});
