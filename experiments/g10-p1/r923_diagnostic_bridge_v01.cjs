'use strict';
// Offline, explicit opt-in diagnostics; never a source-fidelity or quality verdict.
const crypto = require('node:crypto');
const {profileGuard} = require('../../tools/ksgt_profile_guard.cjs');
const {compareFactTokens} = require('../../tools/ksgt_fact_tokens.cjs');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const stages = [['draft','RICH_DRAFT'],['generic','GENERIC_REVISION'],['contextual','CONTEXT_REVISION']];
function diagnose(input, {profile = 'default'} = {}) {
  if (!input || input.schema !== 'ksgt.r923.real-groq-pipeline.v1' ||
      !Array.isArray(input.records) || !Array.isArray(input.calls)) throw Error('INVALID_R923_DOCUMENT');
  if (!['default','breaking','methods'].includes(profile)) throw Error('INVALID_PROFILE');
  const rows = [];
  for (let i = 0; i < input.records.length; i++) {
    const rec = input.records[i];
    if (!rec || typeof rec.sourceWork !== 'string' || !rec.sourceWork.trim() ||
        typeof rec.sourceSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(rec.sourceSha256)) throw Error('INVALID_RECORD');
    const draft = rec.draft;
    const validDraft = draft?.status === 'GENERATED' && typeof draft.text === 'string' &&
      draft.text.trim() && draft.textSha256 === sha(draft.text) && draft.stage === 'RICH_DRAFT' &&
      draft.sourceWork === rec.sourceWork && draft.sourceSha256 === rec.sourceSha256;
    for (const [key,stage] of stages) {
      const slot = rec[key], row = {record: i, stage, status: 'UNAVAILABLE'};
      if (!slot) { rows.push(row); continue; }
      if (slot.status !== 'GENERATED' || typeof slot.text !== 'string' || !slot.text.trim() ||
          slot.textSha256 !== sha(slot.text) || slot.sourceWork !== rec.sourceWork ||
          slot.sourceSha256 !== rec.sourceSha256 || slot.stage !== stage) {
        row.status = 'INVALID_OR_INCOMPLETE'; rows.push(row); continue;
      }
      if (key !== 'draft' && (!validDraft || slot.draftSha256 !== draft.textSha256)) {
        row.status = 'SHARED_DRAFT_UNVERIFIED'; rows.push(row); continue;
      }
      try {
        const p = profileGuard(slot.text, {profile, ...(key === 'draft' ? {} : {before:draft.text})});
        const f = key === 'draft' ? null : compareFactTokens(draft.text, slot.text);
        row.status = 'DIAGNOSTIC_ONLY';
        row.textSha256 = slot.textSha256;
        row.prose = {status:p.status, flags:p.flags, closing_coverage:p.closing_coverage};
        row.fact = f ? {status:f.status, missingCounts:Object.fromEntries(
          Object.entries(f.missing).map(([k,v]) => [k,v.reduce((n,x)=>n+x.before-x.after,0)]))} : null;
      } catch (_) { row.status = 'DIAGNOSTIC_ERROR'; }
      rows.push(row);
    }
  }
  return {schema:'ksgt.r923.diagnostic-bridge.v1', mode:input.mode || null, profile,
    rows, rawTextIncluded:false, readerRatings:0, semanticGold:0,
    note:'Surface diagnostics only; no preference, source fidelity, semantic entailment or quality verdict.'};
}
module.exports = {diagnose};
