// Обложка: шаблоны, раскладка (команды рисования в мм), правки. Чистые функции, как layout.js.
// Положение всего задаёт шаблон и зоны обложки (загиб | задняя | корешок | передняя | загиб); элементы привязаны к зоне, а не к левому краю файла.

import { coverZones } from './profile.js';
import { photoCommand } from './layout.js';
import { effectiveDpi, qualityLevel } from './quality.js';
import { normalizeText, textId } from './text.js';

export const COVER_BG = { v7: '#EFE6D4', panorama: '#7A4A22', front: '#2F3E2E', type: '#F5F0E6', ready: '#FFFFFF' };
// Шаблоны нарисованы для обложки 30×20 высотой 240 мм. На другом формате вертикаль растягивается по высоте (H / 240),
// горизонталь привязана к зонам обложки; размеры текста в pt не меняются.
export const REF_HEIGHT_MM = 240;

// Тексты по умолчанию для шаблона: роль → стиль. Размер в pt, цвет, шрифт.
const STYLE = {
  v7: {
    title: { font: 'Cormorant Garamond', sizePt: 40, color: '#FFFFFF', align: 'center' },
    year: { font: 'Jost', sizePt: 20, color: '#5B2D14', align: 'center', tracking: 200 },
    spine: { font: 'Jost', sizePt: 16, color: '#5B2D14', align: 'center', tracking: 80 },
  },
  panorama: {
    title: { font: 'Playfair Display', sizePt: 44, color: '#FFFFFF', align: 'center' },
    spine: { font: 'Montserrat', sizePt: 14, color: '#FFFFFF', align: 'center', tracking: 100 },
  },
  front: {
    title: { font: 'Lora', sizePt: 30, color: '#F2E8D8', align: 'center' },
    spine: { font: 'Lora', sizePt: 16, color: '#F2E8D8', align: 'center', tracking: 80 },
  },
  type: {
    title: { font: 'Playfair Display', sizePt: 64, color: '#2B2018', align: 'center', line: 1.05 },
    subtitle: { font: 'Marck Script', sizePt: 26, color: '#2B2018', align: 'center' },
    year: { font: 'Jost', sizePt: 18, color: '#8A4A28', align: 'center', tracking: 300 },
    spine: { font: 'Playfair Display', sizePt: 16, color: '#2B2018', align: 'center', tracking: 60 },
  },
};

export const COVER_TEMPLATES = [
  { id: 'v7', title: 'Осенний Зарайск', slots: ['strip'], roles: ['title', 'year', 'spine'] },
  { id: 'panorama', title: 'Панорама', slots: ['pano'], roles: ['title', 'spine'] },
  { id: 'front', title: 'Фото спереди', slots: ['front'], roles: ['title', 'spine'] },
  { id: 'type', title: 'Типографская', slots: [], roles: ['title', 'subtitle', 'year', 'spine'] },
  { id: 'ready', title: 'Готовый файл', slots: ['full'], roles: [] },   // обложка целиком из файла, без текстов (ЛОГИКА §7.5)
];
export const templateOf = (id) => COVER_TEMPLATES.find((t) => t.id === id);

const ROLE_NAME = { title: 'Название', subtitle: 'Подзаголовок', year: 'Год', spine: 'Корешок' };
export const roleName = (role) => ROLE_NAME[role] ?? role;

// Новый блок текста для роли по стилю шаблона. follow — блок следует за названием книги, пока его не правили.
export function defaultText(template, role, { title = '', year = '' } = {}) {
  const st = STYLE[template]?.[role] ?? STYLE.v7.title;
  const text = role === 'year' ? year : role === 'subtitle' ? '' : title;
  return normalizeText({ id: textId(), role, text, line: 1.15, tracking: 0, ...st, follow: role === 'title' || role === 'spine' });
}

export function defaultCover(template, spineMm, { title = '', year = String(new Date().getFullYear()) } = {}) {
  const tpl = templateOf(template);
  const texts = {};
  for (const role of tpl.roles) texts[role] = defaultText(template, role, { title, year });
  return { template, spineMm, bg: COVER_BG[template], plate: '#5B2D14', frame: false, slots: {}, texts };
}

