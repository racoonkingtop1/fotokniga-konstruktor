import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS_MAX, presetOf, validPreset, parsePresets, serializePresets, nextPresetName, addPreset, removePreset, restorePreset, matchPreset, readPresets, writePresets, PRESETS_KEY, presetSummary } from '../src/core/presets.js';
import { STYLES } from '../src/core/color.js';

const V = { exp: 0.28, con: 20, sh: 30 };
const mem = (init) => { const m = new Map(init ? [[PRESETS_KEY, init]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

test('presetOf: только ненулевые известные значения', () => {
  assert.deepEqual(presetOf({ exp: 0.28, con: 0, zzz: 5, bw: 1 }), { exp: 0.28, bw: 1 });
  assert.deepEqual(presetOf({}), {});
});

test('validPreset: пусто, чужой ключ, число вне диапазона, дробное — не годятся', () => {
  assert.equal(validPreset(V), true);
  assert.equal(validPreset({}), false);
  assert.equal(validPreset({ foo: 1 }), false);
  assert.equal(validPreset({ con: 101 }), false);
  assert.equal(validPreset({ con: 1.5 }), false);
  assert.equal(validPreset({ con: 0 }), false);
  assert.equal(validPreset(null), false);
  assert.equal(validPreset([1]), false);
});

test('addPreset: сохранение, название чистится, значения копируются без нулей', () => {
  const r = addPreset([], { ...V, hi: 0 }, '  Золотой   час ', 'a');
  assert.equal(r.ok, true);
  assert.equal(r.item.name, 'Золотой час');
  assert.deepEqual(r.item.v, V);
  assert.equal(r.list.length, 1);
});

test('addPreset: исходы — нет правок, пустое и длинное название, занято (без регистра), занято стилем и «Авто», набор уже есть, лимит', () => {
  assert.equal(addPreset([], {}, 'X', 'a').code, 'empty');
  assert.equal(addPreset([], V, '   ', 'a').code, 'name-empty');
  assert.equal(addPreset([], V, 'x'.repeat(25), 'a').code, 'name-long');
  const one = addPreset([], V, 'Золотой час', 'a').list;
  assert.equal(addPreset(one, { con: 5 }, 'золотой ЧАС', 'b').code, 'name-taken');
  assert.equal(addPreset([], V, 'тёплый', 'b').code, 'name-taken');
  assert.equal(addPreset([], V, 'Авто', 'b').code, 'name-taken');
  const d = addPreset(one, { ...V }, 'Другой', 'b');
  assert.equal(d.code, 'dupe');
  assert.match(d.message, /«Золотой час»/);
  const st = addPreset([], STYLES[1].v, 'Мой тёплый', 'b');
  assert.equal(st.code, 'dupe');
  assert.match(st.message, /«Тёплый»/);
  let full = [];
  for (let i = 0; i < PRESETS_MAX; i++) full = addPreset(full, { con: i + 1 }, `П${i}`, `i${i}`).list;
  assert.equal(full.length, PRESETS_MAX);
  assert.equal(addPreset(full, { con: -3 }, 'Ещё', 'z').code, 'limit');
});

test('removePreset и restorePreset: возврат на прежнее место, отказ при занятом названии или лимите', () => {
  let l = addPreset([], { con: 1 }, 'А', 'a').list;
  l = addPreset(l, { con: 2 }, 'Б', 'b').list;
  l = addPreset(l, { con: 3 }, 'В', 'c').list;
  const r = removePreset(l, 'b');
  assert.equal(r.ok, true);
  assert.deepEqual(r.list.map((x) => x.id), ['a', 'c']);
  assert.equal(removePreset(l, 'нет').code, 'none');
  const back = restorePreset(r.list, r.item, r.index);
  assert.deepEqual(back.list.map((x) => x.id), ['a', 'b', 'c']);
  const taken = addPreset(r.list, { con: 9 }, 'Б', 'q').list;
  assert.equal(restorePreset(taken, r.item, 1).ok, false);
});

test('matchPreset: точное совпадение; пустые значения не совпадают ни с чем', () => {
  const l = addPreset([], V, 'А', 'a').list;
  assert.equal(matchPreset({ ...V }, l), 'a');
  assert.equal(matchPreset({ ...V, con: 21 }, l), null);
  assert.equal(matchPreset({}, l), null);
});

test('parsePresets: повреждённое, чужое и лишнее отбрасывается, годные остаются', () => {
  assert.deepEqual(parsePresets('не json'), []);
  assert.deepEqual(parsePresets('{"a":1}'), []);
  assert.deepEqual(parsePresets(null), []);
  const raw = JSON.stringify([
    { id: 'a', name: 'Хороший', v: { con: 5 } },
    { id: 'b', name: 'Чужой ключ', v: { foo: 5 } },
    { id: 'c', name: 'Вне диапазона', v: { con: 500 } },
    { id: 'd', name: 'хороший', v: { con: 6 } },
    { id: 'e', name: 'Тёплый', v: { con: 7 } },
    { id: 'f', name: '', v: { con: 8 } },
    { name: 'Без id', v: { con: 9 } },
    { id: 'g', name: 'Пустой', v: {} },
  ]);
  assert.deepEqual(parsePresets(raw).map((x) => x.id), ['a']);
});

test('parsePresets: больше 20 — берутся первые 20', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `i${i}`, name: `П${i}`, v: { con: i + 1 } }));
  assert.equal(parsePresets(JSON.stringify(many)).length, PRESETS_MAX);
});

test('хранилище: запись и чтение; без доступа — false и пусто, без исключений', () => {
  const st = mem();
  const l = addPreset([], V, 'А', 'a').list;
  assert.equal(writePresets(st, l), true);
  assert.deepEqual(readPresets(st), l);
  assert.equal(serializePresets(l), st.m.get(PRESETS_KEY));
  const bad = { getItem() { throw new Error('нет'); }, setItem() { throw new Error('нет'); } };
  assert.equal(writePresets(bad, l), false);
  assert.deepEqual(readPresets(bad), []);
  assert.deepEqual(readPresets(mem('мусор')), []);
});

test('nextPresetName: первое свободное «Мой пресет N»', () => {
  assert.equal(nextPresetName([]), 'Мой пресет 1');
  const l = addPreset([], V, 'Мой пресет 1', 'a').list;
  assert.equal(nextPresetName(l), 'Мой пресет 2');
});

test('summarize: сколько значений и первые из них', () => {
  const label = { exp: 'Экспозиция', con: 'Контраст', sh: 'Тени', hi: 'Света', wh: 'Белые', bw: 'Чёрно-белое' };
  const fmt = (k, v) => `${v > 0 ? '+' : '−'}${Math.abs(v)}`;
  const s = presetSummary({ exp: 0.5, con: 20, sh: 30, hi: -5, wh: 4, bw: 1 }, label, fmt, 3);
  assert.equal(s.count, 6);
  assert.equal(s.total, 15);
  assert.equal(s.text, 'Экспозиция +0.5, Контраст +20, Света −5, …');
});
