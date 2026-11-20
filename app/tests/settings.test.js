import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, SETTINGS_KEY, checkField, setField, resetSection, isDefaultSection, parseSettings, serializeSettings, readSettings, writeSettings, toInt, darkThresholds, dpiThresholds } from '../src/core/settings.js';
import { qualityLevel } from '../src/core/quality.js';
import { DARK_Y, DARK_SHARE, darkHist, shareFromHist, darkShare, isDark } from '../src/core/darkness.js';

const mem = (init) => { const m = new Map(init === undefined ? [] : [[SETTINGS_KEY, init]]); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };
const px = (n, rgba) => Uint8ClampedArray.from(Array.from({ length: n }).flatMap(() => rgba));
const mix = (a, na, b, nb) => Uint8ClampedArray.from([...px(na, a), ...px(nb, b)]);

test('значения по умолчанию совпадают с прежними порогами (§33, §9)', () => {
  assert.equal(DEFAULTS.darkY, DARK_Y);
  assert.equal(DEFAULTS.darkShare, DARK_SHARE);
  assert.deepEqual(dpiThresholds(DEFAULTS), { good: 200, medium: 150, blurry: 100 });
  assert.deepEqual(darkThresholds(DEFAULTS), { y: 20, share: 50 });
  assert.equal(DEFAULTS.keepExpWb, false);
});

test('toInt: целое из строки, пробелы терпим, дробное и мусор — null', () => {
  assert.equal(toInt(' 25 '), 25);
  assert.equal(toInt('1 000'), 1000);
  assert.equal(toInt('2,5'), null);
  assert.equal(toInt(''), null);
  assert.equal(toInt('abc'), null);
  assert.equal(toInt(7.5), null);
});

test('checkField: яркость 5…60, доля 10…90 с шагом 5', () => {
  assert.equal(checkField(DEFAULTS, 'darkY', '5').ok, true);
  assert.equal(checkField(DEFAULTS, 'darkY', '60').ok, true);
  assert.equal(checkField(DEFAULTS, 'darkY', '4').code, 'range');
  assert.equal(checkField(DEFAULTS, 'darkY', '61').code, 'range');
  assert.equal(checkField(DEFAULTS, 'darkY', '').code, 'number');
  assert.equal(checkField(DEFAULTS, 'darkY', '20.5').code, 'number');
  assert.equal(checkField(DEFAULTS, 'darkShare', '55').ok, true);
  assert.equal(checkField(DEFAULTS, 'darkShare', '57').code, 'step');
  assert.equal(checkField(DEFAULTS, 'darkShare', '95').code, 'range');
  assert.equal(checkField(DEFAULTS, 'darkShare', '5').code, 'range');
});

test('checkField: «Хорошо» 150…300 шаг 10; порядок dpi с зазором 10', () => {
  assert.equal(checkField(DEFAULTS, 'dpiGood', '300').ok, true);
  assert.equal(checkField(DEFAULTS, 'dpiGood', '205').code, 'step');
  assert.equal(checkField(DEFAULTS, 'dpiGood', '310').code, 'range');
  assert.equal(checkField(DEFAULTS, 'dpiGood', '150').code, 'order');
  assert.equal(checkField(DEFAULTS, 'dpiMedium', '190').ok, true);
  assert.equal(checkField(DEFAULTS, 'dpiMedium', '195').code, 'order');
  assert.equal(checkField(DEFAULTS, 'dpiMedium', '105').code, 'order');
  assert.equal(checkField(DEFAULTS, 'dpiMedium', '99').code, 'range');
  assert.equal(checkField(DEFAULTS, 'dpiBlurry', '140').ok, true);
  assert.equal(checkField(DEFAULTS, 'dpiBlurry', '141').code, 'order');
  assert.equal(checkField(DEFAULTS, 'dpiBlurry', '49').code, 'range');
});

test('checkField: флажок только да/нет, чужой ключ отклоняется', () => {
  assert.equal(checkField(DEFAULTS, 'keepExpWb', true).ok, true);
  assert.equal(checkField(DEFAULTS, 'keepExpWb', 'yes').code, 'type');
  assert.equal(checkField(DEFAULTS, 'zzz', 1).code, 'key');
});

test('setField: допустимое применяется, недопустимое оставляет прежние значения', () => {
  const a = setField(DEFAULTS, 'darkY', '30');
  assert.equal(a.settings.darkY, 30);
  assert.equal(DEFAULTS.darkY, 20);
  const b = setField(a.settings, 'darkY', '99');
  assert.equal(b.ok, false);
  assert.equal(a.settings.darkY, 30);
});

test('resetSection: «check» и «presets» сбрасываются отдельно', () => {
  const s = { ...DEFAULTS, darkY: 40, dpiGood: 250, keepExpWb: true };
  const c = resetSection(s, 'check');
  assert.equal(c.darkY, 20); assert.equal(c.dpiGood, 200); assert.equal(c.keepExpWb, true);
  const p = resetSection(s, 'presets');
  assert.equal(p.keepExpWb, false); assert.equal(p.darkY, 40);
  assert.equal(isDefaultSection(c, 'check'), true);
  assert.equal(isDefaultSection(s, 'check'), false);
});

