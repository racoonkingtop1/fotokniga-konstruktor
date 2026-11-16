import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS_MAX, addPreset, matchPreset, renamePreset, replacePreset, unreplacePreset, movePreset, exportPresets, importPresets, presetValues, EXPORT_FORMAT } from '../src/core/presets.js';
import { STYLES } from '../src/core/color.js';

const V = { exp: 0.28, con: 20, sh: 30 };
const two = () => addPreset(addPreset([], V, 'Золотой час', 'a').list, { con: -10, cla: -15 }, 'Мягкая кожа', 'b').list;
let seq = 0; const nid = () => `n${++seq}`;

test('renamePreset: новое название, свой регистр можно, занято/стиль/пусто/длинно — отказ', () => {
  const l = two();
  assert.equal(renamePreset(l, 'a', '  Закат  ').item.name, 'Закат');
  assert.equal(renamePreset(l, 'a', 'золотой ЧАС').ok, true);
  assert.equal(renamePreset(l, 'a', 'мягкая кожа').code, 'name-taken');
  assert.equal(renamePreset(l, 'a', 'Тёплый').code, 'name-taken');
  assert.equal(renamePreset(l, 'a', 'Авто').code, 'name-taken');
  assert.equal(renamePreset(l, 'a', '  ').code, 'name-empty');
  assert.equal(renamePreset(l, 'a', 'x'.repeat(25)).code, 'name-long');
  assert.equal(renamePreset(l, 'zz', 'Х').code, 'none');
  assert.equal(l[0].name, 'Золотой час');
});

test('replacePreset: заменяет числа, «Вернуть» возвращает прежние; пусто, то же, двойник — отказ', () => {
  const l = two();
  const r = replacePreset(l, 'a', { con: 40 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.list[0].v, { con: 40 });
  assert.equal(r.list[0].name, 'Золотой час');
  assert.deepEqual(unreplacePreset(r.list, r.before).list[0].v, V);
  assert.equal(replacePreset(l, 'a', {}).code, 'empty');
  assert.equal(replacePreset(l, 'a', V).code, 'same');
  assert.equal(replacePreset(l, 'a', { con: -10, cla: -15 }).code, 'dupe');
  assert.equal(replacePreset(l, 'a', STYLES[0].v).code, 'dupe');
  assert.equal(replacePreset(l, 'zz', { con: 1 }).code, 'none');
});

test('movePreset: вверх и вниз, у краёв отказ, список не мутируется', () => {
  const l = two();
  assert.deepEqual(movePreset(l, 'b', -1).list.map((x) => x.id), ['b', 'a']);
  assert.deepEqual(movePreset(l, 'a', 1).list.map((x) => x.id), ['b', 'a']);
  assert.equal(movePreset(l, 'a', -1).code, 'edge');
  assert.equal(movePreset(l, 'b', 1).code, 'edge');
  assert.deepEqual(l.map((x) => x.id), ['a', 'b']);
});

test('exportPresets → importPresets: без id, всё добавляется в пустой список', () => {
  const file = exportPresets(two());
  const data = JSON.parse(file);
  assert.equal(data.format, EXPORT_FORMAT); assert.equal(data.v, 1);
  assert.deepEqual(Object.keys(data.items[0]).sort(), ['name', 'v']);
  const r = importPresets([], file, nid);
  assert.equal(r.ok, true); assert.equal(r.added, 2); assert.equal(r.list.length, 2);
  assert.equal(r.text, 'Добавлено 2');
});

test('importPresets: пропускает занятое название и двойника, добавляет остальное, итог строкой', () => {
  const have = two();
  const file = JSON.stringify({ format: EXPORT_FORMAT, v: 1, items: [
    { name: 'Золотой час', v: { con: 5 } },
    { name: 'Другое', v: V },
    { name: 'Новое', v: { vib: 12 } },
    { name: 'Негодное', v: { zzz: 1 } },
    { name: '', v: { vib: 7 } },
  ] });
  const r = importPresets(have, file, nid);
  assert.equal(r.added, 1);
  assert.equal(r.list.length, 3);
  assert.equal(r.list.at(-1).name, 'Новое');
  assert.deepEqual(r.skipped, { taken: 1, dupe: 1, limit: 0, bad: 2 });
  assert.equal(r.text, 'Добавлено 1, пропущено 4: название занято 1, такой набор уже есть 1, запись не годится 2');
});

test('importPresets: сверх лимита 20 пропускается; не тот файл — отказ без изменений', () => {
  let l = [];
  for (let i = 1; i <= 19; i++) l = addPreset(l, { con: i }, `П${i}`, `i${i}`).list;
  const file = JSON.stringify({ format: EXPORT_FORMAT, v: 1, items: [{ name: 'А', v: { vib: 1 } }, { name: 'Б', v: { vib: 2 } }] });
  const r = importPresets(l, file, nid);
  assert.equal(r.list.length, PRESETS_MAX); assert.equal(r.skipped.limit, 1);
  for (const bad of ['', 'не json', '{}', '[]', JSON.stringify({ format: 'x', v: 1, items: [] }), JSON.stringify({ format: EXPORT_FORMAT, v: 2, items: [] }), JSON.stringify({ format: EXPORT_FORMAT, v: 1, items: 5 }), 'x'.repeat(200 * 1024 + 1)]) {
    const x = importPresets(l, bad, nid);
    assert.equal(x.ok, false); assert.equal(x.message, 'Это не файл пресетов');
  }
});

test('presetValues: флажок оставляет exp/temp/tint фото, остальное — из пресета', () => {
  const p = { con: 20, exp: 0.5, temp: 10 };
  assert.deepEqual(presetValues(p, { exp: -0.3, vib: 9 }, false), p);
  assert.deepEqual(presetValues(p, { exp: -0.3, tint: 4, vib: 9 }, true), { con: 20, exp: -0.3, tint: 4 });
  assert.deepEqual(presetValues(p, {}, true), { con: 20 });
});

test('matchPreset: с пропуском ключей пресет находится, пресет из одних пропущенных не совпадает', () => {
  const l = [{ id: 'a', name: 'А', v: { con: 20, exp: 0.5 } }, { id: 'b', name: 'Б', v: { exp: 0.2 } }];
  const skip = ['exp', 'temp', 'tint'];
  assert.equal(matchPreset({ con: 20, exp: -0.3 }, l), null);
  assert.equal(matchPreset({ con: 20, exp: -0.3 }, l, skip), 'a');
  assert.equal(matchPreset({ exp: 0.2 }, l, skip), null);
  assert.equal(matchPreset({ exp: 0.2 }, l), 'b');
});
