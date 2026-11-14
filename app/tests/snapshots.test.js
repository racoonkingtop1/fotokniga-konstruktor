import test from 'node:test';
import assert from 'node:assert/strict';
import { profile, profileOf } from './helpers.js';
import { createProject, removeSpread, validateProject } from '../src/core/project.js';
import { openText } from '../src/core/savefile.js';
import {
  LIMITS, whenShort, defaultName, reasonName, cleanName, fingerprint, makeSnapshot, sortSnaps, planSave, counts,
  isReadable, metaLine, compare, missingPhotos, autoFailText,
} from '../src/core/snapshots.js';
import { createSnaps } from '../src/ui/snaps.js';

const make = () => createProject(profile, { now: '2026-11-14T00:00:00.000Z', id: 'b1' }).project;
const AT = new Date(2026, 10, 14, 15, 20).getTime();   // 14 ноя 2026, 15:20 по местному времени

// База в памяти с тем же набором вызовов, что у ui/idb.js; failNext — следующая запись падает с кодом.
function fakeIdb() {
  const rows = new Map();
  const db = {
    rows, failNext: null,
    snapshotsOf: async (b) => ({ ok: true, value: [...rows.values()].filter((x) => x?.bookId === b).map((x) => structuredClone(x)) }),
    putSnapshot: async (rec, drop = []) => {
      if (db.failNext) { const code = db.failNext; db.failNext = null; return { ok: false, code }; }
      for (const id of drop) rows.delete(id);
      rows.set(rec.id, structuredClone(rec));
      return { ok: true };
    },
    renameSnapshot: async (id, name) => { if (rows.has(id)) rows.get(id).name = name; return { ok: true }; },
    deleteSnapshot: async (id) => { rows.delete(id); return { ok: true }; },
    deleteSnapshotsOf: async (b) => { for (const [k, v] of rows) if (v.bookId === b) rows.delete(k); return { ok: true }; },
  };
  return db;
}
const change = (p, n = 1) => ({ ...p, revision: p.revision + 1, title: `${p.title}${'!'.repeat(n)}` });

test('имена: по умолчанию, по поводу, очистка и предел 40 знаков', () => {
  assert.equal(whenShort(AT), '14 ноя, 15:20');
  assert.equal(defaultName(AT), 'Снимок 14 ноя, 15:20');
  assert.equal(reasonName({ kind: 'format', label: '25×25' }), 'До смены формата на 25×25');
  assert.equal(reasonName({ kind: 'spread', n: 4 }), 'До удаления разворота 4');
  assert.equal(reasonName({ kind: 'restore', name: 'Снимок 14 ноя, 15:20' }), 'До возврата к «Снимок 14 ноя, 15:20»');
  assert.equal(cleanName('  Перед   печатью  ', AT), 'Перед печатью');
  assert.equal(cleanName('   ', AT), 'Снимок 14 ноя, 15:20');
  assert.equal(cleanName(undefined, AT), 'Снимок 14 ноя, 15:20');
  assert.equal(cleanName('я'.repeat(60), AT).length, LIMITS.name);
});

test('makeSnapshot: копия проекта целиком, поля по §25.1, исходный проект не связан', () => {
  const p = make();
  const s = makeSnapshot({ project: p, bookId: 'b1', at: AT, name: 'Перед печатью' });
  assert.deepEqual(Object.keys(s).sort(), ['at', 'auto', 'bookId', 'format', 'id', 'name', 'project', 'reason', 'spreads']);
  assert.equal(s.spreads, p.spreads.length);
  assert.equal(s.format, p.format);
  assert.equal(s.auto, false);
  assert.deepEqual(s.project, p);
  s.project.title = 'другое';
  assert.notEqual(p.title, 'другое');
  assert.equal(makeSnapshot({ project: p, bookId: 'b1', at: AT, name: 'x', auto: true, reason: 'format' }).auto, true);
  assert.notEqual(s.id, makeSnapshot({ project: p, bookId: 'b1', at: AT, name: 'x' }).id);
});

test('sortSnaps: новые сверху; isReadable отсекает повреждённые', () => {
  const p = make();
  const a = makeSnapshot({ project: p, bookId: 'b1', at: 1000, name: 'a' });
  const b = makeSnapshot({ project: p, bookId: 'b1', at: 3000, name: 'b' });
  const c = makeSnapshot({ project: p, bookId: 'b1', at: 2000, name: 'c' });
  assert.deepEqual(sortSnaps([a, b, c]).map((x) => x.name), ['b', 'c', 'a']);
  assert.equal(isReadable(a), true);
  assert.equal(isReadable({ id: 'x' }), false);
  assert.equal(isReadable({ ...a, project: { spreads: 5 } }), false);
  assert.equal(isReadable(null), false);
});

