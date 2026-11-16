// Свободный поворот фото (ЛОГИКА §44): масштаб без пустых углов, раскладка, качество, содержимое, проверка проекта.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normTilt, tiltMinZoom, tiltExtent, TILT } from '../src/core/tilt.js';
import { cropWindow, photoCommand } from '../src/core/layout.js';
import { effectiveDpi } from '../src/core/quality.js';
import { tiltContent, rotateContent, fitContent } from '../src/core/content.js';
import { validateProject, createProject, SCHEMA } from '../src/core/project.js';
import { near, profile } from './helpers.js';
import { setContent } from '../src/core/grid.js';
import { chooseLayout } from '../src/core/edit.js';

test('угол приводится к −180…+180 и шагу 0,1; нечисло и −0 дают 0', () => {
  assert.equal(normTilt(190), -170); assert.equal(normTilt(-190), 170); assert.equal(normTilt(360), 0); assert.equal(normTilt(12.34), 12.3);
  assert.equal(normTilt(NaN), 0); assert.equal(Object.is(normTilt(-0.01), 0), true);
  assert.deepEqual(TILT, [-180, 180]);
});

test('без наклона масштаб 1; при 90° и 45° растёт, симметричен по знаку', () => {
  assert.equal(tiltMinZoom(3000, 2000, 1.5, 0), 1);
  assert.ok(near(tiltMinZoom(3000, 2000, 1.5, 12), tiltMinZoom(3000, 2000, -1.5 * -1, -12)));
  assert.ok(tiltMinZoom(3000, 2000, 1.5, 45) > tiltMinZoom(3000, 2000, 1.5, 10));
  assert.ok(near(tiltMinZoom(3000, 2000, 1.5, 90), 1.5, 1e-9));   // окно 3000×2000 на боку: 2000 по ширине, 3000 по высоте → 3000/2000
  assert.ok(near(tiltMinZoom(3000, 2000, 1.5, 180), 1));
});

test('рамка после поворота целиком в фото при любом угле, масштабе и положении', () => {
  const pw = 3000; const ph = 2000;
  for (const aspect of [0.5, 1, 1.5, 3]) {
    for (const deg of [-170, -90, -33.3, -5, 0.1, 7, 45, 90, 135, 180]) {
      for (const crop of [{ zoom: 1, cx: 0.5, cy: 0.5 }, { zoom: 2, cx: 0, cy: 0 }, { zoom: 4, cx: 1, cy: 1 }]) {
        const w = cropWindow(pw, ph, aspect, crop, deg);
        const e = tiltExtent(w.w, w.h, deg);
        const cx = w.x + w.w / 2; const cy = w.y + w.h / 2;
        assert.ok(cx - e.w / 2 >= -1e-6 && cx + e.w / 2 <= pw + 1e-6, `x ${aspect} ${deg}`);
        assert.ok(cy - e.h / 2 >= -1e-6 && cy + e.h / 2 <= ph + 1e-6, `y ${aspect} ${deg}`);
        assert.ok(w.zoom >= Math.max(crop.zoom, tiltMinZoom(pw, ph, aspect, deg)) - 1e-9);
        assert.ok(near(w.w / w.h, aspect, 1e-9));
      }
    }
  }
});

test('команда рисования: без наклона как раньше, с наклоном — охватывающий прямоугольник внутри фото, центр у ячейки', () => {
  const photo = { w: 3000, h: 2000 }; const rect = { x: 10, y: 20, w: 150, h: 100 };
  const a = photoCommand(photo, rect, { fit: 'cover', rot: 0 });
  assert.equal('tilt' in a, false); assert.deepEqual(a.dest, rect);
  const b = photoCommand(photo, rect, { fit: 'cover', rot: 0, tilt: 10 });
  assert.equal(b.tilt, 10);
  assert.ok(b.src.x >= -1e-6 && b.src.y >= -1e-6 && b.src.x + b.src.w <= 3000 + 1e-6 && b.src.y + b.src.h <= 2000 + 1e-6);
  assert.ok(near(b.dest.x + b.dest.w / 2, 85) && near(b.dest.y + b.dest.h / 2, 70));
  assert.ok(near(b.dest.w / b.src.w, b.dest.h / b.src.h, 1e-9));   // единый масштаб мм на px
  const c = photoCommand(photo, rect, { fit: 'cover', rot: 90, tilt: -20 });
  assert.ok(c.src.x >= -1e-6 && c.src.x + c.src.w <= 3000 + 1e-6 && c.src.y >= -1e-6 && c.src.y + c.src.h <= 2000 + 1e-6);
  assert.ok(near(c.dest.w / c.src.w, c.dest.h / c.src.h, 1e-9));
  const d = photoCommand(photo, rect, { fit: 'contain', tilt: 20 });
  assert.equal('tilt' in d, false);
});

test('качество: наклон поднимает масштаб и снижает dpi', () => {
  const photo = { w: 3000, h: 2000 }; const cell = { w: 150, h: 100 };
  assert.ok(effectiveDpi(photo, cell, { fit: 'cover', tilt: 15 }) < effectiveDpi(photo, cell, { fit: 'cover' }));
  assert.equal(effectiveDpi(photo, cell, { fit: 'cover', tilt: 0 }), effectiveDpi(photo, cell, { fit: 'cover' }));
  assert.equal(effectiveDpi(photo, cell, { fit: 'contain', tilt: 15 }), effectiveDpi(photo, cell, { fit: 'contain' }));
});

test('содержимое: ноль не пишется, «Целиком» без наклона, поворот на 90° наклон сохраняет', () => {
  const c = { photo: 'a', fit: 'cover', rot: 0 };
  assert.deepEqual(tiltContent(c, 12.34), { ...c, tilt: 12.3 });
  assert.deepEqual(tiltContent({ ...c, tilt: 5 }, 0), c);
  assert.equal(tiltContent({ photo: 'a', fit: 'contain' }, 10).tilt, undefined);
  assert.equal(rotateContent({ ...c, tilt: 7 }).tilt, 7);
  assert.equal(fitContent({ ...c, tilt: 7 }, 'contain').tilt, undefined);
  assert.equal(fitContent({ ...c, tilt: 7 }, 'cover').tilt, 7);
});

test('проект: наклон в диапазоне проходит, вне диапазона или не кратный 0,1 — ошибка; схема 5', () => {
  assert.equal(SCHEMA, 6);
  const p = chooseLayout(createProject(profile, { id: 'p1', now: '2026-10-26T00:00:00Z' }).project, profile, 0, 'four', '2026-10-26T12:00:00Z').project;
  const withTilt = (t) => { const q = structuredClone(p); const g = q.spreads[0].grid; q.spreads[0].grid = setContent(g, g.cells[0].id, { photo: 'a', fit: 'cover', rot: 0, tilt: t }).grid; return q; };
  const bad = (t) => validateProject(withTilt(t), profile).errors.some((e) => e.path.includes('наклон'));
  for (const t of [0, 12.3, -180, 180, -0.1]) assert.equal(bad(t), false, String(t));
  for (const t of [180.1, -181, 12.34, Infinity, '5']) assert.equal(bad(t), true, String(t));
});
