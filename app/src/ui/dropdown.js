// Выпадающий список (ЛОГИКА §47): кнопка со значением и список вариантов. Разметка повторяет Q2 дизайн-системы (.dd*).
// События разбирает main.js: открыть/закрыть — data-act="dd-toggle", строки — свои data-act, стрелки — moveIndex() из core/listnav.js.

import { esc, ic, tip } from './html.js';

// Строка списка. cur — выбранная (галочка, data-fid="dd-cur"), x — есть «×» (удалить), off — недоступна.
export function ddOpt(text, { act, v = '', cur = false, x = null, off = false, tk = '', first = false, fid = '' } = {}) {
  const f = cur ? 'dd-cur' : first ? 'dd-first' : fid;
  return `<div class="dd-o" role="option" tabindex="-1" aria-selected="${cur}"${off ? ' aria-disabled="true"' : ''} data-act="${act}" data-v="${esc(v)}"${f ? ` data-fid="${f}"` : ''}${tk ? tip(tk, 'top') : ''}><span class="v">${esc(text)}</span>${cur ? ic('check') : ''}${x ? `<button class="dd-x" tabindex="-1" data-act="${x.act}" data-v="${esc(v)}" aria-label="${esc(x.label)}"${off ? ' aria-disabled="true"' : ''}${tip(x.tk, 'top')}>${ic('close')}</button>` : ''}</div>`;
}
export const ddGroup = (text) => `<div class="dd-g" role="presentation">${esc(text)}</div>`;
export const ddNote = (text) => `<div class="dd-e" role="note">${esc(text)}</div>`;
export const ddSep = '<div class="dd-sep" role="separator"></div>';

// value — разметка текущего значения (уже экранированная). scroll — прокручиваемая середина, foot — закреплённый низ.
export function ddown({ id, label, value, open, scroll = '', foot = '', tk = '', off = false }) {
  return `<div class="dd"><button class="dd-t" data-act="dd-toggle" data-v="${id}" data-fid="dd-t-${id}" aria-haspopup="listbox" aria-expanded="${!!open}" aria-label="${esc(label)}"${off ? ' aria-disabled="true"' : ''}${tk ? tip(tk, 'top') : ''}><span class="v">${value}</span>${ic(open ? 'up' : 'chev')}</button>${open ? `<div class="dd-l" role="listbox" aria-label="${esc(label)}"><div class="dd-s">${scroll}</div>${foot ? `${ddSep}${foot}` : ''}</div>` : ''}</div>`;
}
