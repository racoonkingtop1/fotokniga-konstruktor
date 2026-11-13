import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, profileOf, near } from './helpers.js';
import { profileFor, formatList, retarget, spreadRange, spineMm, coverSize, coverZones, workArea, mmToPx, flapOf, spreadAspect } from '../src/core/profile.js';
import { createProject } from '../src/core/project.js';
import { spreadLayout } from '../src/core/layout.js';
import { coverLayout, defaultCover } from '../src/core/cover.js';
import { openText, serialize } from '../src/core/savefile.js';
import { runChecks } from '../src/core/checks.js';
import { printJobs } from '../src/core/printplan.js';
import { checkNewBook, buildNewBook, layerFor, newBookDefaults } from '../src/core/newbook.js';

const IDS = ['30x20', '30x30', '25x25', '21x30', '20x20'];
const NOW = '2026-11-12T10:00:00Z';
const ctx = { photo: () => undefined, photos: [], fontState: () => 'ok', fit: () => ({ overflow: false }) };

test('каталог: пять форматов по порядку, формат по умолчанию — 30×20', () => {
  assert.deepEqual(formatList(catalog).map((f) => f.id), IDS);
  assert.equal(catalog.defaultFormat, '30x20');
  assert.equal(profileFor(catalog, 'нет'), null);
  assert.equal(profileFor(catalog, undefined), null);
});

test('каждый формат: пиксели разворота и обложки сходятся с мм × 300 / 25,4', () => {
  for (const id of IDS) {
    const p = profileOf(id);
    assert.ok(Math.abs(mmToPx(p, p.spread.mm[0], 0) - p.spread.px[0]) < 0.5, `${id}: ширина разворота`);
    assert.ok(Math.abs(mmToPx(p, p.spread.mm[1], 1) - p.spread.px[1]) < 0.5, `${id}: высота разворота`);
    assert.equal(Math.round((p.cover.heightMm * 300) / 25.4), p.cover.heightPx, `${id}: высота обложки`);
    for (const [s, px] of Object.entries(p.cover.widthPxBySpineMm)) {
      assert.equal(Math.round(((p.cover.baseMm + Number(s)) * 300) / 25.4), px, `${id}: обложка при корешке ${s}`);
    }
  }
});

test('каждый формат: на любое допустимое число разворотов есть корешок и размер обложки', () => {
  for (const id of IDS) {
    const p = profileOf(id);
    for (const layer of Object.keys(p.spineMmByPages.maxSpreads)) {
      const r = spreadRange(p, layer);
      for (let n = r.min; n <= r.max; n++) {
        const s = spineMm(p, layer, n);
        assert.ok(s.ok, `${id} ${layer} ${n}`);
        assert.ok(coverSize(p, s.mm).ok, `${id} ${layer} ${n}: обложка при корешке ${s.mm}`);
        assert.ok(flapOf(p, s.mm).length === 2);
      }
    }
  }
});

test('диапазоны: 30×30 — минимум 10 разворотов и нет прослойки 2 мм; у остальных 2 мм до 9–10', () => {
  const p = profileOf('30x30');
  assert.deepEqual(spreadRange(p, 'none'), { min: 10, max: 40 });
  assert.deepEqual(spreadRange(p, '1mm'), { min: 10, max: 30 });
  assert.equal(spreadRange(p, '2mm'), null);
  assert.equal(spineMm(p, 'none', 9).ok, false);
  assert.deepEqual(spreadRange(profileOf('30x20'), '2mm'), { min: 2, max: 10 });
  assert.deepEqual(spreadRange(profileOf('25x25'), '2mm'), { min: 2, max: 9 });
  assert.deepEqual(spreadRange(profileOf('30x20'), 'none'), { min: 1, max: 40 });
});

test('30×20 не изменился: значения прежнего профиля', () => {
  const p = profileOf('30x20');
  assert.deepEqual(p.spread.bleedMm, [3, 3]);
  assert.deepEqual(p.spread.safeMm, [8.7, 8.7]);
  assert.equal(p.cover.safeSidesMm, 26.1);
  assert.equal(p.cover.safeTopBottomMm, 24.2);
  assert.deepEqual(flapOf(p, 12), [20.5, 18.5]);
  assert.deepEqual(p.barcode.yMm, [205, 222]);
  assert.equal(coverSize(p, 12).widthPx, 7866);
});

