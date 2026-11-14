import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iccSrgb, inspectJpeg, finishJpeg, verifyJpeg, ICC_NAME } from '../src/core/jpeg.js';

// Каркас baseline-JPG как отдаёт Chrome: SOI, JFIF 1:1, DQT, SOF0, SOS, данные, EOI.
function fake({ w = 7181, h = 2398, sub = [0x22, 0x11, 0x11], baseline = true, dens = [0, 1, 1], app2 = false } = {}) {
  const be = (n) => [(n >> 8) & 255, n & 255];
  const out = [0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, dens[0], ...be(dens[1]), ...be(dens[2]), 0, 0];
  if (app2) out.push(0xff, 0xe2, 0, 18, 0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0, 1, 1, 9, 9);
  out.push(0xff, 0xdb, 0, 5, 0, 1, 1);
  out.push(0xff, baseline ? 0xc0 : 0xc2, 0, 17, 8, ...be(h), ...be(w), 3, 1, sub[0], 0, 2, sub[1], 1, 3, sub[2], 1);
  out.push(0xff, 0xda, 0, 12, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0, 0x12, 0x34, 0xff, 0xd9);
  return Uint8Array.from(out);
}

test('профиль sRGB: заголовок, теги, размер', () => {
  const p = iccSrgb();
  const dv = new DataView(p.buffer);
  assert.equal(dv.getUint32(0), p.length);
  assert.equal(String.fromCharCode(...p.subarray(36, 40)), 'acsp');
  assert.equal(String.fromCharCode(...p.subarray(16, 20)), 'RGB ');
  const n = dv.getUint32(128);
  assert.equal(n, 9);
  const names = [];
  for (let i = 0; i < n; i++) {
    const o = 132 + i * 12;
    names.push(String.fromCharCode(...p.subarray(o, o + 4)));
    assert.ok(dv.getUint32(o + 4) + dv.getUint32(o + 8) <= p.length, 'тег внутри профиля');
  }
  assert.deepEqual(names, ['desc', 'cprt', 'wtpt', 'rXYZ', 'gXYZ', 'bXYZ', 'rTRC', 'gTRC', 'bTRC']);
  assert.ok(new TextDecoder().decode(p).includes(ICC_NAME));
  assert.ok(p.length < 4000);
});

test('inspectJpeg читает размеры, плотность и подвыборку', () => {
  const i = inspectJpeg(fake());
  assert.deepEqual([i.width, i.height, i.baseline, i.subsampling, i.unit, i.dpiX], [7181, 2398, true, '4:2:0', 0, 1]);
  assert.equal(inspectJpeg(fake({ sub: [0x11, 0x11, 0x11] })).subsampling, '4:4:4');
  assert.equal(inspectJpeg(Uint8Array.from([1, 2, 3, 4])).ok, false);
});

test('finishJpeg ставит 300 dpi и профиль, не трогая данные', () => {
  const src = fake();
  const r = finishJpeg(src, { dpi: 300, width: 7181, height: 2398 });
  assert.ok(r.ok, r.message);
  assert.deepEqual([r.info.unit, r.info.dpiX, r.info.dpiY, r.info.hasIcc, r.info.width, r.info.height], [1, 300, 300, true, 7181, 2398]);
  const tail = [0xff, 0xda, 0, 12, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0, 0x12, 0x34, 0xff, 0xd9];
  assert.deepEqual([...r.bytes.subarray(r.bytes.length - tail.length)], tail);
});

test('finishJpeg заменяет прежний профиль, а не дублирует', () => {
  const r = finishJpeg(fake({ app2: true }), { dpi: 300, width: 7181, height: 2398 });
  assert.ok(r.ok);
  let count = 0;
  for (let i = 2; i + 4 < r.bytes.length;) {
    if (r.bytes[i] !== 0xff) break;
    const m = r.bytes[i + 1];
    if (m === 0xe2) count++;
    if (m === 0xda) break;
    i += 2 + ((r.bytes[i + 2] << 8) | r.bytes[i + 3]);
  }
  assert.equal(count, 1);
});

test('finishJpeg отказывает: неверный размер, не baseline, не JPG', () => {
  assert.match(finishJpeg(fake({ w: 7000 }), { dpi: 300, width: 7181, height: 2398 }).message, /7000×2398 вместо 7181×2398/);
  assert.equal(finishJpeg(fake({ baseline: false }), { dpi: 300, width: 7181, height: 2398 }).ok, false);
  assert.equal(finishJpeg(Uint8Array.from([0, 1, 2, 3, 4]), { dpi: 300, width: 1, height: 1 }).ok, false);
});

test('verifyJpeg: готовый файл проходит, поломки видны (§10.2)', () => {
  const good = finishJpeg(fake(), { dpi: 300, width: 7181, height: 2398 });
  assert.ok(good.ok);
  const v = verifyJpeg(good.bytes);
  assert.deepEqual(v.issues, []);
  assert.equal(v.size, good.bytes.length);
  // нет профиля
  assert.deepEqual(verifyJpeg(fake()).issues, ['icc']);
  // обрезанный конец и мусор
  assert.deepEqual(verifyJpeg(good.bytes.subarray(0, good.bytes.length - 2)).issues, ['structure']);
  assert.ok(verifyJpeg(Uint8Array.from([1, 2, 3, 4, 5])).issues.includes('structure'));
  // испорченная подпись профиля
  const bad = good.bytes.slice();
  const at = bad.findIndex((_, i) => bad[i] === 0x61 && bad[i + 1] === 0x63 && bad[i + 2] === 0x73 && bad[i + 3] === 0x70);
  bad[at] = 0x78;
  assert.deepEqual(verifyJpeg(bad).issues, ['icc']);
});
