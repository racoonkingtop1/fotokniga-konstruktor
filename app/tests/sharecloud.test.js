import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stateOfCode, isCloudShare, stateOfUrl, saveFailText } from '../src/core/sharecloud.js';

test('исходы клиента Диска → состояние блока «Поделиться» (§55.4)', () => {
  assert.equal(stateOfCode('net'), 'net');
  assert.equal(stateOfCode('timeout'), 'net');
  assert.equal(stateOfCode('auth'), 'auth');
  assert.equal(stateOfCode('missing'), 'lost');
  for (const c of ['server', 'busy', 'odd', 'bad', 'space']) assert.equal(stateOfCode(c), 'busy');
});

test('ссылка на проект — только для проекта в Яндекс.Диске', () => {
  assert.equal(isCloudShare('yandex', true), true);
  assert.equal(isCloudShare('folder', true), false);
  assert.equal(isCloudShare('yandex', false), false);
});

test('состояние по результату проверки доступа', () => {
  assert.equal(stateOfUrl('https://disk.yandex.ru/d/x', false), 'open');
  assert.equal(stateOfUrl('https://disk.yandex.ru/d/x', true), 'open');
  assert.equal(stateOfUrl(null, false), 'closed');
  assert.equal(stateOfUrl(null, true), 'dirty');
});

test('сообщение, если перед открытием не записалось', () => {
  assert.equal(saveFailText(''), 'Проект не сохранён. Доступ не открыт');
  assert.match(saveFailText('нет места'), /нет места.*Доступ не открыт/);
});
