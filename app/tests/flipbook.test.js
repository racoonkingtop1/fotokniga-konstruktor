import test from 'node:test';
import assert from 'node:assert/strict';
import { profileOf, near } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { coverZones } from '../src/core/profile.js';
import {
  bookGeometry, positionLabel, leafPlan, pageRect, boardRect, textureHeight, normalizeSettings,
  videoSeconds, videoFrames, positionAt, videoMB, videoInfo, videoName,
} from '../src/core/flipbook.js';

const NOW = '2026-11-12T10:00:00Z';
const book = (fmt, spreads = 16, layer = 'none') => { const p = profileOf(fmt); return { p, project: createProject(p, { now: NOW, spreads, layer }).project }; };

test('геометрия повторяет формат: 30×20 альбомная, 30×30 квадрат, 21×30 вертикальная', () => {
  const g20 = bookGeometry(...Object.values(book('30x20')));
  const g30 = bookGeometry(...Object.values(book('30x30')));
  const g21 = bookGeometry(...Object.values(book('21x30')));
  assert.ok(near(g20.aspect, 1.5));
  assert.ok(near(g30.aspect, 1));
  assert.ok(near(g21.aspect, 0.7));
  assert.equal(g20.leaves, 17);
});

test('картон обложки чуть больше страницы и считается по зонам обложки', () => {
  const { p, project } = book('30x20');
  const g = bookGeometry(p, project);
  const z = coverZones(p, project.cover.spineMm);
  assert.ok(near(g.front.w, (z.front[1] - z.front[0]) / 200));
  assert.ok(near(g.front.h, (240 - 2 * 18.5) / 200));
  assert.ok(g.front.w > g.aspect && g.front.h > 1);
  assert.ok(near(g.front.w, g.back.w));
});

test('толщина блока = корешок / высота страницы; книга на 40 разворотов толще книги на 8', () => {
  const a = book('30x20', 8);
  const b = book('30x20', 40);
  const ga = bookGeometry(a.p, a.project);
  const gb = bookGeometry(b.p, b.project);
  assert.ok(near(ga.thickness, 8 / 200));
  assert.ok(near(gb.thickness, 26 / 200));
  assert.ok(gb.thickness > ga.thickness);
  assert.ok(gb.dz * gb.leaves > ga.dz * ga.leaves);
});

test('подписи положений: Обложка, Разворот s из N, Оборот', () => {
  assert.equal(positionLabel(0, 16), 'Обложка');
  assert.equal(positionLabel(3, 16), 'Разворот 3 из 16');
  assert.equal(positionLabel(16, 16), 'Разворот 16 из 16');
  assert.equal(positionLabel(17, 16), 'Оборот');
  assert.equal(positionLabel(2, 1), 'Оборот');
});

test('листы: N+1; первый — лицевая обложка, последний — задняя; между разворотами s и s+1 правая и левая страницы', () => {
  const l = leafPlan(3);
  assert.equal(l.length, 4);
  assert.deepEqual(l[0].front, { cover: 'front' });
  assert.deepEqual(l[0].back, { inner: 'front', page: { spread: 0, side: 'left' } });
  assert.deepEqual(l[1].front, { spread: 0, side: 'right' });
  assert.deepEqual(l[1].back, { spread: 1, side: 'left' });
  assert.deepEqual(l[2].front, { spread: 1, side: 'right' });
  assert.deepEqual(l[2].back, { spread: 2, side: 'left' });
  assert.deepEqual(l[3].front, { inner: 'back', page: { spread: 2, side: 'right' } });
  assert.deepEqual(l[3].back, { cover: 'back' });
});

test('книга в один разворот: два листа (лицевая и задняя обложки), положений 0…2', () => {
  const l = leafPlan(1);
  assert.equal(l.length, 2);
  assert.deepEqual(l[0].back.page, { spread: 0, side: 'left' });
  assert.deepEqual(l[1].front.page, { spread: 0, side: 'right' });
});

test('каждая страница каждого разворота попадает на один лист ровно один раз', () => {
  for (const n of [1, 2, 7, 16, 40]) {
    const seen = new Set();
    for (const leaf of leafPlan(n)) {
      for (const face of [leaf.front, leaf.back]) {
        const pg = face.page ?? face;
        if (pg.spread === undefined) continue;
        const key = `${pg.spread}${pg.side}`;
        assert.ok(!seen.has(key), `${n}: повтор ${key}`);
        seen.add(key);
      }
    }
    assert.equal(seen.size, 2 * n, `N=${n}`);
  }
});