test('вылет и безопасная зона по осям: 30×30 сверху и снизу 4 мм, 25×25 — 3,5 мм', () => {
  const a = profileOf('30x30');
  assert.deepEqual(a.spread.bleedMm, [3, 4]);
  assert.deepEqual(workArea(a, 0), { x: 0, y: 0, w: 600, h: 305 });
  assert.deepEqual(workArea(a, 5), { x: 8, y: 9, w: 584, h: 287 });
  const b = profileOf('25x25');
  assert.deepEqual(workArea(b, 5), { x: 8, y: 8.5, w: 484, h: 237 });
  const p = createProject(a, { now: NOW, spreads: 10 }).project;
  const g = spreadLayout(p, a, 0, () => undefined).guides;
  assert.deepEqual(g.trim, { x: 3, y: 4, w: 594, h: 297 });
  assert.ok(near(g.safe.x, 8.7) && near(g.safe.y, 9.7) && near(g.safe.w, 600 - 17.4) && near(g.safe.h, 305 - 19.4, 1e-9));
  assert.ok(near(g.fold, 300));
});

test('20×20: загиб обложки зависит от корешка (20/19 до 18 мм, 18/17 от 20 мм)', () => {
  const p = profileOf('20x20');
  assert.deepEqual(flapOf(p, 12), [20, 19]);
  assert.deepEqual(flapOf(p, 20), [18, 17]);
  const z12 = coverZones(p, 12);
  const z24 = coverZones(p, 24);
  assert.equal(z12.flapLeft[1], 20);
  assert.equal(z24.flapLeft[1], 18);
  assert.equal(z24.flapTopBottomMm, 17);
  assert.equal(z24.widthMm, 446 + 24);
  // зоны сходятся: загиб | задняя | корешок | передняя | загиб
  assert.ok(near(z24.flapRight[1], z24.widthMm));
  assert.ok(near(z24.back[1] - z24.back[0], z24.front[1] - z24.front[0]));
});

test('зоны обложки каждого формата: передняя и задняя одной ширины, корешок посередине', () => {
  for (const id of IDS) {
    const p = profileOf(id);
    const z = coverZones(p, 12);
    assert.ok(near(z.back[1] - z.back[0], z.front[1] - z.front[0], 1e-9), id);
    assert.ok(near(z.spine[1] - z.spine[0], 12), id);
    assert.ok(near(z.flapRight[1], p.cover.baseMm + 12), id);
    assert.ok(z.barcode.y[1] < p.cover.heightMm && z.barcode.y[0] > 0, id);
  }
});

test('шаблон обложки: на 30×20 прежние размеры, на другой высоте растягивается по вертикали', () => {
  const photos = () => undefined;
  const p20 = profileOf('30x20');
  const a = createProject(p20, { now: NOW, spreads: 16 }).project;
  const la = coverLayout(a, p20, photos);
  assert.deepEqual(la.cells[0].rect, { x: 666 - 174, y: 0, w: 174, h: 240 });
  assert.equal(la.fills[0].rect.y, 152);
  assert.equal(la.fills[0].rect.h, 56);
  const p21 = profileOf('21x30');
  const b = createProject(p21, { now: NOW, spreads: 16 }).project;
  const lb = coverLayout(b, p21, photos);
  const k = 330 / 240;
  assert.ok(near(lb.fills[0].rect.y, 152 * k, 1e-9));
  assert.ok(near(lb.fills[0].rect.h, 56 * k, 1e-9));
  assert.equal(lb.cells[0].rect.h, 330);
  assert.equal(lb.cells[0].rect.x + lb.cells[0].rect.w, lb.size.w);
  assert.equal(Math.round(lb.zones.flapLeft[1] + (lb.zones.front[1] - lb.zones.front[0]) / 2), lb.cells[0].rect.w);
});

