'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { hasScoreKey, checkGates, checkSpecs, validateHarness } = require('./ksgt_harness_guard_v01.cjs');

const ROOT = path.join(__dirname, '..', '..');
const MANIFEST = { schema: 'ksgt.harness.manifest.v1', id_pattern: '^(DP|NG|AP|P|I|Q|F|L-ARC)-[0-9]{2}$' };
const PAGE = 'docs/harness/x.md';
const specsOf = (items, schema = 'ksgt.harness.rules.v1') => ({ 's.json': { schema, module: PAGE, items } });
const pagesOf = (text = 'DP-01 AP-01') => ({ [PAGE]: text });

test('the repository harness validates with zero errors', () => {
  assert.deepEqual(validateHarness(ROOT), []);
});

test('manifest id grammar accepts known ids and rejects malformed ones', () => {
  const pat = new RegExp(MANIFEST.id_pattern);
  for (const good of ['DP-01', 'NG-08', 'AP-20', 'P-01', 'I-08', 'Q-14', 'F-01', 'L-ARC-12']) assert.ok(pat.test(good), good);
  for (const bad of ['DP-1', 'X-01', 'dp-01', 'LARC-01', '']) assert.ok(!pat.test(bad), bad);
});

test('clean specs pass', () => {
  assert.deepEqual(checkSpecs(MANIFEST, specsOf([{ id: 'DP-01' }]), pagesOf()), []);
});

test('duplicate id is reported', () => {
  const errs = checkSpecs(MANIFEST, specsOf([{ id: 'DP-01' }, { id: 'DP-01' }]), pagesOf());
  assert.ok(errs.some((e) => e.includes('duplicate id: DP-01')));
});

test('malformed id is reported', () => {
  const errs = checkSpecs(MANIFEST, specsOf([{ id: 'DP-1' }]), pagesOf('DP-1'));
  assert.ok(errs.some((e) => e.includes('bad id grammar')));
});

test('id missing from its module page is reported', () => {
  const errs = checkSpecs(MANIFEST, specsOf([{ id: 'DP-02' }]), pagesOf('DP-01 AP-01'));
  assert.ok(errs.some((e) => e.includes('not on its module page')));
});

test('unknown ref is reported and a known ref passes', () => {
  const bad = checkSpecs(MANIFEST, specsOf([{ id: 'DP-01', refs: ['AP-09'] }]), pagesOf());
  assert.ok(bad.some((e) => e.includes('unknown id AP-09')));
  const ok = checkSpecs(MANIFEST, specsOf([{ id: 'DP-01' }, { id: 'AP-01', refs: ['DP-01'] }]), pagesOf());
  assert.deepEqual(ok, []);
});

test('bad schema is reported', () => {
  const errs = checkSpecs(MANIFEST, specsOf([{ id: 'DP-01' }], 'other.v1'), pagesOf());
  assert.ok(errs.some((e) => e.includes('bad schema')));
});

test('nested score key is reported, no_composite_score flag is not a score key', () => {
  const errs = checkSpecs(MANIFEST, specsOf([{ id: 'DP-01', detail: { score: 0.9 } }]), pagesOf());
  assert.ok(errs.some((e) => e.includes('score key in s.json')));
  assert.equal(hasScoreKey({ no_composite_score: true }), false);
});

test('unordered gate bands are reported', () => {
  const gates = { bands: [{ upper_lt: 0.8 }, { upper_lt: 0.5 }], default_stratum: 'written', strata: ['written'] };
  assert.ok(checkGates(gates).some((e) => e.includes('bands are not ordered')));
});

test('default stratum outside strata or marked unavailable is reported', () => {
  const outside = { bands: [{ upper_lt: 0.5 }, { upper_gt: 0.5 }], default_stratum: 'spoken', strata: ['written'] };
  assert.ok(checkGates(outside).some((e) => e.includes('not in strata')));
  const unavailable = { bands: [{ upper_lt: 0.5 }], default_stratum: 'spoken', strata: ['spoken'], unavailable_strata: ['spoken'] };
  assert.ok(checkGates(unavailable).some((e) => e.includes('marked unavailable')));
});

test('the real gate spec passes checkGates', () => {
  const gates = require(path.join(ROOT, 'docs', 'harness', 'spec', 'ksgt_harness_gates.v1.json'));
  assert.deepEqual(checkGates(gates), []);
});

test('missing manifest root returns a single error', () => {
  const errs = validateHarness(path.join(ROOT, 'docs', 'harness', 'spec'));
  assert.equal(errs.length, 1);
  assert.ok(errs[0].includes('missing manifest'));
});

test('the python guard command exits zero on the repository', () => {
  const { spawnSync } = require('node:child_process');
  const r = spawnSync('python3', [path.join(ROOT, 'tools', 'ksgt_harness_guard.py'), '--root', ROOT], { encoding: 'utf8' });
  if (r.error && r.error.code === 'ENOENT') return;
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(r.stdout.includes('HARNESS_GUARD_OK'));
});
