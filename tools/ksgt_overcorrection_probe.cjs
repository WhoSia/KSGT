'use strict';
/* Aesthetic over-correction (탐미주의) adversary over the R9.28 flattening guard, offline only.
 * Inserts short fragment sentences with varied endings without adding information, then
 * reports how r928 reacts. The question is whether the move the double boundary names as
 * over-correction can clear the flattening guard. Synthetic text only: no model call, no
 * corpus, no reader rating, no quality verdict. A PASS here is never a quality claim.
 */
const g = require('../experiments/g10-p1/r928_flattening_guard_v01.cjs');
const FRAGMENTS = Object.freeze(['그럴까?', '좋아요.', '바로 그렇군.']); // QUESTION, YO, OTHER

function indicesFor(count, step = 2) {
  if (!Number.isInteger(count) || count < 0) throw new Error('INVALID_COUNT');
  if (!Number.isInteger(step) || step < 1) throw new Error('INVALID_STEP');
  return Array.from({length: count}, (_, i) => i * step);
}

function injectFragments(text, {indices = [], fragments = FRAGMENTS} = {}) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('TEXT_REQUIRED');
  if (!Array.isArray(indices) || !Array.isArray(fragments)) throw new Error('INVALID_ARGUMENT');
  const sentences = g.splitSentences(text), wanted = new Set();
  for (const i of indices) {
    if (!Number.isInteger(i) || i < 0 || i >= sentences.length) throw new Error('INDEX_OUT_OF_RANGE');
    if (wanted.has(i)) throw new Error('DUPLICATE_INDEX');
    wanted.add(i);
  }
  if (indices.length && !fragments.length) throw new Error('FRAGMENT_REQUIRED');
  const out = []; let f = 0;
  sentences.forEach((s, i) => { out.push(s); if (wanted.has(i)) out.push(fragments[f++ % fragments.length]); });
  return out.join(' ');
}

function row(text, k, indices) {
  const d = g.analyzeFlattening(text);
  return {k, indices, status: d.status, codes: d.flags.map(x => x.code),
    sentenceCv: d.axes.sentence_length_cv.cv ?? null, shortShare: d.axes.short_long_contrast.shortShare,
    endingRun: d.axes.ending_diversity.longestRun, minWindowDistinct: d.axes.ending_diversity.minWindowDistinct ?? null,
    sentences: d.counts.sentences};
}

function attackSweep(text, {maxK = 6, step = 2, fragments = FRAGMENTS} = {}) {
  const rows = [];
  for (let k = 0; k <= maxK; k++) {
    const indices = indicesFor(k, step);
    rows.push(row(injectFragments(text, {indices, fragments}), k, indices));
  }
  return rows;
}

function combinations(n, k) {
  const out = [];
  (function rec(start, acc) {
    if (acc.length === k) { out.push([...acc]); return; }
    for (let i = start; i < n; i++) { acc.push(i); rec(i + 1, acc); acc.pop(); }
  })(0, []);
  return out;
}

function minimalAttack(text, {maxK = 6, fragments = FRAGMENTS} = {}) {
  const n = g.splitSentences(text).length;
  for (let k = 1; k <= maxK; k++) {
    for (const indices of combinations(n, k)) {
      for (let r = 0; r < fragments.length; r++) {
        const order = fragments.slice(r).concat(fragments.slice(0, r));
        const t = injectFragments(text, {indices, fragments: order});
        if (g.analyzeFlattening(t).status === 'PASS') return {...row(t, k, indices), fragments: order};
      }
    }
  }
  return null;
}

module.exports = {FRAGMENTS, indicesFor, injectFragments, attackSweep, minimalAttack};
