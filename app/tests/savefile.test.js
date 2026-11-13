import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { fileNameOf, serialize, openText, stripUnknown, toLink, fromHash, pickVersion, saveStatus, pushRecent, whenText, LINK_MAX } from '../src/core/savefile.js';

const make = (o = {}) => createProject(profile, { id: 'p1', now: '2026-10-27T10:00:00.000Z', spreads: 2, title: 'Зарайск', ...o }).project;

test('имя файла: без запрещённых знаков, с расширением', () => {
  assert.equal(fileNameOf({ title: 'Осень: Зарайск?' }), 'Осень_Зарайск.fotokniga.json');
  assert.equal(fileNameOf({ title: '  ' }), 'Фотокнига.fotokniga.json');
  assert.equal(fileNameOf({ title: 'a'.repeat(200) }).length, 60 + '.fotokniga.json'.length);
  assert.equal(fileNameOf({ title: 'Книга...' }), 'Книга.fotokniga.json');
  assert.equal(fileNameOf({ title: 'Книга', name: 'Мой проект' }), 'Мой_проект.fotokniga.json');
  assert.equal(fileNameOf({ title: 'Книга', name: '' }), 'Фотокнига.fotokniga.json');
});

test('файл: запись и открытие дают тот же проект', () => {
  const p = make();
  const r = openText(serialize(p), profile);
  assert.ok(r.ok, r.message);
  assert.deepEqual(r.project, p);
  assert.equal(r.readOnly, false);
});

test('файл: неизвестные поля в файле сохраняются', () => {
  const p = { ...make(), future: { a: 1 } };
  const r = openText(serialize(p), profile);
  assert.ok(r.ok);
  assert.deepEqual(r.project.future, { a: 1 });
});

test('файл: ошибки открытия — человеческий текст с путём', () => {
  assert.match(openText('{не json', profile).message, /не читается как JSON/);
  assert.match(openText('{"app":"other","schema":1}', profile).message, /не файл фотокниги/);
  const p = make();
  p.spreads[1].marginMm = 999;
  const r = openText(serialize(p), profile);
  assert.equal(r.ok, false);
  assert.match(r.message, /^Книга не открылась: Разворот 2 → marginMm: число вне диапазона/);
});

test('файл новее программы: только чтение, поля целы', () => {
  const p = { ...make(), schema: 99, extra: 1 };
  const r = openText(serialize(p), profile);
  assert.ok(r.ok && r.readOnly);
  assert.equal(r.project.extra, 1);
});

test('ссылка: круг без потерь, чужие поля отброшены', () => {
  const p = make({ spreads: 1, title: 'Книга по-русски' });
  p.spreads[0].junk = 1;
  p.cover.texts.title.evil = 'x';
  p.alien = { big: 1 };
  const l = toLink(p);
  assert.ok(l.ok, l.message);
  assert.ok(l.fragment.startsWith('j='));
  assert.ok(l.length <= LINK_MAX);
  const back = fromHash('#' + l.fragment, profile);
  assert.ok(back.ok, back.message);
  assert.equal(back.project.title, 'Книга по-русски');
  assert.equal(back.project.alien, undefined);
  assert.equal(back.project.spreads[0].junk, undefined);
  assert.equal(back.project.cover.texts.title.evil, undefined);
  assert.deepEqual(back.project, stripUnknown(p));
});

test('ссылка: слишком большая книга не создаётся', () => {
  const r = toLink(make({ spreads: 30 }));
  assert.equal(r.ok, false);
  assert.match(r.message, /Сохраните её в файл/);
});

test('ссылка: нет #j= — null; битая — понятная ошибка', () => {
  assert.equal(fromHash('', profile), null);
  assert.equal(fromHash('#x=1', profile), null);
  assert.match(fromHash('#j=%%%', profile).message, /повреждена/);
  assert.match(fromHash('#j=' + 'A'.repeat(LINK_MAX), profile).message, /длиннее/);
  const wrong = 'j=' + Buffer.from('{"a":1}').toString('base64url');
  assert.match(fromHash('#' + wrong, profile).message, /не ссылка фотокниги/);
});

