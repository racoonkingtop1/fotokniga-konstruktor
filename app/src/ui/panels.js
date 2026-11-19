// Правая панель: вкладки «Разворот / Обложка», «Фото», «Текст», «Книга». Только разметка; события разбирает main.js по data-атрибутам.
// cx — всё нужное для показа: { s, ui, profile, project, isCover, page, sel, selCell, selText, content, meta, checks, usage, plan }.

import { PRESETS, hasFoldEdge } from '../core/grid.js';
import { LIMITS } from '../core/project.js';
import { COVER_TEMPLATES, roleName, unplacedTexts, readyMatch } from '../core/cover.js';
import { LIMITS as TXT } from '../core/text.js';
import { FONT_PAIRS } from '../core/edit.js';
import { formatShot } from '../core/exif.js';
import { spreadRange } from '../core/profile.js';
import { spreadOnly as shapeSpreadOnly, LAYOUTS_MAX } from '../core/layouts.js';
import { coverZones, coverSize } from '../core/profile.js';
import { esc, ic, tip, help, lblh, seg, stepper, numRu, acc, banner, plural } from './html.js';
import { metaLine, LIMITS as SNAP } from '../core/snapshots.js';
import { colorAcc } from './colorpanel.js';
import { tiltMinZoom } from '../core/tilt.js';

// Источник снимка у NEF (ЛОГИКА §45.4): снимок камеры или проявка RAW.
function devBlock(d) {
  const raw = d.on;
  const note = d.busy
    ? `<div class="banner info">${ic('info')}<span class="t">Проявляется… ${d.busy.done + 1} из ${d.busy.total}</span><button class="btn" data-act="dev-cancel" data-fid="dev-cancel">Отмена</button></div><div class="bar"><i style="width:${Math.round((d.busy.done / d.busy.total) * 100)}%"></i></div>`
    : d.msg ? banner('warn', esc(d.msg))
    : raw ? '<span class="hint">Проявка RAW: баланс белого камеры, sRGB. Светлее и контрастнее делает «Цвет» (кнопка «Авто»)</span>'
    : '<span class="hint">Взят встроенный снимок камеры</span>';
  return `<div class="field"><span class="lbl">Источник снимка</span></div>${seg('dev', raw ? 'raw' : 'cam', [['cam', 'Снимок камеры'], ['raw', 'Проявка RAW']], 'Источник снимка', { stretch: true })}${note}<button class="btn" data-act="dev-all" data-fid="dev-all"${d.busy ? ' aria-disabled="true"' : ''}>Для всех NEF книги</button>`;
}

export const fmtTilt = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',') + '°';

// Ползунок «Поворот» (ЛОГИКА §44): −180…+180°, шаг 0,1; значение в десятых долях градуса.
function tiltRow(v, off) {
  return `<div class="tone"><div class="th"><label for="c-tilt"${tip(off ? 'tilt-na' : 'tilt', 'top')}>Поворот</label><output class="tv${v ? ' ch' : ''}">${fmtTilt(v)}</output><button class="rs" data-act="tilt-reset" data-fid="tilt-rs" aria-label="Сбросить «Поворот»"${v && !off ? '' : ' aria-disabled="true"'}${tip('tilt-reset', 'top')}>${ic('undo')}</button></div><input id="c-tilt" class="range zero" type="range" min="-1800" max="1800" step="1" value="${Math.round(v * 10)}" data-field="tilt" data-fid="tilt" aria-label="Поворот: влево против часовой стрелки, вправо по часовой" aria-valuetext="${fmtTilt(v).replace('°', ' градусов')}"${off ? ' disabled' : ''}></div>`;
}

const TP = window.TIPS;
const cum = (a) => a.reduce((o, x) => (o.push(o[o.length - 1] + x), o), [0]);

export function presetOf(grid) {
  const same = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
  return PRESETS.find((p) => same(p.rows, grid.rows) && same(p.cols, grid.cols) && p.cells.length === grid.cells.length
    && p.cells.every(([r, c, rs, cs], i) => grid.cells[i].r === r && grid.cells[i].c === c && grid.cells[i].rs === rs && grid.cells[i].cs === cs))?.id;
}

const previewBoxes = (p) => {
  const cs = cum(p.cols); const rs = cum(p.rows);
  return p.cells.map(([r, c, rr, cc], i) => `<i style="left:${cs[c] * 100}%;top:${rs[r] * 100}%;width:${(cs[c + cc] - cs[c]) * 100}%;height:${(rs[r + rr] - rs[r]) * 100}%;background:var(--ph-${(i % 8) + 1})"></i>`).join('');
};

// Совпала ли сетка со своей раскладкой (по форме, как presetOf для готовых).
export function myOf(grid, my) {
  const same = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
  const cells = [...grid.cells].sort((a, b) => a.r - b.r || a.c - b.c);
  return my.find((p) => same(p.rows, grid.rows) && same(p.cols, grid.cols) && p.cells.length === cells.length
    && p.cells.every(([r, c, rs, cs], i) => cells[i].r === r && cells[i].c === c && cells[i].rs === rs && cells[i].cs === cs))?.id;
}

