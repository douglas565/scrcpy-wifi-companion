'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { backoffDelaySeconds } = require('../src/core/backoff');

test('backoff: 1→1, 2→2, 3→4, 4→8, 5→16, 6→30, 7→30, 99→30, 0→1, −1→1', () => {
  const expected = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 6: 30, 7: 30, 99: 30, 0: 1, '-1': 1 };
  for (const [attempt, seconds] of Object.entries(expected)) {
    assert.equal(backoffDelaySeconds(Number(attempt)), seconds, `attempt=${attempt}`);
  }
});

test('backoff: entradas não numéricas caem no primeiro degrau', () => {
  assert.equal(backoffDelaySeconds(undefined), 1);
  assert.equal(backoffDelaySeconds(NaN), 1);
  assert.equal(backoffDelaySeconds('abc'), 1);
});
