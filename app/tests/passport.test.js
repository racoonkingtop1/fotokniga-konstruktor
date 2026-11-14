import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { printJobs } from '../src/core/printplan.js';
import { passportData, passportHtml, passportLine, passportName, escHtml, stampText, ACCEPT_LINES } from '../src/core/passport.js';

const book = (n = 16, name = 'Осенний Зарайск') => createProject(profile, { spreads: n, name }).project;
const okCheck = (name, size = 6 * 1048576) => ({ name, size, issues: [], unchecked: false });
const build = (o = {}) => {
  const project = o.project ?? book();
  const jobs = printJobs(project, profile).jobs;
  const checks = o.checks ?? jobs.map((j) => okCheck(j.name));
  return passportData({ project, profile, jobs, checks, warnings: o.warnings ?? [], at: new Date(2026, 10, 14, 18, 20).getTime() });
};

test('паспорт: имя файла из имени проекта через очистку', () => {
  assert.equal(passportName('Осенний Зарайск', profile), 'Осенний_Зарайск_паспорт.html');
  assert.equal(passportName('a/b:c', profile), 'a_b_c_паспорт.html');
});

test('паспорт: дата и время по местному времени', () => {
  assert.equal(stampText(new Date(2026, 10, 14, 8, 5).getTime()), '14.11.2026, 08:05');
});

test('паспорт: книга и таблица файлов из профиля и заданий', () => {
  const d = build();
  assert.equal(d.format, '30×20');
  assert.equal(d.spreads, 16);
  assert.equal(d.rows.length, 17);
  assert.deepEqual(d.rows[0], { name: 'Осенний_Зарайск_обложка.jpg', what: 'обложка', px: '7866×2835', size: '6,0 МБ', status: 'проверен' });
  assert.equal(d.rows[1].what, 'разворот 1');
  assert.equal(d.spreadPx, '7181×2398');
  assert.equal(d.at, '14.11.2026, 18:20');
});

test('паспорт: замечание и «не проверен» попадают в таблицу и в счётчик', () => {
  const project = book(2);
  const jobs = printJobs(project, profile).jobs;
  const checks = [
    { name: jobs[0].name, size: 1000, issues: ['icc'], unchecked: false },
    { name: jobs[1].name, size: 2000, issues: [], unchecked: true },
    okCheck(jobs[2].name),
  ];
  const d = passportData({ project, profile, jobs, checks });
  assert.equal(d.rows[0].status, 'замечание: профиль sRGB не читается');
  assert.equal(d.rows[1].status, 'не проверен: не хватило памяти');
  assert.equal(d.rows[2].status, 'проверен');
  assert.equal(d.unchecked, 1);
  assert.match(passportHtml(d), /Не проверено: 1/);
});

test('паспорт: файл без проверки в этом прогоне — «записан раньше»', () => {
  const project = book(2);
  const jobs = printJobs(project, profile).jobs;
  const d = passportData({ project, profile, jobs, checks: [okCheck(jobs[1].name)], done: [jobs[1].name] });
  assert.equal(d.rows[0].status, 'записан раньше, не проверен');
  assert.equal(d.rows[0].size, '—');
});

test('паспорт: сводка для блока — формат, развороты, корешок, файлы, предупреждения', () => {
  const d = build();
  assert.equal(passportLine(d), `Книга 30×20 · 16 разворотов · корешок ${d.spine} мм · 17 файлов · предупреждений нет`);
  const w = build({ warnings: [{ text: 'Пустая ячейка: разворот 3' }] });
  assert.match(passportLine(w), /предупреждений: 1$/);
});

test('паспорт: страница самодостаточна — без скриптов, ссылок и картинок', () => {
  const h = passportHtml(build({ warnings: [{ text: 'Пустая ячейка: разворот 3' }] }));
  assert.match(h, /^<!doctype html>/);
  assert.doesNotMatch(h, /<script|<img|<link|src=|href=|https?:/i);
  assert.match(h, /@media print/);
  assert.match(h, /Пустая ячейка: разворот 3/);
  for (const l of ACCEPT_LINES) assert.ok(h.includes(l));
  assert.doesNotMatch(h, /инструкц/i);
});

test('паспорт: без предупреждений — строка «Предупреждений нет»', () => {
  assert.match(passportHtml(build()), /Предупреждений нет/);
});

test('паспорт: название и предупреждения экранируются', () => {
  const project = book();
  project.title = '<b>&"\'х</b>';
  const h = passportHtml(build({ project, warnings: [{ text: '<script>x</script>' }] }));
  assert.doesNotMatch(h, /<b>|<script>x/);
  assert.match(h, /&lt;b&gt;&amp;&quot;&#39;х&lt;\/b&gt;/);
  assert.equal(escHtml('<&>'), '&lt;&amp;&gt;');
});

test('паспорт: без обложки в размерах только разворот', () => {
  const project = book(2);
  const jobs = printJobs(project, profile, { cover: false }).jobs;
  const d = passportData({ project, profile, jobs, checks: jobs.map((j) => okCheck(j.name)) });
  const h = passportHtml(d);
  assert.match(h, /Разворот 7181×2398 px/);
  assert.doesNotMatch(h, /обложка \d/);
});
