import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { printJobs, folderName, zipName, nameNote, printOutcome, checkSummary, writeReason, remaining } from '../src/core/printplan.js';

const book = (n = 16, name = 'Осенний Зарайск') => createProject(profile, { spreads: n, name }).project;

test('план: обложка + все развороты, размеры из профиля', () => {
  const r = printJobs(book(), profile);
  assert.ok(r.ok);
  assert.equal(r.jobs.length, 17);
  assert.deepEqual(r.jobs[0], { kind: 'cover', index: -1, name: 'Осенний_Зарайск_обложка.jpg', width: 7866, height: 2835 });
  assert.deepEqual(r.jobs[1], { kind: 'spread', index: 0, name: 'Осенний_Зарайск_001.jpg', width: 7181, height: 2398 });
  assert.equal(r.jobs[16].name, 'Осенний_Зарайск_016.jpg');
});

test('план: выбранные развороты, без обложки, порядок и повторы', () => {
  const r = printJobs(book(), profile, { spreads: [5, 2, 2, 99, -1], cover: false });
  assert.deepEqual(r.jobs.map((j) => j.name), ['Осенний_Зарайск_003.jpg', 'Осенний_Зарайск_006.jpg']);
  assert.equal(printJobs(book(), profile, { spreads: [], cover: false }).message, 'Отметьте хотя бы один разворот');
  assert.equal(printJobs(book(), profile, { spreads: [], cover: true }).jobs.length, 1);
});

test('имена: подпапка и архив из имени проекта, без даты', () => {
  assert.equal(folderName('Осень: Зарайск', profile), 'Осень_Зарайск');
  assert.equal(folderName('', profile), 'Фотокнига');
  assert.equal(zipName('Осенний Зарайск', profile), 'Осенний_Зарайск.zip');
});

test('имя: без поля name берётся название книги; введённое имя важнее; пустое — «Фотокнига»', () => {
  const b = createProject(profile, { spreads: 2, title: 'Лето 2026' }).project;
  assert.equal(printJobs(b, profile, { spreads: [0], cover: false }).jobs[0].name, 'Лето_2026_001.jpg');
  assert.equal(printJobs(b, profile, { spreads: [0], cover: false, name: 'Море/пляж' }).jobs[0].name, 'Море_пляж_001.jpg');
  assert.equal(printJobs(b, profile, { spreads: [0], cover: false, name: '' }).jobs[0].name, 'Фотокнига_001.jpg');
});

test('имена по шаблону профиля, в том числе латиница', () => {
  const p2 = { ...profile, names: { ...profile.names, translit: true, spread: '{name}-{n}.jpg', pad: 2 } };
  assert.equal(printJobs(book(), p2, { spreads: [0], cover: false }).jobs[0].name, 'Osennij_Zarajsk-01.jpg');
  const { names, ...bare } = profile;
  assert.equal(printJobs(book(), bare, { spreads: [0], cover: false }).jobs[0].name, 'Осенний_Зарайск_001.jpg');
});

test('пояснение под полем имени', () => {
  assert.equal(nameNote('Осенний', profile), '');
  assert.equal(nameNote('Осенний Зарайск', profile), 'пробелы заменены на _');
  assert.equal(nameNote('a: b', profile), 'пробелы и запрещённые знаки заменены на _');
  assert.equal(nameNote('x'.repeat(70), profile), 'имя обрезано до 60 знаков');
});

test('исходы ZIP и одного файла: при сбое файла нет', () => {
  assert.equal(printOutcome({ code: 'ok', way: 'zip', total: 17, file: 'Осенний_Зарайск.zip' }).text, 'Сохранён архив Осенний_Зарайск.zip (17 файлов)');
  assert.equal(printOutcome({ code: 'ok', way: 'file', total: 1, file: 'Осенний_Зарайск_обложка.jpg' }).text, 'Сохранён файл Осенний_Зарайск_обложка.jpg');
  assert.deepEqual(printOutcome({ code: 'cancel', way: 'zip', done: 6, total: 17 }), { kind: 'warn', text: 'Остановлено. Архив не создан', action: 'restart' });
  assert.equal(printOutcome({ code: 'space', way: 'zip', done: 6, total: 17 }).text, 'Не удалось записать архив: нет места. Архив не создан');
  assert.equal(printOutcome({ code: 'write', way: 'file', done: 0, total: 1 }).text, 'Не удалось записать файл: запись отклонена. Файл не создан');
  assert.equal(printOutcome({ code: 'memory', way: 'zip', index: 6 }).action, 'retry');
});

