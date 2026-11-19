// Очередь отправки в Яндекс.Диск (ЛОГИКА §51.17.1): что не ушло в облако, почему и когда пробовать снова.
// Чистая логика: хранилище (IndexedDB, хранилище outbox) приходит снаружи:
//   store: { all() → [rec], put(rec), del(id) }.
// Запись на проект: { id, title, since, reason: net|auth|server|space, tries, lastTry, photos: [ключи], names: {ключ: имя}, tabOnly }.
// Правки книги в очередь не копируются: они лежат в автосохранении браузера.

export const GAP_MS = 30000;       // возврат на вкладку пробует отправить не чаще раза в 30 секунд
export const SERVER_RETRIES = 3;   // 5xx и таймаут: столько повторов по таймеру, дальше только вручную
export const REASONS = ['net', 'auth', 'server', 'space'];

const SERVER_WHY = new Set(['server', 'timeout', 'busy', 'odd']);

// Отказ записи в облако (как возвращает дом: { code, why }) → причина очереди или null.
// null — это не «нет сети»: конфликт, «проекта нет», остановка и сбой записи без кода облака в очередь не идут.
export function reasonOf(r) {
  if (!r || r.ok) return null;
  if (r.code === 'net' || r.why === 'net') return 'net';
  if (r.code === 'access' || r.why === 'auth') return 'auth';
  if (r.code === 'space' || r.why === 'space') return 'space';
  if (r.code === 'write' && SERVER_WHY.has(r.why)) return 'server';
  return null;
}

export const reasonText = (reason) => ({
  net: 'нет сети',
  auth: 'войдите в Яндекс.Диск снова',
  server: 'Яндекс.Диск не отвечает',
  space: 'в Яндекс.Диске не хватает места',
}[reason] ?? '');

// Отправит ли очередь сама (без человека).
export const canAuto = (rec) => !!rec && (rec.reason === 'net' || rec.reason === 'auth' || (rec.reason === 'server' && rec.tries <= SERVER_RETRIES));

// trigger: 'manual' (кнопка) | 'online' (сеть появилась) | 'tab' (вернулись на вкладку) | 'timer' | 'connect' (Диск подключили заново) | 'open' (проект открыт).
export function shouldTry(rec, trigger, now = Date.now()) {
  if (!rec) return false;
  if (trigger === 'manual') return true;
  if (!canAuto(rec)) return false;
  if (trigger === 'tab') return now - (rec.lastTry ?? 0) >= GAP_MS;
  return trigger === 'online' || trigger === 'timer' || trigger === 'connect' || trigger === 'open';
}

const word = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; };
const pad = (n) => String(n).padStart(2, '0');
// «14:20», «вчера 21:05», «12.11 09:30» — когда очередь началась.
export function sinceText(t, now = Date.now()) {
  if (!t) return '';
  const d = new Date(t), n = new Date(now), y = new Date(now);
  y.setDate(n.getDate() - 1);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.toDateString() === n.toDateString() ? hm : d.toDateString() === y.toDateString() ? `вчера ${hm}` : `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${hm}`;
}

// deps: store, now().
export function createOutbox({ store, now = Date.now }) {
  const mem = new Map();
  let loading = null;
  const save = async (rec) => { try { await store.put(rec); return true; } catch { return false; } };

  return {
    // Прочитать записи после перезагрузки. Сбой чтения — очередь пуста (записи в хранилище остаются).
    load() {
      loading = (async () => {
        let all = [];
        try { all = await store.all(); } catch { all = []; }
        mem.clear();
        for (const r of all) if (r?.id && REASONS.includes(r.reason)) mem.set(r.id, { photos: [], names: {}, tries: 1, lastTry: 0, tabOnly: false, ...r });
        return mem.size;
      })();
      return loading;
    },
    // Дом проекта при открытии ждёт чтения очереди: иначе после перезагрузки запись могла бы не успеть.
    ready: () => loading ?? Promise.resolve(0),
    get: (id) => mem.get(id) ?? null,
    has: (id) => mem.has(id),
    count: () => mem.size,
    list: () => [...mem.values()].sort((a, b) => a.since - b.since),

    // Отправка не вышла. info: { title, reason, photos, names, tabOnly, manual }. since остаётся от первой неудачи.
    // Повтор тем же отказом считает попытки; новая причина или ручная отправка начинают счёт заново.
    async fail(id, { title, reason, photos = [], names = {}, tabOnly = false, manual = false }) {
      const prev = mem.get(id);
      const t = now();
      const rec = {
        id, title: title ?? prev?.title ?? '', since: prev?.since ?? t, reason,
        tries: prev && prev.reason === reason && !manual ? prev.tries + 1 : 1,
        lastTry: t, photos: [...photos], names: { ...names }, tabOnly,
      };
      mem.set(id, rec);
      await save(rec);
      return rec;
    },

    // Отправлено (в том числе «Уже сохранено») или проект удалён из списка: запись стирается.
    async done(id) {
      if (!mem.delete(id)) return false;
      try { await store.del(id); } catch { /* запись останется в хранилище: при следующей загрузке снова попробуем и сотрём */ }
      return true;
    },

    // Попытка начата: время последней попытки (для «не чаще раза в 30 с» при возврате на вкладку).
    async touch(id) {
      const r = mem.get(id);
      if (!r) return;
      r.lastTry = now();
      await save(r);
    },

    // Дополнить запись, не считая это новой неудачей (например, фото, которые не удалось положить в кеш).
    async patch(id, fields) {
      const r = mem.get(id);
      if (!r) return null;
      Object.assign(r, fields);
      await save(r);
      return r;
    },

    // Ключи фото, которые нельзя вытеснять из кеша, пока они не ушли в облако.
    protectedKeys() {
      const out = new Set();
      for (const r of mem.values()) for (const k of r.photos) out.add(k);
      return out;
    },

    // Строки для «Настройки → Хранилища»: { id, title, reason, text }.
    rows: () => [...mem.values()].sort((a, b) => a.since - b.since).map((r) => ({
      id: r.id, title: r.title, reason: r.reason,
      text: `${reasonText(r.reason)[0].toUpperCase()}${reasonText(r.reason).slice(1)} · с ${sinceText(r.since, now())}${r.reason === 'server' && r.tries > 1 ? ` · ${r.tries - 1} ${word(r.tries - 1, 'повтор', 'повтора', 'повторов')}` : ''}`,
    })),

    // «Всё отправлено» | «2 проекта».
    summary() {
      const n = mem.size;
      return n ? `${n} ${word(n, 'проект', 'проекта', 'проектов')}` : 'Всё отправлено';
    },
  };
}