// my — свои раскладки (§32); ro — режим «только чтение»: свои видны, но отключены.
export function layoutCards(sp, my = [], ro = false) {
  const pages = sp.gridMode === 'pages';
  const L = PRESETS;   // «Одна на разворот» в списке всегда (§52): в режиме «По страницам» нажатие переключает режим
  const cur = presetOf(sp.grid);
  const curMy = cur ? undefined : myOf(sp.grid, my);
  const cards = `<div class="cards">${L.map((p) => `<button class="card" data-preset="${p.id}" data-fid="pr-${p.id}" aria-pressed="${p.id === cur}"><span class="pv">${previewBoxes(p)}</span><span class="t">${p.title}</span></button>`).join('')}</div>`;
  const mine = my.length ? `<div class="cards">${my.map((p) => {
    const wide = shapeSpreadOnly(p);
    const off = ro || (pages && wide);
    const why = ro ? 'Режим «только чтение»' : pages && wide ? 'Только в режиме «на весь разворот»' : '';
    return `<span class="card-wrap"><button class="card" data-my="${esc(p.id)}" data-fid="my-${esc(p.id)}" aria-pressed="${p.id === curMy}"${off ? ' aria-disabled="true"' : ''}${why ? ` title="${esc(why)}"` : ''}><span class="pv">${previewBoxes(p)}</span><span class="t">${esc(p.name)}</span>${wide ? '<small class="hint">весь разворот</small>' : ''}</button><button class="card-x" data-act="my-del" data-id="${esc(p.id)}" data-fid="mydel-${esc(p.id)}" aria-label="Удалить раскладку «${esc(p.name)}»"${ro ? ' aria-disabled="true"' : ''}${tip('my-del')}>${ic('close')}</button></span>`;
  }).join('')}</div>` : '';
  const html = `${cards}${my.length ? `<span class="lbl">Мои раскладки · ${my.length} из ${LAYOUTS_MAX}</span>` : ''}${mine}`;
  return { html, cur: cur ?? curMy, curMy, curName: cur ? PRESETS.find((p) => p.id === cur)?.title : my.find((p) => p.id === curMy)?.name };
}

const colorField = (key, label, value, { k = '' } = {}) =>
  `<div class="row sb"><span class="lbl">${label}</span><span class="row"><span class="hint">${value}</span><input class="inp color" type="color" value="${value}" data-color="${key}" data-fid="color-${key}" aria-label="${esc(label)}"${k ? tip(k) : ''}></span></div>`;

// Схема шаблона обложки для карточки: цветные прямоугольники в долях.
const TPL_ART = {
  v7: '<i style="left:0;top:0;width:100%;height:100%;background:#EFE6D4"></i><i style="left:62%;top:0;width:38%;height:100%;background:var(--ph-1)"></i><i style="left:66%;top:62%;width:30%;height:22%;background:#5B2D14"></i>',
  panorama: '<i style="left:0;top:0;width:100%;height:100%;background:var(--ph-8)"></i><i style="left:62%;top:20%;width:30%;height:14%;background:rgba(255,255,255,.75)"></i>',
  front: '<i style="left:0;top:0;width:100%;height:100%;background:#2F3E2E"></i><i style="left:58%;top:12%;width:34%;height:56%;background:var(--ph-3)"></i><i style="left:62%;top:78%;width:26%;height:8%;background:#F2E8D8"></i>',
  type: '<i style="left:0;top:0;width:100%;height:100%;background:#F5F0E6"></i><i style="left:60%;top:30%;width:32%;height:16%;background:#2B2018"></i><i style="left:66%;top:56%;width:20%;height:6%;background:#8A4A28"></i>',
  ready: '<i style="left:0;top:0;width:100%;height:100%;background:var(--ph-5)"></i>',
};

function coverBody(cx) {
  const { project, ui } = cx;
  const c = project.cover;
  const cards = `<div class="cards">${COVER_TEMPLATES.map((t) => `<button class="card" data-act="cover-tpl" data-v="${t.id}" data-fid="tpl-${t.id}" aria-pressed="${t.id === c.template}"><span class="pv" style="aspect-ratio:666/240">${TPL_ART[t.id]}</span><span class="t">${t.title}</span></button>`).join('')}</div>`;
  const bg = `${colorField('cover-bg', 'Цвет фона', c.bg)}<div class="hint">Обложка печатается другим способом, цвет будет немного отличаться от цвета внутри книги</div>`;
  const extra = c.template === 'v7' ? colorField('cover-plate', 'Цвет плашки', c.plate) : c.template === 'type'
    ? `<label class="check"><input type="checkbox" data-act="cover-frame" data-fid="cover-frame"${c.frame ? ' checked' : ''}>Рамка-линия</label>` : '';
  const spine = coverZones(cx.profile, c.spineMm);
  const isReady = c.template === 'ready';
  const note = spine.spineTextAllowed || isReady ? '' : banner('warn', 'Корешок тоньше 10 мм: текст на нём не помещается');
  const load = `<button class="btn" style="width:100%" data-act="cover-file" data-fid="cover-file"${tip('cover-file')}>${ic('image')}Загрузить готовую обложку</button>`;
  return `${formatField(cx)}${load}${isReady ? readyInfo(cx) : ''}${acc(ui.open, 'cover-tpl', 'Шаблон', COVER_TEMPLATES.find((t) => t.id === c.template).title, cards)}${acc(ui.open, 'cover-bg', 'Фон', c.bg, bg + extra)}${note}${snapsAcc(cx)}${trialAcc(cx)}`;
}

