import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, createZip } from '../src/core/zip.js';

const cat = (parts) => {
  const out = new Uint8Array(parts.reduce((s, x) => s + x.length, 0));
  let p = 0;
  for (const x of parts) { out.set(x, p); p += x.length; }
  return out;
};

// Разбор архива по центральному каталогу — независимо от писателя.
function read(zip) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let e = zip.length - 22;
  assert.equal(v.getUint32(e, true), 0x06054b50);
  const n = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const files = [];
  for (let i = 0; i < n; i++) {
    assert.equal(v.getUint32(p, true), 0x02014b50);
    const flags = v.getUint16(p + 8, true);
    const crc = v.getUint32(p + 16, true);
    const size = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true);
    const off = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + nl));
    assert.equal(v.getUint32(off, true), 0x04034b50);
    assert.equal(v.getUint16(off + 8, true), 0, 'без сжатия');
    const ln = v.getUint16(off + 26, true);
    const data = zip.subarray(off + 30 + ln, off + 30 + ln + size);
    files.push({ name, flags, crc, data });
    p += 46 + nl;
  }
  return files;
}

test('CRC32: известные значения', () => {
  assert.equal(crc32(new Uint8Array(0)), 0);
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('архив читается обратно: имена по-русски, данные и CRC целы', () => {
  const z = createZip(new Date(2026, 9, 27, 14, 20, 10));
  const a = new Uint8Array([1, 2, 3, 4, 5]);
  const b = new Uint8Array(1000).map((_, i) => i % 251);
  const parts = [...z.add('Осенний_Зарайск_обложка.jpg', a), ...z.add('Осенний_Зарайск_001.jpg', b)];
  parts.push(z.finish());
  const files = read(cat(parts));
  assert.equal(z.count(), 2);
  assert.deepEqual(files.map((f) => f.name), ['Осенний_Зарайск_обложка.jpg', 'Осенний_Зарайск_001.jpg']);
  assert.ok(files.every((f) => f.flags & 0x0800), 'флаг UTF-8');
  assert.deepEqual([...files[0].data], [...a]);
  assert.deepEqual([...files[1].data], [...b]);
  assert.equal(files[1].crc, crc32(b));
});

test('пустой архив допустим; слишком много файлов — понятная ошибка', () => {
  assert.equal(read(createZip().finish()).length, 0);
  const z = createZip();
  assert.throws(() => { for (let i = 0; i < 0x10000; i++) z.add(`f${i}`, new Uint8Array(0)); }, { code: 'zip-size' });
});