test('версии: таблица §11', () => {
  assert.deepEqual(pickVersion({ file: null, browser: null }), { use: 'file', ask: false });
  assert.deepEqual(pickVersion({ file: { savedAt: 5 }, browser: null }), { use: 'file', ask: false });
  assert.deepEqual(pickVersion({ file: null, browser: { savedAt: 5 } }), { use: 'browser', ask: false });
  // в браузере то же, что в файле: открывается файл молча, диалога нет
  assert.equal(pickVersion({ file: { savedAt: 9000 }, browser: { savedAt: 9500, baseFileAt: 9000, dirty: false } }).ask, false);
  // правки только в браузере: спрашиваем, без пометки «разошлись»
  const newer = pickVersion({ file: { savedAt: 5000 }, browser: { savedAt: 9000, baseFileAt: 5000, dirty: true } });
  assert.deepEqual([newer.use, newer.ask, newer.diverged], ['browser', true, false]);
  // файл «изменился» в пределах точности файловой системы — не считается
  assert.equal(pickVersion({ file: { savedAt: 6500 }, browser: { savedAt: 9000, baseFileAt: 5000, dirty: true } }).diverged, false);
  // правки и там, и там: спрашиваем с датами обеих
  const split = pickVersion({ file: { savedAt: 20000 }, browser: { savedAt: 30000, baseFileAt: 5000, dirty: true } });
  assert.deepEqual([split.use, split.ask, split.diverged], ['browser', true, true]);
  // файл правили позже всех правок в браузере: открывается файл молча, браузерная версия остаётся копией
  assert.deepEqual(pickVersion({ file: { savedAt: 40000 }, browser: { savedAt: 30000, baseFileAt: 5000, dirty: true } }), { use: 'file', ask: false, keepCopy: true });
  // браузер ничего не знает о файле
  assert.equal(pickVersion({ file: { savedAt: 20000 }, browser: { savedAt: 30000, baseFileAt: null, dirty: true } }).diverged, true);
});

test('подпись сохранности', () => {
  const base = { dirtyFile: false, dirtyBrowser: false, saving: false, failed: false, readOnly: false, hasFile: true };
  assert.equal(saveStatus(base).id, 'ok');
  assert.equal(saveStatus({ ...base, dirtyBrowser: true }).text, 'Сохраняется…');
  assert.equal(saveStatus({ ...base, dirtyFile: true }).text, 'Не сохранено в файл');
  assert.equal(saveStatus({ ...base, failed: true, dirtyFile: true }).text, 'Ошибка сохранения');
  assert.equal(saveStatus({ ...base, readOnly: true }).id, 'ro');
});

test('недавние: не больше 10, повтор заменяется и идёт первым', () => {
  let l = [];
  for (let i = 0; i < 12; i++) l = pushRecent(l, { id: 'p' + i });
  assert.equal(l.length, 10);
  l = pushRecent(l, { id: 'p5', n: 2 });
  assert.deepEqual([l[0].id, l.length], ['p5', 10]);
});

test('время: сегодня, вчера, дата, дата с годом', () => {
  const now = new Date(2026, 9, 27, 15, 0).getTime();
  assert.equal(whenText(new Date(2026, 9, 27, 14, 20).getTime(), now), 'сегодня в 14:20');
  assert.equal(whenText(new Date(2026, 9, 26, 21, 5).getTime(), now), 'вчера в 21:05');
  assert.equal(whenText(new Date(2026, 9, 12, 9, 0).getTime(), now), '12 октября в 09:00');
  assert.equal(whenText(new Date(2025, 11, 31, 23, 59).getTime(), now), '31 декабря 2025 в 23:59');
});
