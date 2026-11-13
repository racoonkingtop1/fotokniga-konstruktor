// Текст на холсте: загрузка шрифтов по требованию, измерение, подгонка размера, рисование.
// Подгонку и перенос по словам ведёт core/text.js; здесь только обмер в canvas и вывод.

import { fitText, PT_MM } from '../core/text.js';

const FONT_TIMEOUT_MS = 10000;
const SCALE = 20;   // измеряем крупно (px на мм), чтобы браузер не округлял мелкий кегль

// Состояния шрифта: 'ok' | 'loading' | 'failed'. Неизвестный шрифт ещё не запрашивали — 'loading' после ensure.
export function createFonts(onChange = () => {}) {
  const st = new Map();
  const ensure = (name) => {
    if (st.has(name)) return;
    st.set(name, 'loading');
    const t = setTimeout(() => { if (st.get(name) === 'loading') { st.set(name, 'failed'); onChange(name); } }, FONT_TIMEOUT_MS);
    document.fonts.load(`16px "${name}"`, 'АБВабв Abc').then((list) => {
      clearTimeout(t);
      if (st.get(name) !== 'loading') return;
      st.set(name, list.length ? 'ok' : 'failed');
      onChange(name);
    }, () => { clearTimeout(t); st.set(name, 'failed'); onChange(name); });
  };
  return {
    state: (name) => { ensure(name); return st.get(name); },
    ensure,
    retry: (name) => { st.delete(name); ensure(name); },
  };
}

let scratch = null;
const scratchCtx = () => (scratch ??= document.createElement('canvas').getContext('2d'));

const fontCss = (block, mmSize) => `${mmSize}px "${block.font}", serif`;

// Ширина строки в мм при размере pt: font и трекинг блока.
export function measurer(block) {
  const ctx = scratchCtx();
  return (s, pt) => {
    ctx.font = fontCss(block, pt * PT_MM * SCALE);
    ctx.letterSpacing = `${(block.tracking / 1000) * pt * PT_MM * SCALE}px`;
    return ctx.measureText(s).width / SCALE;
  };
}

// fit(block, box:{w,h}) → { sizePt, lines, overflow } для проверок и рисования.
export const fitBlock = (block, box) => fitText(measurer(block), block, box.w, box.h);

// Рисует тексты раскладки. ctx уже в мм (масштаб холста применён вызывающим). fonts — createFonts().
export function drawTexts(ctx, texts, fonts) {
  for (const t of texts) {
    if (t.disabled || !t.block.text.trim()) continue;
    const { block, rect, vertical } = t;
    const box = vertical ? { w: rect.h, h: rect.w } : { w: rect.w, h: rect.h };
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();
    ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
    if (vertical) ctx.rotate(Math.PI / 2);
    if (fonts.state(block.font) !== 'ok') {
      ctx.fillStyle = 'rgba(128,128,128,.35)';
      ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
    } else {
      const fit = fitBlock(block, box);
      const sizeMm = fit.sizePt * PT_MM;
      const lineH = sizeMm * block.line;
      const total = fit.lines.length * lineH;
      ctx.font = fontCss(block, sizeMm);
      ctx.letterSpacing = `${(block.tracking / 1000) * sizeMm}px`;
      ctx.fillStyle = block.color;
      ctx.textBaseline = 'middle';
      ctx.textAlign = block.align;
      const x = block.align === 'left' ? -box.w / 2 : block.align === 'right' ? box.w / 2 : 0;
      fit.lines.forEach((line, i) => ctx.fillText(line, x, -total / 2 + (i + 0.5) * lineH));
    }
    ctx.restore();
  }
}
