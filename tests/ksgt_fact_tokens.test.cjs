'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {compareFactTokens} = require('../tools/ksgt_fact_tokens.cjs');
test('number replacement is highlighted even at equal length', () => {
  const x = compareFactTokens('측정값은 20도다.', '측정값은 90도다.');
  assert.equal(x.status, 'REVIEW');
  assert.equal(x.missing.number[0].token, '20도');
});
test('negation, conditional and source loss are separate axes', () => {
  const x = compareFactTokens('연구에 따르면 조건이면 효과가 없다고 보고했다.', '효과가 있다고 보고했다.');
  for (const axis of ['negation','condition','source']) assert.ok(x.missing[axis].length, axis);
});
test('repeated tokens use multiplicities', () => {
  const x = compareFactTokens('10명과 10명', '10명');
  assert.deepEqual(x.missing.number, [{token:'10명', before:2, after:1}]);
});
test('unchanged text has no surface loss, not a fidelity verdict', () => {
  const x = compareFactTokens('출처: https://example.org 20도 이하에서는 효과가 없다.', '출처: https://example.org 20도 이하에서는 효과가 없다.');
  assert.equal(x.status, 'NO_SURFACE_LOSS_DETECTED');
});
test('rejects non-string inputs', () => {
  assert.throws(() => compareFactTokens(null, ''), /TEXT_REQUIRED/);
});
