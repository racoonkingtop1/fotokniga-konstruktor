// Хранилища (ЛОГИКА §51.13): тексты исходов подключения и вид токена. Чистые функции.

// Токен из поля: убираем пробелы и приставку «OAuth »; пусто или с пробелами внутри, не ASCII → null.
export function tokenShape(raw) {
  const t = String(raw ?? '').trim().replace(/^OAuth\s+/i, '').trim();
  return t.length >= 10 && t.length <= 400 && /^[\x21-\x7e]+$/.test(t) ? t : null;
}

const GB = 1024 ** 3;
const TB = 1024 * GB;
const num = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
export function bytesText(n) {
  if (!(n >= 0)) return '—';
  if (n >= TB) return `${num(n / TB)} ТБ`;
  if (n >= GB) return `${num(n / GB)} ГБ`;
  if (n >= 1048576) return `${Math.round(n / 1048576)} МБ`;
  return `${Math.round(n / 1024)} КБ`;
}
export const freeLine = (total, used) => `${bytesText(Math.max(0, total - used))} из ${bytesText(total)}`;

// Исход проверки токена → сообщение. code: 'auth' | 'net' | 'timeout' | 'odd' | 'nofolder' | прочее.
export function connectText(code) {
  switch (code) {
    case 'auth': return 'Яндекс не принял токен. Проверьте, что он скопирован целиком и у приложения есть доступ к папке приложения';
    case 'net': return 'Нет сети. Токен не проверен';
    case 'timeout': return 'Яндекс.Диск не отвечает. Попробуйте позже';
    case 'nofolder': return 'У токена нет доступа к папке приложения. Выдайте право «Доступ к папке приложения» и вставьте новый токен';
    case 'busy': return 'Яндекс.Диск просит подождать. Попробуйте через минуту';
    default: return 'Яндекс.Диск ответил непонятно. Попробуйте позже';
  }
}
// Для уже подключённого: связь проверена заново.
export const reconnectText = (code) => (code === 'auth' ? 'Нужно войти в Яндекс.Диск снова' : connectText(code));
// Исход записи или чтения в облаке (§51.7) → то, что видит человек. code — как в core/yandex.js.
export function cloudWhy(code) {
  switch (code) {
    case 'net': return 'Нет сети. Проверьте подключение и повторите';
    case 'auth': return 'Войдите в Яндекс.Диск снова';
    case 'space': return 'В хранилище не хватает места';
    case 'big': return 'Файл слишком большой для хранилища';
    case 'missing': return 'В Яндекс.Диске этого нет';
    case 'dl': return 'Яндекс.Диск не отдал файл. Повторите позже';
    case 'bad': return 'Яндекс.Диск отклонил запрос';
    default: return 'Яндекс.Диск не отвечает. Повторите позже';   // server, timeout, busy, odd
  }
}
// Ключ записи «проект → дом в Яндекс.Диске» (хранилище handles, §51.14.2).
export const yhomeKey = (id) => `yhome:${id}`;
// Хватит ли места перед записью: нужно байт, свободно по данным диска. Нет данных о месте (право не выдано) → пустая строка.
export function roomText(need, total, used) {
  if (!(total > 0) || !(need > 0)) return '';
  const free = Math.max(0, total - (used ?? 0));
  return need > free ? `В Яндекс.Диске не хватает места: нужно ≈ ${bytesText(need)}, свободно ${bytesText(free)}` : '';
}
// Ответ stat(app:/): нет папки приложения / нет доступа.
export const folderCode = (r) => (r.ok ? null : r.code === 'auth' || r.code === 'net' || r.code === 'timeout' || r.code === 'odd' || r.code === 'busy' || r.code === 'server' ? (r.code === 'server' ? 'timeout' : r.code) : 'nofolder');

// «Занято проектами» (ЛОГИКА §51.16.4): сумма размеров из манифестов папок app:/. list() → имена папок;
// sizesOf(name) → объект sizes манифеста | null (нет читаемого пакет.json: такая папка, например «Печать», не считается);
// сбой сети и прочие — исключение с ydCode. Не больше max проектов (остальные не считаются, over: true).
export const PROJECTS_MAX = 30;
export async function projectsUsed({ list, sizesOf, max = PROJECTS_MAX }) {
  let bytes = 0, count = 0, all = [];
  try {
    all = await list();
    for (const name of all.slice(0, max)) {
      const sizes = await sizesOf(name);
      if (!sizes) continue;
      count++;
      for (const v of Object.values(sizes)) if (Number.isFinite(v) && v > 0) bytes += v;
    }
  } catch (e) {
    return { ok: false, message: `Не удалось посчитать: ${e?.ydCode === 'net' ? 'нет сети' : e?.ydCode === 'auth' ? 'нужно войти снова' : e?.ydCode === 'dl' ? 'Яндекс.Диск не отдал файл' : 'Яндекс.Диск не отвечает'}` };
  }
  return { ok: true, bytes, count, over: all.length > max };
}
// Строка «≈ 3,1 ГБ (2 проекта)»; проектов нет — «0 КБ (нет проектов)».
export function usedLine({ bytes, count, over }) {
  const w = count % 10 === 1 && count % 100 !== 11 ? 'проект' : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'проекта' : 'проектов';
  return count ? `≈ ${bytesText(bytes)} (${count} ${w}${over ? `, считаю первые ${PROJECTS_MAX}` : ''})` : 'нет проектов';
}
// Итог «Очистить кеш».
export const clearedText = ({ removed, kept }) => (removed > 0 ? `Кеш очищен: убрано ${bytesText(removed)}${kept > 0 ? '. Фото открытой книги остались' : ''}` : kept > 0 ? 'Убирать нечего: в кеше только фото открытой книги' : 'Кеш пуст');
// Строка «Кеш фото»: «1,2 из 3 ГБ»; выше потолка — «4,1 из 3 ГБ».
export const cacheLine = (total, cap) => `${bytesText(total)} из ${bytesText(cap)}`;
