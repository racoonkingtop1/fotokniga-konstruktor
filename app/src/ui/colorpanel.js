// Блок «Цвет» в панели «Фото» (ЛОГИКА §40, §40.9): гистограмма, «Скрыть/Показать», «Сбросить», «Стили», три вкладки «Свет | Цвет | Эффекты».
// Разметка повторяет доску Q1 дизайн-системы. События разбирает main.js по data-атрибутам.

import { esc, ic, tip, banner, acc } from './html.js';
import { KEYS, changedCount, STYLES } from '../core/color.js';

// Вкладки: [id, подпись, группы[[название, ползунки[[ключ, подпись, подсказка-направление, ключ подсказки]]]]]
export const COLOR_TABS = [
  ['light', 'Свет', [
    ['Тон', [['exp', 'Экспозиция', 'Темнее — светлее', 'tone-exp'], ['con', 'Контраст', 'Мягче — жёстче', 'tone-con']]],
    ['Света и тени', [['hi', 'Света', 'Притушить — добавить', 'tone-hi'], ['sh', 'Тени', 'Затемнить — осветлить', 'tone-sh'], ['wh', 'Белые', 'Приглушить — очистить', 'tone-wh'], ['bl', 'Чёрные', 'Глубже — матовее', 'tone-bl']]],
  ]],
  ['color', 'Цвет', [
    ['Баланс белого', [['temp', 'Температура', 'Холоднее — теплее', 'tone-temp'], ['tint', 'Оттенок', 'Зеленее — розовее', 'tone-tint']]],
    ['Насыщенность', [['sat', 'Насыщенность', 'Бледнее — ярче', 'tone-sat'], ['vib', 'Красочность', 'Оживить тусклые цвета', 'tone-vib']]],
    ['Тонирование', [['tsh', 'Тон теней', 'Холоднее — теплее', 'tone-tsh'], ['thi', 'Тон светов', 'Холоднее — теплее', 'tone-thi']]],
  ]],
  ['fx', 'Эффекты', [
    ['Края и детали', [['cla', 'Чёткость', 'Мягче — рельефнее', 'tone-cla'], ['vig', 'Виньетка', 'Затемнить — осветлить', 'tone-vig']]],
  ]],
];
export const COLOR_TOOLS = COLOR_TABS.flatMap(([, , groups]) => groups);

// Положение ползунка −100…+100 ↔ значение: экспозиция хранится в ступенях (шаг 0,02).
export const toSlider = (k, v) => (k === 'exp' ? Math.round(v * 50) : v);
export const fromSlider = (k, s) => (k === 'exp' ? Math.round(s) / 50 : Math.round(s));
const sign = (n) => (n > 0 ? '+' : n < 0 ? '−' : '');
export const fmt = (k, v) => (k === 'exp' ? `${sign(v)}${Math.abs(v).toFixed(2).replace('.', ',')}` : `${sign(v)}${Math.abs(v)}`);
const valueText = (k, v) => (k === 'exp' ? `${fmt(k, v)} ступени` : fmt(k, v) || '0');

function hist(h) {
  if (!h) return '<div class="hist" aria-hidden="true" style="height:56px;background:var(--surface-2);border-radius:var(--r2)"></div>';
  const max = Math.max(1, ...h.r, ...h.g, ...h.b);
  const path = (a, c) => {
    const bins = 64; const step = 256 / bins; let d = 'M0 40';
    for (let i = 0; i < bins; i++) { let m = 0; for (let j = 0; j < step; j++) m = Math.max(m, a[i * step + j]); d += ` L${(i / (bins - 1)) * 100} ${40 - 38 * Math.sqrt(m / max)}`; }
    return `<path d="${d} L100 40Z" fill="${c}" opacity=".55"/>`;
  };
  const warn = (on, x, label) => (on ? `<path d="M${x} 1 l${x === 0 ? 5 : -5} 0 l${x === 0 ? -5 : 5} 5z" fill="var(--warn, #e0a030)"><title>${label}</title></path>` : '');
  const low = h.clipLow > 0.005; const high = h.clipHigh > 0.005;
  return `<svg class="hist" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Гистограмма яркости${high ? ': есть пересвет' : ''}${low ? ': есть провал в тенях' : ''}" style="width:100%;height:56px;background:var(--surface-2);border-radius:var(--r2)">${path(h.r, '#ff6b5f')}${path(h.g, '#5fd39a')}${path(h.b, '#7fa8ff')}${warn(low, 0, 'Тени обрезаны')}${warn(high, 100, 'Света обрезаны')}</svg>`;
}

