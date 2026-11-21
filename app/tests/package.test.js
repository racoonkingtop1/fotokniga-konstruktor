import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  bookPhotoIds, packedName, planPackage, packageFolderName, buildManifest, safePhotoPath, readManifest, parseBookHash,
  bookDirUrl, mbText, pathOfKey, MANIFEST, README, MSG, MAX_PACKAGE_PHOTOS,
} from '../src/core/package.js';
import { writePackage, openPackageDir, openPackageHttp, loadPackage } from '../src/ui/share.js';
import { openText } from '../src/core/savefile.js';
import { profileFor } from '../src/core/profile.js';

const here = dirname(fileURLToPath(import.meta.url));
const demo = join(here, '../demo/zarajsk-hq');

const proj = (spreadPhotos, cover = {}) => ({
  name: 'Книга', title: 'Книга',
  cover: { slots: cover },
  spreads: spreadPhotos.map((ph) => ({ grid: { cells: ph.map((id) => ({ content: id == null ? undefined : { photo: id } })) } })),
});

test('состав: обложка первой, затем развороты, повторы один раз', () => {
  const p = proj([['a|1|x', 'b|1|y'], ['a|1|x', null, 'c|1|z']], { full: { photo: 'cov|1|q' } });
  assert.deepEqual(bookPhotoIds(p), ['cov|1|q', 'a|1|x', 'b|1|y', 'c|1|z']);
});

test('имена внутри пакета: номера с нулями, расширение исходное, чужое → jpg', () => {
  assert.equal(packedName(1, 'IMG.JPG'), 'photos/001.jpg');
  assert.equal(packedName(12, 'a.png'), 'photos/012.png');
  assert.equal(packedName(3, 'a.webp'), 'photos/003.webp');
  assert.equal(packedName(4, 'a.bmp'), 'photos/004.jpg');
  assert.equal(packedName(5, 'noext'), 'photos/005.jpg');
});

test('план пакета: найденные идут в состав, ненайденные считаются отдельно', () => {
  const p = proj([['a|1|x', 'b|2|y', 'c|3|z']]);
  const metas = { 'a|1|x': { name: 'A.jpg', size: 1000 }, 'b|2|y': { name: 'B.png', size: 2000 } };
  const plan = planPackage(p, (id) => id !== 'c|3|z', (id) => metas[id]);
  assert.deepEqual(plan.entries.map((e) => e.file), ['photos/001.jpg', 'photos/002.png']);
  assert.deepEqual(plan.missing, ['c|3|z']);
  assert.equal(plan.bytes, 3000 + 1024);
  assert.equal(plan.spreads, 1);
});

test('имя папки: _книга, при конфликте _2, _3; существующая не затрагивается', () => {
  assert.equal(packageFolderName('Осенний Зарайск', []), 'Осенний_Зарайск_книга');
  assert.equal(packageFolderName('Осенний Зарайск', ['Осенний_Зарайск_книга']), 'Осенний_Зарайск_книга_2');
  assert.equal(packageFolderName('Осенний Зарайск', ['осенний_зарайск_книга', 'Осенний_Зарайск_книга_2']), 'Осенний_Зарайск_книга_3');
  assert.equal(packageFolderName('', []), 'Фотокнига_книга');
  assert.equal(packageFolderName('a/b:c', []), 'a_b_c_книга');
});

test('пути: только photos/<имя>', () => {
  for (const ok of ['photos/001.jpg', 'photos/Моё фото.png']) assert.equal(safePhotoPath(ok), true, ok);
  for (const bad of ['../x.jpg', 'photos/../x.jpg', '/photos/1.jpg', 'photos\\1.jpg', 'C:/x.jpg', 'photos/a/b.jpg', 'photos/', 'photos/.hidden', 'photos/..', 'x/001.jpg', '', null, 5, 'photos/a\u0000.jpg', 'photos/a:b.jpg']) assert.equal(safePhotoPath(bad), false, String(bad));
});

const good = () => ({ kind: 'fotokniga-package', v: 1, book: 'k.fotokniga.json', photos: { 'a|1|x': 'photos/001.jpg' } });

test('манифест: хороший принимается', () => {
  const r = readManifest(JSON.stringify(good()));
  assert.equal(r.ok, true);
  assert.deepEqual(r.manifest.photos, { 'a|1|x': 'photos/001.jpg' });
});

