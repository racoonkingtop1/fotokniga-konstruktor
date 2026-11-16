// Цветокоррекция фото (ЛОГИКА §40): восемь ползунков → три таблицы по каналам + два попиксельных шага.
// Своя обработка, без библиотек. Порядок (§40.8): sRGB → линейный свет → баланс белого → экспозиция
// (мягкий переход к белому) → обратно в sRGB → Белые/Чёрные → Света/Тени → Контраст → Чёткость → Красочность/Насыщенность
// (или Ч/Б) → Тон теней и светов → Виньетка (§40.9).
// Нулевая правка не обрабатывается вообще (isNeutral): берётся исходный рисунок.

export const KEYS = ['temp', 'tint', 'exp', 'con', 'hi', 'sh', 'wh', 'bl', 'vib', 'sat', 'tsh', 'thi', 'cla', 'vig', 'bw'];
// Диапазоны: экспозиция в ступенях (шаг 0,02), остальные целые.
export const RANGES = { temp: [-100, 100], tint: [-100, 100], exp: [-2, 2], con: [-100, 100], hi: [-100, 100], sh: [-100, 100], wh: [-100, 100], bl: [-100, 100], tsh: [-100, 100], thi: [-100, 100], cla: [-100, 100], vig: [-100, 100], bw: [0, 1], vib: [-100, 100], sat: [-100, 100] };
export const EXP_STEP = 0.02;

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);

// Только ненулевые известные поля. Для чистого объекта без правок вернёт {}.
export function normalize(v) {
  const o = {};
  for (const k of KEYS) if (v && isNum(v[k]) && v[k] !== 0) o[k] = v[k];
  return o;
}
export const isNeutral = (v) => Object.keys(normalize(v)).length === 0;
export const changedCount = (v) => Object.keys(normalize(v)).length;

// Проверка записи фото при открытии книги: [{ path: [...ключ], message }] (пусто — всё хорошо).
export function validateColor(v) {
  const errs = [];
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return [{ key: null, message: 'запись цвета не объект' }];
  for (const [k, x] of Object.entries(v)) {
    if (!KEYS.includes(k)) { errs.push({ key: k, message: 'неизвестный ползунок' }); continue; }
    const [lo, hi] = RANGES[k];
    if (!isNum(x) || x < lo || x > hi) errs.push({ key: k, message: 'число вне диапазона' });
    else if (k !== 'exp' && !Number.isInteger(x)) errs.push({ key: k, message: 'число вне диапазона' });
  }
  return errs;
}

// ---------- таблицы ----------
const lin = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const ENC_N = 4096;
const enc = new Float32Array(ENC_N + 1);
for (let i = 0; i <= ENC_N; i++) { const x = i / ENC_N; enc[i] = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055; }
const encode = (x) => enc[Math.round(Math.min(1, Math.max(0, x)) * ENC_N)];

const KNEE = 0.8;
const shoulder = (v) => (v <= KNEE ? v : KNEE + (1 - KNEE) * (1 - Math.exp(-(v - KNEE) / (1 - KNEE))));

// Света и Тени: гладкие «горбы», 0 и 1 неподвижны, монотонность сохранена (проверяется тестом).
const AMP = 0.14;
const bumpS = (y) => 6.75 * y * (1 - y) * (1 - y);
const bumpH = (y) => 6.75 * (1 - y) * y * y;
const curveTone = (y, sh, hi, con, wh, bl) => {
  if (wh > 0) y = Math.min(1, y + 0.12 * wh * y ** 4); else if (wh < 0) y *= 1 + 0.12 * wh * y ** 3;
  if (bl > 0) y = 0.1 * bl + (1 - 0.1 * bl) * y; else if (bl < 0) { const a = 0.06 * -bl; y = Math.max(0, (y - a) / (1 - a)); }
  let t = y + AMP * (sh * bumpS(y) + hi * bumpH(y));
  t = Math.min(1, Math.max(0, t));
  t += -con * 0.5 * Math.sin(2 * Math.PI * t) / (2 * Math.PI);
  return Math.min(1, Math.max(0, t));
};

// Три таблицы по 256 значений (R, G, B) для шагов «баланс белого … контраст».
export function channelTables(v) {
  const n = { temp: 0, tint: 0, exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, vib: 0, sat: 0, ...normalize(v) };
  const t = n.temp / 100; const g = n.tint / 100;
  let m = [2 ** (0.4 * t), 2 ** (-0.3 * g), 2 ** (-0.4 * t)];   // + Температура теплее; + Оттенок розовее (зелёный меньше)
  const norm = 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
  m = m.map((x) => x / norm);
  const gain = 2 ** n.exp;
  const sh = n.sh / 100; const hi = n.hi / 100; const con = n.con / 100; const wh = n.wh / 100; const bl = n.bl / 100;
  return m.map((mc) => {
    const T = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      let x = lin[i] * mc * gain;
      if (gain > 1 || mc > 1) x = shoulder(x);
      T[i] = Math.round(curveTone(encode(x), sh, hi, con, wh, bl) * 255);
    }
    return T;
  });
}

