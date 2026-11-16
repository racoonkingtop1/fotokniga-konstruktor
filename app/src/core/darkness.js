// «Темно для печати» (ЛОГИКА_этап1.md §33, пороги §48): доля почти чёрных пикселей. Числа считаются здесь, картинку в 32×32 даёт ui/photos.js.
// Кэш хранит гистограмму яркости (256 чисел), а не долю: так порог яркости меняется без повторного чтения фото (§48.6).

export const DARK_Y = 20;      // яркость 0…255, не больше которой пиксель почти чёрный (по умолчанию)
export const DARK_SHARE = 50;  // доля почти чёрных, %, от которой фото очень тёмное (по умолчанию)
export const DARK_SIZE = 32;

// rgba — данные пикселей (по 4 числа). Прозрачное считается белым. Возвращает 256 чисел: сколько пикселей с яркостью до ячейки включительно
// (ячейка k — яркость в (k−1; k], то есть y ≤ порога ⇔ ячейка ≤ порога). Пикселей нет — null.
export function darkHist(rgba) {
  const n = rgba ? Math.floor(rgba.length / 4) : 0;
  if (!n) return null;
  const h = new Uint16Array(256);
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3] / 255;
    const ch = (k) => rgba[i * 4 + k] * a + 255 * (1 - a);
    const y = 0.299 * ch(0) + 0.587 * ch(1) + 0.114 * ch(2);
    h[Math.min(255, Math.ceil(y))]++;
  }
  return h;
}

// Доля почти чёрных по гистограмме при пороге яркости y: целое 0…100 или null.
export function shareFromHist(hist, y = DARK_Y) {
  if (!hist) return null;
  let all = 0; let dark = 0;
  for (let k = 0; k < 256; k++) { all += hist[k]; if (k <= y) dark += hist[k]; }
  return all ? Math.round((dark * 100) / all) : null;
}

export const darkShare = (rgba, y = DARK_Y) => shareFromHist(darkHist(rgba), y);

export const isDark = (share, limit = DARK_SHARE) => Number.isFinite(share) && share >= limit;
