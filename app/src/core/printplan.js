// План сохранения для печати (ЛОГИКА §10): какие файлы, как называются, какого размера; тексты исходов.
// Чистые функции: рисование, запись и браузер — в слое интерфейса.

import { coverSize } from './profile.js';
import { plural } from './plural.js';
import { fileSafeName, nameChanges, NAME_MAX } from './filename.js';

// Шаблоны имён (ЛОГИКА §10.1) лежат в профиле (`names`); эти — на случай профиля без них.
const DEFAULT_NAMES = { cover: '{name}_обложка.jpg', spread: '{name}_{n}.jpg', zip: '{name}.zip', pad: 3, translit: false };
const namesOf = (profile) => ({ ...DEFAULT_NAMES, ...profile?.names });
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k]);

// Имя, с которого начинаются все файлы: введённое человеком (или название книги, если имя не задано) после очистки.
export const rawNameOf = (project) => project.name ?? project.title ?? '';
export const baseName = (raw, profile) => fileSafeName(raw, { translit: namesOf(profile).translit });
export const folderName = baseName;
export const zipName = (raw, profile) => fill(namesOf(profile).zip, { name: baseName(raw, profile) });

// Пояснение под полем имени: что заменено при очистке; пусто, если имя осталось как есть.
export function nameNote(raw, profile) {
  const w = nameChanges(raw, { translit: namesOf(profile).translit });
  const rep = [w.includes('space') && 'пробелы', w.includes('chars') && 'запрещённые знаки'].filter(Boolean);
  const out = [];
  if (rep.length) out.push(`${rep.join(' и ')} заменены на _`);
  if (w.includes('translit')) out.push('буквы заменены латиницей');
  if (w.includes('cut')) out.push(`имя обрезано до ${NAME_MAX} знаков`);
  return out.join('; ');
}

// Выбор: spreads — номера разворотов с нуля (или 'all'), cover — сохранять ли обложку, name — введённое имя (иначе из проекта).
// Порядок: обложка, затем развороты по номерам. Размер строго из профиля.
export function printJobs(project, profile, { spreads = 'all', cover = true, name = rawNameOf(project) } = {}) {
  const n = project.spreads.length;
  const idx = spreads === 'all' ? [...Array(n).keys()] : [...new Set(spreads)].filter((i) => Number.isInteger(i) && i >= 0 && i < n).sort((a, b) => a - b);
  const names = namesOf(profile);
  const base = baseName(name, profile);
  const jobs = [];
  if (cover) {
    const c = coverSize(profile, project.cover.spineMm);
    if (!c.ok) return { ok: false, message: c.message };
    jobs.push({ kind: 'cover', index: -1, name: fill(names.cover, { name: base }), width: c.widthPx, height: c.heightPx });
  }
  const [w, h] = profile.spread.px;
  for (const i of idx) jobs.push({ kind: 'spread', index: i, name: fill(names.spread, { name: base, n: String(i + 1).padStart(names.pad, '0') }), width: w, height: h });
  if (!jobs.length) return { ok: false, message: 'Отметьте хотя бы один разворот' };
  return { ok: true, jobs };
}

const files = (n) => `${n} ${plural(n, 'файл', 'файла', 'файлов')}`;

// Причина сбоя записи по имени исключения браузера.
export function writeReason(err) {
  if (err?.ydCode) return err.ydCode === 'auth' ? 'access' : err.ydCode === 'space' ? 'space' : err.ydCode === 'net' ? 'net' : 'write';   // Яндекс.Диск (§51.14.5)
  const name = err?.name ?? '';
  if (name === 'QuotaExceededError' || /space|quota|ENOSPC/i.test(err?.message ?? '')) return 'space';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'access';
  if (name === 'AbortError') return 'cancel';
  if (name === 'NotFoundError' || name === 'InvalidStateError') return 'access';
  return 'write';
}

const ISSUE_TEXT = { decode: 'не открылся', structure: 'повреждена структура', icc: 'профиль sRGB не читается' };

// Сводка самопроверки (ЛОГИКА §10.2). checks: [{ name, size, issues, unchecked }] → поля для printOutcome и строка под полосой.
export function checkSummary(checks) {
  const list = [...checks];
  const problems = list.filter((c) => c.issues.length).map((c) => ({ name: c.name, text: ISSUE_TEXT[c.issues.includes('decode') ? 'decode' : c.issues[0]] }));
  const unchecked = list.filter((c) => c.unchecked && !c.issues.length).map((c) => c.name);
  const passed = list.filter((c) => !c.issues.length && !c.unchecked).length;
  const maxBytes = list.reduce((m, c) => Math.max(m, c.size), 0);
  const mb = (maxBytes / 1048576).toFixed(1).replace('.', ',');
  let line = '';
  if (list.length) {
    line = `Проверено ${passed} из ${list.length}`;
    if (!problems.length && !unchecked.length) line += ': размер, 300 dpi, sRGB, файлы открываются';
    line += `. Самый большой — ${mb} МБ`;
    if (list.some((c) => c.issues.includes('decode'))) line += '. Файл записан, но лучше сохранить этот разворот заново';
  }
  return { problems, unchecked, line, names: list.filter((c) => c.issues.length).map((c) => c.name) };
}

