// Клиент REST API Яндекс.Диска (ЛОГИКА §51.2, §51.7). Без браузера: fetch подставляется снаружи.
// Токен живёт только в замыкании: в адреса, сообщения об ошибках и журналы он не попадает.
// Все методы возвращают { ok: true, ... } или { ok: false, code } — исключений наружу нет.

export const YD_BASE = 'https://cloud-api.yandex.net/v1/disk';
export const YD_ROOT = 'app:/';               // папка приложения: самые узкие права
export const TIMEOUT_MS = 30000;              // запрос к API; для байтов файла — отдельный, по размеру

// Исход по ответу сервера (таблица §51.7).
export function codeOfStatus(status) {
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'missing';
  if (status === 413) return 'big';
  if (status === 429) return 'busy';
  if (status === 507) return 'space';
  if (status >= 500) return 'server';
  return 'bad';
}

// Запрос по адресу из ответа API: без Referer и без cookie (ЛОГИКА §59).
const NO_REF = { referrerPolicy: 'no-referrer', credentials: 'omit' };

// Сколько ждать загрузки файла: не меньше 30 с, плюс 1 с на каждые 256 КБ (≈ 2 Мбит/с).
export const uploadTimeout = (bytes) => TIMEOUT_MS + Math.ceil((bytes || 0) / 262144) * 1000;

// Путь внутри папки приложения → значение параметра path. Слэши между частями, пустые части выбрасываются.
export const ydPath = (...parts) => YD_ROOT + parts.flatMap((p) => String(p).split('/')).filter(Boolean).join('/');

export const PUBLIC_RE = /^https:\/\/(disk\.yandex\.(ru|com|by|kz|uz)|yadi\.sk)\/[A-Za-z0-9_\-\/+=.]+$/;
const FIELDS_LIST = '_embedded.items.name,_embedded.items.type,_embedded.items.size,_embedded.items.md5,_embedded.items.modified';