const hueSkin = (r, g, b, mx, mn) => {   // вес «тона кожи» 0…1 (оранжевые оттенки около 30°)
  if (mx === mn) return 0;
  const d = mx - mn;
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60; if (h < 0) h += 360;
  return Math.max(0, 1 - Math.abs(h - 30) / 30);
};

// Чёткость: рельеф средних деталей через размытую яркость в четверть размера (память: один канал, не весь лист).
const SMALL = 4;
function boxBlur(src, tmp, w, h, r) {
  const win = 2 * r + 1; const cl = (i, n) => (i < 0 ? 0 : i >= n ? n - 1 : i);
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let i = -r; i <= r; i++) s += src[o + cl(i, w)];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / win; s += src[o + cl(x + r + 1, w)] - src[o + cl(x - r, w)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[cl(i, h) * w + x];
    for (let y = 0; y < h; y++) { src[y * w + x] = s / win; s += tmp[cl(y + r + 1, h) * w + x] - tmp[cl(y - r, h) * w + x]; }
  }
}
function clarity(data, w, h, k) {
  const sw = Math.max(1, Math.ceil(w / SMALL)); const sh = Math.max(1, Math.ceil(h / SMALL));
  const a = new Float32Array(sw * sh); const cnt = new Uint16Array(sw * sh);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const j = ((y / SMALL) | 0) * sw + ((x / SMALL) | 0);
    a[j] += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255; cnt[j]++;
  }
  for (let j = 0; j < a.length; j++) a[j] /= cnt[j] || 1;
  const r = Math.max(1, Math.round((0.01 * Math.min(w, h)) / SMALL));
  const tmp = new Float32Array(a.length);
  for (let p = 0; p < 3; p++) boxBlur(a, tmp, sw, sh, r);
  const amt = 0.6 * k * 255;
  for (let y = 0, i = 0; y < h; y++) {
    const fy = Math.min(sh - 1, Math.max(0, y / SMALL - 0.5)); const y0 = fy | 0; const y1 = Math.min(sh - 1, y0 + 1); const ty = fy - y0;
    for (let x = 0; x < w; x++, i += 4) {
      const fx = Math.min(sw - 1, Math.max(0, x / SMALL - 0.5)); const x0 = fx | 0; const x1 = Math.min(sw - 1, x0 + 1); const tx = fx - x0;
      const blur = (a[y0 * sw + x0] * (1 - tx) + a[y0 * sw + x1] * tx) * (1 - ty) + (a[y1 * sw + x0] * (1 - tx) + a[y1 * sw + x1] * tx) * ty;
      const L = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      const d = (L - blur) * 4 * L * (1 - L) * amt;
      data[i] += d; data[i + 1] += d; data[i + 2] += d;
    }
  }
}

const ID = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) ID[i] = i;

// Применяет правку к RGBA-данным на месте (Uint8ClampedArray). Альфа не меняется.
// frame = { w, h } — размер кадра в пикселях (данные = кадр целиком): нужен Чёткости и Виньетке; без него они пропускаются.
// frame.skipClarity — не считать Чёткость (миниатюра для W12).
export function applyColor(data, v, frame = null) {
  const n = normalize(v);
  if (!Object.keys(n).length) return data;
  let [TR, TG, TB] = channelTables(n);
  const w = frame?.w ?? 0; const h = frame?.h ?? 0; const spatial = w > 0 && h > 0 && w * h * 4 === data.length;
  const sat = (n.sat ?? 0) / 100; const vib = (n.vib ?? 0) / 100; const bw = n.bw ? 1 : 0;
  const ksh = (n.tsh ?? 0) / 100; const khi = (n.thi ?? 0) / 100; const tone = ksh !== 0 || khi !== 0;
  const cla = (n.cla ?? 0) / 100; const vig = (n.vig ?? 0) / 100;
  const doCla = spatial && cla !== 0 && !frame.skipClarity; const doVig = spatial && vig !== 0;
  if (doCla) {
    for (let i = 0; i < data.length; i += 4) { data[i] = TR[data[i]]; data[i + 1] = TG[data[i + 1]]; data[i + 2] = TB[data[i + 2]]; }
    TR = TG = TB = ID;
    clarity(data, w, h, cla);
  }
  const post = sat !== 0 || vib !== 0 || bw || tone || doVig;
  if (!post && doCla) return data;
  let nx2 = null; let ny2 = null;
  if (doVig) {
    nx2 = new Float32Array(w); ny2 = new Float32Array(h);
    for (let x = 0; x < w; x++) { const q = ((x + 0.5) / w) * 2 - 1; nx2[x] = q * q; }
    for (let y = 0; y < h; y++) { const q = ((y + 0.5) / h) * 2 - 1; ny2[y] = q * q; }
  }
  const px = data.length / 4;
  let cx = 0; let cy = 0;
  for (let p = 0, i = 0; p < px; p++, i += 4) {
    let r = TR[data[i]]; let g = TG[data[i + 1]]; let b = TB[data[i + 2]];
    if (bw) {
      r = g = b = 0.3 * r + 0.59 * g + 0.11 * b;
    } else if (sat !== 0 || vib !== 0) {
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      let f = 1 + sat;
      if (vib !== 0) {
        const mx = Math.max(r, g, b); const mn = Math.min(r, g, b);
        const s = mx === 0 ? 0 : (mx - mn) / mx;
        const wt = (1 - s) * (1 - 0.5 * hueSkin(r, g, b, mx, mn));
        f *= 1 + vib * wt;
      }
      r = y + (r - y) * f; g = y + (g - y) * f; b = y + (b - y) * f;
    }
    if (tone) {
      const y = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const wt = 0.3 * 255 * (ksh * (1 - y) * (1 - y) + khi * y * y);
      r += wt; g += 0.2 * wt; b -= wt;
    }
    if (doVig) {
      const d = Math.sqrt(nx2[cx] + ny2[cy]) * Math.SQRT1_2;
      let t = (d - 0.45) / 0.55; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const f = 1 + 0.5 * vig * t * t * (3 - 2 * t);
      r *= f; g *= f; b *= f;
      if (++cx === w) { cx = 0; cy++; }
    }
    data[i] = r; data[i + 1] = g; data[i + 2] = b;   // Uint8ClampedArray округляет и обрезает сам
  }
  return data;
}

