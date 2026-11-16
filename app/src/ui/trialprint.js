// Пробная печать 1:1 (ЛОГИКА §26): окно и страница печати. Решения о листах — core/trialprint.js.
// Файлов не создаёт, книгу не меняет: листы рисуются в холсты и уходят в окно печати браузера.

import { drawSpread } from './render.js';
import { planSheets, sheetLabel, sheetLine, totalSheets, A4, PAD, OVERLAP, DPI, TEST_FRAME, TEST_PT, ptMm, mmPx } from '../core/trialprint.js';
import { esc, ic, tip, seg, stepper, banner } from './html.js';

const COVER = -1;
const K = DPI / 25.4;   // пикселей на мм
const FONT = 'Inter, Arial, sans-serif';
const TEXT = {
  memory: 'Не хватает памяти для листов: выберите другой разворот или закройте лишние вкладки',
  toomany: 'Не помещается в 12 листов',
  open: 'Печать не открылась. Откройте её клавишами Ctrl+P',
};

export function createTrial({ store, layoutOf, bitmapOf, metaOf, fonts, refresh }) {
  let t = null;        // состояние окна; null — закрыто
  let token = 0;       // номер последнего предпросмотра: старые ответы отбрасываются
  let printing = null; // узел страницы печати, пока он в документе

  const spreads = () => store.get().project.spreads.length;
  const sheetPx = (land) => (land ? [mmPx(A4[1]), mmPx(A4[0])] : [mmPx(A4[0]), mmPx(A4[1])]);
  const free = (c) => { if (c) { c.width = 1; c.height = 1; } };

  function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx || c.width !== w) throw Object.assign(new Error('memory'), { code: 'memory' });
    return [c, ctx];
  }

  // ---------- листы ----------
  function testSheet() {
    const [w, h] = sheetPx(false);
    const [c, ctx] = newCanvas(w, h);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.setTransform(K, 0, 0, K, 0, 0);
    const text = (s, x, y, size, align = 'left') => { ctx.font = `${size}px ${FONT}`; ctx.textAlign = align; ctx.fillStyle = '#000'; ctx.fillText(s, x, y); };
    ctx.strokeStyle = '#888'; ctx.lineWidth = 0.3; ctx.setLineDash([2, 1.5]);
    ctx.strokeRect(TEST_FRAME, TEST_FRAME, A4[0] - 2 * TEST_FRAME, A4[1] - 2 * TEST_FRAME);
    ctx.setLineDash([]);
    text('Пробная печать 1:1 · тест-лист', 105, 14, 4, 'center');
    ctx.strokeStyle = '#000'; ctx.lineWidth = 0.4; ctx.strokeRect(55, 30, 100, 100);
    text('100 мм', 105, 27, 3, 'center');
    text('100 мм', 158, 82, 3);
    text('приложите линейку', 105, 82, 3, 'center');
    let y = 150;
    for (const pt of TEST_PT) { text(`${pt} pt · Образец подписи`, 20, y, ptMm(pt)); y += ptMm(pt) + 6; }
    text('Если пунктирная рамка (5 мм от края) видна со всех сторон,', 20, 262, 3.2);
    text('принтер печатает до края. Если срезана, поля шире 5 мм.', 20, 267, 3.2);
    return c;
  }

  // Линии поверх макета (мм макета): обрез, линия риска, сгиб — для разворота; зоны и безопасная зона — для обложки.
  function guideLines(ctx, L, cover) {
    const line = (color, dash, x1, y1, x2, y2) => { ctx.strokeStyle = color; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    const rect = (color, dash, r) => { ctx.strokeStyle = color; ctx.setLineDash(dash); ctx.strokeRect(r.x, r.y, r.w, r.h); };
    ctx.lineWidth = 0.3;
    if (cover) {
      const z = L.zones;
      rect('#e8890c', [1.5, 1], { x: z.safe.x[0], y: z.safe.y[0], w: z.safe.x[1] - z.safe.x[0], h: z.safe.y[1] - z.safe.y[0] });
      for (const x of [z.flapLeft[1], z.back[1], z.spine[1], z.front[1]]) line('#2f6fe0', [3, 1.5], x, 0, x, L.size.h);
    } else {
      rect('#d33', [3, 1.5], L.guides.trim);
      rect('#e8890c', [1.5, 1], L.guides.safe);
      line('#2f6fe0', [3, 1.5], L.guides.fold, 0, L.guides.fold, L.size.h);
    }
    ctx.setLineDash([]);
  }

  function pieceSheet(full, L, P, s, cover) {
    const [w, h] = sheetPx(P.land);
    const [c, ctx] = newCanvas(w, h);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.setTransform(K, 0, 0, K, 0, 0);
    // кусок макета: ровно 1 мм = 1 мм
    ctx.drawImage(full, s.x0 * K, s.y0 * K, s.vw * K, s.vh * K, PAD, PAD, s.vw, s.vh);
    ctx.save();
    ctx.beginPath(); ctx.rect(PAD, PAD, s.vw, s.vh); ctx.clip();
    ctx.translate(PAD - s.x0, PAD - s.y0);
    guideLines(ctx, L, cover);
    ctx.restore();
    // нахлёст: тёмная полоса со стороны соседа
    ctx.fillStyle = 'rgba(0,0,0,.1)';
    const left = s.left ? P.sheets[s.k - 1] : null;
    const top = s.top ? P.sheets[s.k - P.cols] : null;
    if (s.right) ctx.fillRect(PAD + s.vw - OVERLAP, PAD, OVERLAP, s.vh);
    if (s.bottom) ctx.fillRect(PAD, PAD + s.vh - OVERLAP, s.vw, OVERLAP);
    if (left) ctx.fillRect(PAD, PAD, left.x0 + left.vw - s.x0, s.vh);
    if (top) ctx.fillRect(PAD, PAD, s.vw, top.y0 + top.vh - s.y0);
    // уголки куска и подпись
    ctx.strokeStyle = '#000'; ctx.lineWidth = 0.25;
    for (const [cx, cy, dx, dy] of [[PAD, PAD, 1, 1], [PAD + s.vw, PAD, -1, 1], [PAD, PAD + s.vh, 1, -1], [PAD + s.vw, PAD + s.vh, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * 3, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * 3); ctx.stroke();
    }
    ctx.font = `3px ${FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = '#000';
    ctx.fillText(sheetLabel(s, P.n, cover), PAD, 5.2);
    return c;
  }

  // Все листы выбранного режима → { sheets: [{ canvas, land, line }], missing }. Бросает { code }.
  async function build(mode, index, cover) {
    const out = [];
    let missing = 0;
    try {
      if (mode !== 'spread') out.push({ canvas: testSheet(), land: false, line: 'Тест-лист · 1 лист' });
      if (mode !== 'test') {
        const L = layoutOf(cover ? COVER : index);
        const P = planSheets(L.size.w, L.size.h);
        if (!P.ok) throw Object.assign(new Error(P.code), { code: P.code });
        missing = L.cells.filter((x) => x.state === 'missing').length;
        const [fw, fh] = [mmPx(L.size.w), mmPx(L.size.h)];
        const [full, fctx] = newCanvas(fw, fh);
        try {
          drawSpread(fctx, L, bitmapOf, metaOf, { fonts, onColorFail: () => { throw Object.assign(new Error('memory'), { code: 'memory' }); } });
          for (const s of P.sheets) out.push({ canvas: pieceSheet(full, L, P, s, cover), land: P.land, line: sheetLine(s, P.n) });
        } finally { free(full); }
      }
    } catch (e) {
      for (const o of out) free(o.canvas);
      throw Object.assign(new Error(e.code ?? 'memory'), { code: e.code ?? 'memory' });
    }
    return { sheets: out, missing };
  }

  // ---------- окно ----------
  function plan() {
    if (t.mode === 'test') return null;
    const L = layoutOf(t.cover ? COVER : t.n - 1);
    return planSheets(L.size.w, L.size.h);
  }

  async function makePreview() {
    const my = ++token;
    t.preview = null; t.err = ''; t.retry = false; t.busy = true; t.missing = 0;
    const P = plan();
    if (P && !P.ok) { t.err = TEXT[P.code] ?? TEXT.memory; t.busy = false; return refresh(); }
    t.total = totalSheets(t.mode, P);
    t.list = null;
    refresh();
    let r;
    try { r = await build(t.mode, t.n - 1, t.cover); } catch (e) {
      if (my !== token || !t) return;
      t.err = TEXT[e.code] ?? TEXT.memory; t.busy = false; return refresh();
    }
    if (my !== token || !t) { for (const s of r.sheets) free(s.canvas); return; }
    const pick = r.sheets[Math.min(t.mode === 'spread' ? 0 : r.sheets.length > 1 ? 1 : 0, r.sheets.length - 1)];
    try {
      const w = pick.land ? 475 : 336;
      const [c, ctx] = newCanvas(w, Math.round(w * (pick.land ? A4[0] / A4[1] : A4[1] / A4[0])));
      ctx.drawImage(pick.canvas, 0, 0, c.width, c.height);
      t.preview = c.toDataURL('image/png');
      t.previewLand = pick.land;
      free(c);
    } catch { t.preview = null; }
    t.list = r.sheets.map((s) => s.line);
    t.missing = r.missing;
    for (const s of r.sheets) free(s.canvas);
    t.busy = false;
    refresh();
  }

  function open() {
    const s = store.get();
    const cover = s.cur === COVER;
    t = { mode: 'both', n: cover ? 1 : s.cur + 1, cover, err: '', busy: true, preview: null, list: null, total: 0, missing: 0 };
    makePreview();
  }
  function close() { token++; t = null; cleanup(); }
  const active = () => !!t;

  function setMode(m) { if (!t || t.mode === m || !['test', 'spread', 'both'].includes(m)) return; t.mode = m; return makePreview(); }
  function toggleCover() { if (!t) return; t.cover = !t.cover; return makePreview(); }
  function step(d) { if (!t || t.cover) return; const n = Math.max(1, Math.min(spreads(), t.n + d)); if (n === t.n) return; t.n = n; return makePreview(); }

  // ---------- печать ----------
  function cleanup() {
    if (!printing) return;
    for (const c of printing.querySelectorAll('canvas')) free(c);
    printing.remove(); printing = null;
  }

  async function print() {
    if (!t || t.busy || (t.err && !t.retry)) return;
    t.busy = true; t.err = ''; t.retry = false; refresh();
    let r;
    try { r = await build(t.mode, t.n - 1, t.cover); } catch (e) {
      if (!t) return;
      t.err = TEXT[e.code] ?? TEXT.memory; t.busy = false; return refresh();
    }
    cleanup();
    printing = document.createElement('div');
    printing.id = 'trial-print'; printing.className = 'trial-print';
    for (const s of r.sheets) {
      const page = document.createElement('div');
      page.className = `tp-sheet ${s.land ? 'land' : 'port'}`;
      s.canvas.removeAttribute('style');
      page.append(s.canvas);
      printing.append(page);
    }
    document.body.append(printing);
    window.addEventListener('afterprint', cleanup, { once: true });
    try { window.print(); } catch { if (t) { t.err = TEXT.open; t.retry = true; } cleanup(); }
    if (t) { t.busy = false; refresh(); }
  }

  // ---------- разметка ----------
  function html(shell) {
    const e = t.err ? `<div class="banner bad">${ic('warn')}<span class="t">${esc(t.err)}</span></div>` : '';
    const modes = seg('trial-mode', t.mode, [['test', 'Тест-лист'], ['spread', t.cover ? 'Обложка' : 'Разворот'], ['both', 'Тест-лист и разворот']], 'Что печатать');
    const which = t.mode === 'test' ? '' : `<div class="field"><label>Какой</label><div class="row" style="gap:var(--s2)">${t.cover ? '' : stepper('trialn', t.n, 'Номер разворота', { min: 1, max: spreads() })}<button class="chip" data-act="trial-cover" data-fid="trial-cover" aria-pressed="${t.cover}">Обложка</button></div></div>`;
    const info = banner('info', 'В окне печати браузера: масштаб 100 %, поля «Нет», колонтитулы выключить');
    const miss = t.missing ? banner('warn', `Фото не найдены: ${t.missing}. Эти ячейки напечатаются серыми`) : '';
    const P = t.err && !t.retry ? null : t.mode === 'test' ? null : plan();
    const land = P?.ok && P.land && t.mode !== 'test';
    const sum = (t.err && !t.retry) || !t.list ? '' : `<div class="hint" style="margin:0">Листов: ${t.total}${P?.ok ? ` (A4 ${land ? 'альбомные' : 'портретные'}, поле ${PAD} мм, нахлёст ${OVERLAP} мм)` : ' (A4 портрет)'}</div><ul class="list">${t.list.map((x) => `<li><span class="tx">${esc(x)}</span></li>`).join('')}</ul>`;
    const busy = !t.err && !t.list ? '<span class="hint">Готовлю листы…</span>' : '';
    const left = `${e}${modes}${which}${info}${miss}${busy}${sum}`;
    const prev = t.preview ? `<div style="flex:0 0 auto"><img alt="Предпросмотр листа" src="${t.preview}" width="${t.previewLand ? 475 : 336}" style="background:#fff;box-shadow:var(--shadow-2);display:block;max-width:100%;height:auto"></div>` : '';
    const body = `<div style="display:flex;gap:var(--s4);align-items:flex-start;flex-wrap:wrap"><div style="flex:1 1 280px;display:flex;flex-direction:column;gap:var(--s3)">${left}</div>${prev}</div>`;
    const off = (t.err && !t.retry) || t.busy;
    const foot = `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Закрыть</button><button class="btn primary" data-act="trial-print" data-fid="trial-print" data-primary${off ? ' aria-disabled="true"' : ''}${tip('trial-print', 'top')}>${ic('print')}Печатать</button>`;
    return shell('Пробная печать 1:1', body, foot, true);
  }

  return { open, close, active, setMode, toggleCover, step, print, html };
}
