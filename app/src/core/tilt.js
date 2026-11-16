// Свободный поворот фото (ЛОГИКА §41, §44): угол в градусах, по часовой, поверх поворота на 90°.
// Рамка кадра после поворота всегда целиком внутри фото: масштаб при необходимости поднимается сам.

export const TILT = [-180, 180];
export const TILT_STEP = 0.1;

// Угол приводится к диапазону −180…+180 и к шагу 0,1. Нечисло — 0.
export function normTilt(deg) {
  if (!Number.isFinite(deg)) return 0;
  let d = deg % 360;
  if (d > 180) d -= 360; else if (d < -180) d += 360;
  d = Math.round(d * 10) / 10;
  return Object.is(d, -0) ? 0 : d;
}

// Окно кадра при масштабе 1: вписано в фото pw×ph с пропорцией aspect.
export function baseWindow(pw, ph, aspect) {
  return pw / ph > aspect ? { w: ph * aspect, h: ph } : { w: pw, h: pw / aspect };
}

// Габарит повёрнутой рамки w×h на угол deg: ширина и высота охватывающего прямоугольника.
export function tiltExtent(w, h, deg) {
  const t = (Math.abs(deg) * Math.PI) / 180;
  const c = Math.abs(Math.cos(t));
  const s = Math.abs(Math.sin(t));
  return { w: w * c + h * s, h: w * s + h * c };
}

// Наименьший масштаб, при котором повёрнутая рамка не выходит за фото (без пустых углов). Без наклона — 1.
export function tiltMinZoom(pw, ph, aspect, deg) {
  if (!deg) return 1;
  const b = baseWindow(pw, ph, aspect);
  const e = tiltExtent(b.w, b.h, deg);
  return Math.max(1, e.w / pw, e.h / ph);
}
