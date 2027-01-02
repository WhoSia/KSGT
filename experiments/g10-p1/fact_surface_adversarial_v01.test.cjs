'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {compareFactTokens} = require('../../tools/ksgt_fact_tokens.cjs');
const fixture = require('./fixtures/fact_surface_adversarial_v01.json');

test('bounded adversarial inventory freezes diagnostic behavior and its blind spots', () => {
  assert.equal(fixture.cases.length, 7);
  const ids = new Set(fixture.cases.map(row => row.id));
  assert.equal(ids.size, fixture.cases.length);
  for (const row of fixture.cases) {
    assert.equal(compareFactTokens(row.before, row.after).status, row.expected, row.id);
  }
});

test('unchanged token inventories do not establish entailment', () => {
  const ids = ['bound_reversal', 'comparison_reversal', 'contradiction_added'];
  for (const row of fixture.cases.filter(c => ids.includes(c.id))) {
    assert.equal(row.semantic, 'changed');
    assert.equal(compareFactTokens(row.before, row.after).status, 'NO_SURFACE_LOSS_DETECTED');
  }
});
