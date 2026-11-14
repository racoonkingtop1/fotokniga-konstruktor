import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, profileOf } from './helpers.js';
import { formatList, coverZones } from '../src/core/profile.js';
import { planSheets, totalSheets, sheetLine, sheetLabel, PAD, OVERLAP, MAX_SHEETS, A4, ptMm, mmPx } from '../src/core/trialprint.js';

const ids = formatList(catalog).map((f) => f.id);

test('пробная печать: разворот 30×20 (608×203) — 4 листа в портрете, 4 столбца, 1 ряд', () => {
  const p = planSheets(608, 203);
  assert.equal(p.ok, true);
  assert.deepEqual([p.n, p.land, p.cols, p.rows], [4, false, 4, 1]);
  assert.equal(p.aw, 194);
  assert.equal(p.ah, 281);
});

test('пробная печать: целиком влезает — один лист без нахлёста; пустой размер — отказ', () => {
  const p = planSheets(150, 200);
  assert.deepEqual([p.n, p.cols, p.rows], [1, 1, 1]);
  assert.deepEqual([p.sheets[0].left, p.sheets[0].right, p.sheets[0].top, p.sheets[0].bottom], [false, false, false, false]);
  assert.equal(planSheets(0, 100).code, 'size');
  assert.equal(planSheets(100, NaN).code, 'size');
});

test('пробная печать: при равенстве листов — портрет, иначе меньшее число листов', () => {
  assert.equal(planSheets(200, 280).land, false);
  const a = planSheets(250, 190);
  assert.equal(a.land, true);
  assert.equal(a.n, 1);
  assert.deepEqual(a.page, [A4[1], A4[0]]);
});

test('пробная печать: больше 12 листов — отказ «toomany»', () => {
  const p = planSheets(2000, 2000);
  assert.deepEqual([p.ok, p.code], [false, 'toomany']);
  assert.ok(p.n > MAX_SHEETS);
});

test('пробная печать: куски покрывают весь размер, соседние перекрываются не меньше нахлёста', () => {
  for (const [w, h] of [[608, 203], [608, 303], [654, 240], [640, 320], [300, 700], [194.5, 281.5]]) {
    const p = planSheets(w, h);
    if (!p.ok) continue;
    assert.equal(p.sheets.length, p.n);
    let maxX = 0;
    let maxY = 0;
    for (const s of p.sheets) {
      assert.ok(s.x0 >= 0 && s.y0 >= 0, 'начало не за краем');
      assert.ok(s.vw > 0 && s.vh > 0 && s.vw <= p.aw + 1e-9 && s.vh <= p.ah + 1e-9, 'кусок в области листа');
      assert.ok(s.x0 + s.vw <= w + 1e-9 && s.y0 + s.vh <= h + 1e-9, 'кусок в пределах макета');
      maxX = Math.max(maxX, s.x0 + s.vw);
      maxY = Math.max(maxY, s.y0 + s.vh);
    }
    assert.ok(Math.abs(maxX - w) < 1e-9 && Math.abs(maxY - h) < 1e-9, `${w}×${h}: правый и нижний край покрыты`);
    const first = p.sheets.filter((s) => s.row === 0);
    for (let i = 1; i < first.length; i++) assert.ok(first[i - 1].x0 + first[i - 1].vw - first[i].x0 >= OVERLAP - 1e-9, `${w}×${h}: нахлёст по ширине`);
    const col0 = p.sheets.filter((s) => s.col === 0);
    for (let i = 1; i < col0.length; i++) assert.ok(col0[i - 1].y0 + col0[i - 1].vh - col0[i].y0 >= OVERLAP - 1e-9, `${w}×${h}: нахлёст по высоте`);
  }
});

test('пробная печать: признаки соседей согласованы с позицией', () => {
  const p = planSheets(608, 303);
  for (const s of p.sheets) {
    assert.equal(s.left, s.col > 0);
    assert.equal(s.right, s.col < p.cols - 1);
    assert.equal(s.top, s.row > 0);
    assert.equal(s.bottom, s.row < p.rows - 1);
  }
});

test('пробная печать: все форматы Фабрики, разворот и обложка при всех корешках — не больше 8 листов', () => {
  let worst = 0;
  for (const id of ids) {
    const pr = profileOf(id);
    const sp = planSheets(...pr.spread.mm);
    assert.ok(sp.ok && sp.n <= 8, `${id}: разворот ${sp.n}`);
    worst = Math.max(worst, sp.n);
    for (const spine of Object.keys(pr.cover.widthPxBySpineMm).map(Number)) {
      const z = coverZones(pr, spine);
      const c = planSheets(z.widthMm, z.heightMm);
      assert.ok(c.ok && c.n <= 8, `${id} корешок ${spine}: обложка ${c.n}`);
      worst = Math.max(worst, c.n);
    }
  }
  assert.ok(worst <= 8);
});

test('пробная печать: подписи листов и счёт листов', () => {
  const p = planSheets(608, 203);
  assert.equal(sheetLine(p.sheets[1], p.n), 'Лист 2 из 4 · столбец 2, ряд 1');
  assert.equal(sheetLabel(p.sheets[1], p.n, false), 'Разворот · лист 2 из 4 · столбец 2, ряд 1');
  assert.equal(sheetLabel(p.sheets[0], p.n, true), 'Обложка · лист 1 из 4 · столбец 1, ряд 1');
  assert.equal(totalSheets('test', p), 1);
  assert.equal(totalSheets('spread', p), 4);
  assert.equal(totalSheets('both', p), 5);
  assert.equal(totalSheets('both', { ok: false }), 1);
});

test('пробная печать: пункты в мм и пиксели 200 dpi', () => {
  assert.ok(Math.abs(ptMm(72) - 25.4) < 1e-9);
  assert.equal(mmPx(25.4), 200);
  assert.equal(mmPx(210), 1654);
  assert.equal(mmPx(297), 2339);
  assert.equal(PAD, 8);
});
