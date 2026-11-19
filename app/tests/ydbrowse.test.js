import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listProjects, readInfo, renameProject, deleteProject, itemMeta, listError, sortItems, LIST_MAX } from '../src/core/ydbrowse.js';
import { homeFolderName, hashText } from '../src/core/home.js';
import { whenText } from '../src/core/savefile.js';
import { PKG_KIND, PKG_V } from '../src/core/package.js';
import { memDisk } from './memdisk.js';

// Этап Б1.3в (ЛОГИКА §51.17.2): обзор Яндекс.Диска — список, переименование, удаление.

const put = (disk, path, text) => { disk.dirs.add(path.replace(/\/[^/]*$/, '')); disk.files.set(path, new Blob([text])); };
// Проект на подставном Диске: папка, пакет.json и файл книги.
function project(disk, folder, { id = `id-${folder}`, title = folder, spreads = 3, savedAt = 1000, sizes = { a: 100, b: 200 }, revision = 1 } = {}) {
  const book = { id, title, format: '30x20', spreads: Array.from({ length: spreads }, (_, i) => ({ id: `s${i}` })) };
  const text = JSON.stringify(book, null, 1);
  put(disk, `app:/${folder}/${folder}.fotokniga.json`, text);
  put(disk, `app:/${folder}/пакет.json`, JSON.stringify({ kind: PKG_KIND, v: PKG_V, book: `${folder}.fotokniga.json`, photos: { a: 'photos/001.jpg', b: 'photos/002.jpg' }, sizes, names: {}, next: 3, bookHash: hashText(text), revision, savedAt }));
}

test('список: проекты с названием, разворотами, размером; папка без пакет.json («Печать») скрыта', async () => {
  const d = memDisk();
  project(d, 'Свадьба', { title: 'Свадьба 2025', spreads: 24, savedAt: 2000, sizes: { a: 700 } });
  project(d, 'Зарайск', { title: 'Осенний Зарайск', spreads: 16, savedAt: 3000 });
  put(d, 'app:/Печать/раздел.txt', 'x');
  d.dirs.add('app:/Пустая');
  const r = await listProjects({ y: d.y });
  assert.equal(r.ok, true);
  assert.deepEqual(r.items.map((i) => i.title), ['Осенний Зарайск', 'Свадьба 2025'], 'свежие сверху, служебные папки скрыты');
  assert.equal(r.items[0].spreads, 16);
  assert.equal(r.items[0].bytes, 300);
  assert.equal(r.items[0].photos, 2);
  assert.equal(r.items[0].id, 'id-Зарайск');
  assert.deepEqual(r.folders.sort(), ['Зарайск', 'Печать', 'Пустая', 'Свадьба'], 'занятые имена знаем и про скрытые папки');
  assert.equal(r.more, false);
});

test('манифесты читаются по 4 сразу и не больше 100 проектов; «Показаны первые 100»', async () => {
  const d = memDisk();
  for (let i = 0; i < 130; i++) project(d, `П${String(i).padStart(3, '0')}`);
  let peak = 0; let now = 0;
  const y = { ...d.y, async download(p) { now++; peak = Math.max(peak, now); await new Promise((r) => setTimeout(r)); const r = await d.y.download(p); now--; return r; } };
  const seen = [];
  const r = await listProjects({ y, onProgress: (items) => seen.push(items.length) });
  assert.equal(r.items.length, LIST_MAX);
  assert.equal(r.more, true);
  assert.ok(peak <= 4, `одновременно не больше 4 проектов (было ${peak})`);
  assert.ok(seen.length > 5 && seen[0] < LIST_MAX, 'список показывается по мере чтения');
});

test('сбой чтения одного проекта не ломает список: строка «не прочиталась», остальные работают', async () => {
  const d = memDisk();
  project(d, 'Хороший');
  project(d, 'Битый');
  d.files.set('app:/Битый/пакет.json', new Blob(['{не json']));
  project(d, 'БезКниги');
  d.files.delete('app:/БезКниги/БезКниги.fotokniga.json');
  const r = await listProjects({ y: d.y });
  assert.equal(r.ok, true);
  assert.deepEqual(r.items.map((i) => [i.folder, i.ok]), [['Хороший', true], ['БезКниги', false], ['Битый', false]], 'нечитаемые в конце по имени');
  assert.equal(r.items[1].code, 'missing');
  assert.equal(r.items[2].code, 'broken');
});