test('исходы: тексты по таблице', () => {
  assert.equal(printOutcome({ code: 'ok', total: 17, folder: 'Книга' }).text, 'Сохранено 17 файлов в папку Книга');
  assert.equal(printOutcome({ code: 'ok', total: 2, folder: 'X' }).text, 'Сохранено 2 файла в папку X');
  assert.equal(printOutcome({ code: 'cancel', done: 6, total: 17 }).text, 'Остановлено: сохранено 6 из 17');
  assert.equal(printOutcome({ code: 'space', done: 6, total: 17, name: '007.jpg' }).text, 'Не удалось записать 007.jpg: нет места. Сохранено 6 из 17');
  assert.equal(printOutcome({ code: 'access' }).text, 'Доступ к папке потерян. Укажите папку снова');
  assert.equal(printOutcome({ code: 'memory', index: 6 }).text, 'Не хватило памяти на разворот 7. Закройте другие вкладки и повторите');
  assert.equal(printOutcome({ code: 'memory', index: -1 }).text, 'Не хватило памяти на обложку. Закройте другие вкладки и повторите');
  assert.equal(printOutcome({ code: 'photo', photo: 'IMG_2610' }).text, 'Фото IMG_2610 стало недоступно');
  assert.equal(printOutcome({ code: 'font', font: 'Lora' }).text, 'Шрифт Lora не загрузился');
  assert.equal(printOutcome({ code: 'ok', total: 1, folder: 'X' }).action, null);
  assert.equal(printOutcome({ code: 'size', name: '007.jpg' }).text, 'Файл 007.jpg получился неверного размера');
});

test('причина сбоя записи', () => {
  assert.equal(writeReason({ name: 'QuotaExceededError' }), 'space');
  assert.equal(writeReason({ name: 'NotAllowedError' }), 'access');
  assert.equal(writeReason({ name: 'AbortError' }), 'cancel');
  assert.equal(writeReason({ name: 'Error', message: 'ENOSPC: no space' }), 'space');
  assert.equal(writeReason(new Error('что-то')), 'write');
});

test('остаток: то, чего нет среди записанного', () => {
  const jobs = printJobs(book(3), profile).jobs;
  assert.deepEqual(remaining(jobs, ['Осенний_Зарайск_обложка.jpg', 'Осенний_Зарайск_001.jpg']).map((j) => j.name), ['Осенний_Зарайск_002.jpg', 'Осенний_Зарайск_003.jpg']);
});

test('самопроверка: сводка и итог (§10.2)', () => {
  const okAll = [1, 2, 3].map((n) => ({ name: `00${n}.jpg`, size: 6.1 * 1048576, issues: [], unchecked: false }));
  const s = checkSummary(okAll);
  assert.equal(s.line, 'Проверено 3 из 3: размер, 300 dpi, sRGB, файлы открываются. Самый большой — 6,1 МБ');
  assert.equal(printOutcome({ code: 'ok', way: 'folder', total: 3, folder: 'X', ...s }).kind, 'ok');
  const mixed = [...okAll.slice(0, 2), { name: '007.jpg', size: 1048576, issues: ['decode'], unchecked: false }];
  const m = checkSummary(mixed);
  assert.match(m.line, /^Проверено 2 из 3\. Самый большой — 6,1 МБ\. Файл записан, но лучше сохранить этот разворот заново$/);
  const o = printOutcome({ code: 'ok', way: 'folder', total: 3, folder: 'X', ...m });
  assert.deepEqual([o.kind, o.action, o.text], ['warn', 'redo', 'Сохранено 3 файла в папку X. Замечание по 1: 007.jpg не открылся']);
  assert.equal(printOutcome({ code: 'ok', way: 'zip', total: 3, file: 'X.zip', ...m }).action, 'restart');
  const u = checkSummary([...okAll.slice(0, 2), { name: '007.jpg', size: 100, issues: [], unchecked: true }]);
  assert.equal(printOutcome({ code: 'ok', way: 'folder', total: 3, folder: 'X', ...u }).text, 'Сохранено 3 файла в папку X. Не удалось проверить 007.jpg: не хватило памяти');
  assert.equal(checkSummary([]).line, '');
});

test('запись в Яндекс.Диск: причины и действия (§51.14.5)', async () => {
  const { writeReason, printOutcome } = await import('../src/core/printplan.js');
  assert.equal(writeReason({ ydCode: 'auth' }), 'access');
  assert.equal(writeReason({ ydCode: 'space' }), 'space');
  assert.equal(writeReason({ ydCode: 'net' }), 'net');
  assert.equal(writeReason({ ydCode: 'server' }), 'write');
  const base = { cloud: true, way: 'folder', done: 6, total: 17, name: '007.jpg' };
  assert.deepEqual(printOutcome({ ...base, code: 'access' }), { kind: 'bad', text: 'Яндекс.Диск не принял запись: войдите в него снова. Сохранено 6 из 17', action: 'connect' });
  assert.deepEqual(printOutcome({ ...base, code: 'net' }), { kind: 'bad', text: 'Нет сети. Проверьте подключение. Сохранено 6 из 17', action: 'resume' });
  assert.equal(printOutcome({ ...base, code: 'space' }).action, 'resume');
  assert.match(printOutcome({ ...base, code: 'write' }).text, /Яндекс.Диск не отвечает или отклонил запись 007.jpg/);
  assert.equal(printOutcome({ ...base, code: 'cancel' }).action, 'resume', 'остановка — как у папки');
  assert.equal(printOutcome({ ...base, cloud: false, code: 'space' }).action, 'other-folder', 'у папки всё по-прежнему');
});
