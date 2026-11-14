// «Похожие кадры» (ЛОГИКА_этап1.md §29): отпечаток 64 бита, расстояние, серии, порядок, строка итога.
// Картинку в 9×8 серых пикселей получает ui/photos.js; здесь только числа, их можно проверить без браузера.

export const MAX_DIST = 10;
export const MAX_RATIO = 1.15;

// gray — 72 числа (9 столбцов × 8 строк, по строкам). Бит = «левый пиксель темнее правого». Возвращает [старшие 32, младшие 32].
export function dhash(gray) {
  if (!gray || gray.length < 72) return null;
  let hi = 0;
  let lo = 0;
  for (let i = 0; i < 64; i++) {
    const row = i >> 3;
    const col = i & 7;
    const bit = gray[row * 9 + col] < gray[row * 9 + col + 1] ? 1 : 0;
    if (i < 32) hi = ((hi << 1) | bit) >>> 0;
    else lo = ((lo << 1) | bit) >>> 0;
  }
  return [hi, lo];
}

const pop = (x) => {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  x = (x + (x >>> 4)) & 0x0f0f0f0f;
  return Math.imul(x, 0x01010101) >>> 24;
};

export function distance(a, b) {
  return pop((a[0] ^ b[0]) >>> 0) + pop((a[1] ^ b[1]) >>> 0);
}

export function similar(pa, pb, wa, ha, wb, hb) {
  if (!pa || !pb) return false;
  const ra = wa / ha;
  const rb = wb / hb;
  if (!(Math.max(ra, rb) / Math.min(ra, rb) <= MAX_RATIO)) return false;
  return distance(pa, pb) <= MAX_DIST;
}

// list — фото {id, w, h} в порядке даты; prints — Map id → отпечаток. Возвращает серии (массивы id, по два кадра и больше) в порядке первых кадров.
export function seriesOf(list, prints) {
  const series = [];   // { ref: фото, ids: [] }
  for (const p of list) {
    const fp = prints.get(p.id);
    let own = null;
    if (fp) own = series.find((s) => similar(prints.get(s.ref.id), fp, s.ref.w, s.ref.h, p.w, p.h));
    if (own) own.ids.push(p.id);
    else series.push({ ref: p, ids: [p.id] });
  }
  return series.filter((s) => s.ids.length >= 2).map((s) => s.ids);
}

// Порядок «Похожие рядом»: по дате; серия встаёт подряд на место самого раннего кадра, одиночные на местах.
export function similarOrder(list, groups) {
  const where = new Map();
  groups.forEach((g, i) => g.forEach((id) => where.set(id, i)));
  const byId = new Map(list.map((p) => [p.id, p]));
  const done = new Set();
  const out = [];
  for (const p of list) {
    const g = where.get(p.id);
    if (g === undefined) out.push(p);
    else if (!done.has(g)) { done.add(g); for (const id of groups[g]) out.push(byId.get(id)); }
  }
  return out;
}

export function similarNote(groups) {
  if (!groups.length) return 'Похожих кадров не нашлось';
  return `Серий: ${groups.length} · кадров в них: ${groups.reduce((n, g) => n + g.length, 0)}`;
}
