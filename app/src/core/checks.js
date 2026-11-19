// Проверки перед печатью (ЛОГИКА_этап1.md §9). Чистая функция: ничего не читает и не рисует.
// Уровни: 'error' — сохранение невозможно (P), 'warn' — можно после подтверждения (W), 'tip' — совет (I).
// Каждая запись ведёт к месту: where = { at: номер разворота | 'cover', cell?, text? }.

import { spineMm, spreadRange, coverSize, mmToPx } from './profile.js';
import { spreadLayout } from './layout.js';
import { coverLayout, templateOf, readyMatch } from './cover.js';
import { usage } from './edit.js';
import { isDark } from './darkness.js';
import { qualityLevel } from './quality.js';
import { isNefName } from './photos.js';
import { isSmallPreview } from './nef.js';

export const LEVELS = { error: 'Ошибка', warn: 'Внимание', tip: 'Совет' };
const FOLD_BAND_MM = 10;
const ZOOM_WARN = 2;

// Ячейка лежит через линию сгиба (обе страницы): не просто рядом с ней (ЛОГИКА §38.2).
export const crossesFold = (rect, fold) => rect.x < fold - 1e-6 && rect.x + rect.w > fold + 1e-6;
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const inside = (r, s) => r.x >= s.x - 1e-9 && r.y >= s.y - 1e-9 && r.x + r.w <= s.x + s.w + 1e-9 && r.y + r.h <= s.y + s.h + 1e-9;
const dpiText = (d) => Math.round(d);

