import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { newBookDefaults, parseCount, checkNewBook, buildNewBook } from '../src/core/newbook.js';
import { validateProject } from '../src/core/project.js';

test('значения по умолчанию: «Новая фотокнига», без прослойки, 16', () => {
  assert.deepEqual(newBookDefaults(), { title: 'Новая фотокнига', format: '30x20', layer: 'none', count: '16' });
});

test('число разворотов: целое из 1–3 цифр, пробелы по краям не мешают', () => {
  assert.equal(parseCount('16'), 16);
  assert.equal(parseCount(' 8 '), 8);
  for (const bad of ['', '  ', 'abc', '1.5', '-3', '1e2', '1000', '0x10', null, undefined]) assert.equal(parseCount(bad), null, String(bad));
});

test('допустимое число: корешок и размер обложки под полем', () => {
  const c = checkNewBook(profile, { layer: 'none', count: '16' });
  assert.equal(c.ok, true);
  assert.equal(c.spine, 12);
  assert.equal(c.hint, 'Корешок 12 мм · обложка 666×240 мм (7866×2835 px)');
});

test('пустое поле и не число: подсказка с пределами выбранной прослойки', () => {
  assert.equal(checkNewBook(profile, { layer: 'none', count: '' }).error, 'Введите число разворотов от 1 до 40');
  assert.equal(checkNewBook(profile, { layer: '2mm', count: 'пять' }).error, 'Введите число разворотов от 2 до 10');
});

test('вне диапазона: текст по прослойке, «Создать» невозможна', () => {
  const a = checkNewBook(profile, { layer: '2mm', count: '16' });
  assert.equal(a.ok, false);
  assert.equal(a.error, 'Для прослойки 2 мм можно от 2 до 10 разворотов');
  assert.equal(checkNewBook(profile, { layer: '1mm', count: '1' }).error, 'Для прослойки 1 мм можно от 2 до 30 разворотов');
  assert.equal(checkNewBook(profile, { layer: 'none', count: '41' }).error, 'Без прослойки можно от 1 до 40 разворотов');
  assert.equal(checkNewBook(profile, { layer: 'none', count: '0' }).ok, false);
});

test('границы допустимого: 1 и 40 без прослойки, 2 и 10 с прослойкой 2 мм', () => {
  for (const [layer, count] of [['none', '1'], ['none', '40'], ['1mm', '2'], ['1mm', '30'], ['2mm', '2'], ['2mm', '10']]) {
    assert.equal(checkNewBook(profile, { layer, count }).ok, true, `${layer} ${count}`);
  }
});

test('каждое допустимое число даёт корешок и обложку из таблицы профиля', () => {
  for (const layer of ['none', '1mm', '2mm']) {
    const { min, max } = checkNewBook(profile, { layer, count: '1' }).range;
    for (let n = min; n <= max; n++) assert.equal(checkNewBook(profile, { layer, count: String(n) }).ok, true, `${layer} ${n}`);
  }
});

test('неизвестная прослойка не создаётся', () => {
  assert.equal(checkNewBook(profile, { layer: '5mm', count: '10' }).ok, false);
});

test('создание: проект проходит проверку схемы, число разворотов и корешок как в форме', () => {
  const r = buildNewBook(profile, { title: '  Свадьба  ', layer: '1mm', count: '20' }, { id: 'p1', now: '2026-10-27T00:00:00.000Z' });
  assert.equal(r.ok, true);
  assert.equal(r.project.title, 'Свадьба');
  assert.equal(r.project.layer, '1mm');
  assert.equal(r.project.spreads.length, 20);
  assert.equal(r.project.cover.spineMm, checkNewBook(profile, { layer: '1mm', count: '20' }).spine);
  assert.deepEqual(validateProject(r.project, profile), { ok: true, errors: [] });
});

test('создание: пустое название → по умолчанию, длинное обрезается до 80', () => {
  assert.equal(buildNewBook(profile, { title: '   ', layer: 'none', count: '16' }).project.title, 'Новая фотокнига');
  assert.equal(buildNewBook(profile, { title: 'я'.repeat(200), layer: 'none', count: '16' }).project.title.length, 80);
});

test('создание с недопустимым числом отказывает и ничего не возвращает', () => {
  const r = buildNewBook(profile, { title: 'x', layer: '2mm', count: '16' });
  assert.equal(r.ok, false);
  assert.equal(r.message, 'Для прослойки 2 мм можно от 2 до 10 разворотов');
  assert.equal(r.project, undefined);
});
