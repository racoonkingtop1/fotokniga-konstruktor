// Плашка версии и окно «Что нового» (ЛОГИКА §53). Окно само: после обновления, один раз на версию; из плашки: вся история.
import { esc, btn, tip } from './html.js';
import { RELEASES, CURRENT } from '../core/releases.js';
import { decide, writeSeen } from '../core/whatsnew.js';

export const versionPlate = (off = false) =>
  `<button class="btn ghost vplate" data-act="news-open" data-fid="news-open" aria-label="Версия ${esc(CURRENT)}. Что нового"${off ? ' aria-disabled="true"' : ''}${tip('version')}>v${esc(CURRENT)}</button>`;

const block = (r, { head = true, cur = false } = {}) =>
  `<section class="rel">${head
    ? `<h4><b>Версия ${esc(r.v)}</b><span class="d">${esc(r.date)}</span>${cur ? '<span class="badge info txt">У вас</span>' : ''}</h4>`
    : `<span class="rel-date">${esc(r.date)}</span>`}<ul>${r.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>`;

// d = { mode: 'auto' | 'all' }: в обоих случаях все версии, новая сверху (§53.1)
export function newsHtml(d, isNarrow) {
  const auto = d.mode === 'auto';
  const title = auto ? `Что нового в версии ${CURRENT}` : 'Что нового';
  const body = `<div class="rels">${RELEASES.map((r) => block(r, { cur: r.v === CURRENT })).join('')}</div>`;
  const foot = `<button class="btn primary" data-act="news-close" data-fid="dlg-ok" data-primary>${auto ? 'Понятно' : 'Закрыть'}</button>`;
  return `<div class="scrim${isNarrow ? ' sheet' : ''}" data-act="dlg-cancel-bg"><div class="dialog wide" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="dh"><h3>${esc(title)}</h3>${btn('close', 'close', { id: 'dlg-cancel' })}</div><div class="db">${body}</div><div class="df">${foot}</div></div></div>`;
}

// busy() — на экране есть что-то открытое (диалог, просмотр, печать, предпросмотр, обучение). Проверка при каждой перерисовке.
export function createWhatsNew({ ui, storage, render, busy }) {
  let plan = null;   // решение принято один раз за сеанс, пока не показали
  return {
    check() {
      if (plan?.done) return;
      if (!plan) {
        plan = decide(storage);
        if (plan.action === 'silent') { writeSeen(storage); plan.done = true; return; }
        if (plan.action === 'none') { plan.done = true; return; }
      }
      if (busy()) return;
      plan.done = true;
      ui.dialog = { kind: 'news', mode: 'auto' };
    },
    open() { if (busy()) return; ui.dialog = { kind: 'news', mode: 'all' }; render(); },
    close() { writeSeen(storage); ui.dialog = null; render(); },
  };
}