test('все шаблоны обложки на всех форматах: блоки внутри файла', () => {
  for (const id of IDS) {
    const p = profileOf(id);
    for (const tpl of ['v7', 'panorama', 'front', 'type']) {
      const proj = createProject(p, { now: NOW, spreads: 12 }).project;
      proj.cover = defaultCover(tpl, proj.cover.spineMm, { title: 'Тест' });
      const L = coverLayout(proj, p, () => undefined);
      const boxes = [...L.cells.map((c) => c.rect), ...L.texts.filter((t) => t.rect).map((t) => t.rect), ...L.fills.map((f) => f.rect)];
      for (const r of boxes) {
        assert.ok(r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= L.size.w + 1e-9 && r.y + r.h <= L.size.h + 1e-9, `${id} ${tpl}: ${JSON.stringify(r)}`);
      }
    }
  }
});

test('новая книга каждого формата: проект хранит формат, проверки без ошибок, печать — размеры формата', () => {
  for (const id of IDS) {
    const p = profileOf(id);
    const r = buildNewBook(p, { ...newBookDefaults(), format: id, count: '16' }, { now: NOW });
    assert.ok(r.ok, id);
    assert.equal(r.project.format, id);
    assert.deepEqual(r.project.profile, { id: 'fabrika', version: 1 });
    const errors = runChecks(r.project, p, ctx).filter((x) => x.level === 'error');
    assert.deepEqual(errors, [], id);
    const plan = printJobs(r.project, p);
    assert.ok(plan.ok, id);
    const list = plan.jobs;
    assert.ok(list.some((j) => j.width === p.spread.px[0] && j.height === p.spread.px[1]), `${id}: разворот`);
    assert.ok(list.some((j) => j.width === coverSize(p, r.project.cover.spineMm).widthPx && j.height === p.cover.heightPx), `${id}: обложка`);
  }
});

test('«Новая книга»: у 30×30 прослойки 2 мм нет, минимум 10; подсказка называет разворот', () => {
  const p = profileOf('30x30');
  assert.equal(layerFor(p, '2mm'), 'none');
  assert.equal(layerFor(p, '1mm'), '1mm');
  assert.equal(layerFor(profileOf('30x20'), '2mm'), '2mm');
  assert.equal(checkNewBook(p, { layer: '2mm', count: '10' }).ok, false);
  const low = checkNewBook(p, { layer: 'none', count: '8' });
  assert.equal(low.ok, false);
  assert.match(low.error, /от 10 до 40/);
  const ok = checkNewBook(p, { layer: 'none', count: '16' });
  assert.equal(ok.hint, 'Корешок 12 мм · обложка 660×330 мм (7795×3898 px)');
  assert.equal(ok.spreadHint, 'Разворот 600×305 мм (7087×3602 px)');
});

test('открытие файла: профиль выбирается по формату книги, чужой и неизвестный формат — понятная ошибка', () => {
  const resolve = (f) => profileFor(catalog, f);
  for (const id of IDS) {
    const proj = createProject(profileOf(id), { now: NOW, spreads: 12 }).project;
    const r = openText(serialize(proj), resolve);
    assert.ok(r.ok, `${id}: ${r.message}`);
    assert.equal(r.project.format, id);
  }
  const proj = createProject(profileOf('30x30'), { now: NOW, spreads: 12 }).project;
  const wrong = openText(serialize(proj), profileOf('30x20'));
  assert.equal(wrong.ok, false);
  assert.match(wrong.message, /формат книги не совпадает/);
  const unknown = openText(serialize({ ...proj, format: '40x40' }), resolve);
  assert.equal(unknown.ok, false);
  assert.match(unknown.message, /формат «40x40» здесь не поддерживается/);
  const none = openText(serialize({ ...proj, format: undefined }), resolve);
  assert.equal(none.ok, false);
  assert.match(none.message, /формат не указан/);
});

test('retarget: содержимое живого профиля заменяется на месте, ссылка остаётся', () => {
  const live = profileOf('30x20');
  const same = live;
  retarget(live, profileOf('21x30'));
  assert.equal(same.format, '21x30');
  assert.deepEqual(same.spread.mm, [416, 296]);
  assert.equal(live, same);
  retarget(live, null);
  assert.equal(live.format, '21x30');
  assert.ok(near(spreadAspect(live), 416 / 296));
});
