// Готовый пример: в «Недавних» последней строкой, открывается копией (ЛОГИКА §13).
import { createProject } from './project.js';

export const SAMPLE_TITLE = 'Осенний Зарайск 2026';
export const SAMPLE_SPREADS = 16;

export const buildSample = (profile, opts = {}) => createProject(profile, { title: SAMPLE_TITLE, layer: 'none', spreads: SAMPLE_SPREADS, ...opts }).project;
