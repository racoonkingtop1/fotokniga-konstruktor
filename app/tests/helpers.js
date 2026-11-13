import { readFileSync } from 'node:fs';
import { profileFor } from '../src/core/profile.js';

export const catalog = JSON.parse(
  readFileSync(new URL('../../profile/formats.json', import.meta.url), 'utf8'),
);

// Профиль формата; без аргумента — 30×20, на нём построены почти все тесты.
export const profileOf = (id = '30x20') => profileFor(catalog, id);
export const profile = profileOf();

// Рабочая область «поле 0»: весь файл разворота.
export const CTX_PAGES = { sizeMm: [608, 203], minMm: 20, mode: 'pages' };
export const CTX_SPREAD = { ...CTX_PAGES, mode: 'spread' };

export const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