test('манифест: отказы с понятными текстами', () => {
  const t = (o) => readManifest(typeof o === 'string' ? o : JSON.stringify(o));
  assert.equal(t('{{{').why, 'json');
  assert.match(t('{{{').message, /пакет\.json не читается/);
  assert.equal(t({ ...good(), kind: 'x' }).why, 'kind');
  assert.match(t({ ...good(), kind: 'x' }).message, /Это не пакет книги/);
  assert.equal(t('[]').why, 'kind');
  assert.equal(t('null').why, 'kind');
  assert.equal(t({ ...good(), v: 0 }).why, 'broken');
  assert.equal(t({ ...good(), v: '1' }).why, 'broken');
  assert.match(t({ ...good(), v: 2 }).message, /более новой/);
  assert.equal(t({ ...good(), photos: [] }).why, 'broken');
  assert.equal(t({ ...good(), photos: null }).why, 'broken');
  for (const book of ['../k.fotokniga.json', 'a/k.fotokniga.json', 'k.json', '', 7, 'C:\\k.fotokniga.json']) {
    const r = t({ ...good(), book });
    assert.equal(r.ok, false, String(book));
    assert.equal(r.why, 'path');
    assert.match(r.message, /недопустимый путь/);
  }
  for (const path of ['../a.jpg', 'photos/../../a.jpg', '/etc/passwd', 'photos\\a.jpg', 'c:/a.jpg']) {
    const r = t({ ...good(), photos: { 'a|1|x': path } });
    assert.equal(r.why, 'path', path);
  }
});

test('манифест: не больше 500 фото', () => {
  const many = (n) => ({ ...good(), photos: Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}|1|x`, `photos/${i}.jpg`])) });
  assert.equal(readManifest(JSON.stringify(many(MAX_PACKAGE_PHOTOS))).ok, true);
  const r = readManifest(JSON.stringify(many(MAX_PACKAGE_PHOTOS + 1)));
  assert.equal(r.ok, false);
  assert.match(r.message, /больше 500/);
});

test('манифест: чужие поля отбрасываются, прототип не загрязняется', () => {
  const r = readManifest('{"kind":"fotokniga-package","v":1,"book":"k.fotokniga.json","photos":{"__proto__":"photos/1.jpg","a|1|x":"photos/2.jpg"},"evil":1}');
  assert.equal(r.ok, true);
  assert.equal('evil' in r.manifest, false);
  assert.equal({}.polluted, undefined);
});

test('сборка манифеста и ключ → путь', () => {
  const m = buildManifest('k.fotokniga.json', [{ id: 'a|1|x', file: 'photos/001.jpg' }]);
  assert.equal(readManifest(JSON.stringify(m)).ok, true);
  assert.equal(pathOfKey('dir/a|b.jpg|10|abcd'), 'dir/a|b.jpg');
  assert.equal(pathOfKey('zarajsk-hq/01.jpg|128938|ac0e'), 'zarajsk-hq/01.jpg');
});

test('#book=: допустимые имена, чужие значения отклоняются без сети', () => {
  assert.equal(parseBookHash(''), null);
  assert.equal(parseBookHash('#j=abc'), null);
  assert.deepEqual(parseBookHash('#book=zarajsk-hq'), { name: 'zarajsk-hq' });
  assert.deepEqual(parseBookHash('book=a-1'), { name: 'a-1' });
  for (const bad of ['#book=', '#book=../x', '#book=Zarajsk', '#book=a/b', '#book=a.b', `#book=${'a'.repeat(41)}`, '#book=http://evil/x', '#book=%2e%2e', '#book=a b']) {
    assert.deepEqual(parseBookHash(bad), { bad: true }, bad);
  }
  assert.deepEqual(parseBookHash(`#book=${'a'.repeat(40)}`), { name: 'a'.repeat(40) });
  assert.equal(bookDirUrl('zarajsk-hq', 'http://h/app/index.html#x'), 'http://h/app/demo/zarajsk-hq/');
});

test('вес: МБ с запятой', () => {
  assert.equal(mbText(1024 * 1024 * 48.2), '48,2 МБ');
  assert.equal(mbText(1024 * 1024 * 3.04), '3 МБ'.replace('3', '3,0'));
});

