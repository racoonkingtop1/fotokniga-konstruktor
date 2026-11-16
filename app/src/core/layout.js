// Раскладка разворота: проект + профиль → список команд рисования в миллиметрах.
// Чистая функция: ничего не рисует и не читает. Команды выполняет render.js (canvas на экране, позже тот же код для JPG).
//
// photos: (id) => { w, h } px после EXIF-поворота либо undefined, если файл не найден.

import { workArea } from './profile.js';
import { cellRects } from './grid.js';
import { effectiveDpi, qualityLevel } from './quality.js';
import { focusFrame } from './focus.js';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// Окно кадра в повёрнутом фото, px: размер visW×visH, центр (cx, cy) в долях, края удерживаются.
export function cropWindow(pw, ph, aspect, crop) {
  const zoom = clamp(crop?.zoom ?? 1, 1, 4);
  let visW;
  let visH;
  if (pw / ph > aspect) { visH = ph / zoom; visW = visH * aspect; }
  else { visW = pw / zoom; visH = visW / aspect; }
  const x = clamp((crop?.cx ?? 0.5) * pw - visW / 2, 0, pw - visW);
  const y = clamp((crop?.cy ?? 0.5) * ph - visH / 2, 0, ph - visH);
  return { x, y, w: visW, h: visH };
}

// Прямоугольник из повёрнутого кадра → прямоугольник в исходном фото (поворот по часовой на rot).
function toOriginal(r, rot, W0, H0) {
  switch (rot) {
    case 90: return { x: r.y, y: H0 - r.x - r.w, w: r.h, h: r.w };
    case 180: return { x: W0 - r.x - r.w, y: H0 - r.y - r.h, w: r.w, h: r.h };
    case 270: return { x: W0 - r.y - r.h, y: r.x, w: r.h, h: r.w };
    default: return { ...r };
  }
}

// Команда рисования фото в ячейке rect (мм). Фото рисуется повёрнутым вокруг центра dest.
// dest — прямоугольник в неповёрнутой системе: при 90/270 его стороны поменяны местами.
export function photoCommand(photo, rect, content = {}) {
  const rot = content.rot ?? 0;
  const swap = rot === 90 || rot === 270;
  const pw = swap ? photo.h : photo.w;
  const ph = swap ? photo.w : photo.h;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const dw0 = swap ? rect.h : rect.w;
  const dh0 = swap ? rect.w : rect.h;
  if (content.fit === 'contain') {
    const k = Math.min(rect.w / pw, rect.h / ph);
    const sw = swap ? ph * k : pw * k;
    const sh = swap ? pw * k : ph * k;
    return { rot, src: { x: 0, y: 0, w: photo.w, h: photo.h }, dest: { x: cx - sw / 2, y: cy - sh / 2, w: sw, h: sh } };
  }
  const win = cropWindow(pw, ph, rect.w / rect.h, focusFrame(content));
  return { rot, src: toOriginal(win, rot, photo.w, photo.h), dest: { x: cx - dw0 / 2, y: cy - dh0 / 2, w: dw0, h: dh0 } };
}

// Всё нужное для показа одного разворота.
export function spreadLayout(project, profile, index, photos) {
  const sp = project.spreads[index];
  const [W, H] = profile.spread.mm;
  const [bx, by] = profile.spread.bleedMm;
  const [sx, sy] = profile.spread.safeMm;
  const area = workArea(profile, sp.marginMm);
  const rects = cellRects(sp.grid, area, sp.gapMm, sp.gutterMm ?? sp.gapMm);
  const cells = sp.grid.cells.map((c, i) => {
    const rect = rects[i];
    const id = c.content?.photo;
    if (id == null) return { id: c.id, rect, state: 'empty' };
    const ph = photos(id);
    if (!ph) return { id: c.id, rect, state: 'missing', photo: id };
    const dpi = effectiveDpi(ph, rect, c.content);
    return { id: c.id, rect, state: 'photo', photo: id, dpi, quality: qualityLevel(dpi), draw: photoCommand(ph, rect, c.content), ...(project.colors?.[id] ? { color: project.colors[id] } : {}) };
  });
  return {
    size: { w: W, h: H },
    bg: sp.bg ?? project.book.bg,
    cells,
    texts: (sp.texts ?? []).map((b) => ({ id: b.id, role: 'text', block: b, rect: b.rect, vertical: false })),
    guides: {
      fold: W / 2,
      trim: { x: bx, y: by, w: W - 2 * bx, h: H - 2 * by },
      safe: { x: sx, y: sy, w: W - 2 * sx, h: H - 2 * sy },
    },
  };
}

// Какая ячейка под точкой (мм); верхняя из пересекающихся — последняя в списке.
export function cellAt(layout, x, y) {
  for (let i = layout.cells.length - 1; i >= 0; i--) {
    const r = layout.cells[i].rect;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return layout.cells[i];
  }
  return null;
}
