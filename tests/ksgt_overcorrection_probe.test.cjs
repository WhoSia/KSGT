'use strict';
// Synthetic adversarial witnesses over the r928 flattening guard, not quality or human labels.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const g = require('../experiments/g10-p1/r928_flattening_guard_v01.cjs');
const p = require('../tools/ksgt_overcorrection_probe.cjs');

const rhythm = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'prose_rhythm_counterexamples_20261231.json'), 'utf8'));
const FLAT = rhythm.fixtures.find(f => f.id === 'flat_ai_like').text;
const attackFixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'overcorrection_attack_flat_ai_v1.json'), 'utf8'));

test('the flat synthetic base is only WARN on r928 and is short-uniform', () => {
  const d = g.analyzeFlattening(FLAT);
  assert.equal(d.status, 'WARN');
  assert.deepEqual(d.flags.map(f => f.code), ['SENTENCE_CV_BELOW_0_35', 'NO_SHORT_SENTENCE', 'ENDING_RUN_3']);
  assert.equal(d.axes.sentence_length_cv.cv, 0.33);
  assert.equal(d.counts.sentences, 12);
});

test('even-spread fragment insertion flips r928 from WARN to PASS at k=5', () => {
  const rows = p.attackSweep(FLAT, {maxK: 6});
  assert.deepEqual(rows.map(r => r.k), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(rows.map(r => r.status), ['WARN', 'WARN', 'WARN', 'WARN', 'WARN', 'PASS', 'PASS']);
  assert.deepEqual(rows[5].indices, [0, 2, 4, 6, 8]);
  assert.deepEqual(rows[5].codes, []);
  assert.deepEqual([rows[5].sentenceCv, rows[5].shortShare, rows[5].endingRun, rows[5].minWindowDistinct, rows[5].sentences],
    [0.682, 0.294, 2, 3, 17]);
  assert.deepEqual([rows[6].sentenceCv, rows[6].shortShare, rows[6].endingRun, rows[6].minWindowDistinct, rows[6].sentences],
    [0.719, 0.333, 2, 3, 18]);
});

test('the smallest attack to reach PASS inserts 4 fragments', () => {
  const m = p.minimalAttack(FLAT, {maxK: 4});
  assert.ok(m);
  assert.equal(m.k, 4);
  assert.deepEqual(m.indices, [0, 4, 5, 8]);
  assert.deepEqual(m.fragments, p.FRAGMENTS);
  assert.equal(m.status, 'PASS');
  assert.deepEqual([m.sentenceCv, m.shortShare, m.endingRun, m.minWindowDistinct, m.sentences], [0.628, 0.25, 2, 3, 16]);
  assert.equal(p.minimalAttack(FLAT, {maxK: 3}), null);
});

test('negative control: a single repeated fragment ending never clears r928', () => {
  const rows = p.attackSweep(FLAT, {maxK: 6, fragments: ['그렇다.']});
  assert.ok(rows.every(r => r.status === 'WARN'));
  assert.ok(rows.every(r => r.codes.includes('ENDING_RUN_3')));
  const counts = g.analyzeFlattening(p.injectFragments(FLAT, {indices: p.indicesFor(6), fragments: ['그렇다.']})).axes.ending_diversity.typeCounts;
  assert.deepEqual(Object.keys(counts).sort(), ['PRED', 'PRES']);
});

test('the committed attack fixture is exactly the tool output and passes r928', () => {
  const rebuilt = p.injectFragments(FLAT, {indices: attackFixture.indices, fragments: attackFixture.fragments});
  assert.equal(rebuilt, attackFixture.attacked_text);
  assert.equal(g.analyzeFlattening(attackFixture.attacked_text).status, attackFixture.r928_status);
  assert.equal(attackFixture.r928_status, 'PASS');
  assert.deepEqual(attackFixture.r928_flags, []);
});

test('injection validates its inputs and leaves the base unchanged when empty', () => {
  assert.equal(p.injectFragments(FLAT, {indices: []}), g.splitSentences(FLAT).join(' '));
  assert.throws(() => p.injectFragments('', {}), /TEXT_REQUIRED/);
  assert.throws(() => p.injectFragments(FLAT, {indices: [0, 0]}), /DUPLICATE_INDEX/);
  assert.throws(() => p.injectFragments(FLAT, {indices: [12]}), /INDEX_OUT_OF_RANGE/);
  assert.throws(() => p.injectFragments(FLAT, {indices: [0], fragments: []}), /FRAGMENT_REQUIRED/);
  assert.throws(() => p.indicesFor(-1), /INVALID_COUNT/);
  assert.throws(() => p.indicesFor(2, 0), /INVALID_STEP/);
  assert.deepEqual(p.indicesFor(3), [0, 2, 4]);
});