test('нет сети при чтении списка — ошибка всего списка; нет сети на одном манифесте — одна строка', async () => {
  const d = memDisk();
  project(d, 'А'); project(d, 'Б');
  const y1 = { ...d.y, list: async () => ({ ok: false, code: 'net' }) };
  const r1 = await listProjects({ y: y1 });
  assert.deepEqual([r1.ok, r1.code], [false, 'net']);
  assert.equal(listError('net'), 'Не удалось получить список: нет сети');
  assert.equal(listError('auth'), 'Не удалось получить список: войдите в Яндекс.Диск снова');
  assert.equal(listError('server'), 'Не удалось получить список: Яндекс.Диск не отвечает');
  const y2 = { ...d.y, download: async (p) => (p.includes('/Б/') ? { ok: false, code: 'net' } : d.y.download(p)) };
  const r2 = await listProjects({ y: y2 });
  assert.deepEqual(r2.items.map((i) => [i.folder, i.ok]), [['А', true], ['Б', false]]);
});

test('книга без номера не открывается: строка «не прочиталась»; папка с чужим пакет.json скрыта', async () => {
  const d = memDisk();
  project(d, 'БезНомера', { id: '' });
  put(d, 'app:/Чужая/пакет.json', JSON.stringify({ kind: 'другое', v: 1 }));
  const r = await listProjects({ y: d.y });
  assert.deepEqual(r.items.map((i) => [i.folder, i.ok]), [['БезНомера', false]]);
});

test('название папки вместо названия книги, если у книги его нет; readInfo пропускает нe-проект', async () => {
  const d = memDisk();
  project(d, 'Папка1', { title: '  ' });
  const i = await readInfo(d.y, 'Папка1');
  assert.equal(i.title, 'Папка1');
  d.dirs.add('app:/Нет');
  assert.deepEqual(await readInfo(d.y, 'Нет'), { skip: true });
});

test('подпись строки: «16 разворотов · 2,4 ГБ · когда»', () => {
  const when = () => 'вчера в 21:05';
  assert.equal(itemMeta({ spreads: 16, bytes: 2.4 * 1024 ** 3, savedAt: 1 }, when), '16 разворотов · 2,4 ГБ · вчера в 21:05');
  assert.equal(itemMeta({ spreads: 24, bytes: 0.7 * 1024 ** 3, savedAt: 1 }, when), '24 разворота · 717 МБ · вчера в 21:05');
  assert.equal(itemMeta({ spreads: null, bytes: 2048, savedAt: 0 }, when), '2 КБ', 'нет разворотов и даты — без них');
  assert.equal(typeof whenText(Date.now()), 'string');
  assert.deepEqual(sortItems([{ ok: false, folder: 'я' }, { ok: true, title: 'Б', savedAt: 1 }, { ok: true, title: 'А', savedAt: 2 }]).map((x) => x.title ?? x.folder), ['А', 'Б', 'я']);
});

/* ---------- переименование ---------- */
test('переименование: название в книге и имя папки; пакет.json идёт последним и получает новую правку', async () => {
  const d = memDisk();
  project(d, 'Свадьба', { title: 'Свадьба', revision: 4, savedAt: 1000 });
  const r = await renameProject({ y: d.y, folder: 'Свадьба', title: 'Свадьба 2025', folders: ['Свадьба', 'Печать'] });
  assert.deepEqual([r.ok, r.folder, r.title, r.moved], [true, 'Свадьба_2025', 'Свадьба 2025', true]);
  assert.ok(!d.dirs.has('app:/Свадьба'), 'старой папки нет');
  const man = JSON.parse(await d.files.get('app:/Свадьба_2025/пакет.json').text());
  assert.equal(man.revision, 5);
  assert.ok(man.savedAt > 1000);
  const book = JSON.parse(await d.files.get('app:/Свадьба_2025/Свадьба.fotokniga.json').text());
  assert.equal(book.title, 'Свадьба 2025');
  assert.equal(book.id, 'id-Свадьба', 'остальное в книге не тронуто');
  assert.equal(man.bookHash, hashText(await d.files.get('app:/Свадьба_2025/Свадьба.fotokniga.json').text()));
  const ups = d.log.filter((l) => l[0] === 'upload').map((l) => l[1]);
  assert.ok(ups.indexOf('app:/Свадьба/Свадьба.fotokniga.json') < ups.indexOf('app:/Свадьба/пакет.json'), 'пакет.json — последним');
  assert.ok(d.log.findIndex((l) => l[0] === 'move') > d.log.findLastIndex((l) => l[0] === 'upload'), 'папка переименовывается после записи названия');
});

