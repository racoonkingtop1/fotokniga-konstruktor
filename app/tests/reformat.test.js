import test from 'node:test';
import assert from 'node:assert/strict';
import { profileOf } from './helpers.js';
import { createProject, validateProject } from '../src/core/project.js';
import { PRESETS, applyPreset } from '../src/core/grid.js';
import { formatAvailability, applyFormatChange, planFormatChange } from '../src/core/reformat.js';
import { contrastFocus, focusFrame } from '../src/core/focus.js';
import { spreadLayout } from '../src/core/layout.js';
import { setCoverTemplate, placeCoverPhoto, setReadyCover } from '../src/core/cover.js';

const IDS = ['30x20', '30x30', '25x25', '21x30', '20x20'];
const photos = () => ({ w: 6000, h: 4000 });

// Книга: n разворотов, на каждом раскладка «Шесть» с фото, один текст, на обложке фото
function book(id = '30x20', { n = 16, layer = 'none', preset = 'six', mode = 'pages' } = {}) {
  const prof = profileOf(id);
  const r = createProject(prof, { layer, spreads: n });
  assert.ok(r.ok, r.message);
  const p = r.project;
  let k = 0;
  p.spreads.forEach((sp, i) => {
    sp.gridMode = mode;
    const g = applyPreset(sp.grid, preset, { mode }).grid;
    for (const c of g.cells) c.content = { photo: `ph${k++}`, fit: 'cover', rot: 0 };
    sp.grid = g;
    sp.texts = [{ id: `t${i}`, role: 'text', text: 'Подпись', font: 'Jost', sizePt: 24, line: 1.15, tracking: 0, color: '#202020', align: 'center', rect: { x: 100, y: 80, w: 200, h: 30 } }];
  });
  return { p, prof };
}
const allPhotoIds = (p) => [
  ...p.spreads.flatMap((s) => s.grid.cells.map((c) => c.content?.photo)),
  ...Object.values(p.cover.slots ?? {}).map((c) => c.photo),
].filter(Boolean);

test('доступность: книга из 16 разворотов подходит всем пяти форматам', () => {
  const { p } = book();
  for (const id of IDS) assert.ok(formatAvailability(p, profileOf(id)).ok, id);
});

test('доступность: 30×30 при 8 разворотах — минимум 10, текст с числами', () => {
  const { p } = book('30x20', { n: 8 });
  const a = formatAvailability(p, profileOf('30x30'));
  assert.equal(a.ok, false);
  assert.equal(a.message, 'В 30×30 минимум 10 разворотов, сейчас 8');
});

test('доступность: прослойка 2 мм при 12 разворотах в 25×25 — не больше 9', () => {
  const prof = profileOf('30x20');
  const r = createProject(prof, { layer: '2mm', spreads: 9 });
  assert.ok(r.ok);
  const p = r.project;
  for (let i = 0; i < 3; i++) p.spreads.push(structuredClone(p.spreads[0]));
  p.cover.spineMm = 10;
  const a = formatAvailability(p, profileOf('25x25'));
  assert.equal(a.ok, false);
  assert.match(a.message, /С прослойкой 2 мм в 25×25 не больше 9 разворотов, сейчас 12/);
});

test('доступность: 2 мм → 30×30 — прослойка сбрасывается, если число подходит для «Без»', () => {
  const prof = profileOf('30x20');
  const p = createProject(prof, { layer: '2mm', spreads: 10 }).project;
  const a = formatAvailability(p, profileOf('30x30'));
  assert.ok(a.ok);
  assert.equal(a.layer, 'none');
  assert.equal(a.layerReset, true);
});

test('смена формата: ни одно фото не пропало, проект проходит проверку, корешок и профиль новые', () => {
  for (const to of IDS.filter((x) => x !== '30x20')) {
    const { p, prof } = book();
    placeCoverPhoto(p, 'strip', 'cov1');
    const r = applyFormatChange(p, prof, profileOf(to), { photos });
    assert.ok(r.ok, `${to}: ${r.message}`);
    assert.equal(r.project.format, to);
    assert.deepEqual(r.project.profile, { id: profileOf(to).id, version: profileOf(to).version });
    assert.ok(validateProject(r.project, profileOf(to)).ok, to);
    assert.deepEqual(r.stats.freed, [], to);
    const before = allPhotoIds(p).sort();
    const after = allPhotoIds(r.project).sort();
    assert.ok(before.every((id) => after.includes(id)), `${to}: фото потерялись`);
  }
});

