// Подключение Яндекс.Диска (ЛОГИКА §51.13): токен в IndexedDB, проверка, место, отключение.
// Токен живёт в замыкании и в IndexedDB; в ui.cloud его нет.

import { createYandex, YD_ROOT } from '../core/yandex.js';
import { tokenShape, connectText, reconnectText, folderCode } from '../core/storages.js';

const KEY = 'yandex';
const fresh = () => ({ connected: false, user: '', total: 0, used: 0, phase: 'idle', err: null, expired: false, storeFail: false, note: null });

// deps: { idb, ui, render, fetch? } — fetch подставляется в проверках.
export function createCloud({ idb, ui, render, fetch: f }) {
  let tok = null;
  ui.cloud = fresh();
  const mk = (t) => createYandex({ token: t, ...(f ? { fetch: f } : {}) });
  const set = (patch) => { ui.cloud = { ...ui.cloud, ...patch }; render(); };

  // Читает сохранённый токен; сети не касается. Дом и карточки проектов ждут этого чтения (ready), иначе после
  // перезагрузки проект на мгновение считался бы «не подключённым».
  let loading = null;
  function load() {
    loading = (async () => {
      const rec = await idb.getSecret(KEY);
      if (rec?.token) { tok = rec.token; ui.cloud = { ...fresh(), connected: true, user: rec.user ?? '' }; }
      return ui.cloud.connected;
    })();
    return loading;
  }

  // Проверка токена из поля: место на диске и доступ к папке приложения.
  async function connect(raw) {
    const t = tokenShape(raw);
    if (!t) return set({ err: 'Токен не похож на токен. Вставьте его целиком', phase: 'idle' });
    set({ phase: 'check', err: null, note: null });
    const y = mk(t);
    const info = await y.info();
    if (!info.ok) return set({ phase: 'idle', err: connectText(info.code) });
    const fc = folderCode(await y.stat(YD_ROOT));
    if (fc) return set({ phase: 'idle', err: connectText(fc) });
    tok = t;
    const saved = await idb.putSecret(KEY, { token: t, user: info.user, at: Date.now() });
    return set({ ...fresh(), connected: true, user: info.user, total: info.total, used: info.used, storeFail: !saved.ok });
  }

  // Повторная проверка связи и обновление места.
  async function refresh() {
    if (!tok || ui.cloud.phase === 'check') return;
    set({ phase: 'check', err: null, note: null });
    const info = await mk(tok).info();
    if (!info.ok) return set({ phase: 'idle', expired: info.code === 'auth', err: reconnectText(info.code) });
    return set({ phase: 'idle', expired: false, user: info.user || ui.cloud.user, total: info.total, used: info.used, note: 'Связь есть' });
  }

  // Токен стирается из этого браузера; отозвать его мы не можем (§51.13.2).
  async function disconnect() {
    tok = null;
    const r = await idb.deleteSecret(KEY);
    ui.cloud = fresh();
    ui.cloud.storeFail = !r.ok;
    render();
  }

  // Клиент с текущим токеном; нет подключения → null (дом и печать видят это как «нужен вход»).
  const client = () => (tok && !ui.cloud.expired ? mk(tok) : null);

  // Яндекс ответил «вход истёк» посреди работы: в «Хранилищах» появится просьба вставить новый токен.
  function expire() {
    if (!tok || ui.cloud.expired) return;
    ui.cloud = { ...ui.cloud, expired: true, err: reconnectText('auth'), note: null };
    render();
  }

  return { load, ready: () => loading ?? Promise.resolve(false), connect, refresh, disconnect, client, expire, token: () => tok, connected: () => !!tok && !ui.cloud.expired };
}
