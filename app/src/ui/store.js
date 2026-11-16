// Состояние приложения и история правок (Ctrl+Z/Y, 100 шагов; сбрасывается при перезагрузке страницы).
// В истории только проект: выбор ячейки, номер разворота и прочее интерфейсное её не засоряют.

export const HISTORY_LIMIT = 100;

export function createStore(project) {
  let state = { project, cur: 0, sel: null, guides: true, photos: new Map() };
  let past = [];
  let future = [];
  const subs = new Set();
  const emit = () => subs.forEach((f) => f(state));
  // Выбор ячейки возвращается только для шагов, помеченных keepSel (правка цвета: блок «Цвет» не должен пропадать после «Отменить»).
  const restore = (h) => ({ ...state, project: h.project, cur: Math.min(h.cur, h.project.spreads.length - 1), sel: h.keep ? h.sel : null });
  let locked = false;   // только чтение: проект не меняется (книга открыта в другой вкладке или создана новой версией)
  let base = null;   // проект до начала «живой» правки (ползунок, ввод текста): в историю идёт он, а не промежуточные
  return {
    get: () => state,
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    // Правка проекта: попадает в историю.
    lock(v) { locked = !!v; },
    commit(next, { keepSel = false } = {}) {
      if (locked) return;
      past.push({ ...(base ?? { project: state.project, cur: state.cur, sel: state.sel }), keep: keepSel });
      base = null;
      if (past.length > HISTORY_LIMIT) past.shift();
      future = [];
      state = { ...state, project: next };
      emit();
    },
    // Промежуточный вид правки, пока она идёт: проект меняется, история — нет; итог закрепляет commit.
    preview(next) {
      if (locked) return;
      base ??= { project: state.project, cur: state.cur, sel: state.sel };
      state = { ...state, project: next };
      emit();
    },
    // Бросить промежуточную правку (Esc во время ввода).
    cancelPreview() {
      if (!base) return;
      state = { ...state, project: base.project };
      base = null;
      emit();
    },
    // Всё остальное (разворот, выбор, линии, фото в памяти): в историю не идёт.
    patch(part) { state = { ...state, ...part }; emit(); },
    // Другая книга (открыта файл, ссылка, версия из браузера): история чистая, выбор сброшен.
    reset(next) {
      past = []; future = []; base = null;
      state = { ...state, project: next, cur: 0, sel: null };
      emit();
    },
    canUndo: () => past.length > 0 || base !== null,
    pending: () => base !== null,   // идёт промежуточная правка, которую ещё не закрепили
    canRedo: () => future.length > 0,
    undo() {
      if (locked) return false;
      if (base) { state = { ...state, project: base.project }; base = null; emit(); return true; }
      const h = past.pop();
      if (!h) return false;
      future.push({ project: state.project, cur: state.cur, sel: state.sel, keep: h.keep });
      state = restore(h);
      emit();
      return true;
    },
    redo() {
      if (locked) return false;
      const h = future.pop();
      if (!h) return false;
      past.push({ project: state.project, cur: state.cur, sel: state.sel, keep: h.keep });
      state = restore(h);
      emit();
      return true;
    },
  };
}
