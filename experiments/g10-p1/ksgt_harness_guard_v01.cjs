#!/usr/bin/env node
'use strict';
/**
 * ksgt_harness_guard_v01.cjs - Node twin of tools/ksgt_harness_guard.py (0 model calls).
 * validateHarness(root) returns error strings (empty = OK): manifest paths exist; spec
 * schemas start with ksgt.harness.; ids follow the manifest grammar and are unique; every
 * id appears on its module page; every ref resolves; gate bands stay ordered; no score key.
 */
const fs = require('node:fs');
const path = require('node:path');

const MANIFEST = 'docs/harness/spec/ksgt_harness_manifest.v1.json';

function hasScoreKey(obj) {
  if (Array.isArray(obj)) return obj.some(hasScoreKey);
  if (obj && typeof obj === 'object') {
    if (Object.prototype.hasOwnProperty.call(obj, 'score')) return true;
    return Object.values(obj).some(hasScoreKey);
  }
  return false;
}

function checkGates(gates) {
  const errors = [];
  const bands = gates.bands || [];
  const edges = bands.map((b) => (b.upper_lt !== undefined ? b.upper_lt : (b.upper_le !== undefined ? b.upper_le : b.upper_gt)));
  const sorted = edges.every((e) => e !== undefined) && edges.every((e, i) => i === 0 || edges[i - 1] <= e);
  if (!bands.length || !sorted) errors.push('gate bands are not ordered with a single edge each');
  if (!(gates.strata || []).includes(gates.default_stratum)) errors.push('gate default stratum is not in strata');
  if ((gates.unavailable_strata || []).includes(gates.default_stratum)) errors.push('gate default stratum is marked unavailable');
  if (Object.prototype.hasOwnProperty.call(gates, 'score')) errors.push('gate spec carries a score key');
  return errors;
}

function checkSpecs(manifest, specs, pages) {
  const errors = [];
  const seen = {};
  const refs = [];
  const pattern = new RegExp(manifest.id_pattern || '^$');
  for (const [rel, spec] of Object.entries(specs)) {
    if (!String(spec.schema || '').startsWith('ksgt.harness.')) errors.push(`bad schema in ${rel}`);
    if (hasScoreKey(spec)) errors.push(`score key in ${rel}`);
  }
  for (const [rel, spec] of Object.entries(specs)) {
    for (const item of spec.items || []) {
      const sid = item.id || '';
      if (!pattern.test(sid)) errors.push(`bad id grammar: ${sid}`);
      if (seen[sid]) errors.push(`duplicate id: ${sid} (${seen[sid]}, ${rel})`);
      seen[sid] = rel;
      const module = item.module || spec.module || '';
      if (!String(pages[module] || '').includes(sid)) errors.push(`id ${sid} not on its module page ${module}`);
      for (const ref of item.refs || []) refs.push([sid, ref]);
    }
    if (spec.schema === 'ksgt.harness.gates.v1') errors.push(...checkGates(spec));
  }
  for (const [sid, ref] of refs) if (!seen[ref]) errors.push(`${sid} refers to unknown id ${ref}`);
  return errors;
}

function validateHarness(root) {
  const mpath = path.join(root, MANIFEST);
  if (!fs.existsSync(mpath)) return [`missing manifest: ${MANIFEST}`];
  const manifest = JSON.parse(fs.readFileSync(mpath, 'utf8'));
  const errors = manifest.schema === 'ksgt.harness.manifest.v1' ? [] : ['manifest schema mismatch'];
  const listed = [...(manifest.modules || []), ...(manifest.spec_files || []), ...Object.values(manifest.guards || {})];
  for (const rel of listed) if (!fs.existsSync(path.join(root, rel))) errors.push(`listed path missing: ${rel}`);
  const mdListed = new Set((manifest.modules || []).filter((p) => p.endsWith('.md')));
  const hdir = path.join(root, 'docs', 'harness');
  const onDisk = fs.existsSync(hdir) ? fs.readdirSync(hdir).filter((f) => f.endsWith('.md')).map((f) => `docs/harness/${f}`) : [];
  for (const x of onDisk.filter((p) => !mdListed.has(p)).sort()) errors.push(`markdown not listed in manifest: ${x}`);
  const specs = {};
  for (const rel of manifest.spec_files || []) if (fs.existsSync(path.join(root, rel))) specs[rel] = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  const pages = {};
  for (const rel of manifest.modules || []) pages[rel] = fs.existsSync(path.join(root, rel)) ? fs.readFileSync(path.join(root, rel), 'utf8') : '';
  errors.push(...checkSpecs(manifest, specs, pages));
  return errors;
}

module.exports = { hasScoreKey, checkGates, checkSpecs, validateHarness, MANIFEST };

if (require.main === module) {
  const root = process.argv[2] || path.join(__dirname, '..', '..');
  const errors = validateHarness(root);
  if (errors.length) process.stdout.write(errors.map((e) => `ERROR ${e}`).join('\n') + '\n');
  else process.stdout.write('HARNESS_GUARD_OK\n');
  process.exit(errors.length ? 1 : 0);
}
