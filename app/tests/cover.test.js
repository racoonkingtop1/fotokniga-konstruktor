import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject, validateProject, addSpread } from '../src/core/project.js';
import {
  coverLayout, COVER_TEMPLATES, setCoverTemplate, setCoverBg, setCoverText, placeCoverPhoto, clearCoverSlot, unplacedTexts,
} from '../src/core/cover.js';
import { editContent, setTitle, usage } from '../src/core/edit.js';
import { rotateContent, cropContent, fitContent } from '../src/core/content.js';

const NOW = '2026-10-26T12:00:00Z';
const book = (o = {}) => createProject(profile, { id: 'p1', now: NOW, title: 'Осенний Зарайск 2026', ...o }).project;
const photos = (id) => ({ a: { w: 6000, h: 4000 }, b: { w: 3000, h: 2000 } }[id]);

test('новая книга: обложка v7 с названием, годом и корешком 12 мм; проект проходит проверку схемы', () => {
  const p = book();
  assert.equal(p.cover.template, 'v7');
  assert.equal(p.cover.spineMm, 12);
  assert.equal(p.cover.texts.title.text, 'Осенний Зарайск 2026');
  assert.equal(p.cover.texts.year.text, '2026');
  assert.equal(validateProject(p, profile).ok, true);
});

test('раскладка обложки: размер 666×240, полоса v7 — 174 мм от правого края, плашка внутри передней зоны', () => {
  const L = coverLayout(book(), profile, photos);
  assert.deepEqual(L.size, { w: 666, h: 240 });
  const strip = L.cells[0].rect;
  assert.equal(strip.x, 666 - 174);
  assert.equal(strip.x + strip.w, 666);
  const plate = L.fills.find((f) => f.id === 'plate').rect;
  assert.ok(plate.x >= strip.x && plate.x + plate.w <= L.zones.front[1]);
  assert.equal(L.zones.front[0], 339);
});

test('корешок шире — задняя и передняя сдвигаются, текст корешка остаётся по центру корешка', () => {
  const p = book();
  const wide = structuredClone(p);
  wide.cover.spineMm = 16;
  const a = coverLayout(p, profile, photos);
  const b = coverLayout(wide, profile, photos);
  const mid = (L) => { const r = L.texts.find((t) => t.role === 'spine').rect; return r.x + r.w / 2; };
  assert.ok(Math.abs(mid(a) - (a.zones.spine[0] + a.zones.spine[1]) / 2) < 1e-9);
  assert.ok(Math.abs(mid(b) - (b.zones.spine[0] + b.zones.spine[1]) / 2) < 1e-9);
  assert.equal(b.size.w, 670);
});

test('корешок тоньше 10 мм: текст на корешке отключён', () => {
  const p = book({ spreads: 8 });
  assert.equal(p.cover.spineMm, 8);
  const t = coverLayout(p, profile, photos).texts.find((x) => x.role === 'spine');
  assert.equal(t.disabled, true);
  assert.equal(coverLayout(book(), profile, photos).texts.find((x) => x.role === 'spine').disabled, false);
});

test('фото на обложку: слот, качество считается, замена возвращает прежнее в ленту', () => {
  let p = placeCoverPhoto(book(), 'strip', 'a').project;
  const cell = coverLayout(p, profile, photos).cells[0];
  assert.equal(cell.state, 'photo');
  assert.ok(cell.dpi > 0);
  const r = placeCoverPhoto(p, 'strip', 'b');
  assert.deepEqual(r.freed, ['a']);
  assert.equal(placeCoverPhoto(p, 'nope', 'a').ok, false);
  assert.deepEqual(clearCoverSlot(r.project, 'strip').freed, ['b']);
  assert.equal(usage(p).get('a'), 1);
});

test('смена шаблона: фото переходит в первую зону, тексты переносятся по роли, лишнее — в неразмещённые', () => {
  let p = placeCoverPhoto(book(), 'strip', 'a').project;
  p = setCoverText(p, 'year', { text: '2027' }).project;
  const r = setCoverTemplate(p, 'panorama');
  assert.equal(r.project.cover.slots.pano.photo, 'a');
  assert.deepEqual(r.freed, []);
  assert.equal(r.project.cover.texts.title.text, 'Осенний Зарайск 2026');
  assert.equal(r.project.cover.texts.title.font, 'Playfair Display');   // стиль нового шаблона
  assert.deepEqual(unplacedTexts(r.project).map((b) => b.role), ['year']);
  // назад: год возвращается на место
  const back = setCoverTemplate(r.project, 'v7').project;
  assert.equal(back.cover.texts.year.text, '2027');
  assert.equal(unplacedTexts(back).length, 0);
});