// Готовая обложка: нужный и загруженный размер; если пропорции не те (W11) — предупреждение и три действия.
function readyInfo(cx) {
  const { project, profile, meta } = cx;
  const content = project.cover.slots?.full;
  const ph = content?.photo != null ? meta(content.photo) : undefined;
  const cs = coverSize(profile, project.cover.spineMm);
  if (!ph || !cs.ok) return `<span class="hint">Файл не выбран. Нужно ${cs.ok ? `${cs.widthPx}×${cs.heightPx} px` : 'другой корешок'}</span>`;
  const m = readyMatch(cs, ph, content);
  const line = `<div class="row sb"><span class="hint">Нужно ${m.needW}×${m.needH} px · загружено ${m.haveW}×${m.haveH} px</span>${help('cover-file-size')}</div>`;
  const touched = content.fit === 'contain' || content.crop !== undefined;
  if (m.ok || touched) return line;
  const row = `<div class="row" style="flex-wrap:wrap;gap:var(--s2)"><button class="btn sm" data-act="cover-contain" data-fid="cover-contain">Вписать целиком</button><button class="btn sm" data-act="cover-adjust" data-fid="cover-adjust">Подогнать вручную</button><button class="btn sm" data-act="cover-file" data-fid="cover-file-again">Выбрать другой файл</button></div>`;
  return `${line}${banner('warn', `Пропорции файла обложки не совпадают: нужно ${m.needW}×${m.needH} px, а файл ${m.haveW}×${m.haveH}. Края обрежутся. Вместите целиком или подгоните в рамке`)}${row}`;
}

// Выбор числа строк и столбцов, как в Word перед созданием таблицы: 5 строк × 6 столбцов квадратиков и подпись.
export const GP_ROWS = 5;
export const GP_COLS = 6;
const picker = (key, rows, cols) =>
  `<div class="gridpick" data-gridpick="${key}"><div class="gp-grid" role="group" aria-label="Строк × столбцов">${Array.from({ length: GP_ROWS * GP_COLS }, (_, i) => {
    const r = Math.floor(i / GP_COLS) + 1; const c = (i % GP_COLS) + 1;
    return `<button class="gp" data-act="gp" data-key="${key}" data-r="${r}" data-c="${c}" data-fid="gp-${key}-${r}-${c}" tabindex="-1" aria-label="${r} ${plural(r, 'строка', 'строки', 'строк')}, ${c} ${plural(c, 'столбец', 'столбца', 'столбцов')}"></button>`;
  }).join('')}</div><div class="gp-label" data-def="${rows} × ${cols}">${rows} × ${cols}</div></div>`;

// Область правки в меню (§37): «Все развороты / Этот разворот», одна строка на меню (key: layout | bg | spacing).
// Неактивна в режиме «только чтение» и когда разворотов нет; на узком экране поля и зазоры не правятся, строки там нет.
function reachRow(cx, key) {
  if (key === 'spacing' && cx.narrow) return '';
  const n = cx.project.spreads.length;
  const off = !n || !!cx.snaps?.ro;
  const sel = n && cx.ui.reach[key] === 'all' ? 'all' : 'this';
  const hint = sel === 'all' ? `<span class="hint">${n === 1 ? 'Изменения коснутся 1 разворота' : `Изменения коснутся всех ${n} разворотов`}</span>` : '';
  return `${seg(`reach-${key}`, sel, [['all', 'Все развороты', 'scope-all', off], ['this', 'Этот разворот', 'scope-this', off]], 'К чему применять изменения', { stretch: true })}${hint}`;
}

function gridBody(cx) {
  const { ui, project, s } = cx;
  const sp = project.spreads[s.cur];
  const pages = sp.gridMode === 'pages';
  const wide = ui.reach.layout === 'all' && project.spreads.length > 0;
  const scope = seg('scope', wide ? 'all' : ui.scope, [['all', pages ? 'Обе страницы' : 'Весь разворот'], ['left', 'Левая', null, wide], ['right', 'Правая', null, wide]], 'Где менять сетку', { stretch: true });
  const mode = seg('gmode', sp.gridMode, [['pages', 'По страницам', 'grid'], ['spread', 'На весь разворот', 'grid']], 'Режим сетки', { stretch: true });
  return `<div class="field"><span class="lbl">Режим</span>${mode}</div>
    <div class="field"><span class="lblh"><span class="lbl">Где</span>${help('grid-scope')}</span>${scope}</div>
    ${picker('grid', ui.gp.rows, ui.gp.cols)}
    <div class="row sb"><span class="lbl">Строк</span>${stepper('gprows', ui.gp.rows, 'Строк', { min: 1, max: 10 })}</div>
    <div class="row sb"><span class="lbl">Столбцов</span>${stepper('gpcols', ui.gp.cols, 'Столбцов', { min: 1, max: 15 })}</div>
    <button class="btn primary" data-act="gp-apply" data-key="grid" data-fid="gp-apply-grid">${ic('grid')}Применить ${ui.gp.rows} × ${ui.gp.cols}</button>
    ${pages ? '<span class="hint">«Обе страницы»: сетка на каждой странице отдельно, сгиб остаётся на месте</span>' : ''}`;
}

