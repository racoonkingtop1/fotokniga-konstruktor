// PDF для экспорта (ЛОГИКА §43): одна страница на лист, размер страницы = размер листа в мм, внутри JPEG как есть (DCTDecode).
// Чистая функция над байтами; ничего не сжимает повторно.

const PT_PER_MM = 72 / 25.4;
const enc = new TextEncoder();
const num = (v) => String(Math.round(v * 100) / 100);

// pages: [{ jpeg: Uint8Array, width, height (px), wMm, hMm }]. Возвращает Uint8Array файла.
export function buildPdf(pages, { title = '' } = {}) {
  if (!pages.length) throw new Error('нет страниц');
  const parts = [];
  const offsets = [];
  let size = 0;
  const push = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); size += u.length; };
  const obj = (n, body) => { offsets[n] = size; push(`${n} 0 obj\n`); push(body); push('\nendobj\n'); };
  // Номера: 1 — каталог, 2 — страницы, затем на каждую страницу тройка (страница, содержимое, картинка).
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach((p, i) => {
    const pg = 3 + i * 3; const ct = pg + 1; const im = pg + 2;
    const w = p.wMm * PT_PER_MM; const h = p.hMm * PT_PER_MM;
    const content = `q ${num(w)} 0 0 ${num(h)} 0 0 cm /Im0 Do Q`;
    obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(w)} ${num(h)}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
    obj(ct, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    offsets[im] = size;
    push(`${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
    push(p.jpeg);
    push('\nendstream\nendobj\n');
  });
  const info = 3 + pages.length * 3;
  // Название в PDF только ASCII (кириллица потребовала бы UTF-16); иначе поле пустое, имя файла название и так несёт.
  const safe = [...title].filter((c) => c >= ' ' && c < '\x7f' && c !== '(' && c !== ')' && c !== '\\').join('');
  obj(info, `<< /Title (${safe}) /Producer (Fotokniga) >>`);
  const xref = size;
  push(`xref\n0 ${info + 1}\n0000000000 65535 f \n`);
  for (let n = 1; n <= info; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${info + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
