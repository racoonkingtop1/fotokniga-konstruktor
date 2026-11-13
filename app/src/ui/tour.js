// Обучение при первом входе: слой с вырезом, окошко шага, фокус и клавиши (ЛОГИКА §24). Правил проекта не касается.
// Слой живёт отдельно от #app (тот перерисовывается morph), положение считается по getBoundingClientRect.
import { stepsFor, advance, keyAction, endValue, layoutStep, placePop, writeTour } from '../core/tour.js';
import { esc, ic, btn } from './html.js';

const PAD = 4;   // поле выреза вокруг блока

export function createTour({ root, isNarrow, storage, prepare, onEnd }) {
  let st = null;          // { i, narrow, record, from, announce } пока тур идёт
  let layer = null;

  const active = () => st !== null;

  const rectOf = (sel) => {
    const el = [...root.querySelectorAll(sel)].find((e) => e.offsetParent !== null || e.getClientRects().length);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };

  function popHtml(step, i, n, sheet, lay) {
    const li = lay.listed.map((x) => `<li>${x.icon ? ic(x.icon) : `<span class="n${x.n ? '' : ' dot'}">${x.n ?? '•'}</span>`}<span>${esc(x.t)}</span></li>`).join('');
    const bar = Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'done' : k === i ? 'cur' : ''}"></i>`).join('');
    return `<div class="tour-pop${sheet ? ' sheet' : ''}" role="dialog" aria-label="${esc(step.t)}">
      <div class="tp-top"><span>Шаг ${i + 1} из ${n}</span>${btn('close', 'close', { id: 'tour-skip' })}</div><h3>${esc(step.t)}</h3><ul class="tour-list">${li}</ul>
      <div class="tour-prog" aria-hidden="true">${bar}</div>
      <div class="tour-foot">${step.last ? '' : '<button class="btn ghost skip" data-t="skip">Пропустить</button>'}<span class="sp"></span><button class="btn" data-t="prev"${i === 0 ? ' aria-disabled="true"' : ''}>Назад</button><button class="btn primary" data-t="next" data-primary>${step.last ? 'Готово' : 'Продолжить'}</button></div>
      ${sheet ? '' : '<span class="keys"><kbd>Enter</kbd> дальше · <kbd>←</kbd> назад · <kbd>Esc</kbd> выйти</span>'}</div>`;
  }

  function ensureLayer() {
    if (layer) return layer;
    layer = document.createElement('div');
    layer.className = 'tour live';
    layer.addEventListener('click', onClick);
    layer.innerHTML = '<div class="tour-live" role="status" aria-live="polite"></div><div class="tour-body"></div>';
    document.body.append(layer);
    return layer;
  }

  // Строит слой заново и ставит вырезы и окошко по живой вёрстке. Зовётся после каждой перерисовки и при смене размера.
  function place() {
    if (!st) return;
    if (st.narrow !== isNarrow()) { st.narrow = isNarrow(); st.i = 0; }   // экран сменил ширину: набор шагов другой, начинаем сначала
    const steps = stepsFor(st.narrow), n = steps.length, step = steps[st.i];
    const W = window.innerWidth, H = window.innerHeight;
    const lay = layoutStep(step, rectOf);
    const sheet = st.narrow;
    const L = ensureLayer();
    const hadFocus = !!L.querySelector('.tour-body')?.contains(document.activeElement);
    const tabsH = getComputedStyle(root).getPropertyValue('--tabs-h').trim();
    L.style.setProperty('--tabs-h', tabsH || '0px');
    const outer = `M0 0H${W}V${H}H0Z`;
    const holes = lay.boxes.map((r) => { const x = r.x - PAD, y = r.y - PAD, w = r.w + PAD * 2, h = r.h + PAD * 2, c = 8; return `M${x + c} ${y}H${x + w - c}Q${x + w} ${y} ${x + w} ${y + c}V${y + h - c}Q${x + w} ${y + h} ${x + w - c} ${y + h}H${x + c}Q${x} ${y + h} ${x} ${y + h - c}V${y + c}Q${x} ${y} ${x + c} ${y}Z`; }).join('');
    const rings = lay.boxes.map((r) => `<div class="tour-ring" style="left:${r.x - PAD}px;top:${r.y - PAD}px;width:${r.w + PAD * 2}px;height:${r.h + PAD * 2}px"></div>`).join('');
    const nums = lay.marks.map((m) => { const r = lay.boxes.find((b) => b.k === m.k); return `<span class="tour-n" style="left:${Math.max(2, r.x - PAD - 10)}px;top:${Math.max(2, r.y - PAD - 10)}px">${m.n}</span>`; }).join('');
    const msg = st.announce ? `Шаг ${st.i + 1} из ${n}. ${step.t}` : null;
    if (msg) L.querySelector('.tour-live').textContent = msg;
    const body = L.querySelector('.tour-body');
    body.innerHTML = `<svg class="tour-dim" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path fill-rule="evenodd" d="${outer}${holes}"/></svg>${rings}${nums}${popHtml(step, st.i, n, sheet, lay)}`;
    const pop = body.querySelector('.tour-pop');
    if (!sheet) {
      pop.style.left = '0px'; pop.style.top = '0px';   // ширина окошка зависит от свободного места: мерим уже на месте
      const p = placePop(lay.boxes, { w: pop.offsetWidth, h: pop.offsetHeight }, { w: W, h: H }, step.side);
      pop.style.left = `${p.left}px`; pop.style.top = `${p.top}px`;
    }
    if (st.focusNext || hadFocus || !body.contains(document.activeElement)) { body.querySelector('[data-primary]')?.focus(); st.focusNext = false; }
    st.announce = false;
  }

  // Целевой блок должен быть на виду (§24.4): подкручиваем тот, что вне экрана, и после этого ставим вырезы.
  function reveal() {
    const step = stepsFor(st.narrow)[st.i];
    const sels = step.targets ?? step.items.map((x) => x.target).filter(Boolean);
    for (const sel of sels) {
      const el = root.querySelector(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function show() { reveal(); st.announce = true; st.focusNext = true; place(); }

  function start({ record = false } = {}) {
    if (st) return false;
    prepare?.();   // закрыть шторку и всплывающее, не трогая книгу
    st = { i: 0, narrow: isNarrow(), record, from: document.activeElement, announce: true, focusNext: true };
    show();
    return true;
  }

  function end(how) {
    if (!st) return;
    const { record, from } = st;
    st = null;
    layer?.remove(); layer = null;
    if (record) writeTour(storage, endValue(how));
    const back = from && from.isConnected ? from : root.querySelector('[data-tour=help], [data-fid="tab-book"]');
    back?.focus?.();
    onEnd?.(how);
  }

  function go(dir) {
    if (!st) return;
    const r = advance(st.i, stepsFor(st.narrow).length, dir);
    if (r.end) return end(r.end);
    st.i = r.i;
    show();
  }

  function onClick(e) {
    const b = e.target.closest('[data-t],[data-act="tour-skip"]');
    if (!b || b.getAttribute('aria-disabled') === 'true') return;
    const t = b.dataset.t ?? 'skip';
    if (t === 'next') go(1); else if (t === 'prev') go(-1); else end('skip');
  }

  // Клавиши: тур забирает все, чтобы под затемнением ничего не менялось (Enter/→ вперёд, ← назад, Esc выход, Tab по кругу).
  document.addEventListener('keydown', (e) => {
    if (!st) return;
    const a = keyAction(e.key);
    if (e.repeat) { e.stopImmediatePropagation(); if (a) e.preventDefault(); return; }   // удержанная клавиша шаги не листает
    if (e.key === 'Tab' && layer) {
      const f = [...layer.querySelectorAll('.tour-pop button:not([aria-disabled="true"])')];
      const i = f.indexOf(document.activeElement);
      if (!f.length) return;
      e.preventDefault(); e.stopImmediatePropagation();
      f[e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1)].focus();
      return;
    }
    if (a === 'next' && e.key === 'Enter' && document.activeElement?.matches?.('button') && layer?.contains(document.activeElement)) { e.stopImmediatePropagation(); return; }   // Enter на кнопке нажмёт её сам
    e.stopImmediatePropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!a) return;
    e.preventDefault();
    if (a === 'next') go(1); else if (a === 'prev') go(-1); else end('skip');
  }, true);

  window.addEventListener('resize', () => place());
  return { start, end, place, active, get index() { return st?.i ?? -1; } };
}