function cellBody(cx) {
  const { ui, merge } = cx;
  const off = (v) => (v ? '' : ' aria-disabled="true"');
  return `<div class="row sb"><span class="lbl">Строк</span>${stepper('cgprows', ui.cgp.rows, 'Строк', { min: 1, max: 10 })}</div>
    <div class="row sb"><span class="lbl">Столбцов</span>${stepper('cgpcols', ui.cgp.cols, 'Столбцов', { min: 1, max: 15 })}</div>
    <button class="btn primary" data-act="gp-apply" data-key="cell" data-fid="gp-apply-cell">${ic('split-v')}Разделить на ${ui.cgp.rows} × ${ui.cgp.cols}</button>
    <div class="row"><button class="btn" data-act="merge" data-v="right" data-fid="merge-right"${off(merge.right)}${tip('merge-right')}>${ic('merge')}Вправо</button><button class="btn" data-act="merge" data-v="down" data-fid="merge-down"${off(merge.down)}${tip('merge-down')}>${ic('merge')}Вниз</button></div>
    <button class="btn danger" data-act="remove-cell" data-fid="remove-cell"${tip('remove-cell')}>${ic('trash')}Убрать ячейку</button>`;
}

const noCover = (icon, text) => `<div class="empty-state">${ic(icon)}<b>${text}</b></div>`;

// Вкладка «Макеты» (слева): раскладка и сетка разворота. У обложки раскладки нет: шаблон выбирается во вкладке «Книга».
function layoutBody(cx) {
  const { s, ui, project, isCover } = cx;
  if (isCover) return noCover('layout', 'У обложки раскладки нет. Шаблон — во вкладке «Книга»');
  const sp = project.spreads[s.cur];
  const ro = !!cx.snaps?.ro;
  const { html: cards, curName } = layoutCards(sp, cx.my ?? [], ro);
  const save = `<button class="btn" data-act="my-save" data-fid="my-save"${ro ? ' aria-disabled="true"' : ''}${tip('my-save')}>${ic('plus')}Сохранить эту раскладку</button>`;
  return `${reachRow(cx, 'layout')}${acc(ui.open, 'layout', 'Раскладка', curName ?? 'Своя', cards + save)}${acc(ui.open, 'grid', 'Сетка', `${sp.grid.rows.length} × ${sp.grid.cols.length} дорожек`, gridBody(cx), 'grid')}`;
}

// Вкладка «Фон» (слева): область (§37), цвет страницы разворота, «Сбросить к общему».
function bgBody(cx) {
  const { s, ui, project, isCover } = cx;
  if (isCover) return noCover('bg', 'Цвет обложки — во вкладке «Книга»');
  const sp = project.spreads[s.cur];
  const all = ui.reach.bg === 'all' && project.spreads.length > 0;
  const own = sp.bg != null && !all;
  const color = all ? project.book.bg : sp.bg ?? project.book.bg;
  const bg = `${colorField('spread-bg', 'Цвет', color)}${own ? '<div class="row"><button class="btn sm" data-act="bg-reset" data-fid="bg-reset">Сбросить к общему</button></div>' : ''}`;
  return `${reachRow(cx, 'bg')}${acc(ui.open, 'bg', 'Фон', own ? 'Свой фон' : 'Общий', bg)}`;
}

// Справа, когда ничего не выбрано: «Поля и зазор» разворота и «Проверка печати» (тот же список, что за значком ⚠ в шапке).
function spreadBody(cx) {
  const { s, ui, project } = cx;
  const sp = project.spreads[s.cur];
  const gutterOn = hasFoldEdge(sp.grid);
  const gutter = sp.gutterMm ?? sp.gapMm;
  const spacing = `<div class="row sb">${lblh('Внешние поля, мм', 'margin')}${stepper('marginMm', sp.marginMm, 'Внешние поля, мм', { max: LIMITS.marginMm[1] })}</div><div class="row sb">${lblh('Между фото, мм', 'gap')}${stepper('gapMm', sp.gapMm, 'Между фото, мм', { max: LIMITS.gapMm[1] })}</div><div class="row sb">${lblh('У сгиба, мм', gutterOn ? 'gutter' : 'gutter-off')}${stepper('gutterMm', gutter, 'У сгиба, мм', { max: LIMITS.gutterMm[1], off: !gutterOn })}</div>${gutterOn ? '' : '<span class="hint">Фото идёт через сгиб</span>'}`;
  return `${reachRow(cx, 'spacing')}${acc(ui.open, 'spacing', 'Поля и зазор', `Поля ${numRu(sp.marginMm)} · зазор ${numRu(sp.gapMm)} · у сгиба ${numRu(gutter)} мм`, spacing)}${checksAcc(cx)}`;
}

