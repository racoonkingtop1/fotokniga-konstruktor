// Горизонтальная книга «Осенний Зарайск» 30×20 из исходников галереи (до 1920 px): 7 разворотов по 2 горизонтальных фото, готовая обложка. Картинки zarajsk-gor-hq/photos и _dims.json.
// Запуск из папки app: node demo/build_zarajsk_gor_hq.mjs (ЛОГИКА §20)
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
const dir = join(here, 'zarajsk-gor-hq');
const src = dir;
const pdir = join(src, 'photos');
const FOLDER = 'zarajsk-gor-hq';   // как называется папка с фото: «Указать папку» даёт путь «zarajsk-gor-hq/NN.jpg»
const NOW = '2026-11-12T12:00:00.000Z';
const TAKEN = Date.UTC(2026, 9, 30, 18, 0, 0);

const catalog = JSON.parse(readFileSync(join(here, '../../profile/formats.json'), 'utf8'));
const profile = profileFor(catalog, '30x20');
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
// Порядок как в макете maket_gor_v1: по две горизонтали на разворот (слева, справа) по номерам 01…14.
const ORDER = [1,2, 3,4, 5,6, 7,8, 9,10, 11,12, 13,14];
const pages = ORDER.map((n) => p0[n - 1]);

const r = createProject(profile, { id: 'zarajsk-gor-hq-2026', title: 'Осенний Зарайск', name: 'Осенний Зарайск', layer: 'none', spreads: 7, marginMm: 0, now: NOW });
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
writeFileSync(join(dir, 'zarajsk-gor-hq.fotokniga.json'), serialize(p));
writeFileSync(join(dir, MANIFEST), JSON.stringify(buildManifest('zarajsk-gor-hq.fotokniga.json', meta.map((m) => ({ id: m.id, file: `photos/${m.name}` }))), null, 1));
console.log('ok', { spreads: p.spreads.length, photos: p.photos.length, spine: p.cover.spineMm, gutter: p.book.gutterMm, template: p.cover.template });
