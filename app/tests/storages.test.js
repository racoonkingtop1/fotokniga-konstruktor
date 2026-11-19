import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenShape, bytesText, freeLine, connectText, reconnectText, folderCode } from '../src/core/storages.js';

test('токен из поля: приставка и пробелы убираются, мусор отвергается', () => {
  assert.equal(tokenShape('  y0_AgAAAAAbcdefghij  '), 'y0_AgAAAAAbcdefghij');
  assert.equal(tokenShape('OAuth y0_AgAAAAAbcdefghij'), 'y0_AgAAAAAbcdefghij');
  assert.equal(tokenShape('короткий'), null);
  assert.equal(tokenShape('abc def ghijklmnop'), null);
  assert.equal(tokenShape(''), null);
  assert.equal(tokenShape(null), null);
  assert.equal(tokenShape('токен-кириллицей-длинный'), null);
});

test('размеры для окна «Хранилища»', () => {
  assert.equal(bytesText(1099511627776), '1 ТБ');
  assert.equal(bytesText(940 * 1024 ** 3), '940 ГБ');
  assert.equal(bytesText(2.4 * 1024 ** 3), '2,4 ГБ');
  assert.equal(bytesText(5 * 1048576), '5 МБ');
  assert.equal(bytesText(-1), '—');
  assert.equal(freeLine(1024 ** 4, 100 * 1024 ** 3), '924 ГБ из 1 ТБ');
  assert.equal(freeLine(10, 99), '0 КБ из 0 КБ');
});

test('исходы подключения: каждому коду свой текст, токена в тексте нет', () => {
  for (const c of ['auth', 'net', 'timeout', 'nofolder', 'busy', 'odd', 'что-то']) assert.ok(connectText(c).length > 10, c);
  assert.notEqual(connectText('auth'), connectText('net'));
  assert.equal(reconnectText('auth'), 'Нужно войти в Яндекс.Диск снова');
  assert.equal(reconnectText('net'), connectText('net'));
});

test('ответ по папке приложения: нет доступа — отдельный исход', () => {
  assert.equal(folderCode({ ok: true }), null);
  assert.equal(folderCode({ ok: false, code: 'auth' }), 'auth');
  assert.equal(folderCode({ ok: false, code: 'missing' }), 'nofolder');
  assert.equal(folderCode({ ok: false, code: 'bad' }), 'nofolder');
  assert.equal(folderCode({ ok: false, code: 'net' }), 'net');
  assert.equal(folderCode({ ok: false, code: 'server' }), 'timeout');
});
