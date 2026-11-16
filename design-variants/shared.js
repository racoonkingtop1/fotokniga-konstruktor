// Общая тестовая страница редактора для трёх вариантов. Данные и разметка одни и те же, различается только оформление (a.css, b.css, c.css).
const V = document.documentElement.dataset.v;
const PH = (n) => `../app/demo/zarajsk-hq/photos/${String(n).padStart(2, '0')}.jpg`;
const P = {
  photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-9 9"/>',
  layout: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 10h18M10 10v11"/>',
  text: '<path d="M5 7V4h14v3M12 4v16M9 20h6"/>',
  shapes: '<circle cx="8" cy="15" r="5"/><path d="M14 4h6v6h-6z"/>',
  bg: '<path d="M12 3a9 9 0 100 18c1.4 0 2-1 1.6-2-.5-1.2.2-2.5 1.6-2.5H17a4 4 0 004-4c0-5-4-9.5-9-9.5z"/><circle cx="7.5" cy="11" r=".8"/><circle cx="11" cy="7" r=".8"/><circle cx="16" cy="8" r=".8"/>',
  book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 19a2 2 0 012-2h13"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  cart: '<path d="M3 4h2l2.5 11h10L20 7H6.5"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  crop: '<path d="M6 2v14a2 2 0 002 2h14M2 6h14a2 2 0 012 2v14"/>',
  flip: '<path d="M12 3v18M8 7L3 12l5 5V7zM16 7l5 5-5 5V7z"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  l: '<path d="M15 5l-7 7 7 7"/>', r: '<path d="M9 5l7 7-7 7"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  share: '<path d="M12 16V3M7 8l5-5 5 5M5 14v5a2 2 0 002 2h10a2 2 0 002-2v-5"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
};
const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

// раскладки: [x, y, ширина, высота] в % от всего разворота
const LAY = {
  L1: [[4, 6, 42, 88], [54, 6, 42, 50], [54, 60, 20.5, 34], [75.5, 60, 20.5, 34]],
  L1T: [[4, 6, 42, 88], [54, 6, 42, 46], 'T', [54, 69, 20.5, 25], [75.5, 69, 20.5, 25]],
  L2: [[4, 6, 92, 88]],
  L3: [[4, 6, 26, 88], [34, 6, 26, 88], [64, 6, 32, 88]],
  L4: [[4, 6, 42, 42], [4, 52, 42, 42], [54, 6, 42, 88]],
  L5: [[4, 6, 20.5, 40], [25.5, 6, 20.5, 40], [4, 50, 42, 44], [54, 6, 42, 88]],
};
const SP = [
  { cover: true },
  { l: 'L2', p: [2] }, { l: 'L5', p: [3, 4, 6, 7] },
  { l: 'L1T', p: [5, 8, 12, 14], txt: ['Вечер у пианино', 'Зарайск, сентябрь 2026 · бабушкин дом'] },
  { l: 'L4', p: [9, 10, 11] }, { l: 'L3', p: [13, 15, 16] }, { l: 'L2', p: [17] },
  { l: 'L5', p: [18, 19, 20, 21] }, { l: 'L1', p: [22, 23, 24, 25] }, { l: 'L4', p: [26, 27, 28] },
  { l: 'L3', p: [29, 30, 31] }, { l: 'L2', p: [32] },
];
const used = new Set(SP.flatMap((s) => s.p || []));
let cur = 3;
let selIdx = 1;

const els = (s) => {
  if (s.cover) return `<div class="el" style="inset:0;background-image:url(../app/demo/zarajsk-hq/photos/cover.jpg)"></div>`;
  let pi = 0;
  return LAY[s.l].map((r) => {
    if (r === 'T') return `<div class="el txt" style="left:54%;top:53%;width:42%;height:14%"><b>${s.txt[0]}</b><span>${s.txt[1]}</span></div>`;
    const [x, y, w, h] = r;
    return `<div class="el" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;background-image:url(${PH(s.p[pi++])})"></div>`;
  }).join('');
};

