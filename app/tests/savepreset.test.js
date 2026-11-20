import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, DEFAULT_PRESET, presetTitle, copyName, copyDecision, copyScope, copyOutcome, copyFolderOf, DRIVE_TIP } from '../src/core/savepreset.js';

test('пресеты: три, по умолчанию печать, названия окон единые', () => {
  assert.deepEqual(PRESETS.map((p) => p.id), ['print', 'screen', 'share']);
  assert.equal(DEFAULT_PRESET, 'print');
  for (const p of PRESETS) assert.ok(presetTitle(p.id).startsWith('Сохранить: '), p.id);
  assert.equal(presetTitle('copy'), 'Сохранить: копия проекта');   // «Копия проекта» живёт в меню «Сохранить» (§54.7)
  assert.equal(presetTitle('нет'), 'Сохранить');
});

test('имя копии по умолчанию', () => {
  assert.equal(copyName('Осенний Зарайск'), 'Осенний Зарайск_копия');
  assert.equal(copyName('  '), 'Фотокнига_копия');
  assert.equal(copyName(null), 'Фотокнига_копия');
  assert.ok(!/[:*?"<>|\\/]/.test(copyFolderOf('Осенний: Зарайск/2026')));
});

test('решение по выбранной папке: своя, та же копия, иная', () => {
  const bookFile = 'Зарайск.fotokniga.json';
  assert.equal(copyDecision({ found: true, isHome: true, pkg: { ok: true, book: bookFile }, bookFile }), 'home');
  assert.equal(copyDecision({ found: true, pkg: { ok: true, book: bookFile }, bookFile }), 'ask');
  assert.equal(copyDecision({ found: true, pkg: { ok: true, book: 'Другая.fotokniga.json' }, bookFile }), 'new');
  assert.equal(copyDecision({ found: true, pkg: { ok: false }, bookFile }), 'new');
  assert.equal(copyDecision({ found: true, pkg: null, bookFile }), 'new');
  assert.equal(copyDecision({ found: false, bookFile }), 'new');
});

test('что войдёт: считаем только фото с файлами', () => {
  const have = new Set(['a', 'b']);
  const r = copyScope(['a', 'b', 'c'], (id) => have.has(id), (id) => ({ a: 10, b: 5 })[id]);
  assert.deepEqual(r, { ok: 2, miss: 1, bytes: 15 });
  assert.deepEqual(copyScope([], () => true, () => 1), { ok: 0, miss: 0, bytes: 0 });
});

test('итоги копии: создана, обновлена, актуальна, потери, ошибки', () => {
  assert.deepEqual(copyOutcome({ ok: true, folder: 'Зарайск_копия', wrote: { photos: 41, book: true } }, 'create'),
    { kind: 'ok', text: 'Копия создана: папка «Зарайск_копия», 41 фото' });
  const lost = copyOutcome({ ok: true, folder: 'К', wrote: { photos: 3, book: true }, lost: 2 }, 'create');
  assert.equal(lost.kind, 'warn');
  assert.match(lost.text, /Для 2 фото нет файлов: в копию они не вошли/);
  assert.equal(copyOutcome({ ok: true, folder: 'К', nothing: true, wrote: { photos: 0, book: false } }, 'update').text, 'Копия «К» уже актуальна: ничего не изменилось');
  assert.equal(copyOutcome({ ok: true, wrote: { photos: 2, book: true } }, 'update').text, 'Копия обновлена: новых фото: 2, книга записана');
  assert.equal(copyOutcome({ ok: true, wrote: { photos: 0, book: false } }, 'update').text, 'Копия обновлена: список фото обновлён');
  assert.equal(copyOutcome({ ok: false, code: 'space' }, 'create').text, 'Не хватило места на диске. Копия не создана');
  assert.equal(copyOutcome({ ok: false, code: 'space' }, 'update').text, 'Не хватило места на диске. Копия осталась прежней');
  assert.equal(copyOutcome({ ok: false, code: 'stopped' }, 'create').kind, 'warn');
  assert.equal(copyOutcome({ ok: false, code: 'access' }, 'update').kind, 'bad');
  assert.equal(copyOutcome({ ok: false, code: 'write' }, 'update').text, 'Не удалось обновить копию. Она осталась прежней');
});

test('Б0: подсказка про папку Яндекс Диска одна и называет программу', () => {
  assert.match(DRIVE_TIP, /«Яндекс Диск»/);
  assert.match(DRIVE_TIP, /появится в облаке/);
});