function checksAcc(cx) {
  const n = cx.checkSum.count;
  return acc(cx.ui.open, 'checksrp', 'Проверка печати', n ? String(n) : 'нет', cx.checksHtml);
}

const QCLS = { good: 'ok', medium: 'warn', poor: 'bad', blurry: 'bad' };
const QNAME = { good: 'хорошее', medium: 'среднее', poor: 'мелкое', blurry: 'размыто' };
const QTIP = { good: 'q-good', medium: 'q-mid', poor: 'q-low', blurry: 'q-blur' };

// Раздел «Подпись» (§31.3): нет на обложке и на узком экране. Дата — из снимка, не из даты файла.
function captionAcc(cx, cell, m) {
  if (cx.isCover || cx.narrow) return '';
  const date = formatShot(m?.shot);
  const loaded = cx.loaded(cell.photo);
  const ro = !!cx.snaps?.ro;
  const why = !loaded ? 'Фото ещё не загружено' : !date ? 'В снимке нет даты съёмки. Подпись с датой недоступна' : '';
  const body = `<span class="hint">Выберите текст, который появится под фото. Потом его можно переписать.</span><button class="btn choice" data-act="caption-date" data-fid="caption-date"${why || ro ? ' disabled' : ''}${tip('caption-date')}><span class="t">${date && loaded ? date : 'Дата съёмки'}</span></button>${why ? `<span class="hint">${why}</span>` : ''}<button class="btn choice" data-act="caption-blank" data-fid="caption-blank"${ro ? ' disabled' : ''}${tip('caption-blank')}><span class="t">Подпись</span></button>`;
  return acc(cx.ui.open, 'caption', 'Подпись', why ? (loaded ? 'даты нет' : 'нет файла') : 'дата съёмки', body);
}

function photoBody(cx) {
  const { selCell: cell, content, ui } = cx;
  if (!cell || cell.state === 'empty') {
    return `<div class="empty-state">${ic('image')}<b>${cell ? 'Ячейка пустая' : 'Выберите ячейку с фото'}</b><span>${cell ? 'Нажмите фото в ленте слева или перетащите его сюда' : 'Здесь появятся кадр, поворот и качество'}</span></div>`;
  }
  if (cell.state === 'missing' && cx.loading?.(cell.photo)) {
    return `<div class="empty-state">${ic('cloud')}<b>Загружается…</b><span>Фото скачивается из Яндекс.Диска и скоро появится</span></div>`;
  }
  if (cell.state === 'missing') {
    return `<div class="empty-state">${ic('q')}<b>Фото не найдено</b><span>${esc(cx.meta(cell.photo)?.name ?? '')}</span></div>`;
  }
  const m = cx.meta(cell.photo);
  const where = cx.isCover ? 'обложка' : `разворот ${cx.s.cur + 1}, ячейка ${cx.page.cells.findIndex((c) => c.id === cell.id) + 1}`;
  const tilt = content.tilt ?? 0;
  const swap = (content.rot ?? 0) % 180 !== 0;
  const need = m && tilt && content.fit !== 'contain' ? tiltMinZoom(swap ? m.h : m.w, swap ? m.w : m.h, cell.rect.w / cell.rect.h, tilt) : 1;
  const chosen = content.crop?.zoom ?? 1;
  const raised = need > chosen + 1e-9;
  const zoom = Math.round(Math.max(chosen, need) * 100);
  const times = cx.usage.get(cell.photo) ?? 1;
  const kadr = `<input class="range" type="range" min="100" max="400" step="5" value="${Math.round(chosen * 100)}" data-field="zoom" data-fid="zoom" aria-label="${esc(TP.range[0])}"${tip('range')}>${raised ? `<span class="hint">Масштаб ${zoom}% (поднят из-за поворота)</span>` : ''}
    ${tiltRow(tilt, content.fit === 'contain')}
    <div class="row"><button class="btn" data-act="rotate" data-fid="p-rotate"${tip('rotate')}>${ic('rotate')}На 90°</button><button class="btn" data-act="crop" data-fid="p-crop"${tip('crop')}>${ic('crop')}Кадр</button></div>
    ${seg('fit', content.fit ?? 'cover', [['cover', 'На всю ячейку', 'fit-cover'], ['contain', 'Целиком', 'fit-contain']], 'Подгонка фото', { stretch: true })}`;
  return `<div class="field"><span class="lbl">Фото</span><b style="overflow-wrap:anywhere">${esc(m?.name ?? '')}</b><span class="hint">${m ? `${m.w}×${m.h} px · ` : ''}${where}</span></div>
    <div class="banner ${QCLS[cell.quality]}">${ic(cell.quality === 'good' ? 'check' : 'warn')}<span class="t">Качество: ${Math.round(cell.dpi)} dpi · ${QNAME[cell.quality]}</span>${help('quality')}</div>
    ${cx.dev ? devBlock(cx.dev) : ''}
    ${acc(ui.open, 'frame', 'Кадр', `Масштаб ${zoom}%${tilt ? ` · поворот ${fmtTilt(tilt)}` : ''}`, kadr)}
    ${cx.color ? colorAcc(cx) : ''}
    ${cx.foldCell ? `<label class="check"${tip('photo-aware')}><input type="checkbox" data-act="aware-cell" data-fid="aware-cell"${cx.foldCell.aware ? ' checked' : ''}>Осознанно на сгибе</label>` : ''}
    <button class="btn" data-act="swap" data-fid="p-swap"${tip('swap')}>${ic('swap')}Заменить фото</button>
    <button class="btn danger" data-act="clear" data-fid="p-clear"${tip('clear')}>${ic('trash')}Убрать из ячейки</button>
    ${captionAcc(cx, cell, m)}
    ${cx.isCover ? '' : acc(ui.open, 'cellgrid', 'Ячейка', 'делить, объединить', cellBody(cx))}
    ${times > 1 ? banner('info', `Это фото в книге ${times} ${plural(times, 'раз', 'раза', 'раз')}`) : ''}`;
}

