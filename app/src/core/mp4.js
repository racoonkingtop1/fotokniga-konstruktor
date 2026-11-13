// Упаковка H.264-кадров в MP4 без зависимостей (перенесено из прототипа листалки). Звука нет.
// chunks: [{ data: Uint8Array, key: boolean }], desc — avcC из кодека, w×h — кадр, fps — частота.
// Возвращает части файла по порядку: из них UI собирает Blob.

const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >> 8) & 255, n & 255];
const str = (s) => [...s].map((c) => c.charCodeAt(0));
const cat = (...a) => {
  const parts = a.map((x) => (x instanceof Uint8Array ? x : Uint8Array.from(x)));
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let p = 0;
  for (const x of parts) { out.set(x, p); p += x.length; }
  return out;
};
const box = (type, ...payload) => {
  const b = cat(...payload);
  return cat(u32(b.length + 8), str(type), b);
};
const MATRIX = [...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];

export function buildMp4Parts(chunks, desc, w, h, fps) {
  const n = chunks.length;
  const timescale = fps * 1000;
  const durMs = Math.round((n * 1000) / fps);
  const sizes = chunks.map((c) => c.data.length);
  const sync = [];
  chunks.forEach((c, i) => { if (c.key) sync.push(i + 1); });
  const ftyp = box('ftyp', str('isom'), u32(512), str('isom'), str('iso2'), str('avc1'), str('mp41'));
  const avc1 = box('avc1', [0, 0, 0, 0, 0, 0], u16(1), u16(0), u16(0), u32(0), u32(0), u32(0), u16(w), u16(h), u32(0x480000), u32(0x480000), u32(0), u16(1), new Array(32).fill(0), u16(0x18), u16(0xffff), box('avcC', desc));
  const moov = (offset) => box('moov',
    box('mvhd', [0, 0, 0, 0], u32(0), u32(0), u32(1000), u32(durMs), u32(0x10000), u16(0x100), u16(0), u32(0), u32(0), MATRIX, new Array(24).fill(0), u32(2)),
    box('trak',
      box('tkhd', [0, 0, 0, 3], u32(0), u32(0), u32(1), u32(0), u32(durMs), u32(0), u32(0), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(w << 16), u32(h << 16)),
      box('mdia',
        box('mdhd', [0, 0, 0, 0], u32(0), u32(0), u32(timescale), u32(n * 1000), u16(0x55c4), u16(0)),
        box('hdlr', [0, 0, 0, 0], u32(0), str('vide'), u32(0), u32(0), u32(0), str('VideoHandler'), [0]),
        box('minf',
          box('vmhd', [0, 0, 0, 1], u16(0), u16(0), u16(0), u16(0)),
          box('dinf', box('dref', [0, 0, 0, 0], u32(1), box('url ', [0, 0, 0, 1]))),
          box('stbl',
            box('stsd', [0, 0, 0, 0], u32(1), avc1),
            box('stts', [0, 0, 0, 0], u32(1), u32(n), u32(1000)),
            box('stss', [0, 0, 0, 0], u32(sync.length), ...sync.map(u32)),
            box('stsc', [0, 0, 0, 0], u32(1), u32(1), u32(n), u32(1)),
            box('stsz', [0, 0, 0, 0], u32(0), u32(n), ...sizes.map(u32)),
            box('stco', [0, 0, 0, 0], u32(1), u32(offset)))))));
  const probe = moov(0);
  const real = moov(ftyp.length + probe.length + 8);   // смещение данных в mdat известно только по длине moov
  const total = sizes.reduce((a, b) => a + b, 0);
  return [ftyp, real, cat(u32(total + 8), str('mdat')), ...chunks.map((c) => c.data)];
}
