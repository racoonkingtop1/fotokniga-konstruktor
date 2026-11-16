// Исполнитель команд рисования: берёт раскладку из core/layout.js и рисует её в canvas.
// Единицы раскладки — мм; масштаб «мм → пиксели холста» задаётся один раз. Тот же код пойдёт в сохранение JPG.

import { drawTexts } from './textdraw.js';
import { applyColor, isNeutral } from '../core/color.js';

let scratch = null;   // общий холст для цветокоррекции ячейки (ЛОГИКА §40.4: правка считается в размере вывода)

// bitmapOf(id) → ImageBitmap | undefined; metaOf(id) → { w, h } полного фото (команды заданы в его пикселях).
// Цвет заглушки для фото, которое ещё не загрузилось, передаёт вызывающий (из токенов).
export function drawSpread(ctx, layout, bitmapOf, metaOf, { placeholder = '#E0E0E0', fonts = null, skipText = null, noColor = null, onColorFail = null } = {}) {
  // noColor — id фото, чью правку временно скрываем («Скрыть»); onColorFail — экран сообщает об ошибке, печать (null) выбрасывает её: файл без цвета не пишется.
  const { width, height } = ctx.canvas;
  const k = width / layout.size.w;
  const ky = height / layout.size.h;   // для файла строго по пикселям профиля: 7181/608 и 2398/203 мм не совпадают в долях пикселя
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = layout.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(k, 0, 0, ky, 0, 0);
  const fill = (f) => { ctx.fillStyle = f.color; ctx.fillRect(f.rect.x, f.rect.y, f.rect.w, f.rect.h); };
  for (const f of layout.fills ?? []) if (!f.over) fill(f);
  for (const c of layout.cells) {
    if (c.state !== 'photo') continue;
    const bm = bitmapOf(c.photo);
    const r = c.rect;
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    if (!bm) {
      ctx.fillStyle = placeholder;
      ctx.fillRect(r.x, r.y, r.w, r.h);
    } else {
      const m = metaOf(c.photo);
      const sx = bm.width / m.w;
      const sy = bm.height / m.h;
      const { src, dest, rot, tilt = 0 } = c.draw;
      const tone = c.color && c.photo !== noColor && !isNeutral(c.color) ? c.color : null;
      if (tilt && tone) {
        // Наклон с цветом: фото сначала поворачивается в холст размером с ячейку, цвет (виньетка, чёткость) считается по кадру ячейки (§41.2).
        try {
          const cw = Math.max(1, Math.round(r.w * k)); const ch = Math.max(1, Math.round(r.h * ky));
          scratch ??= document.createElement('canvas');
          if (scratch.width !== cw || scratch.height !== ch) { scratch.width = cw; scratch.height = ch; }
          const sctx = scratch.getContext('2d', { willReadFrequently: true });
          sctx.setTransform(1, 0, 0, 1, 0, 0);
          sctx.clearRect(0, 0, cw, ch);
          sctx.translate(cw / 2, ch / 2);
          sctx.rotate(((rot + tilt) * Math.PI) / 180);
          sctx.drawImage(bm, src.x * sx, src.y * sy, src.w * sx, src.h * sy, (-dest.w * cw) / r.w / 2, (-dest.h * ch) / r.h / 2, (dest.w * cw) / r.w, (dest.h * ch) / r.h);
          sctx.setTransform(1, 0, 0, 1, 0, 0);
          const img = sctx.getImageData(0, 0, cw, ch);
          applyColor(img.data, tone, { w: cw, h: ch });
          sctx.putImageData(img, 0, 0);
          ctx.drawImage(scratch, 0, 0, cw, ch, r.x, r.y, r.w, r.h);
          ctx.restore();
          continue;
        } catch (e) { if (onColorFail) onColorFail(e); else throw e; }
      }
      ctx.translate(dest.x + dest.w / 2, dest.y + dest.h / 2);
      ctx.rotate(((rot + tilt) * Math.PI) / 180);
      const pw = Math.max(1, Math.round(dest.w * k)); const ph = Math.max(1, Math.round(dest.h * ky));
      let done = false;
      if (tone && !tilt) {
        // Цвет считается по ячейке в размере вывода; при сбое памяти фото рисуется без цвета (экран сообщает через onColorFail).
        try {
          scratch ??= document.createElement('canvas');
          if (scratch.width !== pw || scratch.height !== ph) { scratch.width = pw; scratch.height = ph; }
          const sctx = scratch.getContext('2d', { willReadFrequently: true });
          sctx.clearRect(0, 0, pw, ph);
          sctx.drawImage(bm, src.x * sx, src.y * sy, src.w * sx, src.h * sy, 0, 0, pw, ph);
          const img = sctx.getImageData(0, 0, pw, ph);
          applyColor(img.data, tone, { w: pw, h: ph });
          sctx.putImageData(img, 0, 0);
          ctx.drawImage(scratch, 0, 0, pw, ph, -dest.w / 2, -dest.h / 2, dest.w, dest.h);
          done = true;
        } catch (e) { if (onColorFail) onColorFail(e); else throw e; }
      }
      if (!done) ctx.drawImage(bm, src.x * sx, src.y * sy, src.w * sx, src.h * sy, -dest.w / 2, -dest.h / 2, dest.w, dest.h);
    }
    ctx.restore();
  }
  for (const f of layout.fills ?? []) if (f.over) fill(f);
  for (const l of layout.lines ?? []) {
    ctx.strokeStyle = l.color;
    ctx.lineWidth = l.widthMm;
    ctx.strokeRect(l.rect.x, l.rect.y, l.rect.w, l.rect.h);
  }
  if (fonts && layout.texts?.length) drawTexts(ctx, skipText ? layout.texts.filter((t) => t.id !== skipText) : layout.texts, fonts);
  ctx.restore();
}

// Размер холста под ширину в CSS-пикселях: резкость по плотности экрана, но не больше 3000 px по ширине.
export function sizeCanvas(canvas, cssWidth, layout, dpr = 1, maxW = 3000) {
  const w = Math.min(maxW, Math.max(1, Math.round(cssWidth * dpr)));
  const h = Math.round((w * layout.size.h) / layout.size.w);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}