// Положение слотов фото, фона и текстов шаблона. z — зоны (coverZones), cover — состояние обложки.
function geometry(template, z, cover) {
  const W = z.widthMm;
  const H = z.heightMm;
  const [f0, f1] = z.front;
  const [b0, b1] = z.back;
  const [s0, s1] = z.spine;
  const safeY0 = z.safe.y[0];
  const safeY1 = z.safe.y[1];
  const k = H / REF_HEIGHT_MM;
  const spineBox = { x: s0 + 2, y: safeY0, w: s1 - s0 - 4, h: safeY1 - safeY0 };
  const g = { slots: {}, fills: [], text: { spine: spineBox } };
  const frontBox = (inset, y, h) => ({ x: f0 + inset, y, w: f1 - f0 - 2 * inset, h });
  switch (template) {
    case 'v7': {
      const strip = Math.round(z.flapLeft[1] + (f1 - f0) / 2);   // загиб + половина передней зоны: 174 мм на 30×20
      const x0 = W - strip;
      g.slots.strip = { x: x0, y: 0, w: strip, h: H };
      const plate = { x: x0 + 16, y: 152 * k, w: f1 - 16 - (x0 + 16), h: 56 * k };
      g.fills.push({ id: 'plate', rect: plate, color: cover.plate, over: true });   // плашка лежит поверх фото
      g.text.title = { x: plate.x + 8, y: plate.y + 4 * k, w: plate.w - 16, h: plate.h - 8 * k };
      g.text.year = { x: b0 + 30, y: 100 * k, w: b1 - b0 - 60, h: 40 * k };
      break;
    }
    case 'panorama':
      g.slots.pano = { x: 0, y: 0, w: W, h: H };
      g.text.title = frontBox(30, 40 * k, 60 * k);
      break;
    case 'ready':
      g.slots.full = { x: 0, y: 0, w: W, h: H };
      break;
    case 'front':
      g.slots.front ={ x: f0 + 40, y: 40 * k, w: f1 - f0 - 80, h: H - 100 * k };
      g.text.title = frontBox(40, H - 52 * k, 30 * k);
      break;
    default:
      g.text.title = frontBox(30, 60 * k, 100 * k);
      g.text.year = frontBox(30, 168 * k, 20 * k);
      g.text.subtitle = { x: b0 + 30, y: 90 * k, w: b1 - b0 - 60, h: 60 * k };
  }
  return g;
}

// Всё нужное для показа и проверки обложки. photos: (id) => { w, h } либо undefined.
export function coverLayout(project, profile, photos) {
  const cover = project.cover;
  const z = coverZones(profile, cover.spineMm);
  const tpl = templateOf(cover.template);
  const g = geometry(cover.template, z, cover);
  const cells = tpl.slots.map((id) => {
    const rect = g.slots[id];
    const content = cover.slots?.[id];
    const pid = content?.photo;
    if (pid == null) return { id, rect, state: 'empty' };
    const ph = photos(pid);
    if (!ph) return { id, rect, state: 'missing', photo: pid };
    const dpi = effectiveDpi(ph, rect, content);
    return { id, rect, state: 'photo', photo: pid, dpi, quality: qualityLevel(dpi), draw: photoCommand(ph, rect, content), ...(project.colors?.[pid] ? { color: project.colors[pid] } : {}) };
  });
  const texts = tpl.roles.map((role) => {
    const block = cover.texts?.[role] ?? defaultText(cover.template, role, { title: project.title });
    const vertical = role === 'spine';
    return { id: block.id, role, block, rect: !vertical && block.rect ? block.rect : g.text[role], vertical, disabled: vertical && !z.spineTextAllowed };
  });
  // У готового файла текст внутри картинки: свободные тексты не рисуются.
  if (cover.template !== 'ready') for (const b of cover.extra ?? []) texts.push({ id: b.id, role: 'text', block: b, rect: b.rect, vertical: false });
  const lines = cover.frame && cover.template === 'type'
    ? [{ rect: { x: z.safe.x[0], y: z.safe.y[0], w: z.safe.x[1] - z.safe.x[0], h: z.safe.y[1] - z.safe.y[0] }, color: texts.find((t) => t.role === 'title')?.block.color ?? '#202020', widthMm: 0.5 }]
    : [];
  return {
    size: { w: z.widthMm, h: z.heightMm },
    bg: cover.bg,
    zones: z,
    fills: g.fills,
    lines,
    cells,
    texts,
    guides: { zones: z, barcode: z.barcode },
  };
}

// ---------- правки: каждая возвращает новый проект ----------
const touch = (p) => { p.revision += 1; p.updatedAt = new Date().toISOString(); return p; };