function sheet() {
  const s = SP[cur];
  if (s.cover) return `<div class="pg">${els(s)}</div>`;
  const rects = LAY[s.l].filter((r) => r !== 'T');
  const [x, y, w, h] = rects[Math.min(selIdx, rects.length - 1)];
  return `<div class="pg">${els(s)}<div class="fold"></div></div>
  <div class="sel" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"><i></i><i></i><i></i><i></i><i></i><i></i><span class="dim">${Math.round(w * 0.6)} × ${Math.round(h * 0.3)} см</span></div>
  <div class="ctx" style="left:${x + w / 2}%;top:${y}%;margin-top:-14px">
    <button class="btn sm">${ic('swap')}Заменить</button><button class="btn sm">${ic('crop')}Обрезать</button><span class="vr"></span>
    <button class="ibtn" title="Отразить">${ic('flip')}</button><button class="ibtn" title="Удалить">${ic('trash')}</button><button class="ibtn" title="Ещё">${ic('more')}</button></div>`;
}

const rail = [['photo', 'Фото'], ['layout', 'Макеты'], ['text', 'Текст'], ['bg', 'Фон'], ['shapes', 'Элементы'], ['book', 'Книга']];
const sw = ['#FFFFFF', '#F2E8D5', '#E7C9A9', '#C9783A', '#8A9A5B', '#3F5A2E', '#2F5568', '#202020'];

function app() {
  const n = SP.length - 1;
  return `
<header class="top">
  ${V === 'c1' ? '' : `<div class="brand"><i>${ic('book')}</i><span>Фотокнига</span></div>`}
  <div class="tdoc"><b>Осенний Зарайск</b><small>Сохранено</small></div>
  <span class="sp"></span>
  <button class="ibtn" title="Отменить">${ic('undo')}</button><button class="ibtn" title="Повторить">${ic('redo')}</button>
  <div class="seg"><button class="on">Редактор</button><button>Листалка</button></div>
  <button class="btn">${ic('share')}Поделиться</button>
  <button class="btn pri">${ic('cart')}Заказать печать</button>
</header>
<nav class="rail">${rail.map(([i, t], k) => `<button class="${k ? '' : 'on'}">${ic(i)}<span>${t}</span></button>`).join('')}<span class="sp"></span></nav>
<aside class="panel">
  <div class="ptabs">${rail.map(([i, t], k) => `<button class="${k ? '' : 'on'}" aria-label="${t}" data-tip="${t}">${ic(i)}<span>${t}</span></button>`).join('')}</div>
  <div class="ph">
    <div class="row"><h2>Фото</h2><span class="sp"></span><button class="btn sm pri">${ic('upload')}Загрузить</button></div>
    <label class="search">${ic('search')}<input placeholder="Найти фото" aria-label="Найти фото"></label>
    <div class="chips"><button class="chip on">Все 34</button><button class="chip">Не в книге ${34 - used.size}</button><button class="chip">В книге ${used.size}</button></div>
  </div>
  <div class="pgrid">${Array.from({ length: 24 }, (_, i) => i + 1).map((k) => `<button class="pic${used.has(k) ? ' used' : ''}" style="background-image:url(${PH(k)})" aria-label="Фото ${k}">${used.has(k) ? '<span class="n">1</span>' : ''}</button>`).join('')}</div>
  <div class="pfoot">${ic('spark')}<span><b>Автораскладка</b> расставит фото по разворотам</span></div>
</aside>
<main class="stage">
  <div class="shead"><h1 id="sh1"></h1><small id="sh2"></small><span class="sp"></span></div>
  <div class="canvas"><div class="sheet" id="sheet"></div></div>
  <button class="arrow l" aria-label="Предыдущий разворот">${ic('l')}</button><button class="arrow r" aria-label="Следующий разворот">${ic('r')}</button>
  <div class="hintbar" data-tip="Переставить разворот"><kbd>Alt</kbd><kbd>←</kbd><kbd>→</kbd>${V === 'c1' ? '' : ' переставить разворот'}</div>
  <div class="zoom"><button class="ibtn">${ic('minus')}</button><span>78%</span><button class="ibtn">${ic('plus')}</button></div>
</main>
<aside class="props">
  <div class="ph"><div class="row"><h2>Фото</h2><span class="sp"></span><button class="ibtn" title="Ещё">${ic('more')}</button></div></div>
  <div class="psec"><h3>Рамка</h3>
    <div class="fld"><label>Скругление<output>8</output></label><input type="range" min="0" max="40" value="8" style="--v:20%"></div>
    <div class="fld"><label>Толщина рамки<output>0,5 мм</output></label><input type="range" min="0" max="40" value="12" style="--v:30%"></div>
    <div class="fld"><label>Зазор между фото<output>0,5 мм</output></label><input type="range" min="0" max="40" value="12" style="--v:30%"></div>
  </div>
  <div class="psec"><h3>Фон страницы</h3><div class="sw">${sw.map((c, i) => `<b class="${i === 1 ? 'on' : ''}" style="background:${c}"></b>`).join('')}</div></div>
  <div class="psec"><h3>Действия</h3><div class="two"><button class="btn">${ic('swap')}Заменить</button><button class="btn">${ic('crop')}Обрезать</button><button class="btn">${ic('flip')}Отразить</button><button class="btn">${ic('trash')}Убрать</button></div></div>
  <div class="psec"><h3>Проверка печати</h3><div class="card"><span class="ok">${ic('check')}</span><div><b>Всё в порядке</b><span>Разрешение 300 dpi, текст в безопасной зоне</span></div></div></div>
</aside>
<footer class="film">
  <div class="fl" id="fl"></div>
  <div class="fstat"><span>Книга</span><b>${n} разворотов · ${n * 2} стр.</b></div>
</footer>`;
}

