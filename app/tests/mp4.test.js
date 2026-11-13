import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMp4Parts } from '../src/core/mp4.js';

const join = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
const rd32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const type = (b, o) => String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
const boxes = (b, from = 0, to = b.length) => {
  const out = [];
  for (let o = from; o < to;) { const size = rd32(b, o); out.push({ type: type(b, o), start: o, size, body: o + 8 }); o += size; }
  return out;
};

const chunks = [
  { data: Uint8Array.from([1, 2, 3, 4, 5]), key: true },
  { data: Uint8Array.from([6, 7]), key: false },
  { data: Uint8Array.from([8, 9, 10]), key: false },
  { data: Uint8Array.from([11]), key: true },
];
const desc = Uint8Array.from([1, 100, 0, 42, 255, 225, 0, 0]);

test('MP4: верхний уровень — ftyp, moov, mdat; размеры коробок сходятся с длиной файла', () => {
  const file = join(buildMp4Parts(chunks, desc, 1920, 1080, 30));
  const top = boxes(file);
  assert.deepEqual(top.map((x) => x.type), ['ftyp', 'moov', 'mdat']);
  assert.equal(top.reduce((n, x) => n + x.size, 0), file.length);
});

test('MP4: смещение stco указывает на начало данных первого кадра, размеры кадров в stsz', () => {
  const file = join(buildMp4Parts(chunks, desc, 1280, 720, 60));
  const top = boxes(file);
  const mdat = top.find((x) => x.type === 'mdat');
  assert.equal(mdat.size, 8 + 11);
  // найти stco и stsz по сигнатуре внутри moov
  const find = (name) => { for (let i = 0; i < file.length - 4; i++) if (type(file, i - 4) === name && i >= 4) return i - 4; return -1; };
  const stco = find('stco');
  assert.ok(stco > 0);
  assert.equal(rd32(file, stco + 8 + 4 + 4), mdat.body);   // версия+флаги, число записей, затем смещение
  const stsz = find('stsz');
  assert.equal(rd32(file, stsz + 8 + 4 + 4), 4);   // число кадров
  assert.deepEqual([0, 1, 2, 3].map((i) => rd32(file, stsz + 8 + 12 + 4 * i)), [5, 2, 3, 1]);
  assert.deepEqual([...file.slice(mdat.body, mdat.body + 11)], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('MP4: ключевые кадры перечислены в stss, длительность — по числу кадров', () => {
  const file = join(buildMp4Parts(chunks, desc, 30, 30, 30).slice(0));
  const find = (name) => { for (let i = 4; i < file.length - 4; i++) if (type(file, i - 4) === name) return i - 4; return -1; };
  const stss = find('stss');
  assert.equal(rd32(file, stss + 12), 2);
  assert.equal(rd32(file, stss + 16), 1);
  assert.equal(rd32(file, stss + 20), 4);
  const mvhd = find('mvhd');
  assert.equal(rd32(file, mvhd + 8 + 4 + 8), 1000);   // шкала времени
  assert.equal(rd32(file, mvhd + 8 + 4 + 12), Math.round((4 * 1000) / 30));
});
