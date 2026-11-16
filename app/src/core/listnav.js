// Клавиши в списке (ЛОГИКА §47.2): чистая функция без DOM.

// Куда сместить фокус по клавише: items — число доступных строк, i — текущая (−1: никакая). null — клавиша не наша.
export function moveIndex(key, i, items) {
  if (!items) return null;
  if (key === 'ArrowDown') return i < 0 ? 0 : (i + 1) % items;
  if (key === 'ArrowUp') return i < 0 ? items - 1 : (i + items - 1) % items;
  if (key === 'Home') return 0;
  if (key === 'End') return items - 1;
  return null;
}