// ctx: { photo(id) → { w, h, cmyk?, name? } | undefined, dark?(id) → доля почти чёрных, % | undefined, darkShare?: порог доли, % (§48), dpi?: { good, medium, blurry } (§48), photos: [{ id }], fontState(font) → 'ok' | 'loading' | 'failed', fit(block, box, vertical) → { overflow } }
export function runChecks(project, profile, ctx) {
  const out = [];
  const add = (code, level, text, where) => out.push({ code, level, text, where });
  const place = (at) => (at === 'cover' ? 'обложка' : `разворот ${at + 1}`);
  const cellNo = (layout, id) => layout.cells.findIndex((c) => c.id === id) + 1;

  /* P01: размеры в профиле */
  const [pw, ph] = profile.spread.px;
  const [mw, mh] = profile.spread.mm;
  if (pw !== Math.round(mmToPx(profile, mw, 0)) || ph !== Math.round(mmToPx(profile, mh, 1))) {
    add('P01', 'error', 'Размер файла не совпадает с правилами Фабрики', { at: 0 });
  }
  const cs = coverSize(profile, project.cover.spineMm);
  if (!cs.ok || cs.widthPx !== Math.round(((profile.cover.baseMm + project.cover.spineMm) * profile.dpi) / 25.4)) {
    add('P01', 'error', 'Размер обложки не совпадает с правилами Фабрики', { at: 'cover' });
  }
  /* P02, P03: число разворотов и корешок */
  const range = spreadRange(profile, project.layer);
  const n = project.spreads.length;
  if (!range || n < range.min || n > range.max) add('P02', 'error', 'Число разворотов не подходит для прослойки', { at: 0 });
  else {
    const want = spineMm(profile, project.layer, n);
    if (want.ok && want.mm !== project.cover.spineMm) add('P03', 'error', 'Обложка рассчитана на другой корешок. Пересчитайте', { at: 'cover' });
  }

  const seenFont = new Set();
  const fontCheck = (block, at) => {
    if (!block.text?.trim() || seenFont.has(block.font)) return;
    if (ctx.fontState(block.font) === 'failed') { seenFont.add(block.font); add('P05', 'error', `Шрифт ${block.font} не загрузился`, { at, text: block.id }); }
  };
  const textChecks = (block, rect, vertical, at, o) => {
    if (!block.text?.trim()) return;
    fontCheck(block, at);
    const where = { at, text: block.id };
    if (o.safe && !inside(rect, o.safe)) add('W04', 'warn', `Текст слишком близко к краю — может обрезаться: ${place(at)}`, where);
    if (o.fold && !o.aware && hit(rect, { x: o.fold - FOLD_BAND_MM, y: -1e6, w: 2 * FOLD_BAND_MM, h: 2e6 })) add('W05', 'warn', `Текст на сгибе: ${place(at)}. Если так задумано — отметьте «осознанно»`, where);
    if (o.barcode && hit(rect, o.barcode)) add('W06', 'warn', 'Здесь будет штрихкод Фабрики', where);
    const box = vertical ? { w: rect.h, h: rect.w } : { w: rect.w, h: rect.h };
    if (ctx.fit(block, box, vertical).overflow) add('W10', 'warn', `Текст не помещается в блок: ${place(at)}`, where);
  };
  const photoChecks = (cell, at, layout) => {
    const where = { at, cell: cell.id };
    const loc = at === 'cover' ? 'обложка' : `${place(at)}, ячейка ${cellNo(layout, cell.id)}`;
    if (cell.state === 'empty') return add('W01', 'warn', `Пустая ячейка: ${loc}`, where);
    if (cell.state === 'missing' && ctx.waiting?.(cell.photo)) return add('I04', 'tip', `Фото ещё загружается: ${loc}`, where);
    if (cell.state === 'missing') return add('P04', 'error', `Фото не найдено: ${loc}`, where);
    const quality = qualityLevel(cell.dpi, ctx.dpi);   // границы из «Настроек» (§48.3); без них — 200 / 150 / 100
    if (quality === 'blurry') add('W02', 'warn', `Фото заметно размыто (${dpiText(cell.dpi)} dpi): ${loc}`, where);
    else if (quality === 'poor') add('W02', 'warn', `Фото мелкое для такого размера (${dpiText(cell.dpi)} dpi): ${loc}`, where);
    else if (quality === 'medium') add('I01', 'tip', `Среднее качество (${dpiText(cell.dpi)} dpi): ${loc}`, where);
    const content = at === 'cover' ? project.cover.slots?.[cell.id] : project.spreads[at].grid.cells.find((c) => c.id === cell.id)?.content;
    if ((content?.crop?.zoom ?? 1) > ZOOM_WARN) add('W03', 'warn', `Фото сильно увеличено: ${loc}`, where);
    if (ctx.photo(cell.photo)?.cmyk) add('W09', 'warn', `Фото в CMYK: цвета могут отличаться: ${loc}`, where);
    const ph = ctx.photo(cell.photo);
    if (ph && isNefName(ph.name ?? '') && isSmallPreview(ph.w, ph.h) && project.devs?.[cell.photo] !== 'raw') add('W14', 'warn', `Из NEF взят уменьшенный снимок: качество ниже обычного: ${loc}`, where);
    if (isDark(ctx.dark?.(cell.photo), ctx.darkShare)) add('W12', 'warn', `Очень тёмное фото: на бумаге тени могут слиться: ${loc}`, where);
  };

  /* обложка */
  const cl = coverLayout(project, profile, ctx.photo);
  const z = cl.zones;
  const coverSafe = { x: z.safe.x[0], y: z.safe.y[0], w: z.safe.x[1] - z.safe.x[0], h: z.safe.y[1] - z.safe.y[0] };
  const bc = { x: z.barcode.x[0], y: z.barcode.y[0], w: z.barcode.x[1] - z.barcode.x[0], h: z.barcode.y[1] - z.barcode.y[0] };
  for (const c of cl.cells) photoChecks(c, 'cover', cl);
  /* W11: у готового файла пропорции не совпадают с обложкой, а подгонка «На всю», кадр не тронут и поворот не выбран осознанно */
  if (project.cover.template === 'ready') {
    const content = project.cover.slots?.full;
    const ph = content?.photo != null ? ctx.photo(content.photo) : undefined;
    if (ph && cs.ok && content.fit !== 'contain' && content.crop === undefined) {
      const m = readyMatch(cs, ph, content);
      if (!m.ok) add('W11', 'warn', `Пропорции файла обложки не совпадают: нужно ${m.needW}×${m.needH} px, а файл ${m.haveW}×${m.haveH}. Края обрежутся. Вместите целиком или подгоните в рамке`, { at: 'cover', cell: 'full' });
    }
  }
  for (const t of cl.texts) {
    if (t.disabled) { if (t.block.text.trim()) add('W08', 'warn', 'Текст на корешке не поместится', { at: 'cover', text: t.block.id }); continue; }
    textChecks(t.block, t.rect, t.vertical, 'cover', { safe: t.vertical ? null : coverSafe, barcode: bc });
  }

  /* развороты */
  project.spreads.forEach((sp, i) => {
    const L = spreadLayout(project, profile, i, ctx.photo);
    if (!L.cells.length) add('W01', 'warn', `Пустой разворот: ${place(i)}`, { at: i });
    for (const c of L.cells) photoChecks(c, i, L);
    /* W13: фото через сгиб (§38.2). Один совет на разворот; «осознанно» снимает его для ячейки */
    const open = L.cells.filter((c) => c.state === 'photo' && crossesFold(c.rect, L.guides.fold) && !sp.awareFold?.includes(c.id));
    if (open.length) add('W13', 'warn', `Фото на весь разворот (${place(i)}): лица и текст на самой линии сгиба могут уйти в сшив. Если так задумано — отметьте «осознанно»`, { at: i, cell: open[0].id });
    for (const b of sp.texts ?? []) textChecks(b, b.rect, false, i, { safe: L.guides.safe, fold: L.guides.fold, aware: sp.awareFold?.includes(b.id) });
  });

  /* советы: повторы и неиспользованные */
  const first = new Map();
  project.spreads.forEach((sp, i) => {
    for (const c of sp.grid.cells) {
      const id = c.content?.photo;
      if (id == null) continue;
      if (!first.has(id)) first.set(id, i);
      else add('I02', 'tip', `Это фото уже есть в книге: ${place(first.get(id))}`, { at: i, cell: c.id });
    }
  });
  const used = usage(project);
  const free = (ctx.photos ?? []).filter((p) => !used.has(p.id)).length;
  if (free > 0) add('I03', 'tip', `${free} фото ${free % 10 === 1 && free % 100 !== 11 ? 'не использовано' : 'не использованы'}`, { at: 0 });

  const rank = { error: 0, warn: 1, tip: 2 };
  return out.map((x, k) => [x, k]).sort((a, b) => rank[a[0].level] - rank[b[0].level] || a[1] - b[1]).map(([x]) => x);
}

// Сводка для значка в шапке: сколько ошибок и предупреждений (советы в число не входят).
export function summarize(items) {
  const errors = items.filter((x) => x.level === 'error').length;
  const warns = items.filter((x) => x.level === 'warn').length;
  const tips = items.filter((x) => x.level === 'tip').length;
  return { errors, warns, tips, count: errors + warns, blocked: errors > 0 };
}

// Сохранение для печати: список замечаний → можно ли и что требуется подтвердить.
export function printGate(items) {
  const s = summarize(items);
  return { canSave: !s.blocked, needsConfirm: !s.blocked && s.warns > 0, ...s };
}
