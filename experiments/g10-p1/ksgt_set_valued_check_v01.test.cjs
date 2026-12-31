'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { checkSetValued } = require('./ksgt_set_valued_check_v01.cjs');
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'set_valued_realizations_v01.json'), 'utf8'));

test('positive: same meaning, three shapes, all accepted', () => {
  const r = checkSetValued(FIX.positive[0]);
  assert.equal(r.status, 'PASS');
  assert.equal(r.allowed_count, 3);
  assert.equal(r.accepted_count, 3);
  assert.equal(r.distinct_accepted_shapes, 3);
  assert.deepEqual(r.errors, []);
});
test('negative fixtures carry their expected error', () => {
  for (const c of FIX.negative) {
    const r = checkSetValued(c.input);
    assert.equal(r.status, 'FAIL');
    assert.ok(r.errors.includes(c.expected_error), `${c.expected_error} in ${r.errors}`);
  }
});
test('empty realizations are refused', () => {
  const r = checkSetValued({ schema: 'ksgt.set-valued.v1', source_id: 'x', allowed_shapes: ['A', 'B'], realizations: [] });
  assert.equal(r.status, 'FAIL');
  assert.ok(r.errors.includes('EMPTY_REALIZATION_SET'));
  assert.ok(r.errors.includes('EMPTY_ACCEPTED_SET'));
});
test('all-outside realizations are blocked with no accepted shape', () => {
  const r = checkSetValued({ schema: 'ksgt.set-valued.v1', source_id: 'x', allowed_shapes: ['A', 'B'], realizations: [{ id: 'z', shape: 'Z' }] });
  assert.ok(r.errors.includes('OUTSIDE_ALLOWED_SET:z'));
  assert.ok(r.errors.includes('EMPTY_ACCEPTED_SET'));
  assert.equal(r.distinct_accepted_shapes, 0);
});
test('bad schema is flagged', () => {
  const r = checkSetValued({ schema: 'other', allowed_shapes: ['A', 'B'], realizations: [{ id: 'a', shape: 'A' }, { id: 'b', shape: 'B' }] });
  assert.ok(r.errors.includes('BAD_SCHEMA'));
  assert.equal(r.status, 'FAIL');
});