test('имя занято — добавляется _2; своё имя не мешает; название то же — ничего не пишется', async () => {
  const d = memDisk();
  project(d, 'Свадьба'); project(d, 'Лето'); put(d, 'app:/Отпуск/пакет.json', '{}');
  const r = await renameProject({ y: d.y, folder: 'Лето', title: 'Отпуск', folders: ['Свадьба', 'Лето', 'Отпуск'] });
  assert.equal(r.folder, 'Отпуск_2');
  const same = await renameProject({ y: d.y, folder: 'Свадьба', title: 'Свадьба', folders: ['Свадьба', 'Отпуск_2'] });
  assert.deepEqual([same.ok, same.moved, same.folder], [true, false, 'Свадьба']);
  assert.equal(d.log.filter((l) => l[0] === 'upload' && l[1].includes('/Свадьба/')).length, 0, 'название не менялось — файлы не трогаем');
  assert.equal(homeFolderName('Свадьба', ['свадьба']), 'Свадьба_2', 'регистр не важен');
});

test('переименование: пустое название, нет проекта, нет сети', async () => {
  const d = memDisk();
  project(d, 'Свадьба');
  assert.equal((await renameProject({ y: d.y, folder: 'Свадьба', title: '   ' })).code, 'empty');
  const none = await renameProject({ y: d.y, folder: 'Нет', title: 'Х' });
  assert.deepEqual([none.ok, none.code, none.message], [false, 'missing', 'Проект не найден в Яндекс.Диске']);
  const down = memDisk({ fail: { upload: () => 'net' } });
  project(down, 'Свадьба');
  const r = await renameProject({ y: down.y, folder: 'Свадьба', title: 'Другое', folders: ['Свадьба'] });
  assert.deepEqual([r.ok, r.code], [false, 'net']);
  assert.ok(down.dirs.has('app:/Свадьба'), 'ничего не сломано: папка на месте');
  assert.equal(JSON.parse(await down.files.get('app:/Свадьба/Свадьба.fotokniga.json').text()).title, 'Свадьба', 'название прежнее');
});

test('папку не удалось переименовать после смены названия: partial и понятное сообщение', async () => {
  const d = memDisk({ fail: { move: () => 'server' } });
  project(d, 'Свадьба');
  const r = await renameProject({ y: d.y, folder: 'Свадьба', title: 'Другое', folders: ['Свадьба'] });
  assert.deepEqual([r.ok, r.partial], [false, true]);
  assert.match(r.message, /Название книги изменено, папка осталась прежней/);
  const taken = memDisk({ fail: { move: () => 'exists' } });
  project(taken, 'Свадьба');
  const t = await renameProject({ y: taken.y, folder: 'Свадьба', title: 'Другое', folders: ['Свадьба'] });
  assert.match(t.message, /уже занято/);
});

test('перенос идёт на сервере (202): ждём операцию; не дождались — сообщение, не успех', async () => {
  const slow = memDisk({ asyncMove: true, ops: ['in-progress', 'in-progress', 'success'] });
  project(slow, 'Свадьба');
  const r = await renameProject({ y: slow.y, folder: 'Свадьба', title: 'Другое', folders: ['Свадьба'], pause: async () => {} });
  assert.deepEqual([r.ok, r.folder], [true, 'Другое']);
  assert.equal(slow.log.filter((l) => l[0] === 'operation').length, 3);
  const stuck = memDisk({ asyncMove: true, ops: ['in-progress'] });
  project(stuck, 'Свадьба');
  const t = await renameProject({ y: stuck.y, folder: 'Свадьба', title: 'Другое', folders: ['Свадьба'], pause: async () => {}, polls: 3 });
  assert.deepEqual([t.ok, t.code, t.partial], [false, 'timeout', true]);
  const failed = memDisk({ asyncMove: true, ops: ['failed'] });
  project(failed, 'Свадьба');
  assert.equal((await renameProject({ y: failed.y, folder: 'Свадьба', title: 'Другое', folders: ['Свадьба'], pause: async () => {} })).code, 'failed');
});

/* ---------- удаление ---------- */
test('удаление: папка проекта уходит в корзину Диска целиком', async () => {
  const d = memDisk();
  project(d, 'Свадьба'); project(d, 'Лето');
  const r = await deleteProject({ y: d.y, folder: 'Свадьба' });
  assert.equal(r.ok, true);
  assert.deepEqual(d.log.filter((l) => l[0] === 'trash'), [['trash', 'app:/Свадьба']]);
  assert.ok(![...d.files.keys()].some((f) => f.startsWith('app:/Свадьба/')), 'внутри ничего не осталось');
  assert.ok(d.files.has('app:/Лето/пакет.json'), 'соседний проект цел');
  const none = await deleteProject({ y: d.y, folder: 'Нет' });
  assert.deepEqual([none.ok, none.code], [false, 'missing']);
  const down = memDisk({ fail: { trash: () => 'net' } });
  project(down, 'А');
  const bad = await deleteProject({ y: down.y, folder: 'А' });
  assert.deepEqual([bad.ok, bad.code, bad.message], [false, 'net', 'Нет сети. Проверьте подключение и повторите']);
  assert.ok(down.dirs.has('app:/А'), 'при сбое проект на месте');
});
