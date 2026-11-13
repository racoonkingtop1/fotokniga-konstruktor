// Профиль типографии: корешок, размеры обложки, зоны, рабочая область разворота.
// Все функции принимают профиль одного формата (его собирает profileFor из profile/formats.json) и ничего не читают сами.

export const MM_PER_INCH = 25.4;
export const DEFAULT_FORMAT = '30x20';

const round1 = (x) => Math.round(x * 10) / 10;

// Форматы каталога по порядку, как в файле: [{ id, label, trimMm }].
export function formatList(catalog) {
  return Object.entries(catalog?.formats ?? {}).map(([id, f]) => ({ id, label: f.label, trimMm: f.trimMm }));
}

// Плоский профиль одного формата из каталога (profile/formats.json) либо null, если формата нет.
// Общие поля (dpi, имена файлов, допуск) берутся из каталога; безопасная зона = линия риска + допуск.
export function profileFor(catalog, formatId) {
  const f = catalog?.formats?.[formatId];
  if (!f) return null;
  const tol = catalog.toleranceMm;
  const h = f.cover.heightMm;
  const m = f.spineMmByPages;
  const layers = Object.keys(m.maxSpreads);
  return {
    id: f.id, version: f.version, title: f.title, format: f.format, label: f.label, trimMm: f.trimMm,
    dpi: catalog.dpi, output: catalog.output, colorProfile: catalog.colorProfile, toleranceMm: tol, names: catalog.names,
    spread: structuredClone(f.spread),
    cover: {
      ...structuredClone(f.cover),
      safeSidesMm: round1(f.cover.riskSidesMm + tol),
      safeTopBottomMm: round1(f.cover.riskTopBottomMm + tol),
    },
    spineMmByPages: {
      minSpreads: m.minSpreads,
      maxSpreads: structuredClone(m.maxSpreads),
      table: structuredClone(m.table),
      // «1 разворот» Фабрика допускает без прослойки; с прослойкой берём не меньше двух (вопрос I)
      minSpreadsByLayer: Object.fromEntries(layers.map((l) => [l, l === 'none' ? m.minSpreads : Math.max(m.minSpreads, 2)])),
    },
    barcode: { ...f.barcode, yMm: [h - f.barcode.fromBottomMm[1], h - f.barcode.fromBottomMm[0]] },
  };
}

// Приложение держит один живой объект профиля, на который смотрят все модули.
// При открытии книги другого формата его содержимое заменяется на месте, ссылки остаются прежними.
export function retarget(target, next) {
  if (!next) return target;
  for (const k of Object.keys(target)) delete target[k];
  Object.assign(target, next);
  return target;
}

// Пропорция разворота (ширина / высота) для рамок и лент.
export const spreadAspect = (profile) => profile.spread.mm[0] / profile.spread.mm[1];

// Загиб обложки при корешке spine: [по бокам, сверху и снизу], мм. У 20×20 зависит от корешка.
// Нет значения для такого корешка — берётся ближайший меньший из таблицы (для показа зон; размер файла от этого не зависит).
export function flapOf(profile, spine) {
  const t = profile.cover.flapBySpineMm;
  const exact = t[String(spine)];
  if (exact) return exact;
  const keys = Object.keys(t).map(Number).sort((a, b) => a - b);
  const k = [...keys].reverse().find((x) => x <= spine) ?? keys[0];
  return t[String(k)];
}

export function mmToPx(profile, mm, axis) {
  const { px, mm: size } = profile.spread;
  return (mm * px[axis]) / size[axis];
}

// Допустимое число разворотов для прослойки: { min, max }.
export function spreadRange(profile, layer) {
  const m = profile.spineMmByPages;
  const max = m.maxSpreads[layer];
  if (max === undefined) return null;
  return { min: m.minSpreadsByLayer[layer], max };
}

// Корешок по числу разворотов. Нет значения в таблице — ошибка, ближайшее не подставляем.
export function spineMm(profile, layer, spreads) {
  const range = spreadRange(profile, layer);
  if (!range) return { ok: false, code: 'PROFILE', message: 'Неизвестная прослойка' };
  if (!Number.isInteger(spreads) || spreads < range.min || spreads > range.max) {
    return { ok: false, code: 'P02', message: 'Число разворотов не подходит для прослойки', range };
  }
  const mm = profile.spineMmByPages.table[layer]?.[String(spreads)];
  if (mm === undefined) {
    return { ok: false, code: 'PROFILE', message: 'Для такого числа разворотов нет корешка в таблице Фабрики' };
  }
  return { ok: true, mm };
}

// Размер обложки при корешке S мм: мм по формуле, px — только из таблицы профиля.
export function coverSize(profile, spine) {
  const c = profile.cover;
  const widthPx = c.widthPxBySpineMm[String(spine)];
  const widthMm = c.baseMm + spine;
  if (widthPx === undefined) {
    return { ok: false, code: 'PROFILE', message: 'Для такого корешка нет размера обложки в таблице Фабрики', widthMm, heightMm: c.heightMm };
  }
  return { ok: true, widthMm, heightMm: c.heightMm, widthPx, heightPx: c.heightPx };
}

// Зоны обложки слева направо, мм от левого края файла.
export function coverZones(profile, spine) {
  const c = profile.cover;
  const w = c.baseMm + spine;
  const [flap, flapTB] = flapOf(profile, spine);
  const side = (w - 2 * flap - spine) / 2;
  const backEnd = flap + side;
  const spineEnd = backEnd + spine;
  return {
    widthMm: w,
    heightMm: c.heightMm,
    flapLeft: [0, flap],
    back: [flap, backEnd],
    spine: [backEnd, spineEnd],
    front: [spineEnd, spineEnd + side],
    flapRight: [spineEnd + side, w],
    flapTopBottomMm: flapTB,
    // безопасная зона: бока и верх/низ от края файла, корешок — внутрь от своих краёв
    safe: {
      x: [c.safeSidesMm, w - c.safeSidesMm],
      y: [c.safeTopBottomMm, c.heightMm - c.safeTopBottomMm],
      spine: [backEnd + c.spineSafeMm, spineEnd - c.spineSafeMm],
    },
    barcode: { x: profile.barcode.xMm, y: profile.barcode.yMm },
    spineTextAllowed: spine >= c.minSpineTextMm,
  };
}

// На сколько px обложка шире/уже при смене корешка (null, если размера нет в таблице).
export function coverWidthDeltaPx(profile, fromSpine, toSpine) {
  const a = profile.cover.widthPxBySpineMm[String(fromSpine)];
  const b = profile.cover.widthPxBySpineMm[String(toSpine)];
  return a === undefined || b === undefined ? null : b - a;
}

// Рабочая область сетки на развороте, мм от левого верхнего угла файла.
// Поле 0 — ячейки доходят до края файла (вылет); поле m>0 отсчитывается от линии реза (вылет по каждой оси свой).
export function workArea(profile, marginMm) {
  const [w, h] = profile.spread.mm;
  const [bx, by] = profile.spread.bleedMm;
  const ix = marginMm === 0 ? 0 : bx + marginMm;
  const iy = marginMm === 0 ? 0 : by + marginMm;
  return { x: ix, y: iy, w: w - 2 * ix, h: h - 2 * iy };
}