/* ---------- запись и чтение через поддельные папки ---------- */
function memDir(name = 'root', log = []) {
  const files = new Map();
  const dirs = new Map();
  const d = {
    kind: 'directory', name, files, dirs, log,
    async *entries() { for (const k of [...dirs.keys(), ...files.keys()]) yield [k, dirs.get(k) ?? files.get(k)]; },
    async getDirectoryHandle(n, o) { if (!dirs.has(n)) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); dirs.set(n, memDir(n, log)); } return dirs.get(n); },
    async getFileHandle(n, o) {
      if (!files.has(n)) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); files.set(n, { kind: 'file', name: n, data: null }); }
      const f = files.get(n);
      return {
        name: n,
        async getFile() { return new File([f.data ?? ''], n); },
        async createWritable() {
          return {
            async write(x) { if (log.failOn === n) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); f.data = x; log.push(`write ${n}`); },
            async close() {}, async abort() {},
          };
        },
      };
    },
    async removeEntry(n) { dirs.delete(n); files.delete(n); log.push(`remove ${n}`); },
  };
  return d;
}

const mkFile = (name, text = 'x') => new File([text], name);
const planOf = (n) => ({ entries: Array.from({ length: n }, (_, i) => ({ id: `p${i}|1|h`, file: `photos/${String(i + 1).padStart(3, '0')}.jpg`, name: `IMG_${i}.jpg`, size: 1 })), missing: [], bytes: n, spreads: 1 });
const fileOf = (id) => mkFile(`${id}.jpg`, 'data');

test('запись: порядок фото → книга → манифест → прочти меня; манифест последним из данных', async () => {
  const parent = memDir();
  const r = await writePackage({ parent, rawName: 'Моя книга', project: { a: 1 }, plan: planOf(3), fileOf, stopped: () => false });
  assert.equal(r.ok, true);
  assert.equal(r.folder, 'Моя_книга_книга');
  assert.equal(r.photos, 3);
  const order = parent.log.filter((l) => l.startsWith('write ')).map((l) => l.slice(6));
  assert.deepEqual(order, ['001.jpg', '002.jpg', '003.jpg', 'Моя_книга.fotokniga.json', MANIFEST, README]);
  const dir = parent.dirs.get(r.folder);
  const m = readManifest(await new Blob([dir.files.get(MANIFEST).data]).text());
  assert.equal(m.ok, true);
  assert.equal(Object.keys(m.manifest.photos).length, 3);
});

test('запись: существующая папка не трогается, новая получает номер', async () => {
  const parent = memDir();
  await parent.getDirectoryHandle('Книга_книга', { create: true });
  parent.dirs.get('Книга_книга').files.set('чужой.txt', { data: 'мой' });
  const r = await writePackage({ parent, rawName: 'Книга', project: {}, plan: planOf(1), fileOf, stopped: () => false });
  assert.equal(r.folder, 'Книга_книга_2');
  assert.equal(parent.dirs.get('Книга_книга').files.get('чужой.txt').data, 'мой');
});

test('запись: остановка удаляет созданную папку', async () => {
  const parent = memDir();
  let n = 0;
  const r = await writePackage({ parent, rawName: 'К', project: {}, plan: planOf(5), fileOf, onProgress: () => { n++; }, stopped: () => n >= 2 });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'stopped');
  assert.equal(r.removed, true);
  assert.equal(parent.dirs.size, 0);
});

test('запись: нет места → папка удалена, видно сколько записано', async () => {
  const parent = memDir();
  parent.log.failOn = '003.jpg';
  const r = await writePackage({ parent, rawName: 'К', project: {}, plan: planOf(5), fileOf, stopped: () => false });
  assert.equal(r.code, 'space');
  assert.equal(r.done, 2);
  assert.equal(r.removed, true);
  assert.equal(parent.dirs.size, 0);
  assert.equal(parent.log.some((l) => l.includes(MANIFEST)), false);
});

test('запись: файл не читается → остановка, папка не создана', async () => {
  const parent = memDir();
  const bad = { slice: () => ({ arrayBuffer: () => Promise.reject(new Error('gone')) }) };
  const r = await writePackage({ parent, rawName: 'К', project: {}, plan: planOf(2), fileOf: (id) => (id === 'p1|1|h' ? bad : fileOf(id)), stopped: () => false });
  assert.equal(r.code, 'read');
  assert.match(r.message, /Не удалось прочитать фото IMG_1\.jpg/);
  assert.equal(parent.dirs.size, 0);
});