test('planSave: дубль последнего снимка не создаётся; счётчик правок не считается изменением', () => {
  const p = make();
  const s1 = makeSnapshot({ project: p, bookId: 'b1', at: 1, name: 'a' });
  const dup = planSave([s1], makeSnapshot({ project: { ...p, revision: 99 }, bookId: 'b1', at: 2, name: 'b' }));
  assert.equal(dup.ok, false);
  assert.equal(dup.code, 'dup');
  assert.equal(dup.dup.name, 'a');
  assert.equal(planSave([s1], makeSnapshot({ project: change(p), bookId: 'b1', at: 2, name: 'b' })).ok, true);
  assert.equal(fingerprint(p), fingerprint({ ...p, revision: 5 }));
});

test('planSave: ручных до 20, при 20 отказ «limit»; авто не мешают ручным', () => {
  const p = make();
  const list = Array.from({ length: LIMITS.manual }, (_, i) => makeSnapshot({ project: change(p, i + 1), bookId: 'b1', at: i + 1, name: `m${i}` }));
  assert.equal(planSave(list, makeSnapshot({ project: change(p, 50), bookId: 'b1', at: 99, name: 'new' })).code, 'limit');
  const auto = makeSnapshot({ project: change(p, 51), bookId: 'b1', at: 100, name: 'До', auto: true });
  assert.deepEqual(planSave(list, auto), { ok: true, drop: [] });
});

test('planSave: пятый авто влезает, шестой вытесняет самый старый авто; ручные не трогает', () => {
  const p = make();
  const manual = makeSnapshot({ project: change(p, 9), bookId: 'b1', at: 1, name: 'ручной' });
  const autos = Array.from({ length: LIMITS.auto }, (_, i) => makeSnapshot({ project: change(p, i + 1), bookId: 'b1', at: 10 + i, name: `a${i}`, auto: true }));
  const fifth = planSave([manual, ...autos.slice(0, 4)], autos[4]);
  assert.deepEqual(fifth, { ok: true, drop: [] });
  const sixth = planSave([manual, ...autos], makeSnapshot({ project: change(p, 70), bookId: 'b1', at: 99, name: 'a5', auto: true }));
  assert.deepEqual(sixth, { ok: true, drop: [autos[0].id] });
  assert.deepEqual(counts([manual, ...autos]), { manual: 1, auto: 5 });
});

test('compare: таблица «сейчас → в снимке» и признак отличия', () => {
  const now = make();
  const snapP = removeSpread(removeSpread(now, profile, 0).project, profile, 0).project;
  const rows = compare(now, { project: snapP });
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.equal(by['Разворотов'].now, '16');
  assert.equal(by['Разворотов'].then, '14');
  assert.equal(by['Разворотов'].changed, true);
  assert.equal(by['Формат'].changed, false);
  assert.deepEqual(rows.map((r) => r.name), ['Разворотов', 'Формат', 'Корешок', 'Фото в ячейках', 'Тексты']);
});

test('metaLine, missingPhotos и текст сбоя авто-снимка', () => {
  const p = make();
  const s = makeSnapshot({ project: p, bookId: 'b1', at: AT, name: 'x' });
  assert.equal(metaLine(s), `14 ноя, 15:20 · 16 разворотов · ${p.format.replace('x', '×')}`);
  assert.equal(metaLine({ ...s, spreads: 1 }).includes('1 разворот ·'), true);
  const q = structuredClone(p);
  q.spreads[0].grid.cells = [{ id: 'c1', r: 0, c: 0, rs: 1, cs: 1, content: { photo: 'a|1' } }];
  q.spreads[1].grid.cells = [{ id: 'c2', r: 0, c: 0, rs: 1, cs: 1, content: { photo: 'b|2' } }, { id: 'c3', r: 0, c: 1, rs: 1, cs: 1 }];
  q.cover.slots = { full: { photo: 'a|1' } };
  assert.equal(missingPhotos(q, (id) => id === 'a|1'), 1, 'a|1 дважды считается один раз');
  assert.equal(compare(p, { project: q }).find((r) => r.name === 'Фото в ячейках').then, '3');
  assert.equal(missingPhotos(q, () => true), 0);
  assert.equal(autoFailText('quota'), 'Снимок перед этим не сохранён: не хватает места');
  assert.equal(autoFailText('fail'), 'Снимок перед этим не сохранён');
});

