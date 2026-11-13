// Перенос разворота в ленте (ЛОГИКА §21): жест мышью и пальцем.
// Пока жест идёт, двигаются только готовые миниатюры (transform): холст, панель и сама лента не перерисовываются.
// Итог отдаётся наружу один раз: onDrop(from, to). Отмена (Esc, выход за ленту, потеря указателя) порядок не меняет.

const THRESH = 6;     // px вдоль ленты: меньше — это щелчок
const HOLD = 300;     // мс удержания пальца
const TOUCH_SLOP = 8; // px: палец сдвинулся раньше удержания — это прокрутка
const EDGE = 56;      // px у края ленты, где она крутится сама
const MAXSCROLL = 20; // px за кадр
const AWAY = 120;     // px от ленты по вертикали: отпустили — перенос отменён
const LIFT = 16;      // px вертикального хода без сопротивления

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function createReorder({ root, canStart, onDrop, edgeHtml = { l: '', r: '' } }) {
  let pend = null;       // нажали, жест ещё не начался
  let st = null;         // жест идёт
  let settling = false;  // миниатюра садится на место
  let hush = 0;          // до какого момента глотать щелчок после жеста

  const durMs = () => {
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-2'));
    return Number.isFinite(v) ? v : 0;
  };

  const onDown = (e) => {
    if (st || pend || settling) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const th = e.target.closest?.('.film .thumb[data-sort]');
    if (!th || !canStart()) return;
    pend = { th, film: th.closest('.film'), id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', timer: null };
    if (pend.touch) pend.timer = setTimeout(() => { if (pend) begin(); }, HOLD);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
  };

  function onMove(e) {
    if (e.pointerId !== (st ?? pend)?.id) return;
    if (st) { st.px = e.clientX; st.py = e.clientY; return; }
    if (!pend) return;
    pend.cx = e.clientX; pend.cy = e.clientY;
    const dx = e.clientX - pend.x; const dy = e.clientY - pend.y;
    if (pend.touch) { if (Math.hypot(dx, dy) > TOUCH_SLOP) dropPending(); return; }
    if (Math.abs(dx) > THRESH) begin();
  }

  function dropPending() {
    if (pend?.timer) clearTimeout(pend.timer);
    pend = null;
    unlisten();
  }

  function unlisten() {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onCancel);
  }

  const stopTouchScroll = (e) => { if (e.cancelable) e.preventDefault(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } };
  const onBlur = () => finish(false);

  function begin() {
    const { th, film, id } = pend;
    if (pend.timer) clearTimeout(pend.timer);
    const px = pend.cx ?? pend.x; const py = pend.cy ?? pend.y;
    const items = [...film.querySelectorAll('.thumb[data-sort]')];
    const from = items.indexOf(th);
    if (items.length < 2 || from < 0 || !th.isConnected) return dropPending();
    const rects = items.map((el) => el.getBoundingClientRect());
    const fr = film.getBoundingClientRect();
    const step = rects[1].left - rects[0].left;
    const r = rects[from];
    const float = th.cloneNode(true);
    for (const a of ['data-go', 'data-sort', 'data-fid', 'data-tip', 'data-tip-pos', 'aria-current', 'aria-label']) float.removeAttribute(a);
    float.style.setProperty('--spread-ar', getComputedStyle(th).getPropertyValue('--spread-ar'));   // пропорция живёт на предке, в body её нет
    float.setAttribute('aria-hidden', 'true');
    float.tabIndex = -1;
    float.classList.add('lifted', 'float');
    // содержимое холстов при клонировании не копируется: переносим готовую картинку
    const src = th.querySelectorAll('canvas'); const dst = float.querySelectorAll('canvas');
    dst.forEach((c, i) => { try { c.getContext('2d').drawImage(src[i], 0, 0); } catch { /* пустая миниатюра */ } });
    Object.assign(float.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, margin: '0' });
    document.body.appendChild(float);
    const edges = ['l', 'r'].map((k) => {
      const d = document.createElement('div');
      d.className = `edge ${k}`; d.innerHTML = edgeHtml[k];
      Object.assign(d.style, { position: 'fixed', top: `${fr.top}px`, height: `${fr.height}px`, [k === 'l' ? 'left' : 'right']: k === 'l' ? `${fr.left}px` : `${innerWidth - fr.right}px`, opacity: '0', zIndex: '59' });
      document.body.appendChild(d);
      return d;
    });
    th.classList.add('slot');
    film.classList.add('sorting');
    try { th.setPointerCapture(id); } catch { /* указатель исчез */ }
    document.dispatchEvent(new Event('pointercancel'));   // подсказка рядом не нужна
    st = { th, film, id, items, from, to: from, step, r, float, edges, px, py, x0: pend.x, y0: pend.y, grabDX: pend.x - r.left, c0: rects[0].left - fr.left + film.scrollLeft, away: false, raf: 0 };
    pend = null;
    document.addEventListener('touchmove', stopTouchScroll, { passive: false });
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', onBlur);
    frame();
  }

  function frame() {
    if (!st) return;
    const s = st;
    const fr = s.film.getBoundingClientRect();
    // автопрокрутка у края
    let v = 0;
    if (s.px < fr.left + EDGE) v = -(1 - (s.px - fr.left) / EDGE);
    else if (s.px > fr.right - EDGE) v = 1 - (fr.right - s.px) / EDGE;
    v = clamp(v, -1, 1);
    const away = s.py < fr.top - AWAY || s.py > fr.bottom + AWAY;
    if (v && !away) s.film.scrollLeft += v * MAXSCROLL;
    s.edges[0].style.opacity = v < 0 && !away ? '1' : '0';
    s.edges[1].style.opacity = v > 0 && !away ? '1' : '0';
    place(s, fr);
    s.raf = requestAnimationFrame(frame);
  }

  // Положение поднятой миниатюры и место, куда она сядет (вызывается каждый кадр и при отпускании).
  function place(s, fr) {
    s.away = s.py < fr.top - AWAY || s.py > fr.bottom + AWAY;
    const dy = s.py - s.y0; const cl = clamp(dy, -LIFT, LIFT);
    s.float.style.left = `${s.px - s.grabDX}px`;
    s.float.style.top = `${s.r.top + cl + (dy - cl) * 0.5}px`;
    s.float.style.opacity = s.away ? '0.7' : '1';
    const content = s.px - s.grabDX - fr.left + s.film.scrollLeft;
    const to = s.away ? s.from : clamp(Math.round((content - s.c0) / s.step), 0, s.items.length - 1);
    if (to !== s.to) { s.to = to; layout(s); }
  }

  function layout(s) {
    s.items.forEach((el, j) => {
      let tx = 0;
      if (j === s.from) tx = (s.to - s.from) * s.step;
      else if (s.from < s.to && j > s.from && j <= s.to) tx = -s.step;
      else if (s.from > s.to && j >= s.to && j < s.from) tx = s.step;
      el.style.transform = tx ? `translateX(${tx}px)` : '';
    });
  }

  function onUp(e) { if (e.pointerId === (st ?? pend)?.id) { if (st) finish(true); else dropPending(); } }
  function onCancel(e) { if (e.pointerId === undefined) return; if (st) finish(false); else if (pend) dropPending(); }   // без pointerId — наш собственный сигнал для подсказки

  function finish(commit) {
    if (!st) return;
    const s = st;
    st = null;
    settling = true;
    cancelAnimationFrame(s.raf);
    place(s, s.film.getBoundingClientRect());
    unlisten();
    document.removeEventListener('touchmove', stopTouchScroll);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('blur', onBlur);
    hush = performance.now() + 80;
    s.edges.forEach((d) => d.remove());
    const target = commit && !s.away ? s.to : s.from;
    if (target !== s.to) { s.to = target; layout(s); }
    const fr = s.film.getBoundingClientRect();
    const dur = durMs();
    s.float.style.transition = dur ? `left ${dur}ms var(--ease), top ${dur}ms var(--ease), opacity ${dur}ms var(--ease)` : 'none';
    s.float.style.left = `${fr.left - s.film.scrollLeft + s.c0 + target * s.step}px`;
    s.float.style.top = `${s.r.top}px`;
    s.float.style.opacity = '1';
    const done = () => {
      s.float.remove();
      s.items.forEach((el) => { el.style.transform = ''; });
      s.th.classList.remove('slot');
      s.film.classList.remove('sorting');
      settling = false;
      if (target !== s.from) onDrop(s.from, target);
    };
    if (dur) setTimeout(done, dur + 30); else done();
  }

  // Щелчок сразу после жеста не должен открывать разворот.
  root.addEventListener('click', (e) => { if (performance.now() < hush) { e.stopPropagation(); e.preventDefault(); } }, true);
  root.addEventListener('pointerdown', onDown);
  // Ловит ли жест сейчас? Нужно, чтобы остальной код не перерисовывал ленту в это время.
  return { active: () => !!st || settling };
}
