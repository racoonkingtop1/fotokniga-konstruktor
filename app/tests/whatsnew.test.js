import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, cmp, decide, writeSeen, readSeenRaw, SEEN_KEY } from '../src/core/whatsnew.js';
import { RELEASES, CURRENT } from '../src/core/releases.js';
import { TOUR_KEY } from '../src/core/tour.js';

const mem = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), m };
};
const dead = { getItem() { throw new Error('нет'); }, setItem() { throw new Error('нет'); }, removeItem() { throw new Error('нет'); } };

test('номера: разбор и сравнение по числам, а не по строке', () => {
  assert.deepEqual(parse('1.10'), [1, 10]);
  for (const bad of ['', '1', '1.2.3', 'a.b', null, undefined, '1.-2']) assert.equal(parse(bad), null, String(bad));
  assert.equal(cmp('1.10', '1.9'), 1);
  assert.equal(cmp('1.9', '1.10'), -1);
  assert.equal(cmp('2.0', '1.99'), 1);
  assert.equal(cmp('1.1', '1.1'), 0);
  assert.equal(cmp('1.1', 'мусор'), null);
});

test('таблица §53.3: записи нет, обучение было → показать окно', () => {
  assert.equal(decide(mem({ [TOUR_KEY]: 'done' })).action, 'show');
  assert.equal(decide(mem({ [TOUR_KEY]: 'skipped' })).action, 'show');
});

test('таблица §53.3: самый первый вход (нет ни записи, ни обучения) → записать молча', () => {
  assert.equal(decide(mem()).action, 'silent');
});

test('таблица §53.3: запись старше → показать окно (внутри все версии)', () => {
  assert.equal(decide(mem({ [SEEN_KEY]: '1.0' }), { current: '1.10' }).action, 'show');
  assert.equal(decide(mem({ [SEEN_KEY]: '1.9' }), { current: '1.10' }).action, 'show');
});

test('таблица §53.3: запись равна → ничего; новее или мусор → молча записать', () => {
  assert.equal(decide(mem({ [SEEN_KEY]: '1.10' }), { current: '1.10' }).action, 'none');
  assert.equal(decide(mem({ [SEEN_KEY]: '1.11' }), { current: '1.10' }).action, 'silent');
  assert.equal(decide(mem({ [SEEN_KEY]: 'abc' })).action, 'silent');
  assert.equal(decide(mem({ [SEEN_KEY]: '' })).action, 'silent');
});

test('таблица §53.3: хранилище недоступно или не держит записи → окна нет никогда', () => {
  assert.equal(decide(dead).action, 'none');
  const noKeep = { getItem: () => null, setItem() {}, removeItem() {} };
  assert.equal(decide(noKeep).action, 'none');
});

test('запись и чтение «видели»', () => {
  const s = mem();
  assert.equal(readSeenRaw(s), undefined);
  assert.equal(writeSeen(s), true);
  assert.equal(readSeenRaw(s), CURRENT);
  assert.equal(writeSeen(s, 'xx'), false);
  assert.equal(writeSeen(dead), false);
  assert.equal(readSeenRaw(dead), null);
});

test('после записи текущей версии окно не повторяется', () => {
  const s = mem({ [TOUR_KEY]: 'skipped' });
  assert.equal(decide(s).action, 'show');
  writeSeen(s);
  assert.equal(decide(s).action, 'none');
});

test('список выпусков: версии строго по убыванию, даты настоящие, пункты 1–6 до 120 знаков без точки в конце', () => {
  assert.ok(RELEASES.length >= 1);
  assert.equal(CURRENT, RELEASES[0].v);
  RELEASES.forEach((r, i) => {
    assert.ok(parse(r.v), `номер ${r.v}`);
    if (i) assert.equal(cmp(RELEASES[i - 1].v, r.v), 1, `${r.v} должен быть старше предыдущей записи`);
    const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(r.date);
    assert.ok(m, `дата ${r.date}`);
    const dt = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
    assert.ok(dt.getUTCDate() === +m[1] && dt.getUTCMonth() === +m[2] - 1, `такой даты нет: ${r.date}`);
    assert.ok(r.items.length >= 1 && r.items.length <= 6, `${r.v}: пунктов ${r.items.length}`);
    for (const t of r.items) {
      assert.ok(t.length <= 120, `${r.v}: ${t.length} знаков`);
      assert.ok(!t.endsWith('.'), `${r.v}: точка в конце`);
      assert.ok(t.trim() === t && t.length > 0);
    }
  });
});
