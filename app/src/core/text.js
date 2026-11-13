// Текстовые блоки: пределы, приведение к допустимому, подгонка размера под рамку.
// Чистые функции: ширину строки сообщает вызывающий (measure), здесь ничего не рисуется и не загружается.

export const FONTS = [
  { id: 'Cormorant Garamond', note: 'Классика, засечки' },
  { id: 'Jost', note: 'Чистый, без засечек' },
  { id: 'Montserrat', note: 'Современный' },
  { id: 'Playfair Display', note: 'Журнальный' },
  { id: 'Lora', note: 'Книжный' },
  { id: 'Marck Script', note: 'Рукописный' },
];
export const LIMITS = { len: 500, sizePt: [6, 200], line: [0.8, 2], tracking: [-50, 500] };
export const ALIGNS = ['left', 'center', 'right'];
export const PT_MM = 25.4 / 72;
const HEX = /^#[0-9A-Fa-f]{6}$/;

const clamp = (x, [lo, hi]) => Math.min(hi, Math.max(lo, x));
const num = (x, fallback) => (typeof x === 'number' && Number.isFinite(x) ? x : fallback);

let counter = 0;
export const textId = () => `t${Date.now().toString(36)}${(counter++).toString(36)}`;

export const TEXT_DEFAULTS = { text: '', font: 'Jost', sizePt: 24, line: 1.15, tracking: 0, color: '#202020', align: 'center' };

// Приводит поля блока к допустимым значениям, лишнее отбрасывает. role и id сохраняются.
export function normalizeText(block) {
  const b = { ...TEXT_DEFAULTS, ...block };
  const out = { ...block };
  out.text = String(b.text).slice(0, LIMITS.len);
  out.font = FONTS.some((f) => f.id === b.font) ? b.font : TEXT_DEFAULTS.font;
  out.sizePt = clamp(num(b.sizePt, TEXT_DEFAULTS.sizePt), LIMITS.sizePt);
  out.line = clamp(num(b.line, TEXT_DEFAULTS.line), LIMITS.line);
  out.tracking = Math.round(clamp(num(b.tracking, 0), LIMITS.tracking));
  out.color = HEX.test(b.color) ? b.color.toUpperCase() : TEXT_DEFAULTS.color;
  out.align = ALIGNS.includes(b.align) ? b.align : TEXT_DEFAULTS.align;
  return out;
}

// Разбивает текст на строки по ширине width (мм). measure(строка, sizePt) → ширина в мм.
// Слово длиннее строки не режется: помечается tooWide, подгонка уменьшит размер.
export function wrapLines(measure, text, sizePt, width) {
  const lines = [];
  let tooWide = false;
  for (const para of String(text).split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); continue; }
    let cur = words[0];
    if (measure(cur, sizePt) > width) tooWide = true;
    for (const w of words.slice(1)) {
      const next = `${cur} ${w}`;
      if (measure(next, sizePt) <= width) cur = next;
      else { lines.push(cur); cur = w; if (measure(cur, sizePt) > width) tooWide = true; }
    }
    lines.push(cur);
  }
  return { lines, tooWide };
}

// Подгонка: размер уменьшается шагом 0,5 pt до минимума 6 pt, пока текст не войдёт в рамку width × height (мм).
// Результат: { sizePt, lines, overflow } — overflow, если и при минимуме не помещается (предупреждение W10).
export function fitText(measure, block, width, height) {
  const b = normalizeText(block);
  const min = LIMITS.sizePt[0];
  if (!b.text.trim()) return { sizePt: b.sizePt, lines: [], overflow: false };
  for (let s = b.sizePt; ; s = Math.max(min, s - 0.5)) {
    const { lines, tooWide } = wrapLines(measure, b.text, s, width);
    const h = lines.length * s * PT_MM * b.line;
    const ok = !tooWide && h <= height + 1e-9;
    if (ok) return { sizePt: s, lines, overflow: false };
    if (s <= min) return { sizePt: min, lines, overflow: true };
  }
}
