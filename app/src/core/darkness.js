// «Темно для печати» (ЛОГИКА_этап1.md §33): доля почти чёрных пикселей. Числа считаются здесь, картинку в 32×32 даёт ui/photos.js.

export const DARK_Y = 20;      // яркость 0…255, не больше которой пиксель почти чёрный
export const DARK_SHARE = 50;  // доля почти чёрных, %, от которой фото очень тёмное
export const DARK_SIZE = 32;

// rgba — данные пикселей (по 4 числа). Прозрачное считается белым. Возвращает целое 0…100 или null, если пикселей нет.
export function darkShare(rgba) {
  const n = rgba ? Math.floor(rgba.length / 4) : 0;
  if (!n) return null;
  let dark = 0;
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3] / 255;
    const ch = (k) => rgba[i * 4 + k] * a + 255 * (1 - a);
    const y = 0.299 * ch(0) + 0.587 * ch(1) + 0.114 * ch(2);
    if (y <= DARK_Y) dark++;
  }
  return Math.round((dark * 100) / n);
}

export const isDark = (share) => Number.isFinite(share) && share >= DARK_SHARE;
