// Классы экрана и масштаб интерфейса (ЛОГИКА §60). Чистые функции: размеры окна и хранилище передаются снаружи.
// Класс считается по эффективной ширине (ширина окна / k), поэтому «Крупный» и «ТВ» сдвигают раскладку так же, как узкое окно.

export const KEY = 'fk-ui';
export const NARROW = 1040;          // прежняя граница §2.1: до неё включительно правка ограничена
export const EDGES = Object.freeze({ s: 600, xl: 1440, xxl: 1920 });
export const LOW_H = 500;            // высота окна, при которой телефон лежит горизонтально
export const K_MAX = 2.5;
export const SIZES = Object.freeze(['auto', 'large', 'tv']);
export const SIZE_LABEL = Object.freeze({ auto: 'Авто', large: 'Крупный', tv: 'ТВ' });
export const SIZE_MUL = Object.freeze({ auto: 1, large: 1.25, tv: 1.5 });

const r2 = (x) => Math.round(x * 100) / 100;

// Автоматический коэффициент: на 1920 и шире интерфейс растёт вместе с шириной, от 1 до K_MAX.
export const autoK = (w) => (w >= EDGES.xxl ? r2(Math.min(K_MAX, w / EDGES.xxl)) : 1);

// Итоговый коэффициент по ширине окна и настройке. Ширина до NARROW включительно: масштаб не применяется (телефон, планшет).
export function uiK(w, size = 'auto') {
  if (!(w > NARROW)) return 1;
  const m = SIZE_MUL[size] ?? 1;
  return r2(Math.min(K_MAX * 1.5, autoK(w) * m));
}

// Класс: 's' (<600), 'low' (высота ≤500), 'm' (600–1040), 'l' (1041–1439), 'xl' (1440–1919), 'xxl' (≥1920 эффективных).
export function sizeClass(w, h) {
  if (h <= LOW_H) return 'low';
  if (w < EDGES.s) return 's';
  if (w <= NARROW) return 'm';
  if (w < EDGES.xl) return 'l';
  if (w < EDGES.xxl) return 'xl';
  return 'xxl';
}

// Всё, что нужно приложению за один вызов: окно (w, h в CSS-пикселях) и настройка размера.
export function screenOf(w, h, size = 'auto') {
  const k = uiK(w, size);
  const ew = w / k, eh = h / k;
  const cls = sizeClass(ew, eh);
  return { k, w: ew, h: eh, cls, narrow: ew <= NARROW, land: ew >= eh, tv: size === 'tv' && k > 1 };
}

// Левую панель можно свернуть в рейку на M в альбомной ориентации и на L (ЛОГИКА §60.13); на XL и шире места хватает.
export const canFoldLeft = (sc) => (sc.cls === 'm' && sc.land) || sc.cls === 'l';

// Правую панель можно свернуть кнопкой на L до 1279 эффективных px (ЛОГИКА §60.3).
export const canFoldProps = (sc) => sc.cls === 'l' && sc.w <= 1279;

// Постоянная левая панель рядом с холстом на узком экране: M в альбомной ориентации (не телефон и не «низкий»).
export const splitLayout = (sc) => sc.narrow && sc.cls === 'm' && sc.land;

// Сохранённое → рабочий набор; всё лишнее и неверное отбрасывается.
export function sanitize(raw) {
  const out = { size: 'auto', leftMin: false, propsMin: false };
  if (!raw || typeof raw !== 'object') return out;
  if (SIZES.includes(raw.size)) out.size = raw.size;
  if (raw.leftMin === true) out.leftMin = true;
  if (raw.propsMin === true) out.propsMin = true;
  return out;
}

export function load(storage) {
  try { return sanitize(JSON.parse(storage.getItem(KEY))); } catch { return sanitize(null); }
}

// Хранится только отличное от умолчаний; всё по умолчанию — ключ убирается. false — хранилище недоступно.
export function save(storage, v) {
  try {
    const s = sanitize(v);
    const diff = {};
    if (s.size !== 'auto') diff.size = s.size;
    if (s.leftMin) diff.leftMin = true;
    if (s.propsMin) diff.propsMin = true;
    if (Object.keys(diff).length) storage.setItem(KEY, JSON.stringify(diff)); else storage.removeItem(KEY);
    return true;
  } catch { return false; }
}

// Плашка «Сохранено…» не помещается: нужно скрыть (ЛОГИКА §60.13, п.4). need — ширина текста целиком, free — свободное место в шапке.
export const savestateCut = (need, free) => need > free + 0.5;

// Перебор фокуса стрелками (режим «ТВ», ЛОГИКА §60.6): items — [{ id, x, y, w, h }] видимых элементов, cur — id текущего,
// dir — 'left' | 'right' | 'up' | 'down'. Берётся ближайший в этом направлении; поперечное смещение весит вдвое. Нет подходящего — null.
export function nextFocus(items, cur, dir) {
  const c = items.find((i) => i.id === cur);
  if (!c) return null;
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
  let best = null, bestScore = Infinity;
  for (const i of items) {
    if (i.id === cur) continue;
    const dx = i.x + i.w / 2 - cx, dy = i.y + i.h / 2 - cy;
    const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy;
    if (along <= 1) continue;
    const across = Math.abs(dir === 'left' || dir === 'right' ? dy : dx);
    const score = along + 2 * across;
    if (score < bestScore) { bestScore = score; best = i.id; }
  }
  return best;
}
