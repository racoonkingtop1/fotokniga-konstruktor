// Мелкие помощники разметки: общие для экрана и панелей. Тексты подсказок — design/tips.js, значки — design/icons.js.

const TP = window.TIPS;
const ICONS = window.ICONS;

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
export const tip = (k, pos = '') => {
  const t = TP[k];
  if (!t) throw new Error(`нет подсказки: ${k}`);
  return ` data-tip="${esc(t[0])}"${t[1] ? ` data-key="${esc(t[1])}"` : ''}${pos ? ` data-tip-pos="${pos}"` : ''}`;
};
export const tipText = (k) => TP[k][0];

// Кнопка-значок. id — и действие (data-act), и ключ узла; off — недоступна (aria-disabled).
export const btn = (n, k, { cls = '', pos = '', id = '', off = false, tour = '' } = {}) =>
  `<button class="btn icon ghost ${cls}"${tour ? ` data-tour="${tour}"` : ''} data-fid="${id || k}"${id ? ` data-act="${id}"` : ''} aria-label="${esc(TP[k][0])}"${off ? ' aria-disabled="true"' : ''}${tip(k, pos)}>${ic(n)}</button>`;
export const help = (k) => `<button class="tipicon" aria-label="${esc(TP[k][0])}"${tip(k)}>${ic('q')}</button>`;
export const lblh = (text, k) => `<span class="lblh"><span class="lbl">${text}</span>${help(k)}</span>`;

export const pct = (W, H, r) => `left:${(r.x / W) * 100}%;top:${(r.y / H) * 100}%;width:${(r.w / W) * 100}%;height:${(r.h / H) * 100}%`;

export { plural } from '../core/plural.js';

// Переключатель из нескольких кнопок: items = [[значение, подпись, ключ подсказки?, недоступна?]].
export const seg = (act, value, items, label, { stretch = false } = {}) =>
  `<div class="seg" role="group" aria-label="${esc(label)}"${stretch ? ' style="align-self:stretch"' : ''}>${items.map(([v, text, k, off]) =>
    `<button data-act="${act}" data-v="${esc(v)}" data-fid="${act}-${esc(v)}" aria-pressed="${value === v}"${off ? ' aria-disabled="true"' : ''}${stretch ? ' style="flex:1"' : ''}${k ? tip(k, 'top') : ''}>${text}</button>`).join('')}</div>`;

// Число с запятой, как принято в подписях: 1,5.
export const numRu = (v) => String(v).replace('.', ',');

// off — вся пара кнопок недоступна (например, «У сгиба» при фото через сгиб).
export const stepper = (key, v, label, { min = 0, max = Infinity, off = false } = {}) =>
  `<div class="stepper" role="group" aria-label="${esc(label)}"><button data-step="${key}:-1" data-fid="${key}-"${off || v <= min ? ' aria-disabled="true"' : ''} aria-label="Меньше">−</button><output>${numRu(v)}</output><button data-step="${key}:1" data-fid="${key}+"${off || v >= max ? ' aria-disabled="true"' : ''} aria-label="Больше">+</button></div>`;

export const acc = (open, key, title, val, body, k = '') =>
  `<div class="acc"><button class="ah" data-acc="${key}" data-fid="acc-${key}" aria-expanded="${!!open[key]}"${k ? tip(k) : ''}><b style="white-space:nowrap">${title}</b><span class="v">${val}</span>${ic(open[key] ? 'up' : 'chev')}</button>${open[key] ? `<div class="ab">${body}</div>` : ''}</div>`;

export const banner = (kind, text, extra = '') =>
  `<div class="banner ${kind}">${ic(kind === 'ok' ? 'check' : kind === 'info' ? 'info' : 'warn')}<span class="t">${text}</span>${extra}</div>`;
