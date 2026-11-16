import test from 'node:test';
import assert from 'node:assert/strict';
import { canDevelop, devOf, setPhotoDev, validateDevs, rawSettings, devErrorKind, devMessage, devExportNote, rgbToRgba } from '../src/core/rawdev.js';
import { isJpegBytes } from '../src/core/nef.js';
import { importSummary } from '../src/core/photos.js';
import { createProject, validateProject, migrate } from '../src/core/project.js';
import { stripUnknown } from '../src/core/savefile.js';
import { profile } from './helpers.js';

test('canDevelop: только .nef и не JPG под именем NEF', () => {
  assert.equal(canDevelop({ name: 'DSC_1.NEF' }), true);
  assert.equal(canDevelop({ name: 'a.nef', nef: true }), true);
  assert.equal(canDevelop({ name: 'a.nef', nef: false }), false);
  assert.equal(canDevelop({ name: 'a.jpg' }), false);
  assert.equal(canDevelop(null), false);
});

test('setPhotoDev: включает и выключает, пустое не хранит, исходник цел', () => {
  const base = { app: 'fotokniga' };
  const p1 = setPhotoDev(base, ['a', 'b'], true);
  assert.deepEqual(p1.devs, { a: 'raw', b: 'raw' });
  assert.equal(base.devs, undefined);
  assert.equal(devOf(p1, 'a'), 'raw'); assert.equal(devOf(p1, 'z'), 'cam');
  const p2 = setPhotoDev(p1, ['a', 'b'], false);
  assert.equal('devs' in p2, false);
});

test('validateDevs: неверное значение и файл не из NEF — ошибки', () => {
  const meta = new Map([['a', { name: 'a.nef' }], ['b', { name: 'b.jpg' }]]);
  assert.deepEqual(validateDevs({ a: 'raw' }, meta), []);
  assert.equal(validateDevs({ a: 'x' }, meta).length, 1);
  assert.equal(validateDevs({ b: 'raw' }, meta).length, 1);
  assert.equal(validateDevs([], meta).length, 1);
});

test('проект: схема 6, devs проходит проверку, неверный — ошибка с путём; пересохранение и миграция сохраняют devs', () => {
  const p = createProject(profile, { id: 'p1', now: '2026-11-16T12:00:00Z', spreads: 4 }).project;
  p.photos = [{ id: 'a', name: 'a.nef' }, { id: 'b', name: 'b.jpg' }];
  assert.equal(validateProject(setPhotoDev(p, ['a'], true), profile).ok, true);
  const bad = validateProject(setPhotoDev(p, ['b'], true), profile);
  assert.equal(bad.ok, false); assert.deepEqual(bad.errors[0].path, ['devs', 'b']);
  assert.deepEqual(stripUnknown(setPhotoDev(p, ['a'], true)).devs, { a: 'raw' });
  const m = migrate({ app: 'fotokniga', schema: 5, title: 'x', devs: { a: 'raw' } });
  assert.equal(m.project.schema, 6); assert.deepEqual(m.project.devs, { a: 'raw' });
});

test('параметры проявки: баланс камеры, sRGB, 8 бит, половинный размер только на экран', () => {
  assert.deepEqual(rawSettings(true), { useCameraWb: true, outputColor: 1, outputBps: 8, userQual: 3, halfSize: true, noAutoBright: false });
  assert.equal(rawSettings(false).halfSize, false);
});

test('тип сбоя и тексты', () => {
  assert.equal(devErrorKind(Object.assign(new Error('x'), { cancelled: true })), 'cancel');
  assert.equal(devErrorKind(new Error('LibRaw disposed')), 'cancel');
  assert.equal(devErrorKind(new RangeError('Array buffer allocation failed')), 'memory');
  assert.equal(devErrorKind(new TypeError('Failed to fetch dynamically imported module')), 'module');
  assert.equal(devErrorKind(new Error('Unsupported file format')), 'unsupported');
  assert.equal(devMessage('module'), 'Проявка недоступна: не загрузился модуль. Используется снимок камеры');
  assert.equal(devMessage('memory', 'a.NEF'), 'a.NEF: не хватило памяти, взят снимок камеры');
  assert.match(devMessage('unsupported', 'a.NEF'), /^a\.NEF: проявка не получилась/);
  assert.equal(devExportNote(0), ''); assert.match(devExportNote(2), /^2 фото из NEF/);
});

test('JPG под именем NEF: признак по байтам и строка итога импорта', () => {
  assert.equal(isJpegBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe1])), true);
  assert.equal(isJpegBytes(new Uint8Array([0x49, 0x49, 0x2a, 0])), false);
  const t = importSummary({ added: 12, nef: 0, jpgAsNef: ['DSC_7389.NEF'], noPreview: [] });
  assert.match(t, /DSC_7389\.NEF: это JPG под именем NEF, прочитан как JPG/);
  const many = importSummary({ added: 5, jpgAsNef: ['a', 'b', 'c', 'd', 'e'] });
  assert.match(many, /a, b, c и ещё 2: это JPG/);
});

test('rgbToRgba: три канала в четыре, непрозрачно', () => {
  assert.deepEqual([...rgbToRgba(new Uint8Array([1, 2, 3, 4, 5, 6]), 2)], [1, 2, 3, 255, 4, 5, 6, 255]);
});
