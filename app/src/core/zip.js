// ZIP без сжатия (ЛОГИКА §10.1): JPG уже сжат, поэтому только заголовки, CRC32 и центральный каталог.
// Файлы добавляются по одному, целиком архив в памяти не собирается: add() отдаёт куски для записи, finish() — хвост.

const enc = new TextEncoder();
const MAX32 = 0xffffffff;

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Время и дата в формате DOS (локальные, с точностью до 2 с; год с 1980).
function dos(d) {
  const y = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

const UTF8 = 0x0800;   // бит 11: имена в UTF-8, иначе проводник Windows показывает кракозябры

export function createZip(now = new Date()) {
  const { time, date } = dos(now);
  const entries = [];
  let offset = 0;
  const tooBig = () => Object.assign(new Error('zip too big'), { code: 'zip-size' });

  return {
    count: () => entries.length,
    // Куски для записи подряд: заголовок с именем и сами байты.
    add(name, bytes) {
      const nameB = enc.encode(name);
      if (entries.length >= 0xffff || offset + 30 + nameB.length + bytes.length > MAX32) throw tooBig();
      const crc = crc32(bytes);
      const h = new DataView(new ArrayBuffer(30 + nameB.length));
      h.setUint32(0, 0x04034b50, true);
      h.setUint16(4, 20, true);
      h.setUint16(6, UTF8, true);
      h.setUint16(8, 0, true);
      h.setUint16(10, time, true);
      h.setUint16(12, date, true);
      h.setUint32(14, crc, true);
      h.setUint32(18, bytes.length, true);
      h.setUint32(22, bytes.length, true);
      h.setUint16(26, nameB.length, true);
      h.setUint16(28, 0, true);
      new Uint8Array(h.buffer).set(nameB, 30);
      entries.push({ nameB, crc, size: bytes.length, offset });
      offset += 30 + nameB.length + bytes.length;
      return [new Uint8Array(h.buffer), bytes];
    },
    // Центральный каталог и конец архива.
    finish() {
      const dirSize = entries.reduce((s, e) => s + 46 + e.nameB.length, 0);
      if (offset + dirSize + 22 > MAX32) throw tooBig();
      const out = new DataView(new ArrayBuffer(dirSize + 22));
      let p = 0;
      for (const e of entries) {
        out.setUint32(p, 0x02014b50, true);
        out.setUint16(p + 4, 20, true);
        out.setUint16(p + 6, 20, true);
        out.setUint16(p + 8, UTF8, true);
        out.setUint16(p + 10, 0, true);
        out.setUint16(p + 12, time, true);
        out.setUint16(p + 14, date, true);
        out.setUint32(p + 16, e.crc, true);
        out.setUint32(p + 20, e.size, true);
        out.setUint32(p + 24, e.size, true);
        out.setUint16(p + 28, e.nameB.length, true);
        out.setUint32(p + 42, e.offset, true);
        new Uint8Array(out.buffer).set(e.nameB, p + 46);
        p += 46 + e.nameB.length;
      }
      out.setUint32(p, 0x06054b50, true);
      out.setUint16(p + 8, entries.length, true);
      out.setUint16(p + 10, entries.length, true);
      out.setUint32(p + 12, dirSize, true);
      out.setUint32(p + 16, offset, true);
      return new Uint8Array(out.buffer);
    },
  };
}
