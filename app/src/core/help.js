// Инструкция внутри приложения (ЛОГИКА §57): страница app/help/index.html, открывается в новой вкладке.
export const HELP_PATH = 'help/index.html';
export const HELP_MSG = {
  missing: 'Инструкция не нашлась. Обновите приложение',
  blocked: 'Браузер не дал открыть вкладку. Разрешите всплывающие окна для этого сайта',
};

/* Проверяет, что страница на месте (HEAD к своему же хосту), и открывает её в новой вкладке.
   Возвращает 'ok' | 'missing' | 'blocked'. fetchFn и openFn подставляются в тестах. */
export async function openHelp({ base, topic, fetchFn = (...a) => fetch(...a), openFn = (...a) => window.open(...a) } = {}) {
  const url = new URL(HELP_PATH, base).href;
  const target = topic && HELP_TOPICS[topic] ? `${url}#${topic}` : url;
  let found = false;
  try { found = (await fetchFn(url, { method: 'HEAD', cache: 'no-cache', credentials: 'omit' })).ok === true; } catch { found = false; }
  if (!found) return 'missing';
  const w = openFn(target, '_blank');
  if (!w) return 'blocked';
  try { w.opener = null; } catch { /* вкладка другого происхождения: связь и так закрыта */ }
  return 'ok';
}

/* ---------- «?» у окон (ЛОГИКА §58) ---------- */
// Тема → название и глава (как в app/help/index.html; совпадение проверяет тест).
export const HELP_TOPICS = Object.freeze({
  'kniga-novaya': { title: 'Создать новую книгу', chapter: 'Книга' },
  'kniga-koreshok': { title: 'Прослойка и корешок', chapter: 'Книга' },
  'kniga-smenit-format': { title: 'Сменить формат готовой книги', chapter: 'Книга' },
  'kniga-snimok': { title: 'Сделать снимок книги и вернуться к нему', chapter: 'Книга' },
  'kniga-perenos': { title: 'Перенести проект в другое место', chapter: 'Книга' },
  'nachalo-gde-hranitsya': { title: 'Где хранится книга', chapter: 'Начало' },
  'nachalo-pervyj-zapusk': { title: 'Первый запуск и обучение', chapter: 'Начало' },
  'foto-zagruzit': { title: 'Добавить фото в книгу', chapter: 'Фото' },
  'razvorot-raskladka': { title: 'Выбрать раскладку разворота', chapter: 'Разворот' },
  'razvorot-poryadok': { title: 'Дублировать, переставить и удалить разворот', chapter: 'Разворот' },
  'razvorot-svoya': { title: 'Сохранить свою раскладку', chapter: 'Разворот' },
  'razvorot-cvet': { title: 'Поправить цвет фото', chapter: 'Разворот' },
  'avtosborka-sobrat': { title: 'Собрать книгу автоматически', chapter: 'Автосборка' },
  'tekst-dobavit': { title: 'Добавить надпись и выбрать шрифт', chapter: 'Текст и фон' },
  'proverka-chitat': { title: 'Прочитать проверку перед печатью', chapter: 'Проверка' },
  'pechat-sohranit': { title: 'Сохранить книгу для печати', chapter: 'Печать' },
  'pechat-eksport': { title: 'Экспорт в JPG, PNG, PDF, WebP', chapter: 'Печать' },
  'pechat-proba': { title: 'Пробная печать в натуральную величину', chapter: 'Печать' },
  'prosmotr-paket': { title: 'Отдать книгу пакетом и открыть пакет', chapter: 'Просмотр и показ' },
  'podelitsya-otkryt-po-ssylke-diska': { title: 'Открыть книгу по ссылке на папку Яндекс.Диска', chapter: 'Просмотр и показ' },
  'rabota-nastrojki': { title: 'Окно «Настройки»', chapter: 'Рабочее место' },
  'esli-ne-otkryvaetsya': { title: 'Книга не открывается', chapter: 'Если что-то не так' },
});

// Заголовок окна → тема. Окон без записи (и окон с идущей работой) «?» не получают.
const BY_TITLE = [
  [/^Новая книга$/, 'kniga-novaya'],
  [/^Изменить корешок/, 'kniga-koreshok'],
  [/^Сменить формат/, 'kniga-smenit-format'],
  [/^Вернуться к/, 'kniga-snimok'],
  [/^(Где хранить проект|Проект перенесён|Копия уже есть|Проекты не найдены|Найдено в папке|Ищем проекты|Перенести проект)/, 'kniga-perenos'],
  [/^Какую версию открыть/, 'nachalo-gde-hranitsya'],
  [/^(Добавить фото из папки|Фото пропали из папки)/, 'foto-zagruzit'],
  [/^Удалить разворот/, 'razvorot-poryadok'],
  [/^Сохранить раскладку/, 'razvorot-svoya'],
  [/^Сохранить пресет цвета/, 'razvorot-cvet'],
  [/^Собрать книгу автоматически/, 'avtosborka-sobrat'],
  [/^Проверка перед печатью/, 'proverka-chitat'],
  [/^Печать и экспорт/, 'pechat-sohranit'],
  [/^Сохранить: для экрана/, 'pechat-eksport'],
  [/^Пробная печать/, 'pechat-proba'],
  [/^(Сохранить: поделиться|Пакет готов)/, 'prosmotr-paket'],
  [/^Открыть по ссылке Яндекс\.Диска/, 'podelitsya-otkryt-po-ssylke-diska'],
  [/^Настройки$/, 'rabota-nastrojki'],
  [/^Книга не открылась/, 'esli-ne-otkryvaetsya'],
  [/^Хотите пройти обучение/, 'nachalo-pervyj-zapusk'],
];
export const topicForDialog = (title) => BY_TITLE.find(([re]) => re.test(String(title ?? '')))?.[1] ?? null;

// Ящики на телефоне: ключ ящика → тема.
export const DRAWER_TOPICS = Object.freeze({ photo: 'foto-zagruzit', spread: 'razvorot-raskladka', text: 'tekst-dobavit' });

// Текст вопроса «Перейти к инструкции?»
export const helpAskText = (id) => (HELP_TOPICS[id] ? `Откроется тема ${HELP_TOPICS[id].title.includes('«') ? HELP_TOPICS[id].title : `«${HELP_TOPICS[id].title}»`} (глава «${HELP_TOPICS[id].chapter}») в новой вкладке. Это окно останется как есть` : '');
