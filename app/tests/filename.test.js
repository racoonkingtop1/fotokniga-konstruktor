import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileSafeName, nameChanges, NAME_MAX } from '../src/core/filename.js';

test('пробелы и запрещённые знаки становятся «_»', () => {
  assert.equal(fileSafeName('Осенний Зарайск'), 'Осенний_Зарайск');
  assert.equal(fileSafeName('Свадьба: Анна/Игорь?'), 'Свадьба_Анна_Игорь');
  assert.equal(fileSafeName('a\\b*c"d<e>f|g'), 'a_b_c_d_e_f_g');
  assert.equal(fileSafeName('a\tb c'), 'a_b_c');
});

test('«ёлочки» убираются, тире → «-»', () => {
  assert.equal(fileSafeName('Книга «Лето» — 2026'), 'Книга_Лето_-_2026');
});

test('края: «_», точки и пробелы убираются, повторы схлопываются', () => {
  assert.equal(fileSafeName('  .отпуск.. '), 'отпуск');
  assert.equal(fileSafeName('__a___b__'), 'a_b');
  assert.equal(fileSafeName('Книга...'), 'Книга');
});

test('пусто или одни знаки — запасное имя', () => {
  assert.equal(fileSafeName(''), 'Фотокнига');
  assert.equal(fileSafeName('///'), 'Фотокнига');
  assert.equal(fileSafeName('...'), 'Фотокнига');
  assert.equal(fileSafeName(undefined), 'Фотокнига');
});

test('длина до 60, после обрезки край снова чистится', () => {
  const long = 'Свадьба Анны и Игоря: Зарайск, сентябрь 2026 (первая версия, отобранные фото для печати)';
  const s = fileSafeName(long);
  assert.equal(s, 'Свадьба_Анны_и_Игоря_Зарайск,_сентябрь_2026_(первая_версия,');
  assert.ok(s.length <= NAME_MAX);
  assert.equal(fileSafeName('a'.repeat(200)).length, NAME_MAX);
});

test('зарезервированные имена Windows, регистр любой, с точкой тоже', () => {
  assert.equal(fileSafeName('CON'), 'CON_');
  assert.equal(fileSafeName('nul'), 'nul_');
  assert.equal(fileSafeName('Com1'), 'Com1_');
  assert.equal(fileSafeName('LPT9.v2'), 'LPT9_.v2');
  assert.equal(fileSafeName('CONSOLE'), 'CONSOLE');
  assert.equal(fileSafeName('COM10'), 'COM10');
});

test('невидимые знаки и эмодзи заменяются, форма Юникода приводится к NFC', () => {
  assert.equal(fileSafeName('a​b'), 'a_b');
  assert.equal(fileSafeName('a‮b'), 'a_b');
  assert.equal(fileSafeName('Лето 😀 2026'), 'Лето_2026');
  assert.equal(fileSafeName('Зарайск'.normalize('NFD')), 'Зарайск');
  assert.equal(fileSafeName('й'), 'й');
});

test('латиница по профилю (ГОСТ 7.79 Б)', () => {
  const t = { translit: true };
  assert.equal(fileSafeName('Осенний Зарайск', t), 'Osennij_Zarajsk');
  assert.equal(fileSafeName('Щука, ёж, объём', t), 'Shhuka,_yozh,_obyom');
  assert.equal(fileSafeName('Лето 日本', t), 'Leto');
  assert.equal(fileSafeName('日本', t), 'Фотокнига');
});

test('что изменилось: для подсказки', () => {
  assert.deepEqual(nameChanges('Осенний'), []);
  assert.deepEqual(nameChanges('Осенний Зарайск'), ['space']);
  assert.deepEqual(nameChanges('a: b'), ['space', 'chars']);
});
