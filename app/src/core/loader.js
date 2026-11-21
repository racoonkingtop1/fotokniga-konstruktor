// Загрузка фото по требованию (ЛОГИКА §51.16.2, §51.16.3): очередь ключей, две загрузки одновременно,
// подъём ключей открытого разворота, остановка и продолжение. Сеть и разбор файла приходят снаружи.
//   fetchOne(key) → { ok:true, file, cached? } | { ok:false, code } — code: net | auth | server | timeout | busy | odd | dl | missing | read
//   accept(key, file) → { ok:true } | { ok:false, code:'broken' | 'big' } — страница разобрала файл как фото
// Состояния: idle | run | stop | net | auth | server | dl | done.

const HALT = { net: 'net', auth: 'auth', server: 'server', timeout: 'server', busy: 'server', odd: 'server', dl: 'dl' };

export function createLoader({ fetchOne, accept, concurrency = 2, onChange = () => {} }) {
  let queue = [];
  let inflight = new Set();
  let gen = 0;                   // номер проекта: ответы прошлого проекта страница не принимает
  let total = 0;
  let done = 0, missing = 0, broken = 0, big = 0, cached = 0;
  let status = 'idle';
  let waiters = [];

  const left = () => queue.length + inflight.size;
  const info = () => ({ status, total, done, missing, broken, big, cached, left: left(), i: done + missing + broken + big });

  const settle = () => { if (!inflight.size && (status !== 'run' || !queue.length)) { const w = waiters; waiters = []; for (const f of w) f(); } };

  async function work(key, g) {
    let r;
    try { r = await fetchOne(key); } catch { r = { ok: false, code: 'read' }; }
    if (g !== gen) return;
    inflight.delete(key);
    if (r.ok) {
      let a;
      try { a = await accept(key, r.file); } catch { a = { ok: false, code: 'broken' }; }
      if (g !== gen) return;
      if (a.ok) { done++; if (r.cached) cached++; } else if (a.code === 'big') big++; else broken++;
    } else if (r.code === 'missing') missing++;
    else if (HALT[r.code]) { queue.unshift(key); if (status === 'run') status = HALT[r.code]; }
    else broken++;
    onChange(info());
    if ((status === 'run' || status === 'stop') && !queue.length && !inflight.size) { status = 'done'; onChange(info()); }
    pump(g);
    settle();
  }

  function pump(g) {
    while (g === gen && status === 'run' && inflight.size < concurrency && queue.length) {
      const key = queue.shift();
      inflight.add(key);
      void work(key, g);
    }
  }

  return {
    // keys — в нужном порядке (открытый разворот → соседние → остальные, это решает вызывающий).
    start(keys) {
      gen++; inflight = new Set();
      queue = [...new Set(keys)]; total = queue.length;
      done = missing = broken = big = cached = 0;
      status = queue.length ? 'run' : 'done';
      onChange(info());
      pump(gen);
      settle();
    },
    // Подъём: эти ключи — в начало очереди (в заданном порядке); тех, что уже качаются или не в очереди, не трогаем.
    raise(keys) {
      const want = keys.filter((k) => queue.includes(k));
      if (!want.length) return;
      const set = new Set(want);
      queue = [...want, ...queue.filter((k) => !set.has(k))];
    },
    stop() { if (status === 'run') { status = 'stop'; onChange(info()); settle(); } },
    // «Продолжить»: после остановки, сбоя сети, сбоя Диска или нового входа.
    resume() {
      if (status === 'run' || status === 'idle' || status === 'done') return;
      status = queue.length ? 'run' : 'done';
      onChange(info());
      pump(gen);
      settle();
    },
    // Закрытие проекта: очередь пуста, запоздавшие ответы отбрасываются.
    cancel() { gen++; queue = []; inflight = new Set(); total = 0; done = missing = broken = big = cached = 0; status = 'idle'; onChange(info()); settle(); },
    pending: (key) => queue.includes(key) || inflight.has(key),
    pendingKeys: () => [...inflight, ...queue],
    active: () => status !== 'idle' && status !== 'done',
    info,
    // Ждать, пока ничего не качается (для проверок).
    idle: () => (inflight.size || (status === 'run' && queue.length) ? new Promise((res) => waiters.push(res)) : Promise.resolve()),
  };
}

