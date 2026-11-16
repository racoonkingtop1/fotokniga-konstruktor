// Книга «Осенний Зарайск» с фото повышенного качества: пересборка из своего же zarajsk-hq.fotokniga.json: порядок разворотов, id фото и манифест по файлам zarajsk-hq/photos.
// Запуск из папки app: node demo/build_zarajsk_hq.mjs  (ЛОГИКА §20)
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { photoKey } from '../src/core/photos.js';
import { serialize } from '../src/core/savefile.js';
import { buildManifest, MANIFEST } from '../src/core/package.js';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, 'zarajsk-hq'), pdir = join(dir, 'photos');
const FOLDER = 'zarajsk-hq', BOOK = 'zarajsk-hq.fotokniga.json';
const old = JSON.parse(readFileSync(join(dir, 'zarajsk-hq.fotokniga.json'), 'utf8'));
const dims = JSON.parse(readFileSync(join(dir, '_dims.json'), 'utf8'));
const idMap = new Map();
const meta = dims.map((d, i) => {
  const buf = readFileSync(join(pdir, d.file));
  const hash = createHash('sha256').update(buf.subarray(0, 65536)).digest('hex').slice(0, 16);
  const path = `${FOLDER}/${d.file}`;
  const id = photoKey(path, buf.length, hash);
  idMap.set(old.photos[i].id, id);
  return { id, name: d.file, path, w: d.w, h: d.h, size: statSync(join(pdir, d.file)).size, taken: old.photos[i].taken };
});
let s = JSON.stringify(old);
for (const [a, b] of idMap) s = s.split(JSON.stringify(a)).join(JSON.stringify(b));
const p = JSON.parse(s);
p.id = 'zarajsk-hq-2026'; p.title = 'Осенний Зарайск (улучшенные фото)'; p.name = p.title;
p.photos = meta;
// Порядок как в видео «Осенний_Зарайск_листалка.mp4»: пары кадров (слева, справа) по номерам 01…34.
const ORDER = [[13, 11], [9, 7], [1, 4], [8, 10], [3, 5], [6, 2], [14, 12], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32], [33, 34]];
ORDER.forEach(([l, r], j) => {
  const cells = p.spreads[j].grid.cells.slice().sort((a, b) => a.c - b.c);
  cells[0].content.photo = meta[l].id; cells[1].content.photo = meta[r].id;
});
writeFileSync(join(dir, BOOK), serialize(p));
writeFileSync(join(dir, MANIFEST), JSON.stringify(buildManifest(BOOK, meta.map((m) => ({ id: m.id, file: `photos/${m.name}` }))), null, 1));
console.log('ok', meta.length, 'left old keys:', (JSON.stringify(p).match(/zarajsk\//g) || []).length);
