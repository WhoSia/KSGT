'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizePrior, saturationGap, longFormFalsifier, R930_MEASURED } = require('./archive_revision_scope_probe_v01.cjs');
const prior = require('./fixtures/archive_revision_scope_prior_v01.json');

const clone = () => JSON.parse(JSON.stringify(prior));

test('the archive prior fixture keeps its provenance fields', () => {
  assert.equal(prior.schema, 'ksgt.archive.revision-scope-prior.v1');
  assert.equal(prior.source_file, 'CHAT ARCHIVE (짬처리)/2026-09-19__PEA-Scope 6.md');
  assert.deepEqual(prior.source_lines, [4938, 5335, 5350, 5351]);
  assert.equal(prior.row_level_certification, 'HOLD');
  assert.equal(prior.new_model_calls, 0);
});

test('the archive counts sum to 54 requests and 52 not justifying a global rewrite', () => {
  const c = prior.scope_counts;
  assert.equal(c.local_cone_only + c.one_step_expansion + c.document_wide, prior.request_count);
  assert.equal(prior.global_rewrite_not_justified, c.local_cone_only + c.one_step_expansion);
  assert.equal(prior.request_count, 54);
});

test('summarizePrior gives the three shares to six decimals', () => {
  const s = summarizePrior(prior);
  assert.equal(s.valid, true);
  assert.equal(s.localShare, 0.851852);
  assert.equal(s.oneStepShare, 0.111111);
  assert.equal(s.docWideShare, 0.037037);
  assert.equal(s.notJustifiedShare, 0.962963);
  assert.equal(s.notJustifiedConsistent, true);
});

test('a prior with counts that do not sum is invalid', () => {
  const bad = clone();
  bad.scope_counts.local_cone_only = 40;
  const s = summarizePrior(bad);
  assert.equal(s.valid, false);
  assert.equal(saturationGap(bad, R930_MEASURED).verdict, 'INVALID_PRIOR');
  assert.equal(longFormFalsifier(bad, { pairsWithRevision: 20, documentWidePairs: 1 }), 'INVALID_PRIOR');
});

test('a wrong schema is rejected', () => {
  const bad = clone();
  bad.schema = 'other.v1';
  assert.throws(() => summarizePrior(bad), /bad prior schema/);
});

test('R9.30 short-document saturation is confirmed as an instrument gap, not a transport', () => {
  const g = saturationGap(prior, R930_MEASURED);
  assert.equal(g.verdict, 'SHORT_DOC_SATURATION_CONFIRMED_INSTRUMENT_ONLY');
  assert.equal(g.priorDocWideShare, 0.037037);
  assert.equal(g.measuredDocWideShare, 1);
  assert.equal(g.gap, 0.962963);
});

test('no saturation data yields a separate verdict', () => {
  assert.equal(saturationGap(prior, { pairsWithRevision: 0, saturatedPairs: 0 }).verdict, 'NO_SATURATION_DATA');
});

test('a measurement close to the prior does not claim saturation', () => {
  const measured = { pairsWithRevision: 12, saturatedPairs: 1, source: 'synthetic check' };
  assert.equal(saturationGap(prior, measured).verdict, 'CONSISTENT_WITH_PRIOR_PENDING_LONG_SAMPLE');
});

test('the long-form falsifier needs at least 10 pairs with a revision', () => {
  assert.equal(longFormFalsifier(prior, { pairsWithRevision: 4, documentWidePairs: 0 }), 'INSUFFICIENT_SAMPLE');
  assert.equal(longFormFalsifier(prior, { pairsWithRevision: 10, documentWidePairs: 1 }), 'CONSISTENT_WITH_ARCHIVE_PRIOR');
  assert.equal(longFormFalsifier(prior, { pairsWithRevision: 10, documentWidePairs: 2 }), 'INSTRUMENT_SATURATES_LONG_FORM_TOO');
});

test('the measured constant names its source report', () => {
  assert.equal(R930_MEASURED.pairsWithRevision, 4);
  assert.equal(R930_MEASURED.saturatedPairs, 4);
  assert.match(R930_MEASURED.source, /R9\.30/);
});
