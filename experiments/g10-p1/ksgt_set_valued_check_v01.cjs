#!/usr/bin/env node
'use strict';
/**
 * ksgt_set_valued_check_v01.cjs - deterministic 0-token H-2 set-valued realization checker.
 * Spec: docs/harness/03_DOUBLE_BOUNDARY.md "The set-valued lesson from the old definition".
 * One source meaning admits an allowed set S of realization shapes. Every realized output must
 * be a member of S; an empty S is refused; when S holds 2+ shapes but accepted outputs collapse
 * onto one shape, MODE_COLLAPSE is flagged. No model calls, no composite score.
 */
function checkSetValued(input) {
  const errors = [];
  if (!input || input.schema !== 'ksgt.set-valued.v1') errors.push('BAD_SCHEMA');
  const allowed = Array.isArray(input && input.allowed_shapes) ? input.allowed_shapes : [];
  const reals = Array.isArray(input && input.realizations) ? input.realizations : [];
  const S = new Set(allowed.filter((s) => typeof s === 'string' && s.length > 0));
  if (S.size === 0) errors.push('EMPTY_ALLOWED_SET');
  if (reals.length === 0) errors.push('EMPTY_REALIZATION_SET');
  const accepted = [];
  for (const r of reals) {
    if (!r || typeof r.shape !== 'string' || !S.has(r.shape)) errors.push(`OUTSIDE_ALLOWED_SET:${(r && r.id) || '?'}`);
    else accepted.push(r);
  }
  const shapes = [...new Set(accepted.map((r) => r.shape))].sort();
  if (S.size >= 2 && accepted.length > 0 && shapes.length <= 1) errors.push('MODE_COLLAPSE');
  if (S.size > 0 && accepted.length === 0) errors.push('EMPTY_ACCEPTED_SET');
  return {
    schema: 'ksgt.set-valued.receipt.v1',
    source_id: (input && input.source_id) || null,
    allowed_count: S.size,
    accepted_count: accepted.length,
    distinct_accepted_shapes: shapes.length,
    status: errors.length ? 'FAIL' : 'PASS',
    errors,
  };
}
module.exports = { checkSetValued };
if (require.main === module) {
  const fs = require('node:fs');
  const file = process.argv[2];
  if (!file) { process.stdout.write('usage: node ksgt_set_valued_check_v01.cjs <fixture.json>\n'); process.exit(2); }
  const receipt = checkSetValued(JSON.parse(fs.readFileSync(file, 'utf8')));
  process.stdout.write(JSON.stringify(receipt) + '\n');
  process.exit(receipt.status === 'PASS' ? 0 : 1);
}