const numField = (field, label, v, { min, max, step = 1, unit = '' } = {}) =>
  `<div class="field"><label>${label}${unit ? `, ${unit}` : ''}</label><input class="inp" type="number" inputmode="decimal" data-field="${field}" data-fid="f-${field}" value="${v}" min="${min}" max="${max}" step="${step}"></div>`;

// Вкладка «Текст»: только общие настройки и список. Шрифт, размер, цвет, выравнивание и положение правятся на самом холсте.
function textBody(cx) {
  const { selText: t, project, ui, s } = cx;
  if (cx.isCover && project.cover.template === 'ready') {
    const left = unplacedTexts(project);
    return `${banner('info', 'У готовой обложки текст внутри файла')}${left.length ? `<div class="field"><span class="lbl">Не на обложке</span>${left.map((b) => `<span class="hint">${roleName(b.role)}: ${esc(b.text)}</span>`).join('')}</div>` : ''}`;
  }
  const pairs = FONT_PAIRS.map((f) => `<button class="fontcard" data-act="pair" data-v="${f.id}" data-fid="pair-${f.id}"${tip('font-pair')}><span><span class="s" style="font-family:'${f.heading}'">${f.title}</span><br><small>${f.heading} + ${f.body}</small></span></button>`).join('');
  const rows = cx.isCover
    ? cx.page.texts.map((x) => ({ id: x.id, name: x.role === 'text' ? 'Текст' : roleName(x.role), text: x.block.text, off: x.disabled }))
    : (project.spreads[s.cur].texts ?? []).map((b, i) => ({ id: b.id, name: `Текст ${i + 1}`, text: b.text }));
  const list = rows.length
    ? rows.map((x) => `<button class="btn" data-act="pick-text" data-v="${x.id}" data-fid="tx-${x.id}" aria-pressed="${s.sel === x.id}" style="justify-content:flex-start;gap:var(--s2)"${x.off ? ' aria-disabled="true"' : ''}><b>${esc(x.name)}</b><span class="hint" style="overflow:hidden;text-overflow:ellipsis">${esc(x.text || 'пусто')}</span></button>`).join('')
    : `<div class="empty-state">${ic('text')}<b>Здесь нет текстов</b></div>`;
  const add = `<button class="btn primary" data-act="add-text" data-fid="add-text-panel"${tip('add-text')}>${ic('text')}Добавить текст</button>`;
  const un = cx.isCover ? unplacedTexts(project) : [];
  const note = '<span class="hint">Шрифт, размер, цвет и положение правятся на самом тексте: нажмите на него на холсте</span>';
  let fine = '';
  if (t) {
    const b = t.block;
    const body = `${numField('line', 'Межстрочный', b.line, { min: TXT.line[0], max: TXT.line[1], step: 0.05 })}${numField('tracking', 'Трекинг', b.tracking, { min: TXT.tracking[0], max: TXT.tracking[1], step: 10 })}`;
    const aware = t.role === 'text' && t.foldWarn ? `<label class="check"${tip('text-aware')}><input type="checkbox" data-act="aware" data-fid="aware"${t.aware ? ' checked' : ''}>Осознанно на сгибе</label>` : '';
    const fontMsg = t.fontState === 'failed' ? banner('bad', `Шрифт ${b.font} не загрузился. Выберите другой`) : t.fontState === 'loading' ? banner('info', 'Загрузка шрифта…') : '';
    fine = `${fontMsg}${acc(ui.open, 'fine', 'Тонкая настройка', `${b.line} · ${b.tracking}`, body)}${aware}`;
  }
  return `${acc(ui.open, 'pairs', 'Пары шрифтов', 'для всей книги', pairs)}<div class="field"><span class="lbl">Тексты на ${cx.isCover ? 'обложке' : 'развороте'}</span></div>${list}${add}${note}${fine}${un.length ? `<div class="field"><span class="lbl">Не на обложке</span>${un.map((b) => `<span class="hint">${roleName(b.role)}: ${esc(b.text)}</span>`).join('')}</div>` : ''}`;
}

