import test from 'node:test';
import assert from 'node:assert/strict';
import { moveIndex } from '../src/core/listnav.js';

test('moveIndex: стрелки идут по кругу, Home и End, чужие клавиши и пустой список — null', () => {
  assert.equal(moveIndex('ArrowDown', -1, 5), 0);
  assert.equal(moveIndex('ArrowDown', 4, 5), 0);
  assert.equal(moveIndex('ArrowDown', 1, 5), 2);
  assert.equal(moveIndex('ArrowUp', -1, 5), 4);
  assert.equal(moveIndex('ArrowUp', 0, 5), 4);
  assert.equal(moveIndex('ArrowUp', 3, 5), 2);
  assert.equal(moveIndex('Home', 3, 5), 0);
  assert.equal(moveIndex('End', 0, 5), 4);
  assert.equal(moveIndex('a', 0, 5), null);
  assert.equal(moveIndex('ArrowDown', 0, 0), null);
});
