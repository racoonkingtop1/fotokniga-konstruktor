// Листаемая книга (ЛОГИКА §19): геометрия сцены, какие страницы на каких листах, размер текстур, параметры и оценка видео.
// Чистые функции: WebGL, холст и браузер — в ui/viewer.js.

import { coverZones } from './profile.js';
import { baseName } from './printplan.js';

// Единица длины сцены — высота страницы (trim формата). Ширина страницы = a, картон обложки — по зонам обложки.
export function bookGeometry(profile, project) {
  const [tw, th] = profile.trimMm;
  const z = coverZones(profile, project.cover.spineMm);
  const n = project.spreads.length;
  const leaves = n + 1;
  const board = (zone) => ({ w: (zone[1] - zone[0]) / th, h: (z.heightMm - 2 * z.flapTopBottomMm) / th });
  const front = board(z.front);
  const back = board(z.back);
  const thickness = project.cover.spineMm / th;   // толщина блока в высотах страницы
  return {
    n, leaves,
    aspect: tw / th,                 // страница: ширина / высота
    front, back,                     // картонные обложки в единицах сцены
    thickness,
    dz: Math.min(0.006, Math.max(0.0006, thickness / leaves)),   // зазор между листами по глубине
  };
}

// Положения 0…N+1 и их подписи.
export function positionLabel(pos, n) {
  if (pos <= 0) return 'Обложка';
  if (pos >= n + 1) return 'Оборот';
  return `Разворот ${pos} из ${n}`;
}

// Листы-переворотов N+1. Страница — { spread, side } (разворот с нуля, 'left' | 'right'); обложка — { cover: 'front' | 'back' };
// внутренняя сторона обложки — { inner: 'front' | 'back', page } (страница, приклеенная к картону).
export function leafPlan(n) {
  const leaves = [];
  for (let i = 0; i <= n; i++) {
    if (i === 0) leaves.push({ front: { cover: 'front' }, back: { inner: 'front', page: { spread: 0, side: 'left' } } });
    else if (i === n) leaves.push({ front: { inner: 'back', page: { spread: n - 1, side: 'right' } }, back: { cover: 'back' } });
    else leaves.push({ front: { spread: i - 1, side: 'right' }, back: { spread: i, side: 'left' } });
  }
  return leaves;
}

// Какую часть файла разворота (мм) занимает страница: вылет по краям отрезан, сгиб посередине.
export function pageRect(profile, side) {
  const [W, H] = profile.spread.mm;
  const [bx, by] = profile.spread.bleedMm;
  return side === 'left' ? { x: bx, y: by, w: W / 2 - bx, h: H - 2 * by } : { x: W / 2, y: by, w: W / 2 - bx, h: H - 2 * by };
}

// Какую часть файла обложки (мм) занимает лицевая или задняя сторона картона: зона без верхнего и нижнего загиба.
export function boardRect(zones, which) {
  const [a, b] = which === 'front' ? zones.front : zones.back;
  const t = zones.flapTopBottomMm;
  return { x: a, y: t, w: b - a, h: zones.heightMm - 2 * t };
}

// Высота страницы-текстуры, px: вся книга укладывается примерно в 80 млн px (§19.4).
export const TEXTURE_BUDGET_PX = 80e6;
export const TEXTURE_MAX = 1400;
export const TEXTURE_MIN = 512;
export function textureHeight(n, aspect, { shrink = 0 } = {}) {
  const h = Math.min(TEXTURE_MAX, Math.round(Math.sqrt(TEXTURE_BUDGET_PX / ((2 * n + 4) * aspect))));
  return Math.max(TEXTURE_MIN, Math.round(h / 2 ** shrink));
}

// ---------- параметры и видео (§19.5, §19.6) ----------
export const VIEW_DEFAULTS = { hold: 1.5, dur: 1.4, res: '1920x1080', fps: 30 };
export const VIDEO_RES = ['1280x720', '1920x1080'];
export const VIDEO_FPS = [30, 60];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const num = (x, d) => { const v = typeof x === 'string' ? parseFloat(x.replace(',', '.')) : x; return Number.isFinite(v) ? v : d; };

// Параметры из хранилища или полей: что не так — подставляется значение по умолчанию. «Уменьшить движение» — листание 0,4 с.
export function normalizeSettings(raw = {}, { reducedMotion = false } = {}) {
  const d = { ...VIEW_DEFAULTS, dur: reducedMotion ? 0.4 : VIEW_DEFAULTS.dur };
  const fps = num(raw.fps, d.fps);
  return {
    hold: clamp(num(raw.hold, d.hold), 0, 30),
    dur: clamp(num(raw.dur, d.dur), 0.4, 5),
    res: VIDEO_RES.includes(raw.res) ? raw.res : d.res,
    fps: VIDEO_FPS.includes(fps) ? fps : d.fps,
  };
}

// Длительность ролика, с: пауза + (N+1) × (листание + пауза).
export const videoSeconds = (n, hold, dur) => hold + (n + 1) * (dur + hold);
export const videoFrames = (n, hold, dur, fps) => Math.round(videoSeconds(n, hold, dur) * fps);

// Положение листалки в момент t ролика: пауза в начале, дальше лист за листом.
export function positionAt(t, n, hold, dur) {
  const leaves = n + 1;
  if (t < hold) return 0;
  const u = t - hold;
  const per = dur + hold;
  const k = Math.floor(u / per);
  if (k >= leaves) return leaves;
  return k + clamp((u - k * per) / dur, 0, 1);
}

// Вес по замерам прототипа (720p, 30 к/с): листание ≈ 0,343 МБ/с, пауза ≈ 0,039 МБ/с; пересчёт на размер кадра и частоту.
export function videoMB(n, { hold, dur, res, fps }) {
  const [w, h] = res.split('x').map(Number);
  const k = (w * h) / (1280 * 720);
  const s60 = fps >= 60;
  const total = videoSeconds(n, hold, dur);
  const flip = (n + 1) * dur;
  return k * (flip * 0.343 * (s60 ? 1.6 : 1) + (total - flip) * 0.039 * (s60 ? 1.3 : 1));
}

const ru1 = (x) => x.toFixed(1).replace('.', ',');
export function videoInfo(n, s) {
  const mb = videoMB(n, s);
  return `Длительность ≈ ${ru1(videoSeconds(n, s.hold, s.dur))} с, вес примерно ${mb < 10 ? ru1(mb) : Math.round(mb)} МБ`;
}

// Имя файла: «{имя}_листалка.mp4», имя очищено так же, как для печати (§10.1).
export const videoName = (raw, profile) => `${baseName(raw, profile)}_листалка.mp4`;