// Поле «Формат»: пять плиток; нажатие открывает окно подтверждения (ЛОГИКА §23). На ≤1040 неактивно.
function formatField(cx) {
  const { project, formats, narrow } = cx;
  if (narrow || !formats) return `<div class="field"><label>Формат</label><div class="tipwrap"${tip('format-mobile')}><input class="inp" value="${esc(project.format.replace('x', '×'))}" disabled></div></div>`;
  const tiles = formats.map((f) => `<button role="radio" aria-checked="${f.current}" tabindex="${f.current ? 0 : -1}" data-act="format-pick" data-v="${f.id}" data-fid="fmt-${f.id}"${f.na ? ` aria-disabled="true"${tip('format-na', 'top')}` : f.current ? '' : tip('format-tile', 'top')}><i style="width:${f.trimMm[0] * 0.16}px;height:${f.trimMm[1] * 0.16}px"></i>${esc(f.label.replace('x', '×'))}</button>`).join('');
  const na = formats.filter((f) => f.na);
  const hint = na.length ? `<span class="hint">Недоступно: ${na.map((f) => `${esc(f.label.replace('x', '×'))} (${esc(f.na)})`).join('; ')}</span>` : '';
  return `<div class="field">${lblh('Формат', 'format')}<div class="fmtpick" role="radiogroup" aria-label="Формат">${tiles}</div>${hint}</div>`;
}

// Раздел «Снимки» (ЛОГИКА §25.4): кнопка «Сохранить снимок» и список; cx.snaps — { list, ask, edit, idb, ro, msg }.
function snapRow(x, i, { ask, edit, ro }) {
  if (x.bad) return `<li class="bad"><span class="sn-th"></span><span class="sn-main"><span class="sn-name"><button data-fid="sn-n-${esc(x.id)}" disabled>Снимок</button></span><span class="sn-meta">Снимок повреждён</span></span><span class="sn-act"><button class="btn icon ghost danger" data-act="snap-ask" data-id="${esc(x.id)}" data-fid="sn-d-${esc(x.id)}" aria-label="${esc(TP['snap-del'][0])}"${tip('snap-del', 'top')}>${ic('trash')}</button></span></li>`;
  const P = 'data:image/jpeg;base64,';
  const th = x.thumb?.startsWith(P) && !/[^A-Za-z0-9+=]/.test(x.thumb.slice(P.length).split('/').join('')) ? `url('${x.thumb}')` : `var(--ph-${(i % 8) + 1})`;
  const name = edit === x.id
    ? `<input class="inp" value="${esc(x.name)}" maxlength="${SNAP.name}" data-snap-name="${esc(x.id)}" data-fid="sn-edit" aria-label="Имя снимка" style="min-width:0">`
    : `<button data-act="snap-edit" data-id="${esc(x.id)}" data-fid="sn-n-${esc(x.id)}"${tip('snap-name', 'top')}>${esc(x.name)}</button>${x.auto ? '<span class="badge auto">авто</span>' : ''}`;
  const act = ask === x.id
    ? `<span class="sn-ask">Удалить снимок?</span><button class="btn" data-act="snap-no" data-fid="sn-no-${esc(x.id)}">Нет</button><button class="btn danger" data-act="snap-del" data-id="${esc(x.id)}" data-fid="sn-yes-${esc(x.id)}">Да, удалить</button>`
    : `<button class="btn" data-act="snap-back" data-id="${esc(x.id)}" data-fid="sn-b-${esc(x.id)}"${ro ? ' aria-disabled="true"' : ''}${tip('snap-back', 'top')}>${ic('undo')}Вернуться</button><button class="btn icon ghost danger" data-act="snap-ask" data-id="${esc(x.id)}" data-fid="sn-d-${esc(x.id)}" aria-label="${esc(TP['snap-del'][0])}"${tip('snap-del', 'top')}>${ic('trash')}</button>`;
  return `<li><span class="sn-th" style="background-image:${th}"></span><span class="sn-main"><span class="sn-name">${name}</span><span class="sn-meta">${esc(metaLine(x))}</span></span><span class="sn-act">${act}</span></li>`;
}

function snapsBody(cx) {
  const sn = cx.snaps;
  const manual = sn.list.filter((x) => !x.bad && !x.auto).length;
  const full = manual >= SNAP.manual;
  const dead = !sn.idb || full || sn.ro;
  const save = `<button class="btn primary" data-act="snap-save" data-fid="snap-save"${dead ? ' aria-disabled="true"' : ''}${tip(full ? 'snap-limit' : 'snap-save')}>${ic('save')}Сохранить снимок</button>`;
  const warn = sn.idb ? (sn.ro ? banner('info', 'Книга только для чтения: снимки не создаются и не возвращаются') : '') : banner('warn', 'В этом режиме браузер не хранит снимки. Сохраняйте книгу в файл');
  const note = sn.msg ? banner(sn.msg.kind, esc(sn.msg.text)) : '';
  const body = !sn.idb ? '' : sn.list.length
    ? `<ul class="snaps">${sn.list.map((x, i) => snapRow(x, i, { ask: sn.ask, edit: sn.edit, ro: sn.ro })).join('')}</ul>`
    : (sn.loaded ? '<span class="hint">Снимков пока нет. Сохраните снимок перед большой правкой: к нему можно вернуться</span>' : '<span class="hint">Читаю снимки…</span>');
  return `${warn}${note}${save}${body}${full ? `<span class="hint">${SNAP.manual} из ${SNAP.manual}: чтобы сохранить новый снимок, удалите ненужный</span>` : ''}`;
}

