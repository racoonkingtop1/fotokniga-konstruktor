// Настройки человека и компьютера (ЛОГИКА §48): пороги проверок и флажок пресетов. В книгу не пишутся.
// Чистые функции; хранилище передаётся снаружи. Образец — presets.js: исходы без исключений.

export const SETTINGS_KEY = 'fk-settings';

export const DEFAULTS = Object.freeze({ darkY: 20, darkShare: 50, dpiGood: 200, dpiMedium: 150, dpiBlurry: 100, keepExpWb: false, autoSave: true, autoSaveMin: 2, helpAsk: true });

// Границы, шаг и зазор между порогами dpi.
export const GAP = 10;
export const RANGES = Object.freeze({
  darkY: { min: 5, max: 60, step: 1 },
  darkShare: { min: 10, max: 90, step: 5 },
  dpiGood: { min: 150, max: 300, step: 10 },
  dpiMedium: { min: 100, max: 290, step: 1 },
  dpiBlurry: { min: 50, max: 190, step: 1 },
  autoSaveMin: { min: 1, max: 60, step: 1 },
});

// Разделы окна: какие поля сбрасывает «Вернуть по умолчанию».
export const SECTIONS = Object.freeze({
  presets: ['keepExpWb'],
  autosave: ['autoSave', 'autoSaveMin'],
  check: ['darkY', 'darkShare', 'dpiGood', 'dpiMedium', 'dpiBlurry'],
});

const NUM_KEYS = Object.keys(RANGES);
const isInt = (x) => typeof x === 'number' && Number.isInteger(x);

// Строка из поля → целое число или null (пусто, дробное, не число).
export function toInt(raw) {
  if (typeof raw === 'number') return isInt(raw) ? raw : null;
  const s = String(raw ?? '').trim().replace(/\s+/g, '');
  return /^-?\d+$/.test(s) ? Number(s) : null;
}

const inRange = (k, n) => isInt(n) && n >= RANGES[k].min && n <= RANGES[k].max && (RANGES[k].step === 1 || (n - RANGES[k].min) % RANGES[k].step === 0);
const orderOk = (s) => s.dpiGood - s.dpiMedium >= GAP && s.dpiMedium - s.dpiBlurry >= GAP;

const fail = (code, message) => ({ ok: false, code, message });

const RANGE_TEXT = {
  darkY: 'Введите целое число от 5 до 60',
  darkShare: 'Введите целое число от 10 до 90',
  dpiGood: 'Введите число от 150 до 300 с шагом 10',
  dpiMedium: 'Введите целое число от 100',
  dpiBlurry: 'Введите целое число от 50',
  autoSaveMin: 'Введите целое число от 1 до 60',
};
const orderText = (key, s) => {
  if (key === 'dpiGood') return '«Хорошо» должно быть больше «Среднее» минимум на 10';
  if (key === 'dpiBlurry') return '«Размыто» должно быть меньше «Среднее» минимум на 10';
  return s.dpiMedium > s.dpiGood - GAP ? '«Среднее» должно быть меньше «Хорошо» минимум на 10' : '«Среднее» должно быть больше «Размыто» минимум на 10';
};

// Проверка одного поля перед применением: { ok, value } или { ok: false, code, message }. Прежние значения не трогаются.
export function checkField(settings, key, raw) {
  if (key === 'keepExpWb' || key === 'autoSave' || key === 'helpAsk') return typeof raw === 'boolean' ? { ok: true, value: raw } : fail('type', 'Нужно включить или выключить');
  if (!NUM_KEYS.includes(key)) return fail('key', 'Такой настройки нет');
  const n = toInt(raw);
  if (n === null) return fail('number', RANGE_TEXT[key]);
  const { min, max, step } = RANGES[key];
  if (n < min || n > max) return fail('range', RANGE_TEXT[key]);
  if (step > 1 && (n - min) % step !== 0) return fail('step', `Шаг ${step}: например ${key === 'darkShare' ? '50 или 55' : '200 или 210'}`);
  if (key.startsWith('dpi') && !orderOk({ ...settings, [key]: n })) return fail('order', orderText(key, { ...settings, [key]: n }));
  return { ok: true, value: n };
}

export function setField(settings, key, raw) {
  const r = checkField(settings, key, raw);
  return r.ok ? { ok: true, settings: { ...settings, [key]: r.value } } : r;
}

export const resetSection = (settings, section) => ({ ...settings, ...Object.fromEntries((SECTIONS[section] ?? []).map((k) => [k, DEFAULTS[k]])) });
export const isDefaultSection = (settings, section) => (SECTIONS[section] ?? []).every((k) => settings[k] === DEFAULTS[k]);

// Чтение записи: каждое поле по отдельности, испорченное — значение по умолчанию; нарушенный порядок dpi — три по умолчанию.
export function parseSettings(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return { ...DEFAULTS }; }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return { ...DEFAULTS };
  const s = { ...DEFAULTS };
  for (const k of NUM_KEYS) if (inRange(k, data[k])) s[k] = data[k];
  if (typeof data.keepExpWb === 'boolean') s.keepExpWb = data.keepExpWb;
  if (typeof data.autoSave === 'boolean') s.autoSave = data.autoSave;
  if (typeof data.helpAsk === 'boolean') s.helpAsk = data.helpAsk;
  if (!orderOk(s)) Object.assign(s, { dpiGood: DEFAULTS.dpiGood, dpiMedium: DEFAULTS.dpiMedium, dpiBlurry: DEFAULTS.dpiBlurry });
  return s;
}

export const serializeSettings = (s) => JSON.stringify(Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, s[k]])));

export const darkThresholds = (s) => ({ y: s.darkY, share: s.darkShare });
export const dpiThresholds = (s) => ({ good: s.dpiGood, medium: s.dpiMedium, blurry: s.dpiBlurry });

// Хранилище: ошибка доступа не бросается; запись возвращает true/false.
export function readSettings(storage) {
  try { return parseSettings(storage.getItem(SETTINGS_KEY)); } catch { return { ...DEFAULTS }; }
}
export function writeSettings(storage, s) {
  try { storage.setItem(SETTINGS_KEY, serializeSettings(s)); return true; } catch { return false; }
}