// createYandex({ token, fetch?, timeout? }) → клиент.
export function createYandex({ token, fetch: f = globalThis.fetch?.bind(globalThis), timeout = TIMEOUT_MS }) {
  const auth = { Authorization: `OAuth ${token}` };

  // Один запрос с таймаутом; «нет сети» и «таймаут» отличаем от ответа сервера.
  async function call(url, init = {}, ms = timeout) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const res = await f(url, { ...init, signal: ctl.signal });
      return { res };
    } catch (e) {
      return { fail: ctl.signal.aborted ? 'timeout' : 'net' };
    } finally { clearTimeout(timer); }
  }
  const failOf = (r) => ({ ok: false, code: r.fail ?? codeOfStatus(r.res.status), status: r.res?.status });
  const json = async (res) => { try { return await res.json(); } catch { return null; } };
  const q = (path) => `${YD_BASE}/resources?path=${encodeURIComponent(path)}`;

  return {
    // Общие сведения о диске: размер и занятое место (байты).
    async info() {
      const r = await call(`${YD_BASE}/`, { headers: auth });
      if (r.fail || !r.res.ok) return failOf(r);
      const j = await json(r.res);
      if (!j || typeof j.total_space !== 'number') return { ok: false, code: 'odd' };
      return { ok: true, total: j.total_space, used: j.used_space ?? 0, user: j.user?.display_name ?? '' };
    },

    // Создать папку; «уже есть» — не ошибка. Родителей надо создавать по очереди (ensureDir делает это).
    async mkdir(path) {
      const r = await call(q(path), { method: 'PUT', headers: auth });
      if (r.fail) return failOf(r);
      if (r.res.status === 201 || r.res.status === 409) {
        // 409: либо папка уже есть, либо нет родителя; различаем по коду тела.
        if (r.res.status === 409) { const j = await json(r.res); if (j?.error === 'DiskPathDoesntExistsError') return { ok: false, code: 'noparent' }; }
        return { ok: true, created: r.res.status === 201 };
      }
      return failOf(r);
    },
    // Создать папку со всеми родителями внутри YD_ROOT.
    async ensureDir(path) {
      const parts = path.replace(/^app:\/?/, '').split('/').filter(Boolean);
      let cur = '';
      for (const p of parts) {
        cur += `/${p}`;
        const r = await this.mkdir(YD_ROOT + cur.slice(1));
        if (!r.ok) return r;
      }
      return { ok: true };
    },

    // Содержимое папки: файлы и папки (имя, тип, размер, md5, изменён). Страницами по 200.
    async list(path) {
      const items = [];
      for (let offset = 0; offset < 100000; offset += 200) {
        const r = await call(`${q(path)}&limit=200&offset=${offset}&fields=${FIELDS_LIST}`, { headers: auth });
        if (r.fail || !r.res.ok) return failOf(r);
        const j = await json(r.res);
        const page = j?._embedded?.items;
        if (!Array.isArray(page)) return { ok: false, code: 'odd' };
        items.push(...page.map((i) => ({ name: i.name, dir: i.type === 'dir', size: i.size ?? 0, md5: i.md5 ?? null, modified: i.modified ?? null })));
        if (page.length < 200) break;
      }
      return { ok: true, items };
    },

    // Сведения об одном файле или папке; нет — code 'missing'.
    async stat(path) {
      const r = await call(`${q(path)}&fields=name,type,size,md5,modified`, { headers: auth });
      if (r.fail || !r.res.ok) return failOf(r);
      const j = await json(r.res);
      if (!j || typeof j.name !== 'string') return { ok: false, code: 'odd' };
      return { ok: true, name: j.name, dir: j.type === 'dir', size: j.size ?? 0, md5: j.md5 ?? null, modified: j.modified ?? null };
    },

    // Загрузить файл: адрес загрузки у API, затем байты на этот адрес БЕЗ заголовка Authorization.
    // После записи сверяем размер (§51.7: «странный ответ»).
    async upload(path, blob, { overwrite = true } = {}) {
      const a = await call(`${YD_BASE}/resources/upload?path=${encodeURIComponent(path)}&overwrite=${overwrite}`, { headers: auth });
      if (a.fail || !a.res.ok) return failOf(a);
      const j = await json(a.res);
      if (!j?.href || !/^https:\/\//.test(j.href)) return { ok: false, code: 'odd' };
      const p = await call(j.href, { method: 'PUT', body: blob, ...NO_REF }, uploadTimeout(blob.size));
      if (p.fail) return failOf(p);
      if (![200, 201, 202].includes(p.res.status)) return failOf(p);
      return { ok: true, status: p.res.status };
    },

    // Скачать файл целиком в Blob. size — размер на Диске (если известен): по нему считается ожидание и сверяется результат.
    // Запрос по href идёт без Referer (ЛОГИКА §59): на чужой Referer Яндекс отвечает 403 без CORS. Отказ при живом API — code 'dl'.
    async download(path, { size = 0 } = {}) {
      const a = await call(`${YD_BASE}/resources/download?path=${encodeURIComponent(path)}`, { headers: auth });
      if (a.fail || !a.res.ok) return failOf(a);
      const j = await json(a.res);
      if (!j?.href || !/^https:\/\//.test(j.href)) return { ok: false, code: 'odd' };
      const g = await call(j.href, NO_REF, Math.max(uploadTimeout(0) * 4, uploadTimeout(size)));
      if (g.fail === 'timeout') return failOf(g);
      if (g.fail || !g.res.ok) return { ok: false, code: g.res?.status === 429 ? 'busy' : 'dl' };
      try {
        const blob = await g.res.blob();
        return size > 0 && blob.size !== size ? { ok: false, code: 'odd' } : { ok: true, blob };
      } catch { return { ok: false, code: 'dl' }; }
    },

    // Перенести или переименовать папку внутри Диска. 201 — готово; 202 — идёт на сервере (href операции, см. operation).
    // Имя занято — code 'exists'; своей папки нет — 'missing'. Поверх чужого не пишем (overwrite=false).
    async move(from, to) {
      const r = await call(`${YD_BASE}/resources/move?from=${encodeURIComponent(from)}&path=${encodeURIComponent(to)}&overwrite=false`, { method: 'POST', headers: auth });
      if (r.fail) return failOf(r);
      if (r.res.status === 409) return { ok: false, code: 'exists' };
      if (r.res.status === 201) return { ok: true, done: true };
      if (r.res.status === 202) { const j = await json(r.res); return { ok: true, done: false, href: typeof j?.href === 'string' ? j.href : null }; }
      return failOf(r);
    },
    // Состояние серверной операции по адресу из ответа 202: 'success' | 'failed' | 'in-progress'. Чужие адреса не открываем.
    async operation(href) {
      if (typeof href !== 'string' || !href.startsWith(`${YD_BASE}/operations`)) return { ok: false, code: 'odd' };
      const r = await call(href, { headers: auth });
      if (r.fail || !r.res.ok) return failOf(r);
      const j = await json(r.res);
      return ['success', 'failed', 'in-progress'].includes(j?.status) ? { ok: true, status: j.status } : { ok: false, code: 'odd' };
    },

    // Публичная ссылка на папку или файл (§55.4): { ok, url } — url null, если доступ закрыт. Чужие адреса не принимаем.
    async publicUrl(path) {
      const r = await call(`${q(path)}&fields=public_url`, { headers: auth });
      if (r.fail || !r.res.ok) return failOf(r);
      const j = await json(r.res);
      if (!j) return { ok: false, code: 'odd' };
      if (j.public_url == null) return { ok: true, url: null };
      return PUBLIC_RE.test(j.public_url) ? { ok: true, url: j.public_url } : { ok: false, code: 'odd' };
    },
    // Открыть доступ по ссылке: повторный вызов на уже открытой папке возвращает ту же ссылку.
    async publish(path) {
      const r = await call(`${YD_BASE}/resources/publish?path=${encodeURIComponent(path)}`, { method: 'PUT', headers: auth });
      if (r.fail) return failOf(r);
      if (r.res.status !== 200) return failOf(r);
      const u = await this.publicUrl(path);
      return u.ok && !u.url ? { ok: false, code: 'odd' } : u;
    },
    // Закрыть доступ: прежняя ссылка перестаёт работать.
    async unpublish(path) {
      const r = await call(`${YD_BASE}/resources/unpublish?path=${encodeURIComponent(path)}`, { method: 'PUT', headers: auth });
      if (r.fail) return failOf(r);
      return r.res.status === 200 ? { ok: true } : failOf(r);
    },

    // Удалить в корзину Диска (не навсегда, §51.10.4).
    async trash(path) {
      const r = await call(`${q(path)}&permanently=false`, { method: 'DELETE', headers: auth });
      if (r.fail) return failOf(r);
      return [200, 202, 204].includes(r.res.status) ? { ok: true } : failOf(r);
    },
  };
}

// Клиент публичных методов (ЛОГИКА §56): папка по ссылке, без токена и входа. Исходы — { ok, ... } | { ok:false, code }.
// code: 'missing' | 'limit' (403: скачивание ограничено) | 'net' | 'timeout' | 'busy' | 'server' | 'odd' | 'dl' (файл не скачался при живом API).
const HOST_OK = /(^|\.)yandex\.(net|ru|com|by|kz|uz)$/;
export function trustedHref(href) {
  try { const u = new URL(href); return u.protocol === 'https:' && HOST_OK.test(u.hostname); } catch { return false; }
}
const pubCode = (status) => (status === 403 ? 'limit' : status === 401 ? 'missing' : codeOfStatus(status));

export function createYandexPublic({ fetch: f = globalThis.fetch?.bind(globalThis), timeout = TIMEOUT_MS } = {}) {
  async function call(url, ms = timeout, init = {}) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try { return { res: await f(url, { signal: ctl.signal, credentials: 'omit', ...init }) }; } catch { return { fail: ctl.signal.aborted ? 'timeout' : 'net' }; } finally { clearTimeout(timer); }
  }
  const failOf = (r) => ({ ok: false, code: r.fail ?? pubCode(r.res.status) });
  const json = async (res) => { try { return await res.json(); } catch { return null; } };
  const base = (key, path) => `${YD_BASE}/public/resources?public_key=${encodeURIComponent(key)}&path=${encodeURIComponent(path)}`;
  return {
    // Содержимое папки по ссылке (страницами по 200): { ok, items:[{name,dir,size}] }. Ссылка на файл — code 'odd'.
    async list(key, path = '/') {
      const items = [];
      for (let offset = 0; offset < 10000; offset += 200) {
        const r = await call(`${base(key, path)}&limit=200&offset=${offset}&fields=type,_embedded.items.name,_embedded.items.type,_embedded.items.size`);
        if (r.fail || !r.res.ok) return failOf(r);
        const j = await json(r.res);
        if (j?.type === 'file') return { ok: false, code: 'file' };
        const page = j?._embedded?.items;
        if (!Array.isArray(page)) return { ok: false, code: 'odd' };
        items.push(...page.map((i) => ({ name: i.name, dir: i.type === 'dir', size: i.size ?? 0 })));
        if (page.length < 200) break;
      }
      return { ok: true, items };
    },
    // Файл из папки по ссылке. Адрес загрузки принимается только на хостах Яндекса.
    async file(key, path) {
      const a = await call(`${YD_BASE}/public/resources/download?public_key=${encodeURIComponent(key)}&path=${encodeURIComponent(path)}`);
      if (a.fail || !a.res.ok) return failOf(a);
      const j = await json(a.res);
      if (!j?.href || !trustedHref(j.href)) return { ok: false, code: 'odd' };
      const g = await call(j.href, uploadTimeout(0) * 4, NO_REF);
      if (g.fail || !g.res.ok) return { ok: false, code: g.res?.status === 403 ? 'limit' : 'dl' };
      try { return { ok: true, blob: await g.res.blob() }; } catch { return { ok: false, code: 'dl' }; }
    },
  };
}
