// Сборка пакета книги «Осенний Зарайск» из готовых картинок zarajsk/photos (cover.jpg, 01…34.jpg).
// Запуск из папки app: node demo/build_zarajsk.mjs  → zarajsk/zarajsk.fotokniga.json и zarajsk/пакет.json (ЛОГИКА §20)
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { profileFor } from '../src/core/profile.js';
import { createProject, validateProject } from '../src/core/project.js';
import { chooseLayout, placePhoto } from '../src/core/edit.js';
import { setReadyCover } from '../src/core/cover.js';
import { photoKey } from '../src/core/photos.js';
import { serialize } from '../src/core/savefile.js';
import { buildManifest, MANIFEST } from '../src/core/package.js';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, 'zarajsk-video');
const src = join(here, 'zarajsk');
const pdir = join(src, 'photos');
const FOLDER = 'zarajsk';   // как называется папка с фото: «Указать папку» даёт путь «zarajsk/NN.jpg»
const NOW = '2026-11-12T12:00:00.000Z';
const TAKEN = Date.UTC(2026, 9, 30, 18, 0, 0);

const catalog = JSON.parse(readFileSync(join(here, '../../profile/formats.json'), 'utf8'));
const profile = profileFor(catalog, '21x30');
const dims = JSON.parse(readFileSync(join(src, '_dims.json'), 'utf8'));

// Ключ фото тот же, что считает браузер: путь + размер + первые 8 байт SHA-256 от первых 64 КБ.
const meta = dims.map((d) => {
  const buf = readFileSync(join(pdir, d.file));
  const hash = createHash('sha256').update(buf.subarray(0, 65536)).digest('hex').slice(0, 16);
  const path = `${FOLDER}/${d.file}`;
  return { id: photoKey(path, buf.length, hash), name: d.file, path, w: d.w, h: d.h, size: statSync(join(pdir, d.file)).size, taken: TAKEN };
});
const [cover, ...p0] = meta;
// Порядок как в видео «Осенний_Зарайск_листалка.mp4»: левая и правая страница каждого разворота (номера файлов 01…34)
const ORDER = [13,11, 9,7, 1,4, 8,10, 3,5, 6,2, 14,12, 15,16, 17,18, 19,20, 21,22, 23,24, 25,26, 27,28, 29,30, 31,32, 33,34];
const pages = ORDER.map((n) => p0[n - 1]);

const r = createProject(profile, { id: 'zarajsk-video-2026', title: 'Осенний Зарайск', name: 'Осенний Зарайск', layer: 'none', spreads: 17, gutterMm: 1.5, marginMm: 0, now: NOW });
if (!r.ok) throw new Error(r.message);
let p = r.project;
const spreads = pages.length / 2;
for (let i = 0; i < spreads; i++) {
  let x = chooseLayout(p, profile, i, 'two-pages', NOW); if (!x.ok) throw new Error(x.message); p = x.project;
  const cells = p.spreads[i].grid.cells.slice().sort((a, b) => a.c - b.c);
  for (let k = 0; k < 2; k++) { x = placePhoto(p, i, cells[k].id, pages[i * 2 + k].id, NOW); if (!x.ok) throw new Error(x.message); p = x.project; }
}
const c = setReadyCover(p, cover.id); if (!c.ok) throw new Error(c.message); p = c.project;
p.photos = meta;
p.updatedAt = NOW;
const v = validateProject(p, profile);
if (!v.ok) throw new Error(JSON.stringify(v.errors.slice(0, 5)));
writeFileSync(join(dir, 'zarajsk-video.fotokniga.json'), serialize(p));
writeFileSync(join(dir, MANIFEST), JSON.stringify(buildManifest('zarajsk-video.fotokniga.json', meta.map((m) => ({ id: m.id, file: `photos/${m.name}` }))), null, 1));
console.log('ok', { spreads: p.spreads.length, photos: p.photos.length, spine: p.cover.spineMm, gutter: p.book.gutterMm, template: p.cover.template });
