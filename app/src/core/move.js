// Этап В (ЛОГИКА §51.18): «Перенести проект…» — решения без браузера: куда, что мешает, что сказать.
// Перенос = копия того, что на странице, и смена записи о доме; саму запись делает ui/homeswitch.js.

const photos = (n) => `${n} фото`;
export const KEPT = 'Проект остался в прежнем месте';

// 'cloud' — из папки в Яндекс.Диск, 'disk' — из Яндекс.Диска в папку на диске. Проекту в браузере переносить нечего (там «Где хранить проект?»).
export const moveDir = (kind) => (kind === 'yandex' ? 'disk' : 'cloud');

// Что мешает начать: null или { code, text, action? }. action — { act, label }. Порядок проверок — порядок важности.
// s: { readOnly, conflict, dir, access ('ok' | 'ask' | 'offline' | 'lost'), kind ('folder' | 'yandex'), name, connected, canDir, wanted (сколько фото ещё не на странице) }
export function moveBlock(s) {
  if (s.readOnly) return { code: 'readonly', text: 'Книга открыта только для чтения' };
  if (s.conflict) return { code: 'conflict', text: 'Сначала решите, какая версия верна', action: { act: 'home-resolve', label: 'Решить' } };
  if (s.dir === 'disk' && !s.canDir) return { code: 'nodir', text: 'Этот браузер не пишет в папки. Для обмена используйте «Файл проекта»' };
  if (s.dir === 'cloud' && !s.connected) return { code: 'off', text: 'Яндекс.Диск не подключён', action: { act: 'home-connect', label: 'Подключить в настройках' } };
  if (s.access !== 'ok') {
    if (s.kind === 'yandex') return { code: 'off', text: s.connected ? 'Яндекс.Диск недоступен: не все фото на странице' : 'Подключите Яндекс.Диск: не все фото на странице', action: s.connected ? { act: 'home-regain', label: 'Повторить' } : { act: 'home-connect', label: 'Подключить в настройках' } };
    return { code: 'access', text: `Верните доступ к папке «${s.name}»: не все фото на странице`, action: { act: 'home-regain', label: 'Вернуть доступ' } };
  }
  if (s.wanted > 0 && s.kind === 'yandex' && !s.connected) return { code: 'off', text: 'Подключите Яндекс.Диск: не все фото на странице', action: { act: 'home-connect', label: 'Подключить в настройках' } };
  return null;
}

// Окно ждёт загрузки фото, пока не все на странице: { text, bar } | null.
export const moveWait = (wanted, load) => (wanted > 0 ? { wait: true, text: load && load.n ? `Догружаю фото: ${load.i} из ${load.n}` : 'Догружаю фото…', pc: load && load.n ? Math.round((100 * load.i) / load.n) : 0, stopped: !!load && load.st !== 'run' } : null);

export const moveRunText = (dir) => (dir === 'cloud' ? 'Отправляю фото в Яндекс.Диск' : 'Копирую фото');
export const moveRunTitle = 'Переношу проект…';

// Неудача записи нового дома. r — ответ home.create; total — сколько фото собирались записать.
export function moveFail(r, dir, total) {
  if (r.code === 'stopped') return { kind: 'warn', text: `Остановлено. ${KEPT}` };
  if (r.code === 'space' && dir === 'disk') return { kind: 'bad', text: `Не хватило места: записано ${r.done ?? 0} из ${total} фото. Выберите другую папку или освободите место. ${KEPT}` };
  return { kind: r.code === 'space' || r.code === 'access' || r.code === 'net' ? 'bad' : 'warn', text: `${String(r.message ?? 'Не удалось записать').replace(/[.\s]+$/, '')}. ${KEPT}` };
}

// Итог: { lead, warns: [текст], keep } — строки для окна «Проект перенесён».
// r — ответ home.create, dir — куда, title — название книги, was — имя прежней папки, lost — сколько фото без файлов.
export function moveDone({ r, dir, title, was }) {
  const n = r.wrote?.photos ?? 0;
  const lead = dir === 'cloud' ? `Проект «${title}» теперь в Яндекс.Диске: данные и ${photos(n)}` : `Проект «${title}» теперь в папке «${r.folder}»: данные и ${photos(n)}`;
  const warns = [];
  if (r.lost) warns.push(`Для ${photos(r.lost)} нет файлов. В новый дом они не вошли`);
  if (r.big) warns.push(`Слишком большие для хранилища, пропущены: ${r.big}`);
  const keep = dir === 'cloud'
    ? `Прежняя копия осталась в папке «${was}» на диске. Она больше не обновляется. Удалите её сами, когда убедитесь, что всё на месте`
    : `Прежняя копия осталась в Яндекс.Диске (папка «${was}»). Она больше не обновляется. Убрать её в корзину можно в окне «Из Яндекс.Диска…»`;
  return { lead, warns, keep };
}

// Напоминание об открытом доступе к прежней копии в Яндекс.Диске (§55.8). pub: true | false | null (не знаем) → текст или ''.
export const movePubForm = (pub, dir) => (pub === true && dir === 'disk'
  ? 'К прежней копии в Яндекс.Диске открыт доступ по ссылке. После переноса копия не обновляется, а ссылка продолжит работать. Закрыть доступ можно сейчас в «Поделиться» или позже в самом Яндекс.Диске' : '');
export const movePubDone = (pub, dir, was) => (pub === true && dir === 'disk'
  ? `Доступ по ссылке к прежней копии «${was}» остался открытым: по ней видны старые файлы. Закройте его в Яндекс.Диске` : '');

export const moveLostText = (n) => `Для ${photos(n)} нет файлов. В новый дом они не войдут`;
