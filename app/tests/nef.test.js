// Файлы .NEF уровня 1 (ЛОГИКА §42): встроенный снимок, ориентация, дата, повреждённые файлы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readNef, orientInfo, isSmallPreview } from '../src/core/nef.js';
import { classifyFile, importSummary } from '../src/core/photos.js';
import { runChecks } from '../src/core/checks.js';
import { createProject } from '../src/core/project.js';
import { chooseLayout, placePhoto } from '../src/core/edit.js';
import { profile } from './helpers.js';

// Собирает маленький «NEF»: IFD0 (ориентация, SubIFD ×2, Exif), IFD1 (миниатюра), SubIFD 1 (полный снимок), SubIFD 2 (сырые данные), Exif (дата).
function makeNef({ le = true, orientation = 6, full = 300, thumb = 50, date = '2026:10:14 15:32:07', noFull = false } = {}) {
  const buf = new Uint8Array(4096);
  const dv = new DataView(buf.buffer);
  const w16 = (p, v) => dv.setUint16(p, v, le);
  const w32 = (p, v) => dv.setUint32(p, v, le);
  buf.set([le ? 0x49 : 0x4d, le ? 0x49 : 0x4d], 0); w16(2, 42); w32(4, 8);
  const entry = (p, tag, type, count, val) => { w16(p, tag); w16(p + 2, type); w32(p + 4, count); if (type === 3 && count === 1) w16(p + 8, val); else w32(p + 8, val); };
  const jpeg = (at, n) => { buf[at] = 0xff; buf[at + 1] = 0xd8; for (let k = 2; k < n - 2; k++) buf[at + k] = 9; buf[at + n - 2] = 0xff; buf[at + n - 1] = 0xd9; };
  const IFD1 = 200, SUBS = 300, SUB1 = 320, SUB2 = 400, EXIF = 480, DATE = 540, THUMB = 600, FULL = 1000;
  // IFD0
  w16(8, 4);
  entry(10, 0x112, 3, 1, orientation);
  entry(22, 0x14a, 4, 2, SUBS);
  entry(34, 0x8769, 4, 1, EXIF);
  entry(46, 0x110, 2, 4, 0);
  w32(58, IFD1);
  // IFD1: миниатюра
  w16(IFD1, 2); entry(IFD1 + 2, 0x201, 4, 1, THUMB); entry(IFD1 + 14, 0x202, 4, 1, thumb); w32(IFD1 + 26, 0);
  jpeg(THUMB, thumb);
  // массив смещений SubIFD
  w32(SUBS, SUB1); w32(SUBS + 4, SUB2);
  // SubIFD 1: полный снимок
  if (noFull) { w16(SUB1, 1); entry(SUB1 + 2, 0x103, 3, 1, 34713); w32(SUB1 + 14, 0); } else { w16(SUB1, 2); entry(SUB1 + 2, 0x201, 4, 1, FULL); entry(SUB1 + 14, 0x202, 4, 1, full); w32(SUB1 + 26, 0); jpeg(FULL, full); }
  // SubIFD 2: сырые данные (без JPEG)
  w16(SUB2, 1); entry(SUB2 + 2, 0x103, 3, 1, 34713); w32(SUB2 + 14, 0);
  // Exif
  w16(EXIF, 1); entry(EXIF + 2, 0x9003, 2, date.length + 1, DATE); w32(EXIF + 14, 0);
  [...date].forEach((ch, k) => { buf[DATE + k] = ch.charCodeAt(0); });
  return buf;
}

test('NEF: берётся самый большой встроенный JPEG, ориентация и дата читаются (оба порядка байт)', () => {
  for (const le of [true, false]) {
    const r = readNef(makeNef({ le }), new Date('2026-11-16'));
    assert.equal(r.ok, true, `le=${le}`);
    assert.deepEqual([r.jpeg.offset, r.jpeg.length, r.orientation, r.shot], [1000, 300, 6, '2026-10-14']);
  }
});