test('куски файлов: страницы разворота без вылета, картон обложки без верхнего и нижнего загиба', () => {
  const p = profileOf('30x30');
  const l = pageRect(p, 'left');
  const r = pageRect(p, 'right');
  assert.deepEqual(l, { x: 3, y: 4, w: 297, h: 297 });
  assert.deepEqual(r, { x: 300, y: 4, w: 297, h: 297 });
  const z = coverZones(p, 12);
  const f = boardRect(z, 'front');
  assert.equal(f.y, 13.5);
  assert.equal(f.h, 330 - 27);
  assert.ok(near(f.x, z.front[0]) && near(f.x + f.w, z.front[1]));
});

test('высота текстур по бюджету: значения из логики §19.4', () => {
  assert.equal(textureHeight(16, 1.5), 1217);
  assert.equal(textureHeight(40, 1.5), 797);
  assert.equal(textureHeight(40, 1), 976);
  assert.equal(textureHeight(1, 1), 1400);
  assert.equal(textureHeight(40, 1.5, { shrink: 1 }), 512);   // не ниже 512
  assert.equal(textureHeight(16, 1.5, { shrink: 1 }), 609);
  for (const n of [1, 8, 16, 30, 40]) {
    for (const a of [1.5, 1, 0.7]) {
      const h = textureHeight(n, a);
      assert.ok(h >= 512 && h <= 1400);
      assert.ok((2 * n + 4) * a * h * h <= 80e6 * 1.01 || h === 512, `N=${n} a=${a}`);
    }
  }
});

test('параметры: по умолчанию 1,5 / 1,4 / 1920×1080 / 30; мусор заменяется, пределы держатся', () => {
  assert.deepEqual(normalizeSettings(), { hold: 1.5, dur: 1.4, res: '1920x1080', fps: 30 });
  assert.deepEqual(normalizeSettings({ hold: '2,5', dur: '9', res: '1x1', fps: 25 }), { hold: 2.5, dur: 5, res: '1920x1080', fps: 30 });
  assert.equal(normalizeSettings({ hold: -3 }).hold, 0);
  assert.equal(normalizeSettings({ hold: 99 }).hold, 30);
  assert.equal(normalizeSettings({ dur: 0.1 }).dur, 0.4);
  assert.equal(normalizeSettings({ fps: 60, res: '1280x720' }).fps, 60);
  assert.equal(normalizeSettings({ hold: 'abc' }).hold, 1.5);
  assert.equal(normalizeSettings({}, { reducedMotion: true }).dur, 0.4);
});

test('видео: длительность = пауза + (N+1) × (листание + пауза); для 16 разворотов 50,8 с', () => {
  assert.ok(near(videoSeconds(16, 1.5, 1.4), 50.8, 1e-9));
  assert.equal(videoFrames(16, 1.5, 1.4, 30), 1524);
  assert.equal(videoFrames(16, 1.5, 1.4, 60), 3048);
  assert.equal(videoInfo(16, normalizeSettings()), 'Длительность ≈ 50,8 с, вес примерно 21 МБ');
});

test('вес видео: растёт с размером кадра и частотой', () => {
  const s = normalizeSettings({ res: '1280x720' });
  const a = videoMB(16, s);
  assert.ok(videoMB(16, { ...s, res: '1920x1080' }) > a * 2.2);
  assert.ok(videoMB(16, { ...s, fps: 60 }) > a);
  assert.ok(videoMB(40, s) > a);
});

test('положение в момент t: пауза, затем лист за листом, в конце оборот', () => {
  const n = 3;
  assert.equal(positionAt(0, n, 1.5, 1.4), 0);
  assert.equal(positionAt(1.4, n, 1.5, 1.4), 0);
  assert.ok(near(positionAt(1.5 + 0.7, n, 1.5, 1.4), 0.5));
  assert.equal(positionAt(1.5 + 1.4, n, 1.5, 1.4), 1);
  assert.equal(positionAt(1.5 + 1.4 + 1.0, n, 1.5, 1.4), 1);
  assert.ok(near(positionAt(1.5 + 2.9 + 0.7, n, 1.5, 1.4), 1.5));
  assert.equal(positionAt(videoSeconds(n, 1.5, 1.4), n, 1.5, 1.4), n + 1);
  assert.equal(positionAt(1000, n, 1.5, 1.4), n + 1);
  assert.equal(positionAt(5, n, 0, 1), 5 > 4 ? 4 : 5);
});

test('имя видео: «{имя}_листалка.mp4», имя очищается как для печати', () => {
  const p = profileOf();
  assert.equal(videoName('Осенний Зарайск 2026', p), 'Осенний_Зарайск_2026_листалка.mp4');
  assert.match(videoName('a/b:c*?', p), /_листалка\.mp4$/);
  assert.ok(!/[\\/:*?"<>|]/.test(videoName('a/b:c*?', p)));
});
