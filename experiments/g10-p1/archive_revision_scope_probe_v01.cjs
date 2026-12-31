#!/usr/bin/env node
'use strict';
/**
 * archive_revision_scope_probe_v01.cjs - deterministic comparison of the archive RIGC-1
 * revision-scope prior (54 requests, 46 local cone / 6 one step / 2 document-wide; CHAT
 * ARCHIVE PEA-Scope 6 L4938) with the R9.30 revision-cone measurement on three-paragraph
 * pilot documents (R9_30_REVISION_CONES_20261227.md: every pair with a revised clause had a
 * cone the size of the whole document). Offline, 0 model calls, no prose, no quality claim.
 */
const PRIOR_SCHEMA = 'ksgt.archive.revision-scope-prior.v1';
const R930_MEASURED = { pairsWithRevision: 4, saturatedPairs: 4, source: 'R9.30 revision cone v0.1, R9.23 nine outputs' };

function summarizePrior(prior) {
  if (!prior || prior.schema !== PRIOR_SCHEMA) throw new Error('bad prior schema');
  const c = prior.scope_counts || {};
  const parts = ['local_cone_only', 'one_step_expansion', 'document_wide'].map((k) => c[k]);
  if (parts.some((v) => !Number.isInteger(v)) || parts.reduce((a, b) => a + b, 0) !== prior.request_count) {
    return { valid: false, reason: 'scope counts do not sum to request_count' };
  }
  const n = prior.request_count;
  const local = c.local_cone_only / n;
  const docWide = c.document_wide / n;
  return {
    valid: true,
    n,
    localShare: Number(local.toFixed(6)),
    oneStepShare: Number((c.one_step_expansion / n).toFixed(6)),
    docWideShare: Number(docWide.toFixed(6)),
    notJustifiedShare: Number((prior.global_rewrite_not_justified / n).toFixed(6)),
    notJustifiedConsistent: prior.global_rewrite_not_justified === c.local_cone_only + c.one_step_expansion,
  };
}

function saturationGap(prior, measured) {
  const s = summarizePrior(prior);
  if (!s.valid) return { verdict: 'INVALID_PRIOR', reason: s.reason };
  const m = measured || R930_MEASURED;
  if (!m.pairsWithRevision) return { verdict: 'NO_SATURATION_DATA' };
  const saturation = Number((m.saturatedPairs / m.pairsWithRevision).toFixed(6));
  const gap = Number((saturation - s.docWideShare).toFixed(6));
  const saturated = saturation > s.docWideShare + 0.10;
  return {
    verdict: saturated ? 'SHORT_DOC_SATURATION_CONFIRMED_INSTRUMENT_ONLY' : 'CONSISTENT_WITH_PRIOR_PENDING_LONG_SAMPLE',
    priorDocWideShare: s.docWideShare,
    measuredDocWideShare: saturation,
    gap,
    measuredSource: m.source || 'caller',
  };
}

function longFormFalsifier(prior, measured) {
  const s = summarizePrior(prior);
  if (!s.valid) return 'INVALID_PRIOR';
  if (!measured || measured.pairsWithRevision < 10) return 'INSUFFICIENT_SAMPLE';
  const share = measured.documentWidePairs / measured.pairsWithRevision;
  return share <= 0.10 ? 'CONSISTENT_WITH_ARCHIVE_PRIOR' : 'INSTRUMENT_SATURATES_LONG_FORM_TOO';
}

module.exports = { PRIOR_SCHEMA, R930_MEASURED, summarizePrior, saturationGap, longFormFalsifier };

if (require.main === module) {
  const prior = require('./fixtures/archive_revision_scope_prior_v01.json');
  const out = { prior: summarizePrior(prior), gap: saturationGap(prior, R930_MEASURED) };
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}
