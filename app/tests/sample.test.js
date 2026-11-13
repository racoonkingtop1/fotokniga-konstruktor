import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { SAMPLE_TITLE, SAMPLE_SPREADS, buildSample } from '../src/core/sample.js';
import { validateProject } from '../src/core/project.js';

test('пример: «Осенний Зарайск 2026», 16 разворотов, проходит проверку схемы', () => {
  const p = buildSample(profile);
  assert.equal(p.title, SAMPLE_TITLE);
  assert.equal(p.spreads.length, SAMPLE_SPREADS);
  assert.deepEqual(validateProject(p, profile), { ok: true, errors: [] });
});

test('пример каждый раз строится заново: правки копии его не меняют', () => {
  const a = buildSample(profile, { id: 'a' });
  const b = buildSample(profile, { id: 'b' });
  assert.notEqual(a, b);
  assert.equal(a.id, 'a');
  assert.equal(b.id, 'b');
});
