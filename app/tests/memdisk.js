// Подставной Яндекс.Диск в памяти: тот же вид ответов, что у core/yandex.js.
// asyncMove — перенос папки идёт на сервере (ответ 202); ops — какие состояния отдаёт operation по очереди.
export function memDisk({ fail = {}, asyncMove = false, ops = ['success'] } = {}) {
  let opAt = 0;
  const files = new Map();   // 'app:/a/b.jpg' → Blob
  const dirs = new Set(['app:/']);
  const log = [];
  const parent = (p) => p.replace(/\/[^/]*$/, '') || 'app:/';
  const y = {
    async ensureDir(p) { log.push(['ensureDir', p]); let cur = 'app:'; for (const s of p.replace(/^app:\/?/, '').split('/').filter(Boolean)) { cur += `/${s}`; dirs.add(cur); } return { ok: true }; },
    async stat(p) {
      log.push(['stat', p]);
      if (fail.stat?.(p)) return { ok: false, code: fail.stat(p) };
      if (files.has(p)) return { ok: true, name: p.split('/').pop(), dir: false, size: files.get(p).size, md5: null, modified: null };
      if (dirs.has(p)) return { ok: true, name: p.split('/').pop(), dir: true, size: 0 };
      return { ok: false, code: 'missing' };
    },
    async list(p) {
      log.push(['list', p]);
      if (!dirs.has(p)) return { ok: false, code: 'missing' };
      const pre = p.endsWith('/') ? p : `${p}/`;
      const items = [];
      for (const d of dirs) if (d !== p && d.startsWith(pre) && !d.slice(pre.length).includes('/')) items.push({ name: d.slice(pre.length), dir: true, size: 0 });
      for (const [f, b] of files) if (f.startsWith(pre) && !f.slice(pre.length).includes('/')) items.push({ name: f.slice(pre.length), dir: false, size: b.size });
      return { ok: true, items };
    },
    async upload(p, blob) {
      log.push(['upload', p, blob.size]);
      const code = fail.upload?.(p, log.filter((l) => l[0] === 'upload' && l[1] === p).length);
      if (code) return { ok: false, code };
      if (!dirs.has(parent(p))) return { ok: false, code: 'bad' };
      files.set(p, fail.short?.(p) ? new Blob([blob.slice(0, 1)]) : blob);
      return { ok: true };
    },
    async download(p) { log.push(['download', p]); return files.has(p) ? { ok: true, blob: files.get(p) } : { ok: false, code: 'missing' }; },
    async trash(p) {
      log.push(['trash', p]);
      if (fail.trash?.(p)) return { ok: false, code: fail.trash(p) };
      if (dirs.has(p)) { const pre = `${p}/`; for (const d of [...dirs]) if (d === p || d.startsWith(pre)) dirs.delete(d); for (const f of [...files.keys()]) if (f.startsWith(pre)) files.delete(f); return { ok: true }; }
      if (!files.delete(p)) return { ok: false, code: 'missing' };
      return { ok: true };
    },
    async move(from, to) {
      log.push(['move', from, to]);
      const code = fail.move?.(from, to);
      if (code) return { ok: false, code };
      if (!dirs.has(from)) return { ok: false, code: 'missing' };
      if (dirs.has(to) || files.has(to)) return { ok: false, code: 'exists' };
      const pre = `${from}/`;
      for (const d of [...dirs]) if (d === from || d.startsWith(pre)) { dirs.delete(d); dirs.add(to + d.slice(from.length)); }
      for (const [f, b] of [...files]) if (f.startsWith(pre)) { files.delete(f); files.set(to + f.slice(from.length), b); }
      return asyncMove ? { ok: true, done: false, href: 'https://cloud-api.yandex.net/v1/disk/operations/1' } : { ok: true, done: true };
    },
    async operation(href) { log.push(['operation', href]); return { ok: true, status: ops[Math.min(opAt++, ops.length - 1)] }; },
  };
  return { y, files, dirs, log };
}
