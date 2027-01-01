'use strict';
// Opt-in profile: original diagnostic is retained unmodified.
const g = require('../experiments/g10-p1/r928_flattening_guard_v01.cjs');
const PROFILES = new Set(['default', 'breaking', 'methods']);
function profileGuard(text, {profile = 'default', before, otherThreshold = 0.6, minParagraphs = 3} = {}) {
  if (!PROFILES.has(profile)) throw new Error('INVALID_PROFILE');
  if (!Number.isFinite(otherThreshold) || otherThreshold < 0 || otherThreshold > 1 ||
      !Number.isInteger(minParagraphs) || minParagraphs < 2) throw new Error('INVALID_OTHER_CONFIG');
  const original = g.analyzeFlattening(text, before === undefined ? {} : {before});
  const axes = structuredClone(original.axes), changes = [];
  const short = axes.short_long_contrast;
  if (axes.sentence_length_cv.status === 'NOT_APPLICABLE' && short.code === 'SHORT_RUN_3') {
    short.status = 'WARN'; changes.push('SHORT_RUN_UNDER_MIN_SENTENCES');
  }
  if ((profile === 'breaking' || profile === 'methods') && short.status === 'FAIL' && short.code === 'SHORT_RUN_3') {
    short.status = 'WARN'; changes.push('PROFILE_SHORT_RUN_REVIEW');
  }
  if (profile === 'methods' && axes.ending_diversity.code === 'ENDING_RUN_3') changes.push('METHODS_ENDING_REVIEW');
  const closing = axes.paragraph_end_function;
  const seq = closing.sequence || [];
  const other = seq.filter(x => x === 'OTHER').length;
  const coverage = seq.length ? other / seq.length : null;
  const coverageWarning = closing.status !== 'NOT_APPLICABLE' && seq.length >= minParagraphs && coverage >= otherThreshold;
  const flags = Object.entries(axes).filter(([, v]) => v && ['WARN', 'FAIL'].includes(v.status))
    .map(([axis, v]) => ({axis, status: v.status, code: v.code || null}));
  if (coverageWarning) flags.push({axis: 'closing_coverage', status: 'WARN', code: 'CLOSING_OTHER_HIGH'});
  const status = flags.some(f => f.status === 'FAIL') ? 'FAIL' : flags.length ? 'WARN' : 'PASS';
  return {schema: 'ksgt.profile-guard.prototype.v1', profile, original, axes, flags, status, changes,
    closing_coverage: {n: seq.length, other, share: coverage, threshold: otherThreshold,
      min_paragraphs: minParagraphs, status: coverageWarning ? 'WARN' : seq.length < minParagraphs || closing.status === 'NOT_APPLICABLE' ? 'NOT_APPLICABLE' : 'REPORTED',
      note: 'OTHER is unclassified, not automatically incorrect; threshold uncalibrated.'}};
}
module.exports = {profileGuard};
