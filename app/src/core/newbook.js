// Форма «Новая книга» (ЛОГИКА §4): разбор полей, подсказка про корешок и обложку, текст ошибки.
// Интерфейса здесь нет: диалог берёт отсюда готовые строки и решение «можно ли создать».

import { spreadRange, spineMm, coverSize } from './profile.js';
import { createProject, DEFAULTS, LIMITS } from './project.js';
import { DEFAULT_FORMAT } from './profile.js';

export const LAYER_LABELS = { none: 'Без', '1mm': '1 мм', '2mm': '2 мм' };
const LAYER_IN_TEXT = { none: 'Без прослойки можно', '1mm': 'Для прослойки 1 мм можно', '2mm': 'Для прослойки 2 мм можно' };

export const newBookDefaults = () => ({ title: DEFAULTS.title, format: DEFAULT_FORMAT, layer: DEFAULTS.layer, count: String(DEFAULTS.spreads) });

// У формата нет такой прослойки (30×30 без 2 мм) — вернуть ближайшую допустимую («Без»).
export const layerFor = (profile, layer) => (profile.spineMmByPages.maxSpreads[layer] === undefined ? 'none' : layer);

// Число разворотов из строки поля: только целое десятичное, без пробелов по краям.
export function parseCount(text) {
  const t = String(text ?? '').trim();
  return /^\d{1,3}$/.test(t) ? Number(t) : null;
}

// Состояние формы. Возвращает { ok, error?, hint?, spine?, cover?, range }.
export function checkNewBook(profile, { layer, count }) {
  const range = spreadRange(profile, layer);
  if (!range) return { ok: false, error: 'Неизвестная прослойка', range: null };
  const n = parseCount(count);
  if (n === null) return { ok: false, error: `Введите число разворотов от ${range.min} до ${range.max}`, range };
  if (n < range.min || n > range.max) {
    return { ok: false, error: `${LAYER_IN_TEXT[layer]} от ${range.min} до ${range.max} разворотов`, range };
  }
  const spine = spineMm(profile, layer, n);
  if (!spine.ok) return { ok: false, error: `${spine.message}. Сохранение было бы недоступно`, range };
  const cover = coverSize(profile, spine.mm);
  if (!cover.ok) return { ok: false, error: cover.message, range };
  return {
    ok: true, range, spine: spine.mm, cover, count: n,
    hint: `Корешок ${spine.mm} мм · обложка ${cover.widthMm}×${cover.heightMm} мм (${cover.widthPx}×${cover.heightPx} px)`,
    spreadHint: `Разворот ${profile.spread.mm[0]}×${profile.spread.mm[1]} мм (${profile.spread.px[0]}×${profile.spread.px[1]} px)`,
  };
}

// Создать книгу из формы. Название пустое → по умолчанию. Возвращает { ok, project } либо { ok: false, message }.
export function buildNewBook(profile, form, opts = {}) {
  const c = checkNewBook(profile, form);
  if (!c.ok) return { ok: false, message: c.error };
  const title = String(form.title ?? '').trim().slice(0, LIMITS.titleLen) || DEFAULTS.title;
  const r = createProject(profile, { ...opts, title, layer: form.layer, spreads: c.count });
  return r.ok ? r : { ok: false, message: r.message };
}
