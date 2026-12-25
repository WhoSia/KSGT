'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const m=require('./r924_budgeted_arm_runner_v01.cjs'),H=require('./r924_issue_hypothesis_v01.cjs'),r923=require('./r923_actual_role_pipeline_v01.cjs');
const cohort=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/global_document_dev_v01.json'),'utf8'));
const sha=x=>crypto.createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const DRAFT='은지는 게시판을 가리켰다. 은지는 게시판을 가리켰다. 창밖에는 비가 내렸다.';
const drafts=Object.fromEntries(cohort.tasks.map(t=>[t.sourceWork,DRAFT]));
const proposals=Object.fromEntries(cohort.tasks.map(t=>[t.sourceWork,{schema:H.PROPOSAL_SCHEMA,sourceWork:t.sourceWork,hypotheses:[
 {id:'R1',kind:'REPETITION',action:'DELETE',draftSpan:'은지는 게시판을 가리켰다.',claim:'반복 문장 삭제'},
 {id:'B1',kind:'WRONG_QUALIFIER',action:'QUALIFY',draftSpan:'창밖에는 비가 내렸다.',claim:'없는 근거로 자격 수정',sourceRef:{type:'FACT',index:1,quote:'없는 인용'}}]}]));
function mock(captured=[],{diagnosis,revision}={}){
 return async ({messages,maxTokens})=>{
  captured.push({messages,maxTokens});
  const user=JSON.parse(messages[messages.length-1].content),sw=user.source.sourceWork;
  if(maxTokens===m.BUDGET.DIAGNOSIS_MAX_TOKENS){
   if(diagnosis)return diagnosis(sw,user);
   return {text:JSON.stringify({schema:H.PROPOSAL_SCHEMA,sourceWork:sw,hypotheses:[{id:'D1',kind:'REPETITION',action:'DELETE',draftSpan:'은지는 게시판을 가리켰다.',claim:'반복 문장 삭제'}]}),
    finishReason:'stop',usage:{prompt_tokens:120,completion_tokens:40,total_tokens:160},responseModel:'mock',latencyMs:1};
  }
  if(revision)return revision(sw,user);
  return {text:'모의 수정문 '+sw,finishReason:'stop',usage:{prompt_tokens:200,completion_tokens:80,total_tokens:280},responseModel:'mock',latencyMs:1};
 };
}

test('dry run without drafts never calls a provider and marks all arms awaiting the shared draft',async()=>{
 const d=await m.run(cohort,{dryRun:true,invoke:async()=>{throw Error('BAD');}});
 a.equal(d.newModelCalls,0);a.equal(d.calls.length,0);
 a.ok(d.records.every(r=>m.ARMS.every(arm=>r.arms[arm].status==='AWAITING_SHARED_DRAFT')));
 const s=m.summary(d);a.equal(s.rawTextIncluded,false);a.equal(s.totalsByArm.RICH_DRAFT_ALONE.total,0);a.equal(s.totalsByArm.GENERIC_ONE_CALL.total,0);
});

test('dry run with drafts keeps the exact R9.23 generic prompt and waits for a compact proposal',async()=>{
 const d=await m.run(cohort,{dryRun:true,drafts,invoke:async()=>{throw Error('BAD');}});
 const t=cohort.tasks[0],g=d.records[0].arms.GENERIC_ONE_CALL;
 a.equal(g.status,'NOT_EXECUTED');a.equal(g.calls[0].promptSha256,sha(r923.messages(t,'GENERIC_REVISION',{draft:DRAFT})));
 a.equal(g.calls[0].promptChars,r923.messages(t,'GENERIC_REVISION',{draft:DRAFT}).reduce((n,x)=>n+x.content.length,0));
 a.equal(d.records[0].arms.COMPACT_CONTEXT_ONE_CALL.status,'AWAITING_HYPOTHESIS_PROPOSAL');
 a.equal(d.records[0].arms.COMPACT_DIAGNOSIS_THEN_REVISION.status,'NOT_EXECUTED');
 a.equal(d.newModelCalls,0);
});

test('dry run compact arm carries only accepted hypotheses in its user packet',async()=>{
 const d=await m.run(cohort,{dryRun:true,drafts,proposals});
 const c=d.records[0].arms.COMPACT_CONTEXT_ONE_CALL;
 a.equal(c.status,'NOT_EXECUTED');a.equal(c.gate.acceptedCount,1);a.equal(c.gate.rejectedCount,1);
 const prompt=JSON.stringify(c.calls[0]);
 const msgs=m.compactMessages(cohort.tasks[0],DRAFT,H.editorHint(H.gate(proposals[cohort.tasks[0].sourceWork],cohort.tasks[0],DRAFT)));
 const user=JSON.parse(msgs[1].content);
 a.ok(user.sourceLinkedIssueHypotheses.includes('REPETITION/DELETE'));a.ok(!user.sourceLinkedIssueHypotheses.includes('없는 근거로 자격 수정'));
 a.ok(prompt.length>0);a.equal(msgs[0].content,r923.messages(cohort.tasks[0],'GENERIC_REVISION',{draft:DRAFT})[0].content);
});

