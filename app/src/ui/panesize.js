// Размеры блоков экрана (ЛОГИКА §38.1): левая панель, правая панель, лента разворотов.
// Чистые функции: пределы, проверка сохранённого, предел при перетаскивании. Хранение — localStorage, ключ fk-layout.

export const KEY = 'fk-layout';
export const MIN_MAIN = 480;             // холст между панелями не уже
export const FILM_BASE = 122;            // высота ленты по умолчанию; миниатюры растут пропорционально
// [мин, макс, по умолчанию]
export const LIMITS = { panel: [240, 420, 296], props: [220, 400, 256], film: [100, 220, FILM_BASE] };
export const NAMES = ['panel', 'props', 'film'];
export const DEFAULTS = { panel: 296, props: 256, film: FILM_BASE };

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

// Сохранённое → рабочий набор: нет числа или оно вне пределов — берётся значение по умолчанию.
export function sanitize(raw) {
  const out = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return out;
  for (const k of NAMES) {
    const v = raw[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= LIMITS[k][0] && v <= LIMITS[k][1]) out[k] = Math.round(v);
  }
  return out;
}

// Сколько места остаётся холсту при ширине окна vw (поля и зазоры .app: 4 px).
export const mainWidth = (sizes, vw, edge = 4) => vw - 2 * edge - 2 * edge - sizes.panel - sizes.props;

// Что применить сейчас: если на этом окне холст стал бы уже предела, панели временно по умолчанию (сохранённое не стирается).
export function effective(saved, vw) {
  const s = sanitize(saved);
  return mainWidth(s, vw) < MIN_MAIN && mainWidth(DEFAULTS, vw) >= MIN_MAIN ? { ...s, panel: DEFAULTS.panel, props: DEFAULTS.props } : s;
}

// Предел при перетаскивании: свои мин/макс блока и (для панелей) ширина холста не меньше MIN_MAIN.
export function limitDrag(name, wanted, sizes, vw) {
  const [lo, hi] = LIMITS[name];
  let max = hi;
  if (name === 'panel') max = Math.min(hi, vw - 16 - sizes.props - MIN_MAIN);
  if (name === 'props') max = Math.min(hi, vw - 16 - sizes.panel - MIN_MAIN);
  const v = clamp(Math.round(wanted), [lo, Math.max(lo, max)]);
  return { value: v, atMin: v <= lo, atMax: v >= Math.max(lo, max) };
}

export function load(storage) {
  try { return sanitize(JSON.parse(storage.getItem(KEY))); } catch { return { ...DEFAULTS }; }
}

// Хранится только то, что отличается от умолчаний; всё по умолчанию — ключ убирается.
export function save(storage, sizes) {
  try {
    const diff = {};
    for (const k of NAMES) if (sizes[k] !== DEFAULTS[k]) diff[k] = sizes[k];
    if (Object.keys(diff).length) storage.setItem(KEY, JSON.stringify(diff)); else storage.removeItem(KEY);
    return true;
  } catch { return false; }
}