test('смена шаблона на типографскую: фото уходит в ленту', () => {
  const p = placeCoverPhoto(book(), 'strip', 'a').project;
  const r = setCoverTemplate(p, 'type');
  assert.deepEqual(r.freed, ['a']);
  assert.deepEqual(r.project.cover.slots, {});
});

test('смена шаблона: фон сохраняется; неизвестный шаблон — отказ; тот же — без изменений', () => {
  let p = setCoverBg(book(), '#112233').project;
  assert.equal(setCoverTemplate(p, 'front').project.cover.bg, '#112233');
  assert.equal(setCoverTemplate(p, 'zzz').ok, false);
  assert.equal(setCoverTemplate(p, 'v7').project, p);
});

test('фон обложки: только #RRGGBB, цвет в верхнем регистре', () => {
  assert.equal(setCoverBg(book(), 'red').ok, false);
  assert.equal(setCoverBg(book(), '#aabbcc').project.cover.bg, '#AABBCC');
});

test('текст обложки: правка применяется и нормализуется; правка текста отвязывает от названия книги', () => {
  let p = book();
  assert.equal(p.cover.texts.title.follow, true);
  p = setTitle(p, 'Новое имя', NOW).project;
  assert.equal(p.cover.texts.title.text, 'Новое имя');
  assert.equal(p.cover.texts.spine.text, 'Новое имя');
  p = setCoverText(p, 'title', { text: 'Своё', sizePt: 999 }).project;
  assert.equal(p.cover.texts.title.sizePt, 200);
  assert.equal(p.cover.texts.title.follow, false);
  p = setTitle(p, 'Ещё имя', NOW).project;
  assert.equal(p.cover.texts.title.text, 'Своё');
  assert.equal(p.cover.texts.spine.text, 'Ещё имя');
});

test('название книги: пустое не принимается, длиннее 80 знаков обрезается', () => {
  const p = book();
  assert.equal(setTitle(p, '   ', NOW).project.title, p.title);
  assert.equal(setTitle(p, 'я'.repeat(100), NOW).project.title.length, 80);
});

test('добавление разворота обновляет корешок на обложке; текст корешка остаётся', () => {
  const p = book({ spreads: 8 });                       // корешок 8
  const r = addSpread(p, profile);                      // 9 разворотов → 10
  assert.equal(r.project.cover.spineMm, 10);
});

test('шаблонов пять (с «Готовым файлом»), у каждого раскладка строится без ошибок', () => {
  assert.equal(COVER_TEMPLATES.length, 5);
  for (const t of COVER_TEMPLATES) {
    const p = setCoverTemplate(book(), t.id).project;
    const L = coverLayout(p, profile, photos);
    assert.equal(L.cells.length, t.slots.length);
    assert.equal(L.texts.length, t.roles.length);
    assert.equal(validateProject(p, profile).ok, true, t.id);
  }
});

test('содержимое ячейки: поворот по часовой с циклом и сбросом кадра, кадр зажимается, «целиком» снимает кадр', () => {
  let c = { photo: 'a', fit: 'cover', rot: 0, crop: { zoom: 2, cx: 0.3, cy: 0.5 } };
  c = rotateContent(c);
  assert.equal(c.rot, 90);
  assert.equal(c.crop, undefined);
  c = rotateContent(rotateContent(rotateContent(c)));
  assert.equal(c.rot, 0);
  const k = cropContent(c, { zoom: 9, cx: -1, cy: 5 });
  assert.deepEqual(k.crop, { zoom: 4, cx: 0, cy: 1 });
  assert.equal(cropContent(k, { zoom: 1, cx: 0.5, cy: 0.5 }).crop, undefined);
  assert.equal(fitContent(k, 'contain').crop, undefined);
  assert.equal(fitContent(k, 'contain').fit, 'contain');
});

test('правка содержимого на обложке и на развороте; пустая ячейка — отказ', () => {
  let p = placeCoverPhoto(book(), 'strip', 'a').project;
  const r = editContent(p, 'cover', 'strip', rotateContent, NOW);
  assert.equal(r.project.cover.slots.strip.rot, 90);
  assert.equal(editContent(book(), 'cover', 'strip', rotateContent, NOW).ok, false);
});