test('смена формата: исходный проект не изменён', () => {
  const { p, prof } = book();
  const snap = JSON.stringify(p);
  applyFormatChange(p, prof, profileOf('25x25'), { focusOf: () => ({ x: 0.3, y: 0.4 }) });
  assert.equal(JSON.stringify(p), snap);
});

test('кадр: «Целиком» и ручной кадр сохраняются, остальным ставится фокус', () => {
  const { p, prof } = book();
  const cells = p.spreads[0].grid.cells;
  cells[0].content = { photo: 'a', fit: 'contain', rot: 0 };
  cells[1].content = { photo: 'b', fit: 'cover', rot: 0, crop: { zoom: 2, cx: 0.3, cy: 0.6 } };
  cells[2].content = { photo: 'c', fit: 'cover', rot: 0 };
  cells[3].content = { photo: 'd', fit: 'cover', rot: 0, focus: { x: 0.9, y: 0.1 } };
  const r = applyFormatChange(p, prof, profileOf('30x30'), { focusOf: () => ({ x: 0.25, y: 0.75 }) });
  assert.ok(r.ok);
  const c = r.project.spreads[0].grid.cells;
  const by = (id) => c.find((x) => x.content?.photo === id)?.content;
  assert.deepEqual(by('a'), { photo: 'a', fit: 'contain', rot: 0 });
  assert.deepEqual(by('b').crop, { zoom: 2, cx: 0.3, cy: 0.6 });
  assert.equal(by('b').focus, undefined);
  assert.deepEqual(by('c').focus, { x: 0.25, y: 0.75 });
  assert.deepEqual(by('d').focus, { x: 0.9, y: 0.1 });
});

test('фокус двигает окно кадра в раскладке', () => {
  const { p, prof } = book('30x20', { preset: 'panorama', mode: 'spread' });
  const c = p.spreads[0].grid.cells[0];
  c.content = { photo: 'a', fit: 'cover', rot: 0 };
  const lay = (pr, pf) => spreadLayout(pr, pf, 0, photos).cells[0].draw.src;
  const centre = lay(p, prof);
  c.content.focus = { x: 0.5, y: 0.1 };
  const top = lay(p, prof);
  assert.ok(top.y < centre.y, 'окно поднялось к верху фото');
});

test('фокус при повороте переводится в систему повёрнутого кадра', () => {
  assert.deepEqual(focusFrame({ rot: 0, focus: { x: 0.2, y: 0.3 } }), { zoom: 1, cx: 0.2, cy: 0.3 });
  assert.deepEqual(focusFrame({ rot: 90, focus: { x: 0.2, y: 0.3 } }), { zoom: 1, cx: 0.7, cy: 0.2 });
  assert.deepEqual(focusFrame({ rot: 180, focus: { x: 0.2, y: 0.3 } }), { zoom: 1, cx: 0.8, cy: 0.7 });
  assert.deepEqual(focusFrame({ rot: 270, focus: { x: 0.2, y: 0.3 } }), { zoom: 1, cx: 0.3, cy: 0.8 });
  assert.deepEqual(focusFrame({}), { zoom: 1, cx: 0.5, cy: 0.5 });
  assert.deepEqual(focusFrame({ crop: { zoom: 2, cx: 0.1, cy: 0.1 }, focus: { x: 1, y: 1 } }), { zoom: 2, cx: 0.1, cy: 0.1 });
});

test('автофокус: смещается к контрастному месту, однотонный снимок — null', () => {
  const w = 32;
  const h = 32;
  const lum = new Uint8Array(w * h).fill(100);
  for (let y = 4; y < 10; y++) for (let x = 22; x < 28; x++) lum[y * w + x] = (x + y) % 2 ? 250 : 0;
  const f = contrastFocus(lum, w, h);
  assert.ok(f.x > 0.6 && f.y < 0.4, JSON.stringify(f));
  assert.equal(contrastFocus(new Uint8Array(w * h).fill(80), w, h), null);
});

test('тексты: рамка масштабируется по развороту, размер шрифта не меняется', () => {
  const { p, prof } = book();
  const to = profileOf('25x25');
  const r = applyFormatChange(p, prof, to);
  const t = r.project.spreads[0].texts[0];
  assert.ok(Math.abs(t.rect.x - 100 * (to.spread.mm[0] / prof.spread.mm[0])) < 1e-9);
  assert.ok(Math.abs(t.rect.h - 30 * (to.spread.mm[1] / prof.spread.mm[1])) < 1e-9);
  assert.equal(t.sizePt, 24);
  assert.equal(r.stats.moved, 16);
});