test('mocked live execution runs 12 calls across four arms with one shared draft per work',async()=>{
 const captured=[],d=await m.run(cohort,{drafts,proposals,invoke:mock(captured)});
 a.equal(captured.length,12);a.equal(d.calls.length,12);a.equal(d.newModelCalls,12);
 for(const r of d.records){
  a.equal(r.arms.RICH_DRAFT_ALONE.status,'PROVIDED_SHARED_DRAFT');
  a.equal(r.arms.GENERIC_ONE_CALL.status,'GENERATED');a.equal(r.arms.COMPACT_CONTEXT_ONE_CALL.status,'GENERATED');
  a.equal(r.arms.COMPACT_DIAGNOSIS_THEN_REVISION.status,'GENERATED');
  a.equal(r.arms.COMPACT_DIAGNOSIS_THEN_REVISION.calls.length,2);
  a.equal(r.arms.RICH_DRAFT_ALONE.textSha256,r.draftSha256);
  for(const arm of m.ARMS)for(const c of r.arms[arm].calls)a.equal(c.draftSha256,r.draftSha256);
 }
 const tot=m.totalsByArm(d);
 a.equal(tot.RICH_DRAFT_ALONE.total,0);a.equal(tot.GENERIC_ONE_CALL.total,840);a.equal(tot.COMPACT_CONTEXT_ONE_CALL.total,840);
 a.equal(tot.COMPACT_DIAGNOSIS_THEN_REVISION.total,1320);a.equal(tot.COMPACT_DIAGNOSIS_THEN_REVISION.calls,6);
 a.ok(d.records.every(r=>m.summary(d).works.find(w=>w.sourceWork===r.sourceWork).sameDraftForAllArms));
});

test('safe summary omits draft, source, claim and generated prose',async()=>{
 const d=await m.run(cohort,{drafts,proposals,invoke:mock()});const txt=JSON.stringify(m.summary(d));
 for(const raw of ['은지는 게시판을 가리켰다','창밖에는 비가 내렸다','반복 문장 삭제','모의 수정문','없는 인용'])a.equal(txt.includes(raw),false);
 a.equal(m.summary(d).rawTextIncluded,false);a.equal(m.summary(d).readerQualityRatings,0);a.equal(m.summary(d).trainingUpdates,0);
});

test('zero accepted hypotheses in the two-call arm yields NO_CHANGE_AFTER_GATE with only the diagnosis call',async()=>{
 const diag=(sw)=>({text:JSON.stringify({schema:H.PROPOSAL_SCHEMA,sourceWork:sw,hypotheses:[]}),finishReason:'stop',usage:{prompt_tokens:100,completion_tokens:20,total_tokens:120}});
 const d=await m.run(cohort,{drafts,proposals,invoke:mock([],{diagnosis:diag})});
 for(const r of d.records){const x=r.arms.COMPACT_DIAGNOSIS_THEN_REVISION;
  a.equal(x.status,'NO_CHANGE_AFTER_GATE');a.equal(x.calls.length,1);a.equal(x.textSha256,r.draftSha256);a.equal(x.gate.noAccepted,true);}
 a.equal(d.calls.length,9);
});

test('invalid diagnosis JSON never reaches a revision call',async()=>{
 const diag=()=>({text:'비평: 초안에 큰 문제가 있습니다.',finishReason:'stop',usage:{prompt_tokens:100,completion_tokens:20,total_tokens:120}});
 const d=await m.run(cohort,{drafts,proposals,invoke:mock([],{diagnosis:diag})});
 for(const r of d.records){const x=r.arms.COMPACT_DIAGNOSIS_THEN_REVISION;
  a.equal(x.status,'DIAGNOSIS_JSON_INVALID');a.equal(x.diagnosisCode,'DIAGNOSIS_JSON_INVALID');a.equal(x.calls.length,1);}
 a.equal(d.calls.length,9);
});

test('truncated diagnosis is INCOMPLETE and does not trigger revision',async()=>{
 const diag=()=>({text:'{"schema":"ksgt.r924.issue-hypothesis-proposal.v1"',finishReason:'length',usage:{prompt_tokens:100,completion_tokens:420,total_tokens:520}});
 const d=await m.run(cohort,{drafts,proposals,invoke:mock([],{diagnosis:diag})});
 for(const r of d.records){const x=r.arms.COMPACT_DIAGNOSIS_THEN_REVISION;a.equal(x.status,'INCOMPLETE');a.equal(x.calls.length,1);}
 a.equal(d.calls.length,9);
});

test('one-call compact arm skips its call when every supplied hypothesis is rejected',async()=>{
 const p=Object.fromEntries(cohort.tasks.map(t=>[t.sourceWork,{schema:H.PROPOSAL_SCHEMA,sourceWork:t.sourceWork,hypotheses:[
  {id:'B',kind:'WRONG_QUALIFIER',action:'QUALIFY',draftSpan:'창밖에는 비가 내렸다.',claim:'근거 없는 지적',sourceRef:{type:'FACT',index:1,quote:'없는 인용'}}]}]));
 const d=await m.run(cohort,{drafts,proposals:p,invoke:mock()});
 for(const r of d.records){const x=r.arms.COMPACT_CONTEXT_ONE_CALL;
  a.equal(x.status,'NO_CHANGE_NO_ACCEPTED_HYPOTHESIS');a.equal(x.calls.length,0);a.equal(x.textSha256,r.draftSha256);}
 a.equal(d.calls.length,9);
});

test('missing provider sub-usage stays null instead of counting as zero tokens',async()=>{
 const rev=()=>({text:'부분 사용량 응답',finishReason:'stop',usage:{total_tokens:70}});
 const d=await m.run(cohort,{drafts,proposals,invoke:mock([],{revision:rev})});
 const t=m.totalsByArm(d);
 a.equal(t.GENERIC_ONE_CALL.completion,null);a.equal(t.GENERIC_ONE_CALL.prompt,null);a.equal(t.GENERIC_ONE_CALL.total,210);
 a.equal(t.GENERIC_ONE_CALL.calls,3);
});