function row([k, label, hint, tk], v, off) {
  const s = toSlider(k, v);
  return `<div class="tone"><div class="th"><label for="c-${k}"${tip(tk, 'top')}>${label}</label><output class="tv${v ? ' ch' : ''}">${fmt(k, v) || '0'}</output><button class="rs" data-act="color-reset-one" data-v="${k}" data-fid="col-rs-${k}" aria-label="Сбросить «${label}»"${v && !off ? '' : ' aria-disabled="true"'}${tip('color-reset-one', 'top')}>${ic('undo')}</button></div><input id="c-${k}" class="range zero ${k === 'temp' || k === 'tint' ? `t-${k}` : ''}" type="range" min="-100" max="100" step="1" value="${s}" data-field="col:${k}" data-fid="col-${k}" aria-label="${label}: ${hint}" aria-valuetext="${valueText(k, v)}"${off ? ' disabled' : ''}></div>`;
}

// cx.color: { values, hidden, err, hist, tab, style, ro }; open — состояние раскрытия блоков панели.
export function colorAcc(cx) {
  const { values, hidden, err, hist: h, ro, tab, style } = cx.color;
  const v = Object.fromEntries(KEYS.map((k) => [k, values?.[k] ?? 0]));
  const n = changedCount(v);
  const cur = COLOR_TABS.find((t) => t[0] === tab) ?? COLOR_TABS[0];
  const count = (groups) => groups.flatMap(([, rows]) => rows).filter(([k]) => v[k]).length + (groups === COLOR_TABS[1][2] && v.bw ? 1 : 0);
  const bwBtn = cur[0] === 'color' ? `<button class="btn" data-act="color-bw" data-fid="col-bw" aria-pressed="${!!v.bw}"${ro ? ' aria-disabled="true"' : ''}${tip('color-bw', 'top')}>${ic('contrast')}Чёрно-белое</button>` : '';
  const body = `${hist(h)}<div class="row"><button class="btn" style="flex:1" data-act="color-hide" data-fid="col-hide" aria-pressed="${hidden}"${n || hidden ? '' : ' aria-disabled="true"'}${tip('color-before', 'top')}>${ic(hidden ? 'eye' : 'eyeoff')}${hidden ? 'Показать' : 'Скрыть'}</button><button class="btn" style="flex:1" data-act="color-reset-all" data-fid="col-reset"${n && !ro ? '' : ' aria-disabled="true"'}${tip('color-reset-all', 'top')}>${ic('undo')}Сбросить</button></div>
    ${err ? banner('bad', esc(err)) : ''}
    <div class="field"><span class="lbl">Стили</span></div><div class="chips" style="padding:0"><button class="chip" data-act="color-auto" data-fid="col-auto" aria-pressed="false"${ro ? ' aria-disabled="true"' : ''}${tip('color-auto', 'top')}>Авто</button>${STYLES.map((s) => `<button class="chip" data-act="color-style" data-v="${s.id}" data-fid="col-st-${s.id}" aria-pressed="${s.id === style}"${ro ? ' aria-disabled="true"' : ''}${tip('color-style', 'top')}>${s.label}</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Группа ползунков" style="align-self:stretch">${COLOR_TABS.map(([id, t, g]) => { const c = count(g); return `<button style="flex:1" data-act="color-tab" data-v="${id}" data-fid="col-tab-${id}" aria-pressed="${id === cur[0]}"${tip('color-tab', 'top')}>${t}${c ? ` · ${c}` : ''}</button>`; }).join('')}</div>
    ${cur[2].map(([g, rows]) => `<div class="tgroup"><span class="lbl">${g}</span>${rows.map((r) => row(r, v[r[0]], ro)).join('')}</div>`).join('')}${bwBtn}
    ${cx.color.shared > 1 ? banner('info', `Это фото в книге ${cx.color.shared} ${cx.color.sharedWord}. Правка цвета действует везде`) : ''}`;
  return acc(cx.ui.open, 'color', 'Цвет', n ? `изменено: ${n}` : 'без правок', body);
}