test('запись: нет доступа при создании папки', async () => {
  const parent = memDir();
  parent.getDirectoryHandle = async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); };
  const r = await writePackage({ parent, rawName: 'К', project: {}, plan: planOf(1), fileOf, stopped: () => false });
  assert.equal(r.code, 'access');
  assert.equal(r.message, MSG.noAccess);
});

test('чтение папки: не пакет, нехороший манифест, хороший', async () => {
  const empty = memDir();
  const a = await openPackageDir(empty);
  assert.equal(a.ok, false); assert.equal(a.code, 'kind');
  const d = memDir();
  d.files.set(MANIFEST, { data: JSON.stringify({ ...good(), photos: { 'a|1|x': '../x.jpg' } }) });
  const b = await openPackageDir(d);
  assert.equal(b.code, 'path');
  d.files.set(MANIFEST, { data: JSON.stringify(good()) });
  const c = await openPackageDir(d);
  assert.equal(c.ok, true);
  assert.equal(await c.readPhoto('photos/001.jpg'), null);
});

/* ---------- чтение с сайта ---------- */
const resp = (status, body = '') => ({ status, ok: status >= 200 && status < 300, text: async () => body, blob: async () => new Blob([body]) });

test('ссылка: нет пакета → «Такой готовой книги нет»; сеть → сообщение о соединении; сервер 500 → то же', async () => {
  const a = await openPackageHttp('nope', 'http://h/app/index.html', async () => resp(404));
  assert.equal(a.ok, false); assert.equal(a.message, MSG.noBook);
  const b = await openPackageHttp('x', 'http://h/app/index.html', async () => { throw new TypeError('failed'); });
  assert.equal(b.message, MSG.network);
  const c = await openPackageHttp('x', 'http://h/app/index.html', async () => resp(500));
  assert.equal(c.message, MSG.network);
  const d = await openPackageHttp('x', 'http://h/app/index.html', async () => resp(200, '{"kind":"other"}'));
  assert.equal(d.message, MSG.noBook);
});

test('ссылка: адреса собираются только в demo/<имя>/', async () => {
  const urls = [];
  const f = async (u) => { urls.push(u); return u.endsWith(encodeURIComponent(MANIFEST)) ? resp(200, JSON.stringify(good())) : resp(404); };
  const s = await openPackageHttp('zarajsk-hq', 'http://h/app/index.html', f);
  assert.equal(s.ok, true);
  await s.readPhoto('photos/001.jpg');
  assert.ok(urls.every((u) => u.startsWith('http://h/app/demo/zarajsk-hq/')));
  assert.ok(urls.at(-1).endsWith('/photos/001.jpg'));
});

/* ---------- готовый пакет «Осенний Зарайск» ---------- */
test('demo/zarajsk-hq: манифест согласован с книгой и файлами', async () => {
  const text = readFileSync(join(demo, MANIFEST), 'utf8');
  const m = readManifest(text);
  assert.equal(m.ok, true, m.message);
  const book = readFileSync(join(demo, m.manifest.book), 'utf8');
  const catalog = JSON.parse(readFileSync(join(here, '../../profile/formats.json'), 'utf8'));
  const o = openText(book, (f) => profileFor(catalog, f));
  assert.equal(o.ok, true, o.message);
  const ids = bookPhotoIds(o.project);
  assert.equal(ids.length, 35);
  assert.equal(Object.keys(m.manifest.photos).length, 35);
  for (const id of ids) {
    const rel = m.manifest.photos[id];
    assert.ok(rel, `нет в манифесте: ${id}`);
    const f = join(demo, rel);
    assert.ok(existsSync(f), rel);
    const buf = readFileSync(f);
    const [, size, hash] = [0, ...id.split('|').slice(-2)];
    assert.equal(String(buf.length), size, rel);
    assert.equal(createHash('sha256').update(buf.subarray(0, 65536)).digest('hex').slice(0, 16), hash, rel);
  }
  assert.equal(readdirSync(join(demo, 'photos')).length, 35);
});

