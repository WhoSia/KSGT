'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {diagnose} = require('./r923_diagnostic_bridge_v01.cjs');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const text = '비가 내렸다. 길이 잠겼다. 사람들이 돌아갔다.';
function slot(stage, text, draftSha256 = null) {
  return {stage, text, textSha256:sha(text), draftSha256, status:'GENERATED',
    sourceWork:'fixture', sourceSha256:'a'.repeat(64)};
}
function doc() {
  return {schema:'ksgt.r923.real-groq-pipeline.v1', mode:'REAL_API_ATTEMPT', calls:[],
    records:[{sourceWork:'fixture', sourceSha256:'a'.repeat(64),
      draft:slot('RICH_DRAFT',text), generic:slot('GENERIC_REVISION',text,sha(text)),
      contextual:slot('CONTEXT_REVISION',text,sha(text))}]};
}
test('three linked stages are measured without exposing text or token inventory', () => {
  const out = diagnose(doc());
  assert.deepEqual(out.rows.map(x=>x.status), ['DIAGNOSTIC_ONLY','DIAGNOSTIC_ONLY','DIAGNOSTIC_ONLY']);
  assert.equal(out.rows[1].fact.status,'NO_SURFACE_LOSS_DETECTED');
  assert.ok(!JSON.stringify(out).includes(text));
  assert.equal(out.semanticGold,0);
});
test('missing and incomplete are not reported as passes', () => {
  const d = doc(); d.records[0].generic = null; d.records[0].contextual.status = 'INCOMPLETE';
  assert.deepEqual(diagnose(d).rows.map(x=>x.status), ['DIAGNOSTIC_ONLY','UNAVAILABLE','INVALID_OR_INCOMPLETE']);
});
test('hash mismatch and wrong shared draft are rejected', () => {
  const d = doc(); d.records[0].generic.text += '추가.';
  d.records[0].contextual.draftSha256 = 'bad';
  assert.deepEqual(diagnose(d).rows.map(x=>x.status), ['DIAGNOSTIC_ONLY','INVALID_OR_INCOMPLETE','SHARED_DRAFT_UNVERIFIED']);
});
test('source or stage mismatch cannot masquerade as paired output', () => {
  const d = doc(); d.records[0].generic.sourceSha256 = 'other'; d.records[0].contextual.stage = 'GENERIC_REVISION';
  assert.deepEqual(diagnose(d).rows.map(x=>x.status), ['DIAGNOSTIC_ONLY','INVALID_OR_INCOMPLETE','INVALID_OR_INCOMPLETE']);
});
test('bad schema rejected', () => assert.throws(()=>diagnose({records:[]}),/INVALID_R923_DOCUMENT/));
test('invalid source or profile fails closed', () => {
  const d = doc(); d.records[0].sourceSha256 = '';
  assert.throws(()=>diagnose(d),/INVALID_RECORD/);
  assert.throws(()=>diagnose(doc(),{profile:'spoken'}),/INVALID_PROFILE/);
});
test('invalid draft provenance blocks otherwise matching revisions', () => {
  const d = doc(); d.records[0].draft.sourceWork = 'wrong';
  assert.deepEqual(diagnose(d).rows.map(x=>x.status), ['INVALID_OR_INCOMPLETE','SHARED_DRAFT_UNVERIFIED','SHARED_DRAFT_UNVERIFIED']);
});
test('actual R923 runner mock outputs reach diagnostics without live calls', async () => {
  const runner = require('./r923_actual_role_pipeline_v01.cjs');
  const cohort = require('./fixtures/global_document_dev_v01.json');
  let calls = 0;
  const generated = await runner.run(cohort,{invoke:async()=>({
    text, usage:{total_tokens:3}, finishReason:'stop', responseModel:'mock', latencyMs:1
  })});
  calls = generated.calls.length;
  const out = diagnose(generated);
  assert.equal(calls,12);
  assert.equal(out.rows.length,9);
  assert.ok(out.rows.every(r=>r.status === 'DIAGNOSTIC_ONLY'));
});