function film() {
  const fl = document.getElementById('fl');
  fl.innerHTML = SP.map((s, i) => `<button class="th${i === cur ? ' on' : ''}" data-i="${i}" aria-label="${s.cover ? 'Обложка' : 'Разворот ' + i}"><div class="mini${s.cover ? ' cv' : ''}">${els(s)}</div><span>${s.cover ? 'Обложка' : i}</span></button>`).join('')
    + `<button class="add" aria-label="Добавить разворот"><div>${ic('plus')}<span>Разворот</span></div></button>`;
}

function head() {
  const s = SP[cur];
  document.getElementById('sh1').textContent = s.cover ? 'Обложка' : `Разворот ${cur}`;
  document.getElementById('sh2').textContent = s.cover ? 'Корешок 8 мм · 30 × 20 см' : `из ${SP.length - 1} · страницы ${cur * 2 - 1}–${cur * 2}`;
  document.getElementById('sheet').innerHTML = sheet();
  document.querySelectorAll('.th').forEach((b) => b.classList.toggle('on', +b.dataset.i === cur));
}

document.body.innerHTML = `<div class="app">${app()}</div>`;
film(); head();
document.getElementById('fl').addEventListener('click', (e) => { const b = e.target.closest('.th'); if (b) { cur = +b.dataset.i; selIdx = 1; head(); } });
document.querySelector('.arrow.l').onclick = () => { cur = Math.max(0, cur - 1); head(); };
document.querySelector('.arrow.r').onclick = () => { cur = Math.min(SP.length - 1, cur + 1); head(); };
document.getElementById('sheet').addEventListener('click', (e) => {
  const el = e.target.closest('.el:not(.txt)'); const s = SP[cur]; if (!el || s.cover) return;
  selIdx = [...el.parentElement.querySelectorAll('.el:not(.txt)')].indexOf(el); head();
});
document.querySelectorAll('.rail button,.ptabs button,.chip').forEach((b) => b.addEventListener('click', () => {
  b.parentElement.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); b.classList.add('on');
}));
document.querySelectorAll('input[type=range]').forEach((r) => r.addEventListener('input', () => {
  r.style.setProperty('--v', `${(r.value - r.min) / (r.max - r.min) * 100}%`);
}));
document.title = `Фотокнига: вариант ${V.toUpperCase()}`;
