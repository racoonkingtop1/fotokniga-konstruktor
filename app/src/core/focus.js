// Автофокус («главное в кадре»): центр тяжести контраста уменьшенной копии. Чистая функция, лиц и сети нет (ЛОГИКА §23.5.1).

// lum — яркость точек 0…255 по строкам, w×h. Возвращает { x, y } в долях фото либо null (однотонный снимок).
export function contrastFocus(lum, w, h) {
  if (!(w >= 2 && h >= 2) || lum.length < w * h) return null;
  let sum = 0;
  let sx = 0;
  let sy = 0;
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x;
      const g = Math.abs(lum[i] - lum[i + 1]) + Math.abs(lum[i] - lum[i + w]);
      sum += g;
      sx += g * (x + 0.5);
      sy += g * (y + 0.5);
    }
  }
  const n = (w - 1) * (h - 1);
  if (sum / n < 2) return null;   // перепадов почти нет: взять центр
  const clamp = (v) => Math.min(0.95, Math.max(0.05, v));
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { x: r3(clamp(sx / sum / w)), y: r3(clamp(sy / sum / h)) };
}

// Кадр по умолчанию с учётом фокуса: фокус задан в неповёрнутом фото, кадр — в повёрнутом (rot по часовой).
export function focusFrame(content) {
  if (content?.crop) return content.crop;
  const f = content?.focus;
  if (!f) return { zoom: 1, cx: 0.5, cy: 0.5 };
  switch (content.rot ?? 0) {
    case 90: return { zoom: 1, cx: 1 - f.y, cy: f.x };
    case 180: return { zoom: 1, cx: 1 - f.x, cy: 1 - f.y };
    case 270: return { zoom: 1, cx: f.y, cy: 1 - f.x };
    default: return { zoom: 1, cx: f.x, cy: f.y };
  }
}
