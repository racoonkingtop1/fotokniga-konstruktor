// Инструкция внутри приложения (ЛОГИКА §57): страница app/help/index.html, открывается в новой вкладке.
export const HELP_PATH = 'help/index.html';
export const HELP_MSG = {
  missing: 'Инструкция не нашлась. Обновите приложение',
  blocked: 'Браузер не дал открыть вкладку. Разрешите всплывающие окна для этого сайта',
};

/* Проверяет, что страница на месте (HEAD к своему же хосту), и открывает её в новой вкладке.
   Возвращает 'ok' | 'missing' | 'blocked'. fetchFn и openFn подставляются в тестах. */
export async function openHelp({ base, fetchFn = (...a) => fetch(...a), openFn = (...a) => window.open(...a) } = {}) {
  const url = new URL(HELP_PATH, base).href;
  let found = false;
  try { found = (await fetchFn(url, { method: 'HEAD', cache: 'no-cache', credentials: 'omit' })).ok === true; } catch { found = false; }
  if (!found) return 'missing';
  const w = openFn(url, '_blank');
  if (!w) return 'blocked';
  try { w.opener = null; } catch { /* вкладка другого происхождения: связь и так закрыта */ }
  return 'ok';
}
