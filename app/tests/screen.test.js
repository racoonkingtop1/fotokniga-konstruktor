// §60: классы экрана, масштаб, настройка «Размер интерфейса»
import test from 'node:test';
import assert from 'node:assert/strict';
import { canFoldProps, sizeClass, autoK, uiK, screenOf, canFoldLeft, splitLayout, sanitize, load, save, savestateCut, KEY, NARROW } from '../src/core/screen.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };

test('классы по ширине: границы 600, 1040, 1440, 1920', () => {
  const at = (w) => sizeClass(w, 900);
  assert.equal(at(320), 's'); assert.equal(at(599), 's');
  assert.equal(at(600), 'm'); assert.equal(at(1040), 'm');
  assert.equal(at(1041), 'l'); assert.equal(at(1439), 'l');
  assert.equal(at(1440), 'xl'); assert.equal(at(1919), 'xl');
  assert.equal(at(1920), 'xxl');
});

test('низкий экран: высота ≤500 при любой ширине', () => {
  assert.equal(sizeClass(844, 390), 'low');
  assert.equal(sizeClass(1280, 500), 'low');
  assert.equal(sizeClass(844, 501), 'm');
});

test('масштаб: до 1920 единица, дальше k = ширина/1920, не больше 2,5', () => {
  assert.equal(autoK(1919), 1);
  assert.equal(autoK(1920), 1);
  assert.equal(autoK(3840), 2);
  assert.equal(autoK(7680), 2.5);
  assert.equal(autoK(2560), 1.33);
});

test('«Крупный» и «ТВ» умножают масштаб и не действуют на ширине до 1040', () => {
  assert.equal(uiK(390, 'tv'), 1);
  assert.equal(uiK(1040, 'large'), 1);
  assert.equal(uiK(1920, 'large'), 1.25);
  assert.equal(uiK(1920, 'tv'), 1.5);
  assert.equal(uiK(3840, 'tv'), 3);
  assert.equal(uiK(1920, 'неизвестно'), 1);
});

test('экран: класс считается по эффективной ширине', () => {
  const tv = screenOf(1920, 1080, 'tv');
  assert.equal(tv.k, 1.5); assert.equal(tv.w, 1280); assert.equal(tv.h, 720);
  assert.equal(tv.cls, 'l'); assert.equal(tv.tv, true); assert.equal(tv.narrow, false);
  const k4 = screenOf(3840, 2160, 'auto');
  assert.equal(k4.cls, 'xxl'); assert.equal(k4.w, 1920); assert.equal(k4.tv, false);
  const ph = screenOf(390, 844, 'tv');
  assert.equal(ph.k, 1); assert.equal(ph.cls, 's'); assert.equal(ph.narrow, true); assert.equal(ph.tv, false);
  assert.equal(screenOf(NARROW, 700).narrow, true);
  assert.equal(screenOf(NARROW + 1, 700).narrow, false);
});

test('свёртка левой панели: M альбомно и L; на XL и на телефоне нет', () => {
  assert.equal(canFoldLeft(screenOf(1024, 768)), true);
  assert.equal(canFoldLeft(screenOf(768, 1024)), false);
  assert.equal(canFoldLeft(screenOf(1100, 760)), true);
  assert.equal(canFoldLeft(screenOf(1600, 900)), false);
  assert.equal(canFoldLeft(screenOf(844, 390)), false);
});

test('постоянная левая панель на узком экране: только планшет альбомно', () => {
  assert.equal(splitLayout(screenOf(1024, 768)), true);
  assert.equal(splitLayout(screenOf(768, 1024)), false);
  assert.equal(splitLayout(screenOf(844, 390)), false);
  assert.equal(splitLayout(screenOf(1100, 760)), false);
});

test('сохранённое: мусор отбрасывается, умолчания не пишутся', () => {
  assert.deepEqual(sanitize(null), { size: 'auto', leftMin: false, propsMin: false });
  assert.deepEqual(sanitize({ size: 'huge', leftMin: 'yes' }), { size: 'auto', leftMin: false, propsMin: false });
  assert.deepEqual(sanitize({ size: 'tv', leftMin: true }), { size: 'tv', leftMin: true, propsMin: false });
  const m = mem();
  assert.equal(save(m, { size: 'auto', leftMin: false, propsMin: false }), true);
  assert.equal(m.m.has(KEY), false);
  save(m, { size: 'large', leftMin: false });
  assert.equal(m.m.get(KEY), '{"size":"large"}');
  assert.deepEqual(load(m), { size: 'large', leftMin: false, propsMin: false });
  m.setItem(KEY, '{нет');
  assert.deepEqual(load(m), { size: 'auto', leftMin: false, propsMin: false });
});

test('нет хранилища: чтение даёт умолчания, запись сообщает об отказе', () => {
  const dead = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  assert.deepEqual(load(dead), { size: 'auto', leftMin: false, propsMin: false });
  assert.equal(save(dead, { size: 'tv' }), false);
});

test('плашка «Сохранено…» скрывается только когда не помещается', () => {
  assert.equal(savestateCut(180, 200), false);
  assert.equal(savestateCut(200, 200), false);
  assert.equal(savestateCut(260, 200), true);
});

test('правая панель сворачивается на L до 1279; на XL и узком экране нет', () => {
  assert.equal(canFoldProps(screenOf(1100, 760)), true);
  assert.equal(canFoldProps(screenOf(1279, 760)), true);
  assert.equal(canFoldProps(screenOf(1300, 760)), false);
  assert.equal(canFoldProps(screenOf(1024, 768)), false);
  assert.equal(sanitize({ propsMin: true }).propsMin, true);
});

test('перебор фокуса стрелками: ближайший в направлении, поперечное смещение дороже', async () => {
  const { nextFocus } = await import('../src/core/screen.js');
  const items = [
    { id: 'rail', x: 0, y: 100, w: 40, h: 40 },
    { id: 'cell', x: 100, y: 100, w: 200, h: 100 },
    { id: 'film', x: 100, y: 400, w: 60, h: 60 },
    { id: 'props', x: 400, y: 100, w: 100, h: 40 },
    { id: 'far', x: 400, y: 300, w: 40, h: 40 },
  ];
  assert.equal(nextFocus(items, 'rail', 'right'), 'cell');
  assert.equal(nextFocus(items, 'cell', 'right'), 'props');
  assert.equal(nextFocus(items, 'cell', 'down'), 'film');
  assert.equal(nextFocus(items, 'props', 'left'), 'cell');
  assert.equal(nextFocus(items, 'rail', 'left'), null);
  assert.equal(nextFocus(items, 'нет', 'up'), null);
});
