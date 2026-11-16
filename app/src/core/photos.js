// Правила импорта фото (ЛОГИКА_этап1.md §5.1): какие файлы берём, сколько можно, как сказать итог.
// Чтение файлов, хэш и миниатюры — в ui/photos.js; здесь только решения, их можно проверить без браузера.

export const MAX_FILE_BYTES = 80 * 1024 * 1024;
export const MAX_MEGAPIXELS = 100;
const OK_EXT = ['jpg', 'jpeg', 'png', 'webp', 'nef'];
export const isNefName = (name) => ext(name) === 'nef';
const HEIC_EXT = ['heic', 'heif'];

const ext = (name) => (name.includes('.') ? name.split('.').pop().toLowerCase() : '');

// 'ok' — читаем; 'heic' — отказ с пояснением; 'big' — отказ по размеру файла; 'skip' — не фото, молча.
export function classifyFile(name, size) {
  const e = ext(name);
  if (HEIC_EXT.includes(e)) return 'heic';
  if (!OK_EXT.includes(e)) return 'skip';
  return size > MAX_FILE_BYTES ? 'big' : 'ok';
}

export function tooManyPixels(w, h) {
  return w * h > MAX_MEGAPIXELS * 1e6;
}

// Ключ фото: путь + размер + хэш первых 64 КБ (хэш считает вызывающий).
export function photoKey(path, size, hash) {
  return `${path}|${size}|${hash}`;
}

const plural = (n, one, few, many) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

// Итог импорта одной строкой. counts: { added, dupes, skipped, heic, big, huge, broken }.
export function importSummary(c) {
  const parts = [`Добавлено ${c.added}${c.nef ? ` (NEF: ${c.nef})` : ''}`];
  const skipped = [];
  if (c.dupes) skipped.push(`${c.dupes} ${plural(c.dupes, 'дубль', 'дубля', 'дублей')}`);
  if (c.skipped) skipped.push(`${c.skipped} не ${plural(c.skipped, 'фото', 'фото', 'фото')}`);
  if (c.big) skipped.push(`${c.big} ${plural(c.big, 'файл', 'файла', 'файлов')} больше 80 МБ`);
  if (c.huge) skipped.push(`${c.huge} ${plural(c.huge, 'фото', 'фото', 'фото')} больше 100 Мп`);
  if (c.broken) skipped.push(`${c.broken} не ${plural(c.broken, 'читается', 'читаются', 'читаются')}`);
  let text = parts[0];
  if (skipped.length) text += `, пропущено: ${skipped.join(', ')}`;
  if (c.heic) text += `. HEIC в этом браузере не открывается — сохраните как JPG (${c.heic} ${plural(c.heic, 'файл', 'файла', 'файлов')})`;
  const np = c.noPreview ?? [];
  if (np.length) text += `. ${np.slice(0, 3).join(', ')}${np.length > 3 ? ` и ещё ${np.length - 3}` : ''}: внутри нет полного снимка, сохраните как JPG`;
  const jn = c.jpgAsNef ?? [];
  if (jn.length) text += `. ${jn.slice(0, 3).join(', ')}${jn.length > 3 ? ` и ещё ${jn.length - 3}` : ''}: это JPG под именем NEF, прочитан как JPG`;
  if (c.nef) text += '. Из NEF взят встроенный снимок камеры, это не проявка RAW';
  return text;
}

// День для сортировки (ЛОГИКА §34): день съёмки из EXIF (shot), иначе локальный день даты файла (taken).
export function dayKey(p) {
  if (p.shot) return p.shot;
  if (!Number.isFinite(p.taken)) return '';
  const d = new Date(p.taken);
  const z = (n) => String(n).padStart(2, '0');
  return `${String(d.getFullYear()).padStart(4, '0')}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

// Порядок в ленте: по дню съёмки (новые внизу) или по имени; в один день — по имени.
export function sortPhotos(list, by) {
  const byName = (a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true });
  const copy = [...list];
  copy.sort(by === 'name' ? byName : (a, b) => {
    const x = dayKey(a), y = dayKey(b);
    return x < y ? -1 : x > y ? 1 : byName(a, b);
  });
  return copy;
}
