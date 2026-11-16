// Содержимое ячейки с фото: подгонка, поворот, кадр. Каждая функция принимает содержимое и возвращает новое.
// Содержимое: { photo, fit: 'cover' | 'contain', rot: 0|90|180|270, crop?: { zoom 1…4, cx, cy } }.

import { normTilt } from './tilt.js';

export const ZOOM = [1, 4];
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// Поворот на 90° по часовой, цикл 0/90/180/270; кадр сбрасывается на «на всю ячейку».
export function rotateContent(c) {
  const { crop, ...rest } = c;
  return { ...rest, fit: 'cover', rot: ((c.rot ?? 0) + 90) % 360 };
}

// Свободный поворот (§44): −180…+180°, шаг 0,1. Ноль не пишется. В режиме «Целиком» недоступен (возвращается как есть).
export function tiltContent(c, deg) {
  if (c.fit === 'contain') return c;
  const { tilt: _old, ...rest } = c;
  const t = normTilt(deg);
  return t === 0 ? rest : { ...rest, tilt: t };
}

export function fitContent(c, fit) {
  if (fit !== 'cover' && fit !== 'contain') return c;
  const { crop, ...rest } = c;
  if (fit === 'contain') { const { tilt: _t, ...r2 } = rest; return { ...r2, fit }; }
  return { ...c, fit };
}

// Кадр: масштаб 1…4, центр в долях. Масштаб 1 с центром по умолчанию — кадра нет.
export function cropContent(c, crop) {
  const zoom = clamp(Number.isFinite(crop.zoom) ? crop.zoom : 1, ...ZOOM);
  const cx = clamp(Number.isFinite(crop.cx) ? crop.cx : 0.5, 0, 1);
  const cy = clamp(Number.isFinite(crop.cy) ? crop.cy : 0.5, 0, 1);
  const { crop: _old, ...rest } = c;
  if (zoom === 1 && cx === 0.5 && cy === 0.5) return { ...rest, fit: 'cover' };
  return { ...rest, fit: 'cover', crop: { zoom, cx, cy } };
}
