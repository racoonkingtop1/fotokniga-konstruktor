// Пробная печать 1:1 (ЛОГИКА §26): раскладка разворота или обложки кусками по листам A4.
// Чистые функции: ничего не рисуют. Рисует ui/trialprint.js.

export const A4 = [210, 297];     // мм, портрет
export const PAD = 8;             // поле листа под принтер, мм
export const OVERLAP = 10;        // нахлёст соседних кусков, мм
export const MAX_SHEETS = 12;     // защита от сбоя (§26.4)
export const DPI = 200;           // разрешение листа
export const TEST_FRAME = 5;      // рамка тест-листа от края, мм
export const TEST_PT = [8, 10, 12, 14, 18];

const MM_PER_PT = 25.4 / 72;
export const ptMm = (pt) => pt * MM_PER_PT;
export const mmPx = (mm) => Math.round((mm / 25.4) * DPI);

// Сколько кусков по одной оси: целиком влезает — один, иначе ceil((размер − нахлёст) / шаг).
const count = (size, area) => (size <= area ? 1 : Math.ceil((size - OVERLAP) / (area - OVERLAP)));

function gridFor(w, h, [pw, ph]) {
  const aw = pw - 2 * PAD;
  const ah = ph - 2 * PAD;
  const cols = count(w, aw);
  const rows = count(h, ah);
  return { cols, rows, aw, ah, n: cols * rows, land: pw > ph, page: [pw, ph] };
}

// Начало куска по оси: шаг = область − нахлёст; последний кусок упирается в край и перекрывает предыдущий чуть больше.
const origin = (i, size, area) => Math.min(i * (area - OVERLAP), Math.max(0, size - area));

// Раскладка по листам: ориентация с меньшим числом листов, при равенстве портрет.
// Возвращает { ok, w, h, land, cols, rows, n, aw, ah, page, sheets:[{ k, col, row, x0, y0, vw, vh, left, right, top, bottom }] }
// либо { ok: false, code: 'size' | 'toomany', n }.
export function planSheets(w, h) {
  if (!(w > 0) || !(h > 0)) return { ok: false, code: 'size', n: 0 };
  const p = gridFor(w, h, A4);
  const l = gridFor(w, h, [A4[1], A4[0]]);
  const g = l.n < p.n ? l : p;
  if (g.n > MAX_SHEETS) return { ok: false, code: 'toomany', n: g.n };
  const sheets = [];
  for (let row = 0; row < g.rows; row++) {
    for (let col = 0; col < g.cols; col++) {
      const x0 = origin(col, w, g.aw);
      const y0 = origin(row, h, g.ah);
      sheets.push({
        k: sheets.length, col, row, x0, y0,
        vw: Math.min(g.aw, w - x0), vh: Math.min(g.ah, h - y0),
        // с каких сторон есть сосед: там нахлёст
        left: col > 0, right: col < g.cols - 1, top: row > 0, bottom: row < g.rows - 1,
      });
    }
  }
  return { ok: true, w, h, ...g, sheets };
}

export const sheetLabel = (s, total, cover) => `${cover ? 'Обложка' : 'Разворот'} · лист ${s.k + 1} из ${total} · столбец ${s.col + 1}, ряд ${s.row + 1}`;
export const sheetLine = (s, total) => `Лист ${s.k + 1} из ${total} · столбец ${s.col + 1}, ряд ${s.row + 1}`;

// Что печатать: 'test' | 'spread' | 'both' → число листов (для подписи в окне).
export function totalSheets(mode, plan) {
  return (mode === 'spread' ? 0 : 1) + (mode === 'test' ? 0 : (plan?.ok ? plan.n : 0));
}
