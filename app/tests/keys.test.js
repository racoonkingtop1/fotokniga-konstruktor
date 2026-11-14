import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KEY_GROUPS, keysBodyHtml, isHelpKey, isMac } from '../src/ui/keys.js';

const main = readFileSync(new URL('../src/ui/main.js', import.meta.url), 'utf8');

test('шпаргалка клавиш: каждая строка списка опирается на обработчик в main.js', () => {
  const rows = KEY_GROUPS.flatMap((g) => g.rows);
  assert.ok(rows.length >= 12);
  for (const r of rows) for (const mark of r.src) assert.ok(main.includes(mark), `в main.js нет «${mark}» для «${r.text}»`);
});

test('шпаргалка клавиш: четыре группы, окно строится из списка', () => {
  assert.deepEqual(KEY_GROUPS.map((g) => g.title), ['Книга', 'Развороты', 'Выбранная ячейка или текст', 'Окна']);
  const h = keysBodyHtml(false);
  assert.equal((h.match(/<section class="keys-g">/g) || []).length, 4);
  assert.ok(h.includes('<kbd>Ctrl</kbd>+<kbd>S</kbd>') && !h.includes('⌘'));
});

test('шпаргалка клавиш: на Mac Ctrl и Alt заменяются на ⌘ и ⌥', () => {
  const h = keysBodyHtml(true);
  assert.ok(h.includes('<kbd>⌘</kbd>+<kbd>S</kbd>') && h.includes('<kbd>⌥</kbd>+<kbd>←</kbd>'));
  assert.ok(!h.includes('>Ctrl<') && !h.includes('>Alt<'));
  assert.equal(isMac({ platform: 'MacIntel' }), true);
  assert.equal(isMac({ platform: 'Win32' }), false);
});

test('клавиша «?»: символ или Shift+/, но не с Ctrl, ⌘ и Alt', () => {
  assert.equal(isHelpKey({ key: '?' }), true);
  assert.equal(isHelpKey({ key: ',', code: 'Slash', shiftKey: true }), true);
  assert.equal(isHelpKey({ key: '/', code: 'Slash', shiftKey: false }), false);
  assert.equal(isHelpKey({ key: '?', ctrlKey: true }), false);
  assert.equal(isHelpKey({ key: '?', metaKey: true }), false);
  assert.equal(isHelpKey({ key: '?', altKey: true }), false);
});
