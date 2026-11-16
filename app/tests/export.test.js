// Экспорт в разных форматах (ЛОГИКА §43): метки PNG, PDF, план файлов.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { finishPng, inspectPng } from '../src/core/png.js';
import { buildPdf } from '../src/core/pdf.js';
import { exportJobs, needsWarning, exportOutcome, scopeNote, SCREEN_PX } from '../src/core/exportplan.js';
import { createProject } from '../src/core/project.js';
import { crc32 } from '../src/core/zip.js';
import { profile } from './helpers.js';

const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
function chunk(type, data) { const t = [...type].map((c) => c.charCodeAt(0)); const body = Uint8Array.from([...t, ...data]); return [...u32(data.length), ...body, ...u32(crc32(body))]; }
// Настоящий PNG 2×2, 8 бит RGB.
function tinyPng(extra = []) {
  const raw = Uint8Array.from([0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 255, 255]);
  return Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', [...u32(2), ...u32(2), 8, 2, 0, 0, 0]), ...extra, ...chunk('IDAT', deflateSync(raw)), ...chunk('IEND', [])]);
}

test('PNG: добавлены pHYs (300 dpi) и sRGB, размер сохранён, прежние метки заменены', () => {
  const r = finishPng(tinyPng(chunk('pHYs', [...u32(1000), ...u32(1000), 1])), { dpi: 300 });
  assert.equal(r.ok, true);
  const i = inspectPng(r.bytes);
  assert.deepEqual([i.ok, i.width, i.height, i.dpi, i.srgb], [true, 2, 2, 300, true]);
  assert.equal(String.fromCharCode(...r.bytes).split('pHYs').length - 1, 1);
  // картинка цела: блок IDAT идёт после меток
  const s = String.fromCharCode(...r.bytes);
  assert.ok(s.indexOf('IDAT') > s.indexOf('pHYs') && s.indexOf('pHYs') > s.indexOf('IHDR'));
});

test('PNG: не PNG и повреждённый файл отклоняются', () => {
  assert.equal(finishPng(Uint8Array.of(1, 2, 3), { dpi: 300 }).ok, false);
  const cut = tinyPng().subarray(0, 40);
  assert.equal(finishPng(cut, { dpi: 300 }).ok, false);
  assert.equal(inspectPng(Uint8Array.of(1)).ok, false);
});

test('PDF: страницы нужного размера, таблица смещений указывает на объекты, JPEG внутри без изменений', () => {
  const jpg = (n) => Uint8Array.from([0xff, 0xd8, ...Array(n).fill(7), 0xff, 0xd9]);
  const pages = [{ jpeg: jpg(50), width: 100, height: 40, wMm: 608, hMm: 203 }, { jpeg: jpg(80), width: 100, height: 40, wMm: 608, hMm: 203 }];
  const pdf = buildPdf(pages, { title: 'Zaraisk' });
  const s = Buffer.from(pdf).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4'));
  assert.ok(s.trimEnd().endsWith('%%EOF'));
  assert.match(s, /\/Count 2/);
  const mb = /\/MediaBox \[0 0 (\d+\.?\d*) (\d+\.?\d*)\]/.exec(s);
  assert.ok(Math.abs(Number(mb[1]) - (608 * 72) / 25.4) < 0.01 && Math.abs(Number(mb[2]) - (203 * 72) / 25.4) < 0.01);
  const start = Number(/startxref\n(\d+)/.exec(s)[1]);
  assert.equal(s.slice(start, start + 4), 'xref');
  const entries = [...s.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  assert.equal(entries.length, 3 + 2 * 3);   // каталог, страницы, 2×3, сведения
  entries.forEach((off, k) => assert.ok(s.slice(off).startsWith(`${k + 1} 0 obj`), `объект ${k + 1}`));
  // байты картинки на месте
  const at = s.indexOf('/DCTDecode');
  const body = pdf.subarray(s.indexOf('stream\n', at) + 7);
  assert.deepEqual(Array.from(body.subarray(0, 54)), Array.from(jpg(50)));
  assert.throws(() => buildPdf([]));
  assert.ok(buildPdf(pages, { title: 'Осень (1)' }).length > 0);   // кириллица и скобки в названии не ломают файл
});

const proj = () => createProject(profile, { id: 'p1', now: '2026-10-26T00:00:00Z', spreads: 16 }).project;

test('план: вся книга — обложка и развороты, имена с нужным расширением, размер как для печати', () => {
  const p = { ...proj(), name: 'Зарайск' };
  const r = exportJobs(p, profile, { scope: 'all', format: 'png', size: 'full' });
  assert.equal(r.ok, true);
  assert.equal(r.jobs.length, 1 + p.spreads.length);
  assert.equal(r.jobs[0].kind, 'cover'); assert.match(r.jobs[0].name, /_обложка\.png$/);
  assert.match(r.jobs[1].name, /_001\.png$/);
  assert.deepEqual([r.jobs[1].width, r.jobs[1].height, r.jobs[1].dpi], [...profile.spread.px, profile.dpi]);
  assert.equal(r.pdfName, undefined);
});

test('план: «Для экрана» — длинная сторона 2400 px, пропорции и физический размер сохранены', () => {
  const r = exportJobs(proj(), profile, { scope: 'all', format: 'webp', size: 'screen' });
  for (const j of r.jobs) {
    assert.equal(Math.max(j.width, j.height), SCREEN_PX);
    assert.ok(Math.abs(j.dpi - (j.width / (j.wMm / 25.4))) <= 0.5);
  }
  const full = exportJobs(proj(), profile, { size: 'full' }).jobs[1];
  assert.ok(Math.abs(r.jobs[1].width / r.jobs[1].height - full.width / full.height) < 0.005);
});

test('план: один разворот и одна обложка; PDF даёт имя файла, листы рисуются как JPG', () => {
  const p = { ...proj(), name: 'Книга' };
  const a = exportJobs(p, profile, { scope: 'one', cur: 2, format: 'pdf' });
  assert.equal(a.jobs.length, 1); assert.equal(a.jobs[0].index, 2); assert.match(a.jobs[0].name, /\.jpg$/); assert.equal(a.pdfName, 'Книга.pdf');
  const c = exportJobs(p, profile, { scope: 'one', cur: -1 });
  assert.equal(c.jobs.length, 1); assert.equal(c.jobs[0].kind, 'cover');
});

test('предупреждение: только JPG полного размера без него; подписи и исходы', () => {
  assert.equal(needsWarning('jpg', 'full'), false);
  for (const [f, s] of [['jpg', 'screen'], ['png', 'full'], ['pdf', 'full'], ['webp', 'screen']]) assert.equal(needsWarning(f, s), true);
  assert.equal(scopeNote(proj(), 'all', 0), 'Обложка и 16 разворотов');
  assert.equal(scopeNote(proj(), 'one', 4), 'Разворот 5');
  assert.equal(exportOutcome({ code: 'cancel', k: 7, done: 6 }).text, 'Остановлено на листе 7, готово 6 файлов');
  assert.equal(exportOutcome({ code: 'ok', total: 18, folder: '«Зарайск»' }).text, 'Сохранено 18 файлов в папку «Зарайск»');
  assert.equal(exportOutcome({ code: 'ok', pdf: true, file: 'Книга.pdf' }).text, 'Сохранён Книга.pdf');
  assert.match(exportOutcome({ code: 'memory', index: 4 }).text, /^Лист 5 не удалось собрать.*«Для экрана»/);
  assert.equal(exportOutcome({ code: 'access' }).text, 'Нет доступа к папке');
});
