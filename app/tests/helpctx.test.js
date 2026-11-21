// «?» у окон (ЛОГИКА §58): таблица тем, адрес с якорем, настройка helpAsk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openHelp, HELP_TOPICS, HELP_PATH, topicForDialog, DRAWER_TOPICS, helpAskText } from '../src/core/help.js';
import { DEFAULTS, parseSettings, checkField, setField } from '../src/core/settings.js';

const PAGE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'help', 'index.html'), 'utf8');
const BASE = 'http://127.0.0.1:8777/index.html#book=x';

test('таблица тем: каждая тема есть на странице инструкции, название и глава совпадают', () => {
  for (const [id, t] of Object.entries(HELP_TOPICS)) {
    const m = PAGE.match(new RegExp(`<article id="${id}"><h3 class="tt">[\\d.]+\\s([^<]*)</h3>`));
    assert.ok(m, `нет темы ${id}`);
    assert.equal(m[1].replace(/&amp;/g, '&'), t.title, id);
  }
  for (const id of [...Object.values(DRAWER_TOPICS), 'kniga-novaya']) assert.ok(HELP_TOPICS[id], id);
});

test('окно → тема по заголовку; окна с идущей работой и общие окна без «?»', () => {
  assert.equal(topicForDialog('Новая книга'), 'kniga-novaya');
  assert.equal(topicForDialog('Сменить формат на 30×20?'), 'kniga-smenit-format');
  assert.equal(topicForDialog('Сохранить: для экрана'), 'pechat-eksport');
  assert.equal(topicForDialog('Настройки'), 'rabota-nastrojki');
  for (const t of ['Что нового в версии 1.5', 'Записываю пакет…', 'Копирую фото…', 'Экспорт…', 'Сохранение…', '', undefined]) assert.equal(topicForDialog(t), null, String(t));
  for (const id of ['kniga-novaya', 'esli-ne-otkryvaetsya']) assert.ok(helpAskText(id).includes(HELP_TOPICS[id].title));
  assert.equal(helpAskText('нет-такой'), '');
});

test('openHelp с темой: якорь в адресе, HEAD без якоря, чужая тема игнорируется', async () => {
  let head = ''; let opened = '';
  const fetchFn = async (u) => { head = u; return { ok: true }; };
  const openFn = (u) => { opened = u; return {}; };
  assert.equal(await openHelp({ base: BASE, topic: 'kniga-novaya', fetchFn, openFn }), 'ok');
  assert.equal(head, 'http://127.0.0.1:8777/' + HELP_PATH);
  assert.equal(opened, 'http://127.0.0.1:8777/' + HELP_PATH + '#kniga-novaya');
  await openHelp({ base: BASE, topic: 'evil#x', fetchFn, openFn });
  assert.equal(opened, 'http://127.0.0.1:8777/' + HELP_PATH);
});

test('настройка helpAsk: по умолчанию true, только булево, порча записи — по умолчанию', () => {
  assert.equal(DEFAULTS.helpAsk, true);
  assert.equal(setField({ ...DEFAULTS }, 'helpAsk', false).settings.helpAsk, false);
  assert.equal(checkField({ ...DEFAULTS }, 'helpAsk', 'нет').ok, false);
  assert.equal(parseSettings(JSON.stringify({ helpAsk: false })).helpAsk, false);
  assert.equal(parseSettings(JSON.stringify({ helpAsk: 'нет' })).helpAsk, true);
  assert.equal(parseSettings('{').helpAsk, true);
});
