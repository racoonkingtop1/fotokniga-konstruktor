// Качество фото в ячейке: эффективное разрешение после кадра и поворота.
// Пороги по ЛОГИКА_этап1.md §9: ≥200 хорошее, 150–200 среднее, <150 мелкое (<100 — заметно размыто).

import { MM_PER_INCH } from './profile.js';
import { tiltMinZoom } from './tilt.js';

export const DPI_GOOD = 200;
export const DPI_MEDIUM = 150;
export const DPI_BLURRY = 100;

// photo: { w, h } px после EXIF-поворота; cell: { w, h } мм с вылетом;
// content: { fit: 'cover' | 'contain', rot: 0|90|180|270, crop: { zoom } }
export function effectiveDpi(photo, cell, content = {}) {
  const swap = content.rot === 90 || content.rot === 270;
  const pw = swap ? photo.h : photo.w;
  const ph = swap ? photo.w : photo.h;
  if (content.fit === 'contain') {
    const shown = Math.min(cell.w / pw, cell.h / ph); // мм на px
    return MM_PER_INCH / shown;
  }
  const aspect = cell.w / cell.h;
  const zoom = Math.max(content.crop?.zoom ?? 1, tiltMinZoom(pw, ph, aspect, content.tilt ?? 0));   // наклон сам поднимает масштаб
  let visW;
  let visH;
  if (pw / ph > aspect) { visH = ph / zoom; visW = visH * aspect; }
  else { visW = pw / zoom; visH = visW / aspect; }
  return Math.min((visW / cell.w) * MM_PER_INCH, (visH / cell.h) * MM_PER_INCH);
}

// Границы можно менять в «Настройках» (ЛОГИКА §48.3): th = { good, medium, blurry }, по умолчанию 200 / 150 / 100.
export const DPI_DEFAULT = Object.freeze({ good: DPI_GOOD, medium: DPI_MEDIUM, blurry: DPI_BLURRY });
export function qualityLevel(dpi, th = DPI_DEFAULT) {
  if (dpi >= th.good) return 'good';
  if (dpi >= th.medium) return 'medium';
  return dpi < th.blurry ? 'blurry' : 'poor';
}
