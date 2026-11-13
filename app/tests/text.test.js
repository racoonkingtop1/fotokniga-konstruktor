import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeText, wrapLines, fitText, LIMITS, FONTS } from '../src/core/text.js';

// Условная ширина: 1 знак = 0,2 мм на каждый pt (при 10 pt — 2 мм).
const measure = (s, pt) => s.length * pt * 0.2;

test('нормализация: размер, межстрочный, трекинг и длина зажимаются в пределы', () => {
  const b = normalizeText({ text: 'x'.repeat(600), font: 'Lora', sizePt: 500, line: 5, tracking: -900, color: '#abcdef', align: 'center' });
  assert.equal(b.text.length, LIMITS.len);
  assert.equal(b.sizePt, 200);
  assert.equal(b.line, 2);
  assert.equal(b.tracking, -50);
  assert.equal(b.color, '#ABCDEF');
});

test('нормализация: чужой шрифт, цвет и выравнивание заменяются значениями по умолчанию; роль и id сохраняются', () => {
  const b = normalizeText({ id: 't1', role: 'title', text: 'a', font: 'Comic Sans', color: 'red', align: 'justify', sizePt: NaN });
  assert.equal(b.font, 'Jost');
  assert.equal(b.color, '#202020');
  assert.equal(b.align, 'center');
  assert.equal(b.sizePt, 24);
  assert.equal(b.id, 't1');
  assert.equal(b.role, 'title');
});

test('шесть шрифтов этапа 1', () => {
  assert.deepEqual(FONTS.map((f) => f.id).sort(), ['Cormorant Garamond', 'Jost', 'Lora', 'Marck Script', 'Montserrat', 'Playfair Display']);
});

test('перенос по словам и по абзацам', () => {
  const { lines, tooWide } = wrapLines(measure, 'aa bb cc\ndd', 10, 5.1); // в строку влезает 2 знака... слово из 2 знаков = 4 мм
  assert.deepEqual(lines, ['aa', 'bb', 'cc', 'dd']);
  assert.equal(tooWide, false);
});

test('слово шире строки помечается', () => {
  const r = wrapLines(measure, 'привет', 10, 5);
  assert.equal(r.tooWide, true);
});

test('подгонка: помещается — размер не меняется', () => {
  const r = fitText(measure, { text: 'Осень', sizePt: 20 }, 100, 20);
  assert.equal(r.sizePt, 20);
  assert.equal(r.overflow, false);
});

test('подгонка: размер уменьшается, пока текст не войдёт', () => {
  // 10 знаков при 40 pt = 80 мм; ширина 50 мм → нужно меньше
  const r = fitText(measure, { text: 'ААААААААА', sizePt: 40 }, 50, 30);
  assert.ok(r.sizePt < 40 && r.sizePt >= 6);
  assert.equal(r.overflow, false);
  assert.ok(measure('ААААААААА', r.sizePt) <= 50);
});

test('подгонка: не помещается и при 6 pt — предупреждение, размер ровно 6', () => {
  const r = fitText(measure, { text: 'А'.repeat(400), sizePt: 24 }, 30, 5);
  assert.equal(r.sizePt, 6);
  assert.equal(r.overflow, true);
});

test('подгонка: пустой текст не вызывает предупреждения', () => {
  assert.deepEqual(fitText(measure, { text: '   ', sizePt: 24 }, 10, 1), { sizePt: 24, lines: [], overflow: false });
});