test('parseSettings: мусор, поле за полем; порядок dpi нарушен — три по умолчанию', () => {
  assert.deepEqual(parseSettings(null), DEFAULTS);
  assert.deepEqual(parseSettings('не json'), DEFAULTS);
  assert.deepEqual(parseSettings('[1]'), DEFAULTS);
  const s = parseSettings(JSON.stringify({ darkY: 30, darkShare: 57, dpiGood: 250, dpiMedium: 'x', dpiBlurry: 70, keepExpWb: 'да' }));
  assert.equal(s.darkY, 30);
  assert.equal(s.darkShare, 50);
  assert.equal(s.dpiGood, 250);
  assert.equal(s.dpiMedium, 150);
  assert.equal(s.dpiBlurry, 70);
  assert.equal(s.keepExpWb, false);
  const bad = parseSettings(JSON.stringify({ dpiGood: 160, dpiMedium: 155, dpiBlurry: 100 }));
  assert.deepEqual(dpiThresholds(bad), { good: 200, medium: 150, blurry: 100 });
});

test('serialize → parse возвращает то же; хранилище: чтение, запись, недоступно', () => {
  const s = { ...DEFAULTS, darkY: 33, keepExpWb: true };
  assert.deepEqual(parseSettings(serializeSettings(s)), s);
  const st = mem();
  assert.equal(writeSettings(st, s), true);
  assert.deepEqual(readSettings(st), s);
  const broken = { getItem() { throw new Error('нет'); }, setItem() { throw new Error('нет'); } };
  assert.deepEqual(readSettings(broken), DEFAULTS);
  assert.equal(writeSettings(broken, s), false);
});

test('qualityLevel: свои границы меняют уровень, по умолчанию как раньше', () => {
  assert.equal(qualityLevel(200), 'good');
  assert.equal(qualityLevel(199), 'medium');
  assert.equal(qualityLevel(149), 'poor');
  assert.equal(qualityLevel(99), 'blurry');
  const th = { good: 250, medium: 180, blurry: 120 };
  assert.equal(qualityLevel(200, th), 'medium');
  assert.equal(qualityLevel(150, th), 'poor');
  assert.equal(qualityLevel(110, th), 'blurry');
});

test('darkHist/shareFromHist: доля при любом пороге яркости, граница включена; пусто — null', () => {
  const rgba = mix([10, 10, 10, 255], 3, [40, 40, 40, 255], 1);
  const h = darkHist(rgba);
  assert.equal(h.length, 256);
  assert.equal(shareFromHist(h, 20), 75);
  assert.equal(shareFromHist(h, 9), 0);
  assert.equal(shareFromHist(h, 10), 75);
  assert.equal(shareFromHist(h, 40), 100);
  assert.equal(shareFromHist(h), darkShare(rgba));
  assert.equal(darkHist(new Uint8ClampedArray(0)), null);
  assert.equal(shareFromHist(null), null);
});

test('darkHist: совпадает с прямым счётом при порогах 5…60', () => {
  const rgba = Uint8ClampedArray.from(Array.from({ length: 200 }).flatMap((_, i) => { const v = (i * 7) % 90; return [v, (v * 3) % 100, v, 255]; }));
  const h = darkHist(rgba);
  for (let y = 5; y <= 60; y += 5) {
    let d = 0;
    for (let i = 0; i < 200; i++) { const yy = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]; if (yy <= y) d++; }
    assert.equal(shareFromHist(h, y), Math.round((d * 100) / 200), `порог ${y}`);
  }
});

test('isDark: свой порог доли', () => {
  assert.equal(isDark(40), false);
  assert.equal(isDark(40, 30), true);
  assert.equal(isDark(49, 50), false);
});

test('автосохранение (§55.1): по умолчанию включено, 2 минуты; границы 1…60', () => {
  assert.equal(DEFAULTS.autoSave, true);
  assert.equal(DEFAULTS.autoSaveMin, 2);
  assert.equal(checkField(DEFAULTS, 'autoSaveMin', '1').ok, true);
  assert.equal(checkField(DEFAULTS, 'autoSaveMin', '60').ok, true);
  assert.equal(checkField(DEFAULTS, 'autoSaveMin', '0').code, 'range');
  assert.equal(checkField(DEFAULTS, 'autoSaveMin', '61').code, 'range');
  assert.equal(checkField(DEFAULTS, 'autoSaveMin', '2.5').code, 'number');
  assert.equal(checkField(DEFAULTS, 'autoSaveMin', '').code, 'number');
  assert.equal(checkField(DEFAULTS, 'autoSave', false).ok, true);
  assert.equal(checkField(DEFAULTS, 'autoSave', 'no').code, 'type');
});

test('автосохранение: чтение записи, сброс раздела, запись', () => {
  assert.equal(parseSettings('{"autoSave":false,"autoSaveMin":15}').autoSave, false);
  assert.equal(parseSettings('{"autoSave":false,"autoSaveMin":15}').autoSaveMin, 15);
  assert.equal(parseSettings('{"autoSaveMin":99}').autoSaveMin, 2);
  assert.equal(parseSettings('{"autoSave":"нет"}').autoSave, true);
  const s = { ...DEFAULTS, autoSave: false, autoSaveMin: 30, darkY: 40 };
  const r = resetSection(s, 'autosave');
  assert.equal(r.autoSave, true); assert.equal(r.autoSaveMin, 2); assert.equal(r.darkY, 40);
  assert.equal(isDefaultSection(r, 'autosave'), true);
  assert.equal(isDefaultSection(s, 'autosave'), false);
  assert.deepEqual(parseSettings(serializeSettings(s)), s);
});
