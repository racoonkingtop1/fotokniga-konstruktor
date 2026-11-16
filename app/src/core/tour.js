// Обучение при первом входе (ЛОГИКА §24): шаги, запись «прошёл/пропустил», переходы, положение окошка. Чистые функции, без DOM.

export const TOUR_KEY = 'fk-tour';        // запись в хранилище браузера: 'done' | 'skipped'
export const TOUR_VALUES = ['done', 'skipped'];
export const TIP_MAX = 100;               // длина текста подсказки, знаков (§24.3)

// Шаги компьютера (§24.3). target — селектор блока в приложении; icon — значок вместо номера; targets — общая подсветка на шаг.
export const STEPS_DESKTOP = [
  { t: 'Начните с фото', side: 'right', items: [
    { t: 'Добавьте фото, в том числе RAW (NEF): значок папки или перетащите файлы в окно', target: '.rail .head .btn' },
    { t: 'Галочка на снимке значит: он уже стоит в книге', target: '.rail .ph .mark' },
    { t: '«Собрать автоматически» разложит фото по разворотам, по дням съёмки', target: '[data-tour=auto]' }] },
  { t: 'Соберите разворот', side: 'bottom', items: [
    { t: 'Выберите раскладку (есть «Одна на разворот») и перетащите фото в ячейку', target: '.main .spread' },
    { t: 'Нажмите ячейку: справа её свойства — масштаб, поворот, цвет, замена', target: '.panel' }] },
  { t: 'Инструменты слева', side: 'right', targets: ['.ltabs'], items: [
    { t: 'Макеты: раскладка, сетка и поля — для разворота или для всех', icon: 'layout' },
    { t: 'Текст: надписи и шрифты', icon: 'text' },
    { t: 'Фон: цвет и картинка', icon: 'bg' },
    { t: 'Книга: формат, прослойка, обложка, снимки', icon: 'book' }] },
  { t: 'Развороты книги', side: 'top', items: [
    { t: 'Нажмите разворот в ленте, чтобы перейти к нему; потяните, чтобы переставить', target: '.film .thumb:nth-child(4)' },
    { t: '«+ Разворот» добавляет новый после текущего', target: '.film .add' },
    { t: 'Значок копии (Ctrl+D) дублирует текущий разворот', target: '[data-tour=dup]' },
    { t: 'Края панелей и ленты можно тянуть: двойной щелчок вернёт размер', target: '.sizer[data-edge=film]' }] },
  { t: 'Проверка и печать', side: 'bottom', items: [
    { t: 'Проверка: ошибки и советы до печати, например фото через сгиб', target: '[data-tour=checks]' },
    { t: 'Листать книгу: объёмный просмотр, можно записать видео', target: '[data-tour=flip]' },
    { t: 'Сохранить: файл проекта, его можно открыть позже', target: '[data-tour=save]' },
    { t: 'Для печати: файлы для Фабрики', target: '[data-tour=print]' }] },
  { t: 'Готово', side: 'bottom', last: true, items: [
    { t: 'Поделиться: папка с фото и макетом, которую можно передать', target: '[data-tour=share]' },
    { t: 'Настройки: свои пресеты цвета и пороги проверки', target: '[data-tour=settings]' },
    { t: 'Клавиши: все сочетания в одном окне', target: '[data-tour=keys]' },
    { t: 'Обучение всегда под рукой: нажмите «?» в шапке, чтобы пройти его снова', target: '[data-tour=help]' }] },
];

// Шаги телефона и планшета ≤1040 (§24.7): четыре, нижний лист.
export const STEPS_PHONE = [
  { t: 'Фото', items: [{ t: 'Здесь ваши фото. Нажмите на снимок, чтобы поставить его в ячейку', target: '.mini-tabs .tab:nth-child(1)' }] },
  { t: 'Разворот', items: [{ t: 'Нажмите ячейку, чтобы заменить фото или поменять местами', target: '.main .spread' }] },
  { t: 'Книга и проверка', items: [
    { t: 'Книга: число разворотов, прослойка, обложка', target: '.mini-tabs .tab:nth-child(4)' },
    { t: 'Проверка: что исправить до печати', target: '[data-tour=checks]' }] },
  { t: 'Готово', last: true, items: [{ t: 'Обучение можно пройти снова: «Книга» → «Показать обучение»', target: '.mini-tabs .tab:nth-child(4)' }] },
];

export const stepsFor = (narrow) => (narrow ? STEPS_PHONE : STEPS_DESKTOP);

/* ---------- запись в хранилище (§24.1) ---------- */

// Хранилище исправно, если в него можно записать и прочитать. Иначе вопрос не показываем: он повторялся бы при каждом входе.
export function storageWorks(storage) {
  try {
    const k = `${TOUR_KEY}-probe`;
    storage.setItem(k, '1');
    const ok = storage.getItem(k) === '1';
    storage.removeItem(k);
    return ok;
  } catch { return false; }
}

export function readTour(storage) {
  try { const v = storage.getItem(TOUR_KEY); return TOUR_VALUES.includes(v) ? v : null; } catch { return null; }
}

