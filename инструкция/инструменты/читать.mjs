// Общее чтение инструкции: карта, темы, словарь. Без зависимостей.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PROJECT = path.resolve(ROOT, '..');

export function parseTopic(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) return null;
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const k = line.match(/^([^:]+):\s*(.*)$/);
    if (!k) continue;
    const v = k[2].trim();
    meta[k[1].trim()] = v.startsWith('[') ? v.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean) : v;
  }
  return { meta, body: m[2].trim() };
}

export function load() {
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'карта.json'), 'utf8'));
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'словарь.json'), 'utf8'));
  const topics = new Map();
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) files.push(p);
    }
  };
  walk(path.join(ROOT, 'темы'));
  const errors = [];
  for (const f of files) {
    const rel = path.relative(path.join(ROOT, 'темы'), f).replaceAll('\\', '/');
    const t = parseTopic(fs.readFileSync(f, 'utf8'));
    if (!t || !t.meta.id) { errors.push(`${rel}: нет шапки или id`); continue; }
    if (topics.has(t.meta.id)) errors.push(`${rel}: повтор id ${t.meta.id}`);
    topics.set(t.meta.id, { ...t, rel });
  }
  return { map, dict, topics, files, errors };
}