export const snapsAcc = (cx) => acc(cx.ui.open, 'snap', 'Снимки', String(cx.snaps.list.length), snapsBody(cx), 'snap');

// Раздел «Пробная печать» (ЛОГИКА §26.1): только на компьютере, нужна печать с большого экрана.
export const trialAcc = (cx) => (cx.narrow ? '' : acc(cx.ui.open, 'trial', 'Пробная печать', '', `<span class="hint">Тест-лист и разворот кусками на листах A4 в натуральную величину</span><button class="btn" data-act="trial-open" data-fid="trial-open"${tip('trial-open')}>${ic('print')}Открыть</button>`, 'trial'));

function bookBody(cx) {
  const { project, profile, ui, plan } = cx;
  const range = spreadRange(profile, project.layer);
  const n = project.spreads.length;
  const spineIn = `Корешок ${project.cover.spineMm} мм · обложка ${profile.cover.baseMm + project.cover.spineMm}×${profile.cover.heightMm} мм (${profile.cover.widthPxBySpineMm[String(project.cover.spineMm)] ?? '—'}×${profile.cover.heightPx} px)`;
  return `<div class="field"><label>Название</label><input class="inp" value="${esc(project.title)}" data-field="title" data-fid="book-title" maxlength="80" aria-label="Название книги"></div>
    ${formatField(cx)}
    <div class="field">${lblh('Прослойка', 'layer')}${seg('layer', project.layer, [['none', 'Без'], ['1mm', '1 мм'], ['2mm', '2 мм', ...(profile.spineMmByPages.maxSpreads['2mm'] === undefined ? ['layer-na', true] : [])]], 'Прослойка')}</div>
    <div class="field">${lblh('Разворотов', 'spreads')}${stepper('count', n, 'Число разворотов', { min: range.min, max: range.max })}</div>
    <div class="banner info">${ic('info')}<span class="t">${spineIn}</span>${help('spine')}</div>
    <button class="btn" data-act="export-open" data-fid="export-open"${tip('export-open')}>${ic('download')}Экспорт…</button><span class="hint">Для заказа печати: «Сохранить…» → «Для печати»</span>
    ${snapsAcc(cx)}${trialAcc(cx)}`;
}

// Левая панель: пять вкладок-значков. Имя вкладки — в подсказке и в заголовке панели.
const LTABS = [['photo', 'image', 'Фото', 'tab-photo'], ['layout', 'layout', 'Макеты', 'tab-spread'], ['text', 'text', 'Текст', 'tab-text'], ['bg', 'bg', 'Фон', 'tab-bg'], ['book', 'book', 'Книга', 'tab-book']];

export const ltabsHtml = (cur) => `<div class="ltabs" role="tablist" aria-label="Инструменты">${LTABS.map(([k, i, l, tk]) => `<button class="ltab" role="tab" data-act="ltab" data-v="${k}" data-fid="ltab-${k}" aria-selected="${k === cur}" aria-label="${l}"${tip(tk, 'bottom')}>${ic(i)}</button>`).join('')}</div>`;

// Вкладка «Фото» собирается в main.js (там список фото); здесь остальные четыре.
export function leftPanelHtml(cx) {
  const { ui, isCover } = cx;
  const k = ui.ltab;
  const title = k === 'book' && isCover ? 'Обложка' : LTABS.find((t) => t[0] === k)[2];
  const body = { layout: layoutBody, text: textBody, bg: bgBody, book: (c) => (c.isCover ? coverBody(c) : bookBody(c)) }[k](cx);
  return `<aside class="rail" aria-label="${title}">${ltabsHtml(k)}<div class="head"><h2>${title}</h2></div><div class="pbody">${body}</div></aside>`;
}

// Правая панель: свойства выбранного. Без вкладок, заголовок — название объекта.
export function rightPanelHtml(cx) {
  const { ui, isCover, selCell: c } = cx;
  const props = (title, body) => `<aside class="panel" aria-label="Свойства"><div class="phead"><h2>${title}</h2></div><div class="pbody">${body}</div></aside>`;
  if (c && (c.state === 'photo' || c.state === 'missing')) return props('Фото', photoBody(cx));
  if (c && c.state === 'empty') {
    if (isCover) return props('Ячейка', photoBody(cx));
    return props('Ячейка', acc(ui.open, 'cellgrid', 'Делить и объединить', 'выбрана', cellBody(cx)));
  }
  return isCover ? props('Обложка', checksAcc(cx)) : props('Разворот', spreadBody(cx));
}