test('сетка: ячейка меньше 20 мм перестраивается, фото не теряются', () => {
  const prof = profileOf('30x20');
  const to = profileOf('20x20');
  const p = createProject(prof, { spreads: 16 }).project;
  // узкая дорожка: 20,5 мм на 30×20 (608 мм), на 20×20 (400 мм) станет уже 20 мм
  const sp = p.spreads[0];
  sp.grid = { rows: [1], cols: [0.5, 0.0337, 0.4663], cells: [{ id: 'c1', r: 0, c: 0, rs: 1, cs: 1, content: { photo: 'a', fit: 'cover', rot: 0 } }, { id: 'c2', r: 0, c: 1, rs: 1, cs: 1, content: { photo: 'b', fit: 'cover', rot: 0 } }, { id: 'c3', r: 0, c: 2, rs: 1, cs: 1, content: { photo: 'c', fit: 'cover', rot: 0 } }], nextId: 4 };
  const r = applyFormatChange(p, prof, to);
  assert.ok(r.ok, r.message);
  assert.deepEqual(r.stats.rebuilt, [0]);
  const ids = r.project.spreads[0].grid.cells.map((c) => c.content?.photo).filter(Boolean);
  assert.deepEqual(ids.sort(), ['a', 'b', 'c']);
  assert.deepEqual(r.stats.freed, []);
});

test('готовая обложка: остаётся, слот full не теряется', () => {
  const { p, prof } = book();
  const r0 = setReadyCover(p, 'file1');
  const base = r0.project ?? r0;
  const r = applyFormatChange(base, prof, profileOf('21x30'));
  assert.ok(r.ok, r.message);
  assert.equal(r.project.cover.template, 'ready');
  assert.equal(r.project.cover.slots.full.photo, 'file1');
  assert.equal(planFormatChange(base, prof, profileOf('21x30')).ready, true);
});

test('план для окна: цифры обоих форматов и сброс прослойки', () => {
  const prof = profileOf('30x20');
  const p = createProject(prof, { layer: '2mm', spreads: 10 }).project;
  const plan = planFormatChange(p, prof, profileOf('30x30'));
  assert.ok(plan.ok);
  assert.equal(plan.layerReset, true);
  assert.deepEqual(plan.from.spreadMm, [608, 203]);
  assert.deepEqual(plan.to.spreadMm, [600, 305]);
  assert.equal(plan.to.layer, 'none');
  assert.equal(plan.to.coverPx[1], 3898);
});

test('смена туда и обратно: геометрия возвращается, фото на месте', () => {
  const { p, prof } = book();
  const mid = applyFormatChange(p, prof, profileOf('25x25'));
  const back = applyFormatChange(mid.project, profileOf('25x25'), prof);
  assert.ok(back.ok);
  assert.equal(back.project.format, '30x20');
  assert.equal(back.project.cover.spineMm, p.cover.spineMm);
  const t0 = p.spreads[3].texts[0].rect;
  const t1 = back.project.spreads[3].texts[0].rect;
  for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(t0[k] - t1[k]) < 1e-9, k);
});

test('низкое разрешение считается по новому размеру', () => {
  const { p, prof } = book('30x20', { preset: 'panorama', mode: 'spread' });
  const small = () => ({ w: 1200, h: 800 });
  const r = applyFormatChange(p, prof, profileOf('30x30'), { photos: small });
  assert.ok(r.stats.lowQuality > 0);
});

test('шаблон обложки не мешает: смена шаблона и формата в любом порядке проходит проверку', () => {
  const { p, prof } = book();
  const base = setCoverTemplate(p, 'type').project ?? p;
  const r = applyFormatChange(base, prof, profileOf('20x20'));
  assert.ok(r.ok, r.message);
  assert.ok(PRESETS.length > 0);
});

test('автофокус: фото не найдено — содержимое не трогаем и «нет фокуса» не считаем', () => {
  const { p, prof } = book();
  const none = () => undefined;
  const r = applyFormatChange(p, prof, profileOf('25x25'), { focusOf: () => ({ x: 0.2, y: 0.2 }), photos: none });
  assert.ok(r.ok);
  assert.equal(r.stats.noFocus, 0);
  assert.ok(r.project.spreads[0].grid.cells.every((c) => c.content.focus === undefined));
});
