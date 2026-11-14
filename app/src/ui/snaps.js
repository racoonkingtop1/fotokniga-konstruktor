// Снимки проекта: чтение и запись через IndexedDB (ЛОГИКА §25). Решения о пределах и дублях — core/snapshots.js.
// Ошибки приходят кодом: 'quota' | 'fail' | 'limit' | 'dup'.

import { makeSnapshot, planSave, sortSnaps, isReadable, cleanName, defaultName } from '../core/snapshots.js';

export function createSnaps({ idb, now = () => Date.now() }) {
  // Список книги: читаемые новые сверху, повреждённые в конце с пометкой bad.
  async function list(bookId) {
    const r = await idb.snapshotsOf(bookId);
    if (!r.ok) return { ok: false, code: r.code, items: [] };
    const all = r.value ?? [];
    const good = sortSnaps(all.filter(isReadable));
    const bad = all.filter((x) => !isReadable(x)).map((x) => ({ id: x?.id ?? '', bad: true }));
    return { ok: true, items: [...good, ...bad.filter((x) => x.id)] };
  }

  // Сохранить снимок. { project, bookId, name?, auto?, reason? } → { ok, snap } | { ok: false, code, dup? }.
  async function save({ project, bookId, name, auto = false, reason = '', thumb = null }) {
    const at = now();
    const cur = await list(bookId);
    if (!cur.ok) return { ok: false, code: cur.code };
    const snap = makeSnapshot({ project, bookId, at, name: auto ? name : cleanName(name, at), auto, reason, thumb });
    const plan = planSave(cur.items.filter((x) => !x.bad), snap);
    if (!plan.ok) return plan;
    const r = await idb.putSnapshot(snap, plan.drop);
    if (!r.ok) return { ok: false, code: r.code };
    return { ok: true, snap, dropped: plan.drop.length };
  }

  const rename = async (id, name, at = now()) => {
    const r = await idb.renameSnapshot(id, cleanName(name, at));
    return r.ok ? { ok: true } : { ok: false, code: r.code };
  };
  const remove = async (id) => { const r = await idb.deleteSnapshot(id); return r.ok ? { ok: true } : { ok: false, code: r.code }; };
  const removeBook = async (bookId) => { const r = await idb.deleteSnapshotsOf(bookId); return r.ok ? { ok: true } : { ok: false, code: r.code }; };

  return { list, save, rename, remove, removeBook, defaultName };
}