test('сервис: сохранить, список, дубль, переименование, удаление', async () => {
  const db = fakeIdb();
  let t = AT;
  const sn = createSnaps({ idb: db, now: () => t++ });
  const p = make();
  const r1 = await sn.save({ project: p, bookId: 'b1' });
  assert.equal(r1.ok, true);
  assert.equal(r1.snap.name, defaultName(AT));
  const again = await sn.save({ project: p, bookId: 'b1', name: 'ещё' });
  assert.equal(again.code, 'dup');
  const r2 = await sn.save({ project: change(p), bookId: 'b1', name: '  Перед печатью ' });
  assert.equal(r2.snap.name, 'Перед печатью');
  const l = await sn.list('b1');
  assert.deepEqual(l.items.map((x) => x.name), ['Перед печатью', defaultName(AT)]);
  assert.equal((await sn.rename(r2.snap.id, '   ')).ok, true);
  assert.match((await sn.list('b1')).items[0].name, /^Снимок /);
  await sn.remove(r1.snap.id);
  assert.equal((await sn.list('b1')).items.length, 1);
  assert.equal((await sn.list('другая')).items.length, 0, 'снимки другой книги не видны');
});

test('сервис: сбой записи — код quota/fail, база не меняется; лимит ручных', async () => {
  const db = fakeIdb();
  const sn = createSnaps({ idb: db });
  const p = make();
  db.failNext = 'quota';
  const q = await sn.save({ project: p, bookId: 'b1' });
  assert.deepEqual([q.ok, q.code], [false, 'quota']);
  assert.equal(db.rows.size, 0);
  db.failNext = 'fail';
  assert.equal((await sn.save({ project: p, bookId: 'b1', auto: true, name: 'До' })).code, 'fail');
  for (let i = 0; i < LIMITS.manual; i++) assert.equal((await sn.save({ project: change(p, i + 1), bookId: 'b1' })).ok, true);
  assert.equal((await sn.save({ project: change(p, 99), bookId: 'b1' })).code, 'limit');
  assert.equal(db.rows.size, LIMITS.manual);
});

test('сервис: авто-снимков не больше пяти, лишний вытесняет старейший; книга удаляется со снимками', async () => {
  const db = fakeIdb();
  let t = 1000;
  const sn = createSnaps({ idb: db, now: () => t++ });
  const p = make();
  const first = await sn.save({ project: change(p, 1), bookId: 'b1', auto: true, name: 'До 1' });
  for (let i = 2; i <= 6; i++) await sn.save({ project: change(p, i), bookId: 'b1', auto: true, name: `До ${i}` });
  const l = (await sn.list('b1')).items;
  assert.equal(l.length, LIMITS.auto);
  assert.equal(l.some((x) => x.id === first.snap.id), false, 'самый старый вытеснен');
  await sn.save({ project: p, bookId: 'b2', name: 'чужой' });
  await sn.removeBook('b1');
  assert.equal((await sn.list('b1')).items.length, 0);
  assert.equal((await sn.list('b2')).items.length, 1, 'снимки другой книги целы');
});

test('сервис: повреждённая запись показывается отдельно, остальные читаются', async () => {
  const db = fakeIdb();
  const sn = createSnaps({ idb: db });
  const p = make();
  await sn.save({ project: p, bookId: 'b1', name: 'целый' });
  db.rows.set('bad1', { id: 'bad1', bookId: 'b1', at: 5, name: 'x', project: { spreads: 'не список' } });
  const l = (await sn.list('b1')).items;
  assert.equal(l.length, 2);
  assert.equal(l[0].name, 'целый');
  assert.deepEqual(l[1], { id: 'bad1', bad: true });
  // повреждённая не мешает лимитам и дублям
  assert.equal((await sn.save({ project: change(p), bookId: 'b1', name: 'второй' })).ok, true);
});

test('возврат: проект из снимка проходит схему §12 и открывается как книга того же формата', async () => {
  const p25 = createProject(profileOf('25x25'), { now: '2026-11-14T00:00:00.000Z', id: 'b9' }).project;
  const s = makeSnapshot({ project: p25, bookId: 'b9', at: AT, name: 'x' });
  const r = openText(JSON.stringify(s.project), (f) => (f === p25.format ? profileOf('25x25') : null));
  assert.equal(r.ok, true);
  assert.deepEqual(validateProject(r.project, profileOf('25x25')), { ok: true, errors: [] });
  const bad = openText(JSON.stringify({ ...s.project, spreads: 'нет' }), () => profileOf('25x25'));
  assert.equal(bad.ok, false);
  const noProfile = openText(JSON.stringify(s.project), () => null);
  assert.equal(noProfile.ok, false);
});
