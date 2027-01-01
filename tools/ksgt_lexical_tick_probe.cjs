'use strict';
/* T-02 lexical-tick candidate probe — independent review prototype, offline only.
 * Re-derives the T-02 lexical_tick predicate described in KSGT-T02-cb31-audit.md. Words pass
 * through r929.contentWord, whose 174 stopwords and particle pattern match the Drive T-02
 * patch (SHA-256 1810fca3…); slop_gate v1.1 itself never runs here because its base is absent.
 * A flag is a review candidate, not AI authorship and not reader preference.
 * Topic guard: a document-wide recurrence (>= half the paragraphs, >= 3/4 of the sentence span,
 * densest 5-sentence window <= half the incidences) is separated from a burst tic.
 */
const r929 = require('../experiments/g10-p1/r929_peak_preservation_guard_v01.cjs');
const SCHEMA = 'ksgt.lexical-tick-probe.v1';
const T02 = Object.freeze({minCount: 4, per1000WordsWarn: 15, adjacentPairsWarn: 4, window: 5, windowMaxWarn: 4});
const TOPIC = Object.freeze({minParagraphCoverage: 0.5, minSpanRatio: 0.75, maxBurstShare: 0.5});
const r4 = x => Number(x.toFixed(4));
const masked = text => r929.maskNonProse(String(text).replace(/\r\n?/g, '\n'));

function windowMax(idxs, n, window) {
  if (n < window || !idxs.length) return idxs.length;
  let best = 0;
  for (let s = 0; s + window <= n; s++) best = Math.max(best, idxs.filter(x => x >= s && x < s + window).length);
  return best;
}

function analyzeLexicalTicks(text, {topicGuard = false} = {}) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('TEXT_REQUIRED');
  const m = masked(text);
  const paras = r929.splitParagraphs(m).map(r929.splitSentences).filter(xs => xs.length);
  const n = paras.reduce((a, xs) => a + xs.length, 0);
  const allWords = r929.tokensOf(m).length;
  const occ = new Map(), paraOf = new Map(), forms = new Map(), tokenOcc = new Map();
  let contentTokens = 0, i = 0;
  paras.forEach((xs, pi) => xs.forEach(s => {
    const seen = new Set();
    for (const t of r929.tokensOf(s)) {
      const w = r929.contentWord(t);
      if (!w) continue;
      contentTokens++;
      tokenOcc.set(w, (tokenOcc.get(w) || 0) + 1);
      if (!forms.has(w)) forms.set(w, new Set());
      forms.get(w).add(t.toLowerCase());
      seen.add(w);
    }
    for (const w of seen) {
      if (!occ.has(w)) { occ.set(w, []); paraOf.set(w, new Set()); }
      occ.get(w).push(i);
      paraOf.get(w).add(pi);
    }
    i++;
  }));
  const candidates = [];
  for (const [word, idxs] of occ) {
    const count = idxs.length;
    const adjacentPairs = idxs.slice(1).filter((x, k) => x === idxs[k] + 1).length;
    const maxInWindow = windowMax(idxs, n, T02.window);
    const per1000Words = allWords ? r4(count * 1000 / allWords) : 0;
    const rawWarn = count >= T02.minCount && per1000Words >= T02.per1000WordsWarn &&
      (adjacentPairs >= T02.adjacentPairsWarn || maxInWindow >= T02.windowMaxWarn);
    const spanRatio = n ? r4((idxs[count - 1] - idxs[0] + 1) / n) : 0;
    const paragraphCoverage = paras.length ? r4(paraOf.get(word).size / paras.length) : 0;
    const burstShare = r4(maxInWindow / count);
    const topicExempt = rawWarn && paragraphCoverage >= TOPIC.minParagraphCoverage &&
      spanRatio >= TOPIC.minSpanRatio && burstShare <= TOPIC.maxBurstShare;
    const status = !rawWarn ? 'NONE' : topicGuard && topicExempt ? 'TOPIC_RECURRENCE_REVIEW' : 'LEXICAL_TICK_WARN';
    candidates.push({word, count, adjacentPairs, maxInWindow, per1000Words, tokenOccurrences: tokenOcc.get(word),
      spanRatio, paragraphCoverage, burstShare, rawWarn, topicExempt: topicGuard && topicExempt, status,
      forms: [...forms.get(word)]});
  }
  candidates.sort((a, b) => b.adjacentPairs - a.adjacentPairs || b.maxInWindow - a.maxInWindow ||
    b.count - a.count || a.word.localeCompare(b.word));
  return {schema: SCHEMA, topicGuard, thresholds: {...T02, topic: {...TOPIC}},
    counts: {sentences: n, paragraphs: paras.length, allWords, contentTokens},
    candidates: candidates.slice(0, 8), findings: candidates.filter(c => c.status !== 'NONE')};
}
module.exports = {SCHEMA, T02, TOPIC, analyzeLexicalTicks};