export function setCoverTemplate(project, id) {
  const tpl = templateOf(id);
  if (!tpl) return { ok: false, code: 'template', message: 'Нет такого шаблона' };
  const p = structuredClone(project);
  const old = templateOf(p.cover.template);
  if (old.id === id) return { ok: true, project, freed: [] };
  const moved = old.slots.map((s) => p.cover.slots?.[s]).filter((c) => c?.photo != null);
  const slots = {};
  tpl.slots.forEach((s, i) => { if (moved[i]) slots[s] = moved[i]; });
  const freed = moved.slice(tpl.slots.length).map((c) => c.photo);
  const texts = { ...p.cover.texts };
  for (const role of tpl.roles) {
    const fresh = defaultText(id, role, { title: p.title });
    const was = texts[role];
    texts[role] = was ? { ...fresh, id: was.id, text: was.text, follow: was.follow } : fresh;
  }
  p.cover = { ...p.cover, template: id, slots, texts };
  return { ok: true, project: touch(p), freed };
}

export function setCoverBg(project, color) {
  if (!/^#[0-9A-Fa-f]{6}$/.test(color)) return { ok: false, code: 'color', message: 'Цвет в формате #RRGGBB' };
  const p = structuredClone(project);
  p.cover.bg = color.toUpperCase();
  return { ok: true, project: touch(p), freed: [] };
}

export function setCoverPlate(project, color) {
  if (!/^#[0-9A-Fa-f]{6}$/.test(color)) return { ok: false, code: 'color', message: 'Цвет в формате #RRGGBB' };
  const p = structuredClone(project);
  p.cover.plate = color.toUpperCase();
  return { ok: true, project: touch(p), freed: [] };
}

export function setCoverText(project, role, patch) {
  const p = structuredClone(project);
  const tpl = templateOf(p.cover.template);
  if (!tpl.roles.includes(role) && !p.cover.texts[role]) return { ok: false, code: 'role', message: 'Нет такого текста на обложке' };
  const was = p.cover.texts[role] ?? defaultText(p.cover.template, role, { title: p.title });
  const next = normalizeText({ ...was, ...patch });
  if (patch.text !== undefined && patch.text !== was.text) next.follow = false;
  p.cover.texts[role] = next;
  return { ok: true, project: touch(p), freed: [] };
}

export function placeCoverPhoto(project, slot, photoId) {
  const tpl = templateOf(project.cover.template);
  if (!tpl.slots.includes(slot)) return { ok: false, code: 'slot', message: 'Сюда фото поставить нельзя' };
  const p = structuredClone(project);
  const freed = p.cover.slots?.[slot]?.photo != null && p.cover.slots[slot].photo !== photoId ? [p.cover.slots[slot].photo] : [];
  p.cover.slots = { ...p.cover.slots, [slot]: { photo: photoId } };
  return { ok: true, project: touch(p), freed };
}

export function clearCoverSlot(project, slot) {
  const old = project.cover.slots?.[slot]?.photo;
  if (old == null) return { ok: true, project, freed: [] };
  const p = structuredClone(project);
  delete p.cover.slots[slot];
  return { ok: true, project: touch(p), freed: [old] };
}

// Готовая обложка из файла: шаблон «Готовый файл» и файл в слоте full одним шагом (одна отмена).
// Фото прежних слотов уходят в freed (в ленте остаются, просто не использованы).
export function setReadyCover(project, photoId) {
  const t = setCoverTemplate(project, 'ready');
  if (!t.ok) return t;
  const p = structuredClone(t.project);
  const freed = [...t.freed];
  const old = p.cover.slots?.full?.photo;
  if (old != null && old !== photoId) freed.push(old);
  p.cover.slots = { full: { photo: photoId, fit: 'cover' } };
  p.revision = project.revision;   // setCoverTemplate уже отметил правку; считаем её одной
  return { ok: true, project: touch(p), freed };
}

// Совпал ли файл с обложкой точно (ЛОГИКА §7.5): после поворота и масштаба до нужной высоты ширина
// отличается от нужной не более чем на 1 px. Допуска в процентах нет.
// cs — coverSize(profile, spine) (widthPx, heightPx); photo — { w, h } после EXIF; content — слот full.
export function readyMatch(cs, photo, content = {}) {
  const swap = content.rot === 90 || content.rot === 270;
  const pw = swap ? photo.h : photo.w;
  const ph = swap ? photo.w : photo.h;
  const needW = cs.widthPx;
  const needH = cs.heightPx;
  const scaledW = (pw * needH) / ph;
  return { ok: Math.abs(scaledW - needW) <= 1 + 1e-9, needW, needH, haveW: pw, haveH: ph };
}

// Тексты, которых нет в текущем шаблоне, но заполнены: показываются в панели «Текст» как не размещённые.
export function unplacedTexts(project) {
  const roles = templateOf(project.cover.template).roles;
  return Object.values(project.cover.texts ?? {}).filter((b) => !roles.includes(b.role) && b.text.trim());
}
