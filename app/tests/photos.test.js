import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyFile, tooManyPixels, importSummary, sortPhotos, dayKey, photoKey, MAX_FILE_BYTES } from '../src/core/photos.js';

test('какие файлы берём: jpg/jpeg/png/webp; HEIC — отказ с пояснением; прочее молча', () => {
  for (const n of ['a.jpg', 'a.JPEG', 'a.png', 'a.webp', 'папка/IMG 1.JPG']) assert.equal(classifyFile(n, 1000), 'ok', n);
  assert.equal(classifyFile('a.heic', 1000), 'heic');
  assert.equal(classifyFile('a.HEIF', 1000), 'heic');
  for (const n of ['a.gif', 'a.txt', 'a', 'jpg', '.jpg.bak']) assert.equal(classifyFile(n, 1000), 'skip', n);
});

test('файл больше 80 МБ — отказ; ровно 80 МБ — можно', () => {
  assert.equal(classifyFile('a.jpg', MAX_FILE_BYTES), 'ok');
  assert.equal(classifyFile('a.jpg', MAX_FILE_BYTES + 1), 'big');
});

test('больше 100 Мп — отказ; 100 Мп ровно — можно', () => {
  assert.ok(!tooManyPixels(10000, 10000));
  assert.ok(tooManyPixels(10001, 10000));
  assert.ok(!tooManyPixels(6000, 4000));
});

test('ключ фото: путь, размер, хэш', () => {
  assert.equal(photoKey('Зарайск/IMG_1.jpg', 123, 'ab12'), 'Зарайск/IMG_1.jpg|123|ab12');
});

test('итог импорта: формулировка из логики', () => {
  assert.equal(importSummary({ added: 58, skipped: 2 }), 'Добавлено 58, пропущено: 2 не фото');
  assert.equal(importSummary({ added: 10, dupes: 3 }), 'Добавлено 10, пропущено: 3 дубля');
  assert.equal(importSummary({ added: 0 }), 'Добавлено 0');
  assert.equal(importSummary({ added: 5, dupes: 1, big: 2 }), 'Добавлено 5, пропущено: 1 дубль, 2 файла больше 80 МБ');
  assert.match(importSummary({ added: 4, heic: 2 }), /^Добавлено 4\. HEIC в этом браузере не открывается — сохраните как JPG \(2 файла\)$/);
  assert.match(importSummary({ added: 1, dupes: 11, skipped: 21 }), /11 дублей, 21 не фото/);
});

const D = (y, m, d) => new Date(y, m - 1, d, 12).getTime();

test('сортировка: по дню съёмки (равные — по имени с числами), по имени', () => {
  const l = [{ name: 'IMG_10.jpg', taken: D(2024, 5, 5) }, { name: 'IMG_2.jpg', taken: D(2024, 5, 5) }, { name: 'A.jpg', taken: D(2024, 5, 9) }, { name: 'Z.jpg', taken: D(2024, 5, 1) }];
  assert.deepEqual(sortPhotos(l, 'date').map((p) => p.name), ['Z.jpg', 'IMG_2.jpg', 'IMG_10.jpg', 'A.jpg']);
  assert.deepEqual(sortPhotos(l, 'name').map((p) => p.name), ['A.jpg', 'IMG_2.jpg', 'IMG_10.jpg', 'Z.jpg']);
  assert.equal(l[0].name, 'IMG_10.jpg', 'вход не меняется');
});

test('сортировка по дате: EXIF важнее даты файла', () => {
  const l = [
    { name: 'B.jpg', shot: '2023-01-02', taken: D(2025, 1, 1) },
    { name: 'A.jpg', shot: '2023-03-01', taken: D(2020, 1, 1) },
  ];
  assert.deepEqual(sortPhotos(l, 'date').map((p) => p.name), ['B.jpg', 'A.jpg']);
});

test('сортировка по дате: без EXIF — день файла среди остальных; одни без EXIF — по дате файла', () => {
  const mix = [
    { name: 'c.png', shot: '', taken: D(2023, 6, 1) },
    { name: 'a.jpg', shot: '2023-07-01', taken: D(2025, 1, 1) },
    { name: 'b.jpg', shot: '2023-05-01', taken: D(2025, 1, 1) },
  ];
  assert.deepEqual(sortPhotos(mix, 'date').map((p) => p.name), ['b.jpg', 'c.png', 'a.jpg']);
  const none = [{ name: 'a', taken: D(2024, 2, 1) }, { name: 'b', taken: D(2023, 2, 1) }];
  assert.deepEqual(sortPhotos(none, 'date').map((p) => p.name), ['b', 'a']);
});

test('dayKey: съёмка, запасной день файла, пусто', () => {
  assert.equal(dayKey({ shot: '2022-09-03', taken: 0 }), '2022-09-03');
  assert.equal(dayKey({ taken: D(2024, 12, 31) }), '2024-12-31');
  assert.equal(dayKey({}), '');
});
