// Обновление разметки по месту: вместо замены всего дерева приводит существующие узлы к новому HTML.
// Узлы с тем же ключом (data-fid, data-cell, data-photo, id) и тем же тегом остаются теми же: сохраняются фокус, прокрутка,
// наведение, идущие переходы (transition) и холсты; анимации появления срабатывают только у вставленных узлов.

const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-fid') ?? n.getAttribute('data-cell') ?? n.getAttribute('data-photo') ?? (n.id || null) : null);

function syncAttrs(a, b) {
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
}

function patchNode(a, b) {
  if (a.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if (a.nodeName === 'CANVAS') return;                       // размер и пиксели задаёт код рисования
  if (a.nodeName === 'INPUT' || a.nodeName === 'TEXTAREA') {
    const typing = a === document.activeElement;
    const v = a.nodeName === 'INPUT' ? b.getAttribute('value') ?? '' : b.textContent;
    syncAttrs(a, b);
    if (a.nodeName === 'INPUT' && a.type === 'checkbox') { a.checked = b.hasAttribute('checked'); return; }
    if (!typing && a.value !== v) a.value = v;       // пока человек печатает, его ввод не трогаем
    return;
  }
  syncAttrs(a, b);
  patchChildren(a, b);
}

function patchChildren(a, b) {
  const old = [...a.childNodes];
  const byKey = new Map();
  const plain = new Map();                                   // узлы без ключа: очередь по имени тега, порядок сохраняется
  for (const n of old) {
    const k = keyOf(n);
    if (k != null) { if (!byKey.has(k)) byKey.set(k, n); }
    else { if (!plain.has(n.nodeName)) plain.set(n.nodeName, []); plain.get(n.nodeName).push(n); }
  }
  const taken = new Set();
  let at = a.firstChild;                                     // позиция, на которой узел должен стоять
  for (const nb of [...b.childNodes]) {
    const k = keyOf(nb);
    let na = null;
    if (k != null) { na = byKey.get(k); if (na && (na.nodeName !== nb.nodeName || taken.has(na))) na = null; }
    else na = plain.get(nb.nodeName)?.shift() ?? null;
    if (na) { taken.add(na); patchNode(na, nb); }
    else na = nb;
    if (na !== at) a.insertBefore(na, at);
    else at = at.nextSibling;
  }
  for (const n of old) if (!taken.has(n) && n.parentNode === a) a.removeChild(n);
}

/** Привести содержимое root к html. */
export function morph(root, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  patchChildren(root, t.content);
}
