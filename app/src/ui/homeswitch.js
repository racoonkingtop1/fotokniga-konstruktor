// Какой дом у книги: «Папка» или «Яндекс.Диск» (ЛОГИКА §51.14.2). Остальной код видит один дом и не знает, какой именно.
// Выбор запоминается записью yhome:<id>; её нет — дом «Папка» (или «Браузер», если папки тоже нет).

import { yhomeKey } from '../core/storages.js';

const METHODS = ['info', 'regain', 'restore', 'save', 'scan', 'readFresh', 'markRemoved', 'unmarkRemoved', 'trashCount', 'emptyTrash', 'fetchTheirs', 'keepMine', 'rebase', 'wanted', 'download', 'fileNameOf', 'keysOf', 'manifest', 'pending', 'adopt', 'nameOf', 'dir', 'ok', 'unsent'];

// deps: folder, yandex — два экземпляра createHome; idb; yandexRoot() → «папка» корня Яндекс.Диска (core/ydfs.js) | null.
export function createHomeSwitch({ folder, yandex, idb, yandexRoot }) {
  let cur = folder;
  const sw = {
    kind: () => (cur === yandex ? 'yandex' : 'folder'),
    async attach(id) {
      cur = (await idb.getHandle(yhomeKey(id))) ? yandex : folder;
      return cur.attach(id);
    },
    // opts.kind === 'yandex' — создать проект в Яндекс.Диске; иначе папка (opts.parent — выбранная папка).
    async create(project, ids, name, opts = {}) {
      const target = opts.kind === 'yandex' ? yandex : folder;
      const parent = opts.kind === 'yandex' ? yandexRoot() : opts.parent;
      if (!parent) return { ok: false, code: 'access', message: 'Подключите Яндекс.Диск в «Настройках»' };
      const r = await target.create(project, ids, name, { ...opts, parent });
      if (r.ok) {
        // Новый дом — папка: запись yhome стирается, иначе дом остался бы облачным (§51.18.4). Яндекс.Диск пишет yhome сам.
        if (target === folder && opts.id && opts.remember !== false) { try { await idb.deleteHandle(yhomeKey(opts.id)); } catch { /* запись не стёрлась: при следующем открытии дом решит она, перенос повторят */ } }
        cur = target;
      }
      return r;
    },
  };
  for (const m of METHODS) sw[m] = (...a) => cur[m](...a);
  return sw;
}