test('loadPackage: книга и фото читаются целиком, имена из книги; сбой чтения ничего не открывает', async () => {
  const text = readFileSync(join(demo, MANIFEST), 'utf8');
  const mf = readManifest(text).manifest;
  const catalog = JSON.parse(readFileSync(join(here, '../../profile/formats.json'), 'utf8'));
  const profile = (f) => profileFor(catalog, f);
  const src = {
    manifest: mf,
    readBook: async () => readFileSync(join(demo, mf.book), 'utf8'),
    readPhoto: async (p) => new File([readFileSync(join(demo, p))], p.split('/').pop()),
  };
  const seen = [];
  const lib = { add: async (list, known, cb) => { seen.push(...list); list.forEach((_, i) => cb?.(i + 1, list.length)); return { added: list.map((x) => ({ id: `${x.path}|k`, name: x.file.name })), counts: {} }; } };
  const r = await loadPackage(src, { lib, known: new Set(), profile });
  assert.equal(r.ok, true);
  assert.equal(seen.length, 35);
  assert.ok(seen.every((x) => x.path.startsWith('zarajsk-hq/')), 'путь берётся из книги');
  assert.equal(r.project.title, 'Осенний Зарайск (улучшенные фото)');
  const broken = await loadPackage({ ...src, net: true, readPhoto: async () => { throw new Error('net'); } }, { lib, known: new Set(), profile });
  assert.equal(broken.ok, false);
  assert.equal(broken.message, MSG.network);
  const missing = await loadPackage({ ...src, readPhoto: async () => null }, { lib, known: new Set(), profile });
  assert.equal(missing.ok, true);
  assert.equal(missing.added.length, 0);
  const bad = await loadPackage({ ...src, readBook: async () => '{"app":' }, { lib, known: new Set(), profile });
  assert.equal(bad.ok, false);
  assert.match(bad.message, /^Пакет повреждён: /);
  // Ключи всех фото книги из манифеста: по ним экран возвращает фото, которые браузер уже знает (они в added не попадают).
  assert.deepEqual(r.ids, Object.keys(mf.photos));
  const dupes = await loadPackage(src, { lib: { add: async () => ({ added: [], counts: { dupes: 35 } }) }, known: new Set(), profile });
  assert.equal(dupes.added.length, 0);
  assert.equal(dupes.ids.length, 35);
});

test('loadPackage: фото, добавленные в photos вручную, попадают в список; сбой такого файла не отменяет открытие', async () => {
  const mf = readManifest(readFileSync(join(demo, MANIFEST), 'utf8')).manifest;
  const catalog = JSON.parse(readFileSync(join(here, '../../profile/formats.json'), 'utf8'));
  const profile = (f) => profileFor(catalog, f);
  const manifestNames = Object.values(mf.photos).map((p) => p.split('/').pop());
  const extras = ['new2.jpg', 'new10.jpg', '.hidden.jpg', 'notes.txt', 'broken.jpg', ...manifestNames.slice(0, 1)];
  const src = {
    manifest: mf,
    readBook: async () => readFileSync(join(demo, mf.book), 'utf8'),
    listPhotos: async () => extras,
    readPhoto: async (p) => (p.endsWith('broken.jpg') ? null : new File([new Uint8Array([1])], p.split('/').pop())),
  };
  const calls = [];
  const lib = { add: async (list) => { calls.push(list.map((x) => x.path)); return { added: list.map((x) => ({ id: `${x.path}|k`, name: x.file.name })), counts: {} }; } };
  const r = await loadPackage(src, { lib, known: new Set(), profile });
  assert.equal(r.ok, true);
  assert.deepEqual(calls[1], ['photos/new2.jpg', 'photos/new10.jpg'], 'алфавит с числами; скрытые, не фото и манифестные пропущены');
  assert.deepEqual(r.extra, { added: 2, failed: 1 }, 'не читающийся файл считается в failed');
  assert.equal(r.added.length, 37);
  const noList = await loadPackage({ ...src, listPhotos: undefined }, { lib, known: new Set(), profile });
  assert.deepEqual(noList.extra, { added: 0, failed: 0 }, 'источник без списка (ссылка) ничего не добавляет');
  const lost = await loadPackage({ ...src, listPhotos: async () => { throw new Error('x'); } }, { lib, known: new Set(), profile });
  assert.equal(lost.ok, true);
  assert.deepEqual(lost.extra, { added: 0, failed: 0 });
});

test('чтение папки: listPhotos отдаёт только файлы из photos', async () => {
  const d = memDir();
  d.files.set(MANIFEST, { data: JSON.stringify(good()) });
  const src = await openPackageDir(d);
  assert.deepEqual(await src.listPhotos(), [], 'нет папки photos → пусто');
});