test('NEF: полного снимка нет — берётся миниатюра; совсем без JPEG — не читается', () => {
  const r = readNef(makeNef({ noFull: true }));
  assert.equal(r.ok, true);
  assert.equal(r.jpeg.length, 50);
  assert.equal(readNef(new Uint8Array(100)).ok, false);
});

test('NEF: повреждённый и обрезанный файл — «снимка нет», без исключений', () => {
  const b = makeNef();
  assert.equal(readNef(b.subarray(0, 700)).ok === true && readNef(b.subarray(0, 700)).jpeg.length === 50, true);   // миниатюра цела, полный снимок обрезан
  assert.equal(readNef(b.subarray(0, 20)).ok, false);
  assert.equal(readNef(Uint8Array.of(1, 2, 3)).ok, false);
  assert.equal(readNef(null).ok, false);
  const loop = makeNef(); new DataView(loop.buffer).setUint32(58, 8, true);   // IFD1 указывает на IFD0
  assert.equal(readNef(loop).ok, true);
});

test('NEF: неверная дата игнорируется, ориентация вне 1..8 считается нормальной', () => {
  assert.equal(readNef(makeNef({ date: 'garbage........' })).shot, '');
  assert.equal(readNef(makeNef({ orientation: 99 })).orientation, 1);
});

test('NEF: таблица ориентаций', () => {
  assert.deepEqual(orientInfo(1), { rot: 0, flip: false, swap: false });
  assert.deepEqual(orientInfo(6), { rot: 90, flip: false, swap: true });
  assert.deepEqual(orientInfo(8), { rot: 270, flip: false, swap: true });
  assert.deepEqual(orientInfo(3), { rot: 180, flip: false, swap: false });
  assert.equal(orientInfo(5).flip && orientInfo(7).flip && orientInfo(2).flip && orientInfo(4).flip, true);
  assert.equal(isSmallPreview(1620, 1080), true);
  assert.equal(isSmallPreview(6016, 4016), false);
});

test('NEF: распознаётся при импорте, лимит 80 МБ остаётся; итог импорта', () => {
  assert.equal(classifyFile('DSC_7461.NEF', 30e6), 'ok');
  assert.equal(classifyFile('DSC_7461.nef', 81 * 1024 * 1024), 'big');
  assert.equal(importSummary({ added: 12, nef: 12 }), 'Добавлено 12 (NEF: 12). Из NEF взят встроенный снимок камеры, это не проявка RAW');
  assert.equal(importSummary({ added: 11, noPreview: ['DSC_7432.NEF'] }), 'Добавлено 11. DSC_7432.NEF: внутри нет полного снимка, сохраните как JPG');
  assert.match(importSummary({ added: 0, noPreview: ['a.NEF', 'b.NEF', 'c.NEF', 'd.NEF'] }), /a\.NEF, b\.NEF, c\.NEF и ещё 1: внутри нет/);
});

const NOW = '2026-11-16T00:00:00Z';
test('W14: уменьшенный снимок из NEF — совет с местом; большой снимок и JPG — без совета', () => {
  const photos = { small: { name: 'a.NEF', w: 1620, h: 1080 }, big: { name: 'b.NEF', w: 6016, h: 4016 }, jpg: { name: 'c.jpg', w: 1620, h: 1080 } };
  const ctx = { photo: (id) => photos[id], photos: Object.keys(photos).map((id) => ({ id })), fontState: () => 'ok', fit: () => ({ overflow: false }) };
  let p = createProject(profile, { id: 'p1', now: NOW, spreads: 2 }).project;
  p = chooseLayout(p, profile, 0, 'two-pages', NOW).project;
  const [c1, c2] = p.spreads[0].grid.cells.map((c) => c.id);
  p = placePhoto(p, 0, c1, 'small', NOW).project;
  p = placePhoto(p, 0, c2, 'big', NOW).project;
  const w = (q) => runChecks(q, profile, ctx).filter((x) => x.code === 'W14');
  assert.equal(w(p).length, 1);
  assert.equal(w(p)[0].text, 'Из NEF взят уменьшенный снимок: качество ниже обычного: разворот 1, ячейка 1');
  p = placePhoto(p, 0, c1, 'jpg', NOW).project;
  assert.equal(w(p).length, 0);
});
