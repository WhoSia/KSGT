'use strict';
// Surface inventory only: missing items are candidates, not proof of semantic loss.
const PATTERNS = {
  number: /[+-]?\d+(?:[.,]\d+)*(?:\s?(?:%|％|℃|°C|kg|mg|ml|mL|mm|cm|km|원|명|개|회|년|월|일|도))?/giu,
  negation: /(?:않(?:다|는|고|았|습니다|아|을|으)|없(?:다|는|고|었|습니다|으)|아니(?:다|고|며|라)|못(?:하|했|한|한다)|불가능)/gu,
  condition: /(?:경우(?:에|에는)?|(?:으)?면(?:서|은)?|만약|단서|조건(?:으로|이|은|을)?|(?:에|에서)\s?한해)/gu,
  source: /(?:https?:\/\/[^\s<>]+|\bdoi:\s*10\.\d{4,9}\/[^\s<>]+|(?:출처|자료|보고서|논문|연구)(?:에\s?따르면|에\s?의하면|\s*[:：]))/giu
};
function inventory(text) {
  if (typeof text !== 'string') throw new TypeError('TEXT_REQUIRED');
  const out = {};
  for (const [key, re] of Object.entries(PATTERNS)) {
    out[key] = Object.create(null);
    for (const match of text.normalize('NFC').matchAll(re)) {
      const token = match[0].toLowerCase().replace(/\s+/g, ' ').trim();
      out[key][token] = (out[key][token] || 0) + 1;
    }
  }
  return out;
}
function compareFactTokens(before, after) {
  const a = inventory(before), b = inventory(after), missing = {};
  for (const key of Object.keys(PATTERNS)) {
    missing[key] = Object.entries(a[key]).filter(([t, n]) => (b[key][t] || 0) < n)
      .map(([token, count]) => ({token, before: count, after: b[key][token] || 0}));
  }
  return {schema: 'ksgt.fact-token-prototype.v1', before: a, after: b, missing,
    status: Object.values(missing).some(v => v.length) ? 'REVIEW' : 'NO_SURFACE_LOSS_DETECTED',
    note: 'Counts are surface proxies; paraphrases, added false facts, scope and relations require human review.'};
}
module.exports = {inventory, compareFactTokens};
