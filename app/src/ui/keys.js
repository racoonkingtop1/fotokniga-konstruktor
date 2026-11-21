// Шпаргалка клавиш (§30). Единственный список: окно строится из него, тест сверяет его с обработчиком в main.js.
// combos — сочетания (каждое — массив клавиш); sep — как их соединять: ' ' рядом, ' или ' варианты.
// src — признаки в main.js, без которых строка была бы неправдой.
export const KEY_GROUPS = [
  { title: 'Книга', rows: [
    { combos: [['Ctrl', 'S']], text: 'Сохранить в файл', src: ['KeyS'] },
    { combos: [['Ctrl', 'Z']], text: 'Отменить', src: ['KeyZ'] },
    { combos: [['Ctrl', 'Y'], ['Ctrl', 'Shift', 'Z']], sep: ' или ', text: 'Повторить', src: ['KeyY', 'KeyZ'] },
    { combos: [['Ctrl', 'D']], text: 'Дублировать разворот', src: ['KeyD'] },
  ] },
  { title: 'Развороты', rows: [
    { combos: [['←'], ['→']], text: 'Предыдущий и следующий разворот, пока ничего не выбрано', src: ['ArrowLeft', 'ArrowRight'] },
    { combos: [['F']], text: 'Только холст: убрать панели и ленту (на ширине больше 1040); повтор возвращает', src: ['KeyF'] },
    { combos: [['Alt', '←'], ['Alt', '→']], text: 'Сдвинуть разворот в ленте (фокус на его миниатюре)', src: ['altKey', 'thumb[data-sort]'] },
  ] },
  { title: 'Выбранная ячейка или текст', rows: [
    { combos: [['Enter']], text: 'Ячейка: кадрирование. Текст: правка', src: ["'Enter'"] },
    { combos: [['Delete']], text: 'Убрать фото из ячейки или удалить текст', src: ["'Delete'"] },
    { combos: [['←'], ['↑'], ['→'], ['↓']], text: 'Сдвинуть текст; с Shift шаг в 5 раз больше', src: ['ArrowUp', 'ArrowDown', 'shiftKey'] },
    { combos: [['Esc']], text: 'Снять выделение', src: ["'Escape'"] },
  ] },
  { title: 'Окна', rows: [
    { combos: [['Esc']], text: 'Закрыть окно, шторку или предпросмотр', src: ["'Escape'"] },
    { combos: [['Tab'], ['Shift', 'Tab']], sep: ' или ', text: 'Следующий элемент или предыдущий', src: ["'Tab'"] },
    { combos: [['?']], text: 'Открыть это окно', src: ['isHelpKey'] },
  ] },
];

export const isMac = (nav = typeof navigator === 'undefined' ? {} : navigator) => /mac|iphone|ipad/i.test(nav.platform || nav.userAgent || '');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const combo = (ks, mac) => ks.map((k) => `<kbd>${esc(mac ? (k === 'Ctrl' ? '⌘' : k === 'Alt' ? '⌥' : k) : k)}</kbd>`).join('+');

export function keysBodyHtml(mac = isMac()) {
  return KEY_GROUPS.map((g) => `<section class="keys-g"><h4>${esc(g.title)}</h4><dl>${g.rows.map((r) => `<dt>${r.combos.map((c) => combo(c, mac)).join(r.sep || ' ')}</dt><dd>${esc(r.text)}</dd>`).join('')}</dl></section>`).join('');
}

// «?» на любой раскладке: символ «?» или Shift+/ (код Slash)
export const isHelpKey = (e) => !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '?' || (e.code === 'Slash' && e.shiftKey));
