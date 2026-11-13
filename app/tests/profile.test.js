import test from 'node:test';
import assert from 'node:assert/strict';
import { profile, near } from './helpers.js';
import { spineMm, spreadRange, coverSize, coverZones, coverWidthDeltaPx, workArea, mmToPx } from '../src/core/profile.js';

test('корешок: контрольные значения из таблицы Фабрики', () => {
  assert.equal(spineMm(profile, 'none', 1).mm, 8);
  assert.equal(spineMm(profile, 'none', 16).mm, 12);
  assert.equal(spineMm(profile, 'none', 40).mm, 26);
  assert.equal(spineMm(profile, '1mm', 30).mm, 34);
  assert.equal(spineMm(profile, '2mm', 10).mm, 24);
});

test('корешок: все значения таблицы доступны и лежат в списке размеров обложки', () => {
  let count = 0;
  for (const layer of ['none', '1mm', '2mm']) {
    const r = spreadRange(profile, layer);
    for (let n = r.min; n <= r.max; n++) {
      const s = spineMm(profile, layer, n);
      if (n >= 1 && (layer === 'none' || n >= 2)) {
        assert.ok(s.ok, `${layer} ${n}`);
        assert.ok(coverSize(profile, s.mm).ok, `${layer} ${n} → корешок ${s.mm}`);
        count++;
      }
    }
  }
  assert.ok(count > 0);
});

test('корешок: вне диапазона — ошибка P02, ближайшее не подставляется', () => {
  for (const [layer, n] of [['none', 0], ['none', 41], ['1mm', 31], ['2mm', 11], ['2mm', 1], ['1mm', 1]]) {
    const s = spineMm(profile, layer, n);
    assert.equal(s.ok, false, `${layer} ${n}`);
    assert.equal(s.code, 'P02');
  }
  assert.equal(spineMm(profile, 'none', 2.5).ok, false);
  assert.equal(spineMm(profile, 'none', NaN).ok, false);
  assert.equal(spineMm(profile, 'x', 5).code, 'PROFILE');
});

test('обложка: ширина px из таблицы совпадает с формулой (654+корешок)·300/25,4', () => {
  for (const [s, px] of Object.entries(profile.cover.widthPxBySpineMm)) {
    const c = coverSize(profile, Number(s));
    assert.equal(c.widthPx, px);
    assert.equal(Math.round(((654 + Number(s)) * 300) / 25.4), px, `корешок ${s}`);
    assert.equal(c.heightPx, 2835);
  }
  assert.equal(coverSize(profile, 12).widthMm, 666);
});

test('обложка: корешка нет в таблице — ошибка профиля', () => {
  assert.equal(coverSize(profile, 9).ok, false);
  assert.equal(coverSize(profile, 36).code, 'PROFILE');
});

test('обложка 12 мм: зоны как в логике (задняя 20,5…327, корешок 327…339, передняя 339…645,5)', () => {
  const z = coverZones(profile, 12);
  assert.deepEqual(z.back, [20.5, 327]);
  assert.deepEqual(z.spine, [327, 339]);
  assert.deepEqual(z.front, [339, 645.5]);
  assert.deepEqual(z.flapRight, [645.5, 666]);
  assert.equal(z.spineTextAllowed, true);
  assert.deepEqual(z.safe.spine, [329, 337]);
  assert.deepEqual(z.safe.x, [26.1, 639.9]);
});

test('обложка: текст на корешке разрешён с 10 мм', () => {
  assert.equal(coverZones(profile, 8).spineTextAllowed, false);
  assert.equal(coverZones(profile, 10).spineTextAllowed, true);
});

test('обложка: смена корешка 12 → 16 мм шире на 47 px', () => {
  assert.equal(coverWidthDeltaPx(profile, 12, 16), 47);
  assert.equal(coverWidthDeltaPx(profile, 16, 12), -47);
  assert.equal(coverWidthDeltaPx(profile, 12, 9), null);
});

test('разворот: пиксели по осям', () => {
  assert.equal(profile.spread.px[0], 7181);
  assert.equal(profile.spread.px[1], 2398);
  assert.ok(near(mmToPx(profile, 608, 0), 7181));
  assert.ok(near(mmToPx(profile, 203, 1), 2398));
  assert.ok(near(profile.spread.foldXpx, 7181 / 2));
});

test('рабочая область: поле 0 — весь файл, поле m>0 — от линии реза (3+m)', () => {
  assert.deepEqual(workArea(profile, 0), { x: 0, y: 0, w: 608, h: 203 });
  assert.deepEqual(workArea(profile, 5), { x: 8, y: 8, w: 592, h: 187 });
});