// Порядок очереди: фото открытого разворота, затем соседних по удалению от него, затем остальные (по порядку списка).
// spreads — массивы ключей по разворотам (обложка — отдельным списком cover), cur — номер открытого разворота или -1 (обложка).
export function loadOrder(keys, { spreads = [], cover = [], cur = -1 } = {}) {
  const want = new Set(keys);
  const out = [];
  const seen = new Set();
  const take = (list) => { for (const k of list) if (want.has(k) && !seen.has(k)) { seen.add(k); out.push(k); } };
  const at = (i) => (i === -1 ? cover : spreads[i] ?? []);
  take(at(cur));
  const n = spreads.length;
  for (let d = 1; d <= n; d++) {
    for (const i of [cur + d, cur - d]) if (i >= -1 && i < n) take(at(i));
  }
  take(cover);
  take(keys);
  return out;
}

// Текст о ходе загрузки (ЛОГИКА §51.16.3): { kind, text, action } — action: 'go' | 'connect' | null.
export function loadReport(i) {
  const part = `${i.done + i.missing + i.broken + i.big} из ${i.total}`;
  if (i.status === 'net') return { kind: 'warn', text: `Нет сети: загружено ${i.done} из ${i.total}. Остальные фото подгрузятся, когда вы нажмёте «Продолжить»`, action: 'go' };
  if (i.status === 'auth') return { kind: 'warn', text: `Яндекс.Диск не принял запрос: войдите в него снова. Загружено ${i.done} из ${i.total}`, action: 'connect' };
  if (i.status === 'server') return { kind: 'warn', text: `Яндекс.Диск не отвечает. Загружено ${i.done} из ${i.total}`, action: 'go' };
  if (i.status === 'dl') return { kind: 'warn', text: `Яндекс.Диск не отдал фото. Загружено ${i.done} из ${i.total}`, action: 'go' };
  if (i.status === 'stop') return { kind: 'info', text: `Загрузка остановлена: ${part}`, action: 'go' };
  return null;
}

// Итог после загрузки всех (done): строки для баннера, пусто — всё хорошо и сказать нечего.
export function loadSummary(i, word = (n) => `${n} фото`) {
  const parts = [];
  if (i.missing) parts.push(`В Яндекс.Диске нет файлов: ${i.missing}`);
  if (i.broken) parts.push(`Не удалось прочитать фото: ${i.broken}`);
  const ok = i.done;
  const lead = i.cached && i.cached === ok && ok ? 'Фото взяты из кеша' : ok ? `Из Яндекс.Диска подключено ${word(ok)}` : '';
  return { kind: parts.length ? 'warn' : 'ok', text: [lead, ...parts].filter(Boolean).join('. ') };
}

// Один заход за фото: сначала кеш (сети нет), иначе скачать, положить в кеш и отдать страницу уже из кеша
// (ЛОГИКА §51.16.2, п. 3). Кеш не записался — фото всё равно открывается из памяти; onCacheFail(code) зовётся при каждом сбое.
// deps: cache | null, download(key) → { ok, file } | { ok:false, code }, nameOf(key) → имя файла фото, onCacheFail(code).
export function cachedFetch({ cache, download, nameOf, onCacheFail }) {
  const named = (blob, key) => new File([blob], nameOf(key), { lastModified: Date.now() });
  return async (key) => {
    if (cache) {
      const hit = await cache.get(key).catch(() => null);
      if (hit) return { ok: true, file: named(hit, key), cached: true };
    }
    const r = await download(key);
    if (!r.ok) return r;
    if (!cache) return { ok: true, file: r.file };
    const put = await cache.put(key, r.file).catch(() => ({ ok: false, code: 'write' }));
    if (!put.ok) { onCacheFail?.(put.code); return { ok: true, file: r.file }; }
    const back = await cache.get(key).catch(() => null);
    return { ok: true, file: back ? named(back, key) : r.file };
  };
}
