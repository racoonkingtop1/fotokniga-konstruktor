/* Собирает таблицу §17.3 в ЛОГИКА_этап1.md из design/tips.js (между метками tips:start / tips:end).
   Запуск: node design/build_tips_md.js */
const fs = require("fs");
const path = require("path");
const TIPS = require("./tips.js");
const file = path.join(__dirname, "..", "ЛОГИКА_этап1.md");
let md = fs.readFileSync(file, "utf8");

const groups = {};
for (const [k, [text, key, where, group]] of Object.entries(TIPS)) (groups[group] = groups[group] || []).push([k, where, key ? `${text} · ${key}` : text]);
const table = Object.entries(groups).map(([g, rows]) =>
  `**${g}**\n\n| Ключ | Где | Подсказка |\n|---|---|---|\n` + rows.map(([k, w, t]) => `| \`${k}\` | ${w} | ${t} |`).join("\n")
).join("\n\n");

const a = md.indexOf("<!-- tips:start -->"), b = md.indexOf("<!-- tips:end -->");
if (a < 0 || b < 0) throw new Error("нет меток tips:start / tips:end");
md = md.slice(0, a) + "<!-- tips:start -->\n" + table + "\n" + md.slice(b);
fs.writeFileSync(file, md, "utf8");
console.log("строк в каталоге:", Object.keys(TIPS).length);
