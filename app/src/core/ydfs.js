// Яндекс.Диск как «папка» (ЛОГИКА §51.14.1): подмножество File System Access поверх клиента core/yandex.js.
// Благодаря этому дом «Облако» и печать «В Яндекс.Диск» используют тот же код записи, что и обычная папка.
// Поддержано: getDirectoryHandle, getFileHandle, entries, removeEntry, isSameEntry; у файла getFile и createWritable.
// Ошибки — как у браузера (имя: NotAllowedError, QuotaExceededError, NotFoundError…) плюс ydCode с кодом из core/yandex.js.

import { ydPath } from './yandex.js';
import { cloudWhy } from './storages.js';

const RETRY = new Set(['server', 'timeout', 'busy', 'odd']);   // повторяем с паузой; остальное — сразу наружу
const NAME = { auth: 'NotAllowedError', space: 'QuotaExceededError', missing: 'NotFoundError', net: 'NetworkError', type: 'TypeMismatchError' };
export const ydError = (code) => Object.assign(new DOMException(cloudWhy(code), NAME[code] ?? 'InvalidStateError'), { ydCode: code });

// deps: client() → клиент createYandex | null (не подключён); onAuth() — Яндекс ответил «вход истёк»; pause(ms); retries.
export function createYdFs({ client, onAuth, pause = (ms) => new Promise((r) => setTimeout(r, ms)), retries = 2 }) {
  // Один вызов клиента с повторами; успех → результат, иначе бросает ydError.
  async function call(fn) {
    for (let i = 0; ; i++) {
      const y = client();
      if (!y) throw ydError('auth');
      const r = await fn(y);
      if (r.ok) return r;
      if (r.code === 'auth') onAuth?.();
      if (!RETRY.has(r.code) || i >= retries) throw ydError(r.code);
      await pause(1500 * (i + 1));
    }
  }

  // Размер на диске после записи: даём серверу до трёх попыток (202 «принято» бывает раньше, чем файл виден).
  async function sizeIs(path, size) {
    for (let k = 0; k < 3; k++) {
      const s = await call((y) => y.stat(path)).catch((e) => (e.ydCode === 'missing' ? null : Promise.reject(e)));
      if (s && s.size === size) return true;
      if (k < 2) await pause(700);
    }
    return false;
  }

  // Запись с проверкой размера; не сошлось — одна повторная отправка, потом ошибка «странный ответ» (§51.7).
  async function put(path, blob) {
    for (let i = 0; ; i++) {
      await call((y) => y.upload(path, blob));
      if (await sizeIs(path, blob.size)) return;
      if (i >= 1) throw ydError('odd');
    }
  }

  function fileHandle(parts, size) {
    const path = ydPath(...parts);
    const name = parts.at(-1);
    let written = null;   // что записали через этот дескриптор: читать обратно из облака незачем (размер уже сверен)
    return {
      kind: 'file', name, size, path,
      async getFile() {
        if (written) return new File([written], name);
        const r = await call((y) => y.download(path, { size }));
        return new File([r.blob], name, { lastModified: Date.now() });
      },
      async createWritable() {
        const chunks = [];
        return {
          async write(d) { chunks.push(d); },
          async close() { const blob = new Blob(chunks); chunks.length = 0; await put(path, blob); written = blob; },
          async abort() { chunks.length = 0; },
        };
      },
    };
  }

  function dir(parts = []) {
    const path = ydPath(...parts);
    return {
      kind: 'directory', name: parts.at(-1) ?? 'Яндекс.Диск', path,
      async getDirectoryHandle(name, { create = false } = {}) {
        const sub = [...parts, name];
        if (create) await call((y) => y.ensureDir(ydPath(...sub)));
        else if (!(await call((y) => y.stat(ydPath(...sub)))).dir) throw ydError('type');
        return dir(sub);
      },
      async getFileHandle(name, { create = false } = {}) {
        const sub = [...parts, name];
        if (create) return fileHandle(sub, null);
        const r = await call((y) => y.stat(ydPath(...sub)));
        if (r.dir) throw ydError('type');
        return fileHandle(sub, r.size);
      },
      async *entries() {
        const r = await call((y) => y.list(path));
        for (const i of r.items) yield [i.name, i.dir ? dir([...parts, i.name]) : fileHandle([...parts, i.name], i.size)];
      },
      // Удаление идёт в корзину Яндекс.Диска (не навсегда, §51.10.4).
      async removeEntry(name) { await call((y) => y.trash(ydPath(...parts, name))); },
      async isSameEntry(other) { return other?.kind === 'directory' && other.path === path; },
    };
  }

  return { dir, root: () => dir([]) };
}
