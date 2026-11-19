import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createYdFs, ydError } from '../src/core/ydfs.js';
import { cloudWhy, roomText, yhomeKey } from '../src/core/storages.js';
import { memDisk } from './memdisk.js';

const make = (disk, extra = {}) => createYdFs({ client: () => disk.y, pause: async () => {}, ...extra });

test('запись и чтение как у папки: создать папку, файл, список, прочитать', async () => {
  const d = memDisk();
  const root = make(d).root();
  const proj = await root.getDirectoryHandle('Книга', { create: true });
  const pd = await proj.getDirectoryHandle('photos', { create: true });
  const fh = await pd.getFileHandle('001.jpg', { create: true });
  const w = await fh.createWritable();
  await w.write(new Blob(['abc'])); await w.write('de');
  await w.close();
  assert.equal(d.files.get('app:/Книга/photos/001.jpg').size, 5);
  assert.equal((await fh.getFile()).size, 5, 'записанное читается без скачивания');
  assert.equal(d.log.some((l) => l[0] === 'download'), false);
  const names = [];
  for await (const [n, h] of pd.entries()) names.push([n, h.kind, h.size]);
  assert.deepEqual(names, [['001.jpg', 'file', 5]]);
  const f2 = await (await pd.getFileHandle('001.jpg')).getFile();
  assert.equal(await f2.text(), 'abcde');
});

test('нет файла и папки — NotFoundError, как в браузере; тип не тот — TypeMismatchError', async () => {
  const d = memDisk();
  const root = make(d).root();
  await assert.rejects(root.getFileHandle('нет.json'), { name: 'NotFoundError', ydCode: 'missing' });
  await assert.rejects(root.getDirectoryHandle('нет'), { name: 'NotFoundError' });
  await root.getDirectoryHandle('П', { create: true });
  await assert.rejects(root.getFileHandle('П'), { name: 'TypeMismatchError' });
  const pd = await root.getDirectoryHandle('П');
  await assert.rejects(pd.getDirectoryHandle('нету'), { name: 'NotFoundError' });
});

test('исходы записи: 401, 507, нет сети — имена ошибок и сообщения; 401 сообщает наружу', async () => {
  let auth = 0;
  for (const [code, name] of [['auth', 'NotAllowedError'], ['space', 'QuotaExceededError'], ['net', 'NetworkError'], ['big', 'InvalidStateError']]) {
    const d = memDisk({ fail: { upload: () => code } });
    const fs = make(d, { onAuth: () => { auth++; } });
    const dir = await fs.root().getDirectoryHandle('A', { create: true });
    const w = await (await dir.getFileHandle('x', { create: true })).createWritable();
    await w.write('z');
    await assert.rejects(w.close(), { name, ydCode: code, message: cloudWhy(code) });
  }
  assert.equal(auth, 1);
});

test('5xx: две повторных попытки с паузой, потом ошибка; одна неудача проходит', async () => {
  const d = memDisk({ fail: { upload: (p, n) => (n <= 1 ? 'server' : null) } });
  const dir = await make(d).root().getDirectoryHandle('A', { create: true });
  const w = await (await dir.getFileHandle('x', { create: true })).createWritable();
  await w.write('z'); await w.close();
  assert.equal(d.files.get('app:/A/x').size, 1);
  const d2 = memDisk({ fail: { upload: () => 'server' } });
  const dir2 = await make(d2).root().getDirectoryHandle('A', { create: true });
  const w2 = await (await dir2.getFileHandle('x', { create: true })).createWritable();
  await w2.write('z');
  await assert.rejects(w2.close(), { ydCode: 'server' });
  assert.equal(d2.log.filter((l) => l[0] === 'upload').length, 3);
});

test('размер на диске не тот: одна повторная отправка, потом «странный ответ»', async () => {
  const d = memDisk({ fail: { short: () => true } });
  const dir = await make(d).root().getDirectoryHandle('A', { create: true });
  const w = await (await dir.getFileHandle('x', { create: true })).createWritable();
  await w.write('abcdef');
  await assert.rejects(w.close(), { ydCode: 'odd' });
  assert.equal(d.log.filter((l) => l[0] === 'upload').length, 2);
});

test('нет подключения: любой запрос — NotAllowedError; удаление идёт в корзину; isSameEntry по пути', async () => {
  const off = createYdFs({ client: () => null, pause: async () => {} });
  await assert.rejects(off.root().getDirectoryHandle('A'), { name: 'NotAllowedError' });
  const d = memDisk();
  const root = make(d).root();
  const a = await root.getDirectoryHandle('A', { create: true });
  const w = await (await a.getFileHandle('f', { create: true })).createWritable();
  await w.write('1'); await w.close();
  await a.removeEntry('f');
  assert.deepEqual(d.log.at(-1), ['trash', 'app:/A/f']);
  assert.equal(await a.isSameEntry(await root.getDirectoryHandle('A')), true);
  assert.equal(await a.isSameEntry({ kind: 'directory' }), false);
  assert.ok(ydError('big') instanceof DOMException);
});

test('тексты облака и место', () => {
  assert.equal(cloudWhy('timeout'), cloudWhy('server'));
  assert.equal(yhomeKey('b1'), 'yhome:b1');
  assert.match(roomText(5 * 1048576, 10 * 1048576, 8 * 1048576), /нужно ≈ 5 МБ, свободно 2 МБ/);
  assert.equal(roomText(1048576, 10 * 1048576, 1048576), '');
  assert.equal(roomText(100, 0, 0), '', 'места не знаем — не мешаем');
});