// Итог по таблице §10 и §10.1. r: { code, done, total, name?, index?, photo?, folder?, way?, file? }.
// way: folder | zip | file (zip и file пишутся целиком: при сбое их нет). code: ok | cancel | space | write | access | memory | photo | size.
export function printOutcome(r) {
  const of = `Сохранено ${r.done} из ${r.total}`;
  const whole = r.way === 'zip' || r.way === 'file';
  const noun = r.way === 'zip' ? 'архив' : 'файл';
  const none = `${noun[0].toUpperCase()}${noun.slice(1)} не создан`;
  if (r.cloud && r.code !== 'ok' && r.code !== 'cancel') {   // запись в Яндекс.Диск: «другая папка» не при чём, повторяем с того же места
    switch (r.code) {
      case 'access': return { kind: 'bad', text: `Яндекс.Диск не принял запись: войдите в него снова. ${of}`, action: 'connect' };
      case 'net': return { kind: 'bad', text: `Нет сети. Проверьте подключение. ${of}`, action: 'resume' };
      case 'space': return { kind: 'bad', text: `В хранилище не хватает места. ${of}`, action: 'resume' };
      case 'write': return { kind: 'bad', text: `Яндекс.Диск не отвечает или отклонил запись ${r.name ?? ''}. ${of}`.replace('  ', ' '), action: 'resume' };
      default: break;
    }
  }
  if (whole && r.code !== 'ok') {
    switch (r.code) {
      case 'cancel': return { kind: 'warn', text: `Остановлено. ${none}`, action: 'restart' };
      case 'space': return { kind: 'bad', text: `Не удалось записать ${noun}: нет места. ${none}`, action: 'restart-place' };
      case 'write': return { kind: 'bad', text: `Не удалось записать ${noun}: запись отклонена. ${none}`, action: 'restart-place' };
      case 'access': return { kind: 'bad', text: `Не удалось записать ${noun}: нет доступа. ${none}`, action: 'restart-place' };
      case 'zip-size': return { kind: 'bad', text: `Архив получился слишком большим. Сохраните папкой`, action: null };
      default: break;
    }
  }
  switch (r.code) {
    case 'ok': {
      const base = r.way === 'zip' ? { kind: 'ok', text: `Сохранён архив ${r.file ?? ''} (${files(r.total)})`.replace('  ', ' '), action: null }
        : r.way === 'file' ? { kind: 'ok', text: `Сохранён файл ${r.file ?? ''}`.trim(), action: null }
          : { kind: 'ok', text: `Сохранено ${files(r.total)} в папку ${r.folder ?? ''}`.trim(), action: null };
      const bad = r.problems ?? [], skipped = r.unchecked ?? [];
      if (bad.length) {
        const list = bad.slice(0, 2).map((x) => `${x.name} ${x.text}`).join('; ') + (bad.length > 2 ? ` и ещё ${bad.length - 2}` : '');
        return { kind: 'warn', text: `${base.text}. Замечание по ${bad.length}: ${list}`, action: r.way === 'folder' || !r.way ? 'redo' : 'restart' };
      }
      if (skipped.length) return { kind: 'warn', text: `${base.text}. Не удалось проверить ${skipped[0]}${skipped.length > 1 ? ` и ещё ${skipped.length - 1}` : ''}: не хватило памяти`, action: null };
      return base;
    }
    case 'cancel': return { kind: 'warn', text: `Остановлено: ${of.toLowerCase()}`, action: 'resume' };
    case 'space': return { kind: 'bad', text: `Не удалось записать ${r.name}: нет места. ${of}`, action: 'other-folder' };
    case 'write': return { kind: 'bad', text: `Не удалось записать ${r.name}: запись отклонена. ${of}`, action: 'other-folder' };
    case 'access': return { kind: 'bad', text: 'Доступ к папке потерян. Укажите папку снова', action: 'other-folder' };
    case 'memory': return { kind: 'bad', text: `Не хватило памяти на ${r.index < 0 ? 'обложку' : `разворот ${r.index + 1}`}. Закройте другие вкладки и повторите`, action: 'retry' };
    case 'photo': return { kind: 'bad', text: `Фото ${r.photo} стало недоступно`, action: 'to-checks' };
    case 'font': return { kind: 'bad', text: `Шрифт ${r.font} не загрузился`, action: 'to-checks' };
    case 'size': return { kind: 'bad', text: `Файл ${r.name} получился неверного размера`, action: 'retry' };
    default: return { kind: 'bad', text: 'Сохранение не удалось', action: 'retry' };
  }
}

// Сколько файлов осталось дописать, если уже записанные есть: имена, которых нет в готовых.
export function remaining(jobs, doneNames) {
  const done = new Set(doneNames);
  return jobs.filter((j) => !done.has(j.name));
}