// Стили (§40.9.5): готовые наборы значений. Заменяют все правки фото.
export const STYLES = [
  { id: 'bright', label: 'Ярче', v: { exp: 0.3, sh: 30, vib: 20 } },
  { id: 'warm', label: 'Тёплый', v: { temp: 25, thi: 20, vib: 10 } },
  { id: 'landscape', label: 'Пейзаж', v: { con: 15, hi: -30, sh: 20, vib: 35, cla: 30, bl: -15 } },
  { id: 'portrait', label: 'Мягкий портрет', v: { con: -10, sh: 15, vib: 10, cla: -20 } },
  { id: 'film', label: 'Плёнка', v: { con: -10, bl: 35, wh: -15, tsh: -20, thi: 15, sat: -15 } },
  { id: 'dehaze', label: 'Дымка прочь', v: { bl: -30, con: 20, vib: 25, cla: 25, hi: -20 } },
  { id: 'bw', label: 'Ч/Б классика', v: { bw: 1, con: 20, bl: -15, cla: 15 } },
  { id: 'sepia', label: 'Сепия', v: { bw: 1, tsh: 50, thi: 40, con: 10, bl: 15 } },
];
// Какой стиль совпадает со значениями точно (или null).
export function matchStyle(v) {
  const n = normalize(v); const ks = Object.keys(n);
  return STYLES.find((s) => { const m = normalize(s.v); const mk = Object.keys(m); return mk.length === ks.length && mk.every((k) => m[k] === n[k]); })?.id ?? null;
}

// «Авто» (§40.9.6): по RGBA-данным фото без правок подбирает exp, wh, bl. Остальные ползунки не трогает.
export function autoValues(data) {
  const hist = new Uint32Array(256); let px = 0;
  for (let i = 0; i < data.length; i += 4) { hist[Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])]++; px++; }
  if (!px) return {};
  const pct = (q) => { let s = 0; const lim = q * px; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= lim) return v; } return 255; };
  const lo = pct(0.005); const med = pct(0.5); const hi = pct(0.995);
  const L = (i) => lin[Math.min(255, Math.max(1, i))];
  let exp = Math.log2(L(118) / L(med)) * 0.5;
  if (exp < 0 && hi < 250) exp = 0;   // темнить только если света действительно выбиты
  exp = Math.round(Math.max(-1, Math.min(1, exp)) / EXP_STEP) * EXP_STEP; exp = Math.round(exp * 100) / 100;
  const at = (nv, y) => channelTables(nv)[1][y];
  let wh = 0; let best = Infinity;
  for (let k = -60; k <= 60; k += 2) { const d = Math.abs(at({ exp, wh: k }, hi) - 245); if (d < best - 1e-9) { best = d; wh = k; } }
  let bl = 0; best = Infinity;
  for (let k = -60; k <= 60; k += 2) { const d = Math.abs(at({ exp, wh, bl: k }, lo) - 8); if (d < best - 1e-9) { best = d; bl = k; } }
  return { ...(exp ? { exp } : {}), ...(wh ? { wh } : {}), ...(bl ? { bl } : {}) };
}

// Гистограмма RGBA-данных: три массива по 256 и доли отсечения (чистый чёрный и чистый белый).
export function histogram(data) {
  const h = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  let low = 0; let high = 0; const px = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    h[0][data[i]]++; h[1][data[i + 1]]++; h[2][data[i + 2]]++;
    if (data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 0) low++;
    if (data[i] === 255 && data[i + 1] === 255 && data[i + 2] === 255) high++;
  }
  return { r: h[0], g: h[1], b: h[2], clipLow: px ? low / px : 0, clipHigh: px ? high / px : 0 };
}
