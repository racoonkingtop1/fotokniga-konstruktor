import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject, validateProject } from '../src/core/project.js';
import { addTextAt, updateSpreadText, removeSpreadText, applyFontPair, SPREAD_TEXT_MAX } from '../src/core/edit.js';
import { coverLayout, setCoverText } from '../src/core/cover.js';
import { runChecks } from '../src/core/checks.js';

const NOW = '2026-10-27T12:00:00Z';
const book = () => createProject(profile, { id: 'p', now: NOW, title: 'Тест' }).project;

test('на странице можно несколько текстов, у каждого свой id и положение; лимит 20', () => {
  let p = book();
  const ids = [];
  for (let i = 0; i < SPREAD_TEXT_MAX; i++) {
    const r = addTextAt(p, profile, 0, { text: `T${i}`, rect: { x: 10 + i, y: 20, w: 50, h: 20 } }, NOW);
    assert.ok(r.ok);
    p = r.project;
    ids.push(r.id);
  }
  assert.equal(new Set(ids).size, SPREAD_TEXT_MAX);
  assert.equal(addTextAt(p, profile, 0, {}, NOW).ok, false);
  assert.equal(addTextAt(p, profile, 1, {}, NOW).ok, true);            // на другом развороте — свой счёт
});

test('двигать и менять размер: частичный rect дополняется прежним, правка не трогает остальные тексты', () => {
  let p = book();
  const a = addTextAt(p, profile, 0, { rect: { x: 10, y: 10, w: 50, h: 20 } }, NOW);
  const b = addTextAt(a.project, profile, 0, { rect: { x: 100, y: 10, w: 50, h: 20 } }, NOW);
  const m = updateSpreadText(b.project, 0, a.id, { rect: { x: 33 } }, NOW).project.spreads[0].texts;
  assert.deepEqual(m[0].rect, { x: 33, y: 10, w: 50, h: 20 });
  assert.deepEqual(m[1].rect, { x: 100, y: 10, w: 50, h: 20 });
  assert.equal(removeSpreadText(b.project, 0, a.id, NOW).project.spreads[0].texts.length, 1);
});

test('на обложке свободные тексты и перенос текста шаблона', () => {
  let p = book();
  const r = addTextAt(p, profile, 'cover', { text: 'Автор', rect: { x: 400, y: 30, w: 100, h: 20 } }, NOW);
  assert.ok(r.ok);
  p = r.project;
  assert.equal(p.cover.extra.length, 1);
  assert.equal(validateProject(p, profile).ok, true);
  let L = coverLayout(p, profile, () => undefined);
  assert.equal(L.texts.filter((t) => t.role === 'text').length, 1);
  // название шаблона можно перенести: положение берётся из блока
  const title0 = L.texts.find((t) => t.role === 'title').rect;
  p = setCoverText(p, 'title', { rect: { x: title0.x + 5, y: title0.y, w: title0.w, h: title0.h } }).project;
  L = coverLayout(p, profile, () => undefined);
  assert.equal(L.texts.find((t) => t.role === 'title').rect.x, title0.x + 5);
  // корешок не двигается
  p = setCoverText(p, 'spine', { rect: { x: 1, y: 1, w: 5, h: 5 } }).project;
  const spineBefore = coverLayout(book(), profile, () => undefined).texts.find((t) => t.role === 'spine').rect;
  assert.deepEqual(coverLayout(p, profile, () => undefined).texts.find((t) => t.role === 'spine').rect, spineBefore);
  assert.equal(removeSpreadText(p, 'cover', r.id, NOW).project.cover.extra.length, 0);
});

test('свободный текст на обложке участвует в проверках: у края — внимание', () => {
  let p = book();
  const r = addTextAt(p, profile, 'cover', { text: 'У края', rect: { x: 2, y: 100, w: 60, h: 20 } }, NOW);
  const ctx = { photo: () => undefined, photos: [], fontState: () => 'ok', fit: () => ({ overflow: false }) };
  assert.ok(runChecks(r.project, profile, ctx).some((x) => x.code === 'W04' && x.where.text === r.id));
});

test('пара шрифтов: название обложки — заголовочный, остальные тексты книги — основной; размеры и положение целы', () => {
  let p = book();
  p = addTextAt(p, profile, 0, { rect: { x: 10, y: 10, w: 50, h: 20 }, sizePt: 18 }, NOW).project;
  p = addTextAt(p, profile, 'cover', { rect: { x: 400, y: 30, w: 100, h: 20 } }, NOW).project;
  const r = applyFontPair(p, 'magazine', NOW);
  assert.ok(r.ok);
  const q = r.project;
  assert.equal(q.cover.texts.title.font, 'Playfair Display');
  assert.equal(q.cover.texts.spine.font, 'Montserrat');
  assert.equal(q.cover.extra[0].font, 'Montserrat');
  assert.equal(q.spreads[0].texts[0].font, 'Montserrat');
  assert.equal(q.spreads[0].texts[0].sizePt, 18);
  assert.deepEqual(q.spreads[0].texts[0].rect, { x: 10, y: 10, w: 50, h: 20 });
  assert.equal(applyFontPair(p, 'нет', NOW).ok, false);
  assert.equal(p.cover.texts.title.font, 'Cormorant Garamond');   // исходный проект не изменён
});