export function writeTour(storage, value) {
  if (!TOUR_VALUES.includes(value)) return false;
  try { storage.setItem(TOUR_KEY, value); return true; } catch { return false; }
}

// Задавать ли вопрос «Хотите пройти обучение?» (§24.1). Главная («Первый запуск») и любое другое окно вопроса не получают.
export function shouldAsk({ storage, first = false, busy = false, tourOn = false, asked = false }) {
  if (first || busy || tourOn || asked) return false;
  return readTour(storage) === null && storageWorks(storage);   // запись читаем первой: проба записи на каждую перерисовку не нужна
}

/* ---------- переходы (§24.4) ---------- */

// Идти вперёд/назад по счётчику. На последнем шаге вперёд = конец («done»); на первом назад ничего не делает.
export function advance(i, n, dir) {
  if (dir > 0) return i >= n - 1 ? { end: 'done', i } : { end: null, i: i + 1 };
  return { end: null, i: Math.max(0, i - 1) };
}

// Клавиша → действие: 'next' | 'prev' | 'skip' | null (§24.4).
export function keyAction(key) {
  if (key === 'Enter' || key === 'ArrowRight') return 'next';
  if (key === 'ArrowLeft') return 'prev';
  if (key === 'Escape') return 'skip';
  return null;
}

// Запись при выходе: «Готово» — done; «Пропустить», Esc и «Не сейчас» — skipped.
export const endValue = (how) => (how === 'done' ? 'done' : 'skipped');

/* ---------- цели шага (§24.5) ---------- */

// rectOf(селектор) → {x,y,w,h} | null. Возвращает вырезы (с номерами, если целей больше одной) и список подсказок для окошка.
export function layoutStep(step, rectOf) {
  const targets = step.targets ? step.targets.map((target) => ({ target })) : step.items;
  const found = targets.map((x) => (x.target ? rectOf(x.target) : null));
  const boxes = [];
  found.forEach((r, k) => { if (r) boxes.push({ ...r, k }); });
  const multi = !step.targets && step.items.filter((x) => x.target).length > 1;
  const marks = multi ? boxes.map((b) => ({ k: b.k, n: b.k + 1 })) : [];
  const listed = step.items.map((x, k) => ({ ...x, n: multi && x.target && found[k] ? k + 1 : null, gone: !!x.target && !found[k] }));
  return { boxes, marks, listed };
}

/* ---------- окошко рядом с целью (§24.3) ---------- */

// boxes — вырезы (первый главный), pop — {w,h}, view — {w,h}. Ищется место, где окошко не закрывает ни одного выреза:
// стороны первой цели (заказанная, справа, снизу, слева, сверху), затем стороны остальных целей, затем углы экрана.
// Свободного места нет — берётся положение с наименьшим перекрытием (side «inside»). Целей нет — по центру.
// От краёв экрана не ближе m.
export function placePop(boxes, pop, view, side = 'bottom', { pad = 4, gap = 16, m = 8 } = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const { w: pw, h: ph } = pop, { w: W, h: H } = view;
  if (!boxes.length) return { left: Math.max(m, (W - pw) / 2), top: Math.max(m, (H - ph) / 2), side: 'center' };
  const sides = (r) => ({
    right: [r.x + r.w + gap + pad, clamp(r.y, m, H - ph - m)],
    left: [r.x - pw - gap - pad, clamp(r.y, m, H - ph - m)],
    bottom: [clamp(r.x + r.w - pw, m, W - pw - m), r.y + r.h + gap + pad],
    top: [clamp(r.x, m, W - pw - m), r.y - ph - gap - pad],
  });
  const order = [side, 'right', 'bottom', 'left', 'top'];
  const cand = [];
  boxes.forEach((r) => { const c = sides(r); order.forEach((k) => cand.push([k, c[k]])); });
  [[m, m], [W - pw - m, m], [m, H - ph - m], [W - pw - m, H - ph - m]].forEach((c) => cand.push(['corner', c]));
  const r0 = boxes[0];
  cand.push(['inside', [clamp(r0.x + (r0.w - pw) / 2, m, W - pw - m), clamp(r0.y + (r0.h - ph) / 2, m, H - ph - m)]]);
  const fits = ([x, y]) => x >= m && y >= m && x + pw <= W - m && y + ph <= H - m;
  const hit = ([x, y]) => boxes.reduce((a, b) => {
    const w = Math.min(x + pw, b.x - pad + b.w + pad * 2) - Math.max(x, b.x - pad);
    const h = Math.min(y + ph, b.y - pad + b.h + pad * 2) - Math.max(y, b.y - pad);
    return a + (w > 0 && h > 0 ? w * h : 0);
  }, 0);
  let best = null;
  for (const [k, p] of cand) {
    if (!fits(p)) continue;
    const o = hit(p);
    if (o === 0) return { left: p[0], top: p[1], side: k };
    if (!best || o < best.o) best = { o, k, p };
  }
  const p = best?.p ?? cand.at(-1)[1];
  return { left: p[0], top: p[1], side: 'inside' };
}
