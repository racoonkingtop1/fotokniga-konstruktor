import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readExifDate, normShot, validShot, formatShot, captionColor, bottomMeanLum } from '../src/core/exif.js';

const NOW = new Date(2026, 10, 14);

// JPEG с блоком EXIF: IFD0 → указатель на Exif IFD → метки 0x9003 и/или 0x9004 (текст вне записи).
function jpeg({ le = true, orig, digi, noExifPtr = false, broken = false } = {}) {
  const w16 = (v) => (le ? [v & 255, v >> 8] : [v >> 8, v & 255]);
  const w32 = (v) => (le ? [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255] : [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255]);
  const strs = [orig, digi].filter((x) => x != null);
  const tags = [];
  if (orig != null) tags.push(0x9003);
  if (digi != null) tags.push(0x9004);
  const ifd0Len = 2 + 12 + 4;
  const exLen = 2 + tags.length * 12 + 4;
  const dataStart = 8 + ifd0Len + exLen;
  const ifd0 = [...w16(noExifPtr ? 0 : 1), ...(noExifPtr ? [] : [...w16(0x8769), ...w16(4), ...w32(1), ...w32(8 + ifd0Len)]), ...(noExifPtr ? new Array(12).fill(0) : []), 0, 0, 0, 0];
  if (noExifPtr) ifd0.splice(0, 2, ...w16(1));
  let off = dataStart;
  const data = [];
  const ex = [...w16(tags.length)];
  tags.forEach((t, k) => {
    const s = strs[k] + '\0';
    ex.push(...w16(t), ...w16(2), ...w32(s.length), ...w32(off));
    for (const ch of s) data.push(ch.charCodeAt(0));
    off += s.length;
  });
  ex.push(0, 0, 0, 0);
  const tiff = [le ? 0x49 : 0x4d, le ? 0x49 : 0x4d, ...w16(42), ...w32(8), ...ifd0.slice(0, ifd0Len), ...ex, ...data];
  const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const seg = [0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const out = [0xff, 0xd8, ...(broken ? seg.slice(0, 30) : seg), 0xff, 0xda, 0, 2];
  return new Uint8Array(out);
}

test('exif: дата съёмки читается из DateTimeOriginal (оба порядка байт)', () => {
  assert.equal(readExifDate(jpeg({ orig: '2026:10:14 15:32:07' }), NOW), '2026-10-14');
  assert.equal(readExifDate(jpeg({ le: false, orig: '2025:01:02 03:04:05' }), NOW), '2025-01-02');
});

test('exif: запасная DateTimeDigitized, если нет DateTimeOriginal', () => {
  assert.equal(readExifDate(jpeg({ digi: '2024:07:30 10:00:00' }), NOW), '2024-07-30');
  assert.equal(readExifDate(jpeg({ orig: '2024:05:05 10:00:00', digi: '2020:01:01 00:00:00' }), NOW), '2024-05-05');
});

test('exif: не JPG, нет блока, повреждён, пустой — «даты нет», без исключений', () => {
  assert.equal(readExifDate(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), NOW), '');
  assert.equal(readExifDate(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]), NOW), '');
  assert.equal(readExifDate(jpeg({ orig: '2026:10:14 15:32:07', broken: true }), NOW), '');
  assert.equal(readExifDate(new Uint8Array(0), NOW), '');
  assert.equal(readExifDate(null, NOW), '');
});

test('exif: неверные даты — нули, до 1995, будущее, несуществующий день', () => {
  assert.equal(normShot('0000:00:00 00:00:00', NOW), '');
  assert.equal(normShot('1994:12:31 10:00:00', NOW), '');
  assert.equal(normShot('1995:01:01 10:00:00', NOW), '1995-01-01');
  assert.equal(normShot('2026:11:15 10:00:00', NOW), '2026-11-15');   // завтра ещё допустимо
  assert.equal(normShot('2026:11:16 10:00:00', NOW), '');
  assert.equal(normShot('2026:02:30 10:00:00', NOW), '');
  assert.equal(validShot('мусор', NOW), false);
  assert.equal(readExifDate(jpeg({ orig: '0000:00:00 00:00:00' }), NOW), '');
});

test('подпись: «14 октября 2026», пусто при отсутствии даты', () => {
  assert.equal(formatShot('2026-10-14'), '14 октября 2026');
  assert.equal(formatShot('2025-03-01'), '1 марта 2025');
  assert.equal(formatShot('2025-12-31'), '31 декабря 2025');
  assert.equal(formatShot(''), '');
  assert.equal(formatShot(undefined), '');
});

test('цвет подписи по яркости нижней полосы', () => {
  assert.equal(captionColor(40), '#FFFFFF');
  assert.equal(captionColor(127), '#FFFFFF');
  assert.equal(captionColor(128), '#202020');
  assert.equal(captionColor(NaN), '#FFFFFF');
  // 2×10: верх белый, низ чёрный; нижние 15 % — две строки, чёрные
  const px = new Uint8ClampedArray(2 * 10 * 4);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 2; x++) px.set(y < 8 ? [255, 255, 255, 255] : [0, 0, 0, 255], (y * 2 + x) * 4);
  assert.equal(bottomMeanLum(px, 2, 10), 0);
});

test('подпись с датой: действие, раздел и кнопка есть в приложении', () => {
  const main = readFileSync(new URL('../src/ui/main.js', import.meta.url), 'utf8');
  const panels = readFileSync(new URL('../src/ui/panels.js', import.meta.url), 'utf8');
  for (const k of ["'caption-date'", "'caption-blank'", 'formatShot', 'captionColor']) assert.ok(main.includes(k), k);
  for (const k of ['data-act="caption-date"', 'data-act="caption-blank"', "tip('caption-date')", "tip('caption-blank')"]) assert.ok(panels.includes(k), k);
});
