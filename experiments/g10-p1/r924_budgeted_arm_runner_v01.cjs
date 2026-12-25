'use strict';
/* R9.24 budgeted four-arm revision slate over one exact shared draft.
 * Arm definitions are fixed in R9_24_COMPACT_SOURCE_LINKED_ISSUE_HYPOTHESIS_PREREG_20261225.md.
 * No provider call happens in a dry run; live execution needs GROQ_API_KEY and authorization.
 */
const fs=require('node:fs'),crypto=require('node:crypto');
const {chat}=require('./provider_client_v01.cjs');
const r923=require('./r923_actual_role_pipeline_v01.cjs');
const H=require('./r924_issue_hypothesis_v01.cjs');
const MODEL='openai/gpt-oss-20b',PATH='experiments/g10-p1/fixtures/global_document_dev_v01.json';
const ARMS=['RICH_DRAFT_ALONE','GENERIC_ONE_CALL','COMPACT_CONTEXT_ONE_CALL','COMPACT_DIAGNOSIS_THEN_REVISION'];
const BUDGET={GENERIC_MAX_TOKENS:1450,CONTEXT_MAX_TOKENS:1450,DIAGNOSIS_MAX_TOKENS:420};
const COMPACT_INSTRUCTION='기존 초안을 세 문단 완성문으로 고친다. user JSON의 sourceLinkedIssueHypotheses는 독립적 품질 판정이 아니라 원천 인용과 초안 구절에 연결된 편집 참고 가설이다. 각 항목은 실제 원천과 초안으로 확인되는 경우에만 반영하고, 확인되지 않으면 반영하지 않는다. 적용할 항목이 없으면 초안을 그대로 둔다. 자연스러운 문단 전환, 화제 유지와 독자의 실제 정보 요구를 중시하고 내부 심사 어휘는 출력하지 않는다. 완성문만 출력한다.';
const DIAGNOSIS_INSTRUCTION='원천과 기존 초안을 대조해 편집 가설을 JSON 객체 하나로만 출력한다. 형식: {"schema":"'+H.PROPOSAL_SCHEMA+'","sourceWork":"...","hypotheses":[...]}. hypotheses는 최대 5개이고 각 항목의 필드는 id, kind('+H.KINDS.join('|')+'), action('+H.ACTIONS.join('|')+'), draftSpan(초안의 정확한 연속 구절, 80자 이하), claim(한 줄 140자 이하), sourceRef(UNSUPPORTED_ADDITION·MISSING_CONDITION·WRONG_QUALIFIER는 필수이며 {"type":"FACT"|"UNCERTAINTY","index":1부터,"quote":해당 항목의 정확한 연속 구절})이다. 확인되는 문제가 없으면 hypotheses를 빈 배열로 둔다. 설명이나 코드 펜스를 출력하지 않는다.';
const sha=x=>crypto.createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const packChars=ms=>ms.reduce((n,x)=>n+(typeof x.content==='string'?x.content.length:0),0);
function genericMessages(t,draft){return r923.messages(t,'GENERIC_REVISION',{draft});}
function diagnosisMessages(t,draft){
 return [{role:'system',content:'원천 대조와 한국어 담화 분석자. 편집 가설만 구조화된 JSON으로 제출하며 원천에 없는 사실을 만들지 않는다.'},
  {role:'user',content:JSON.stringify({source:r923.packet(t),instruction:DIAGNOSIS_INSTRUCTION,exactSharedDraft:draft})}];
}
function compactMessages(t,draft,hint){
 const base=r923.messages(t,'GENERIC_REVISION',{draft});
 return [base[0],{role:'user',content:JSON.stringify({source:r923.packet(t),instruction:COMPACT_INSTRUCTION,exactSharedDraft:draft,sourceLinkedIssueHypotheses:hint})}];
}
function newCall(sourceWork,arm,stage,draftSha256,messages,maxTokens){
 return {sourceWork,arm,stage,model:MODEL,temperature:0,maxTokens,promptSha256:sha(messages),promptChars:packChars(messages),
  draftSha256,status:'NOT_EXECUTED',usage:null};
}
function usageOf(r){
 const u=r&&r.usage;
 return {prompt:Number.isInteger(u?.prompt_tokens)?u.prompt_tokens:null,
  completion:Number.isInteger(u?.completion_tokens)?u.completion_tokens:null,
  reasoning:Number.isInteger(u?.completion_tokens_details?.reasoning_tokens)?u.completion_tokens_details.reasoning_tokens:null,
  total:Number.isInteger(u?.total_tokens)?u.total_tokens:null};
}
function sumUsage(calls){
 const sum=k=>{let v=0;for(const c of calls){const x=c.usage?.[k];if(!Number.isInteger(x))return null;v+=x;}return v;};
 return {prompt:sum('prompt'),completion:sum('completion'),total:sum('total'),
  promptChars:calls.reduce((n,c)=>n+(Number.isInteger(c.promptChars)?c.promptChars:0),0)};
}
async function invokeStage(rec,messages,invoke){
 try{
  const r=await invoke({provider:'groq',model:MODEL,messages,temperature:0,maxTokens:rec.maxTokens});
  if(!r||typeof r.text!=='string'||!r.text.trim()||!Number.isInteger(r.usage?.total_tokens))throw Error('INVALID_PROVIDER_RESULT');
  Object.assign(rec,{status:r.finishReason==='stop'?'GENERATED':'INCOMPLETE',text:r.text,textSha256:sha(r.text),
   usage:usageOf(r),finishReason:r.finishReason??null,responseModel:r.responseModel??null,latencyMs:r.latencyMs??null});
 }catch(e){rec.status='FAILED';rec.errorClass=String(e?.message||e).replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,65);}
 return rec;
}
function usableProposal(p,t){
 if(!p||typeof p!=='object')return {ok:false,code:'PROPOSAL_MISSING'};
 if(p.schema!==H.PROPOSAL_SCHEMA||p.sourceWork!==t.sourceWork)return {ok:false,code:'PROPOSAL_SHAPE_INVALID'};
 return {ok:true,proposal:p};
}
async function run(cohort,{invoke=chat,dryRun=false,drafts={},proposals={}}={}){
 if(cohort?.schema!=='ksgt.g10.p1.global-dev-cohort.v01'||cohort.tasks?.length!==3)throw Error('EXACT_DEVELOPMENT_COHORT_REQUIRED');
 if(!dryRun)for(const t of cohort.tasks)if(typeof drafts[t.sourceWork]!=='string'||!drafts[t.sourceWork].trim())throw Error('SHARED_DRAFTS_REQUIRED_FOR_EXECUTION');
 const records=[],calls=[];
 for(const t of cohort.tasks){
  const draft=drafts[t.sourceWork],hasDraft=typeof draft==='string'&&draft.trim().length>0;
  const item={sourceWork:t.sourceWork,sourceSha256:sha(r923.packet(t)),draftSha256:hasDraft?sha(draft):null,arms:{}};
  const push=c=>{calls.push(c);return c;};
  if(!hasDraft){
   for(const arm of ARMS)item.arms[arm]={status:'AWAITING_SHARED_DRAFT',calls:[],usage:sumUsage([]),text:null,textSha256:null};
   records.push(item);continue;
  }
  item.arms.RICH_DRAFT_ALONE={status:'PROVIDED_SHARED_DRAFT',calls:[],usage:sumUsage([]),text:draft,textSha256:sha(draft)};
  const gm=genericMessages(t,draft),gc=newCall(t.sourceWork,'GENERIC_ONE_CALL','GENERIC_REVISION',sha(draft),gm,BUDGET.GENERIC_MAX_TOKENS);
  if(!dryRun)await invokeStage(gc,gm,invoke);push(gc);
  item.arms.GENERIC_ONE_CALL={status:gc.status,calls:[gc],usage:sumUsage([gc]),text:gc.text??null,textSha256:gc.textSha256??null};
  const cp=usableProposal(proposals[t.sourceWork],t);
  if(!cp.ok){
   item.arms.COMPACT_CONTEXT_ONE_CALL={status:'AWAITING_HYPOTHESIS_PROPOSAL',calls:[],usage:sumUsage([]),text:null,textSha256:null,proposalCode:cp.code};
  }else{
   const g=H.gate(cp.proposal,t,draft);
   if(g.noAccepted){
    item.arms.COMPACT_CONTEXT_ONE_CALL={status:'NO_CHANGE_NO_ACCEPTED_HYPOTHESIS',calls:[],usage:sumUsage([]),text:draft,textSha256:sha(draft),gate:H.safeSummary(g)};
   }else{
    const cm=compactMessages(t,draft,H.editorHint(g)),cc=newCall(t.sourceWork,'COMPACT_CONTEXT_ONE_CALL','COMPACT_REVISION',sha(draft),cm,BUDGET.CONTEXT_MAX_TOKENS);
    if(!dryRun)await invokeStage(cc,cm,invoke);push(cc);
    item.arms.COMPACT_CONTEXT_ONE_CALL={status:cc.status,calls:[cc],usage:sumUsage([cc]),text:cc.text??null,textSha256:cc.textSha256??null,
     gate:H.safeSummary(g),hypothesisBlockChars:H.editorHint(g).length};
   }
  }
  const dm=diagnosisMessages(t,draft),dc=newCall(t.sourceWork,'COMPACT_DIAGNOSIS_THEN_REVISION','DIAGNOSIS',sha(draft),dm,BUDGET.DIAGNOSIS_MAX_TOKENS);
  if(!dryRun)await invokeStage(dc,dm,invoke);push(dc);
  const dArm={status:dc.status,calls:[dc],usage:sumUsage([dc]),text:null,textSha256:null};
  if(!dryRun&&dc.status==='GENERATED'){
   const parsed=H.parseDiagnosis(dc.text,t);
   if(!parsed.ok){dArm.status='DIAGNOSIS_JSON_INVALID';dArm.diagnosisCode=parsed.code;}
   else{
    const g=H.gate(parsed.proposal,t,draft);dArm.gate=H.safeSummary(g);
    if(g.noAccepted){dArm.status='NO_CHANGE_AFTER_GATE';dArm.text=draft;dArm.textSha256=sha(draft);}
    else{
     const rm=compactMessages(t,draft,H.editorHint(g)),rc=newCall(t.sourceWork,'COMPACT_DIAGNOSIS_THEN_REVISION','COMPACT_REVISION',sha(draft),rm,BUDGET.CONTEXT_MAX_TOKENS);
     await invokeStage(rc,rm,invoke);push(rc);
     dArm.calls.push(rc);dArm.usage=sumUsage(dArm.calls);dArm.status=rc.status;
     dArm.text=rc.text??null;dArm.textSha256=rc.textSha256??null;dArm.hypothesisBlockChars=H.editorHint(g).length;
    }
   }
  }
  item.arms.COMPACT_DIAGNOSIS_THEN_REVISION=dArm;
  records.push(item);
 }
 return {schema:'ksgt.r924.budgeted-arm-runner.v1',model:MODEL,cohort:'EXPOSED_AUTHOR_DEV',arms:ARMS,budget:BUDGET,records,calls,
  newModelCalls:dryRun?0:calls.filter(c=>c.status!=='NOT_EXECUTED').length,
  readerQualityRatings:0,independentSemanticGold:0,trainingUpdates:0,
  mode:dryRun?'DRY_RUN':'REAL_API_ATTEMPT',
  caveat:'The one-call compact arm uses an externally supplied hypothesis proposal whose acquisition cost is outside this slate. Prompts are not padded; prompt token deltas are recorded.'};
}
function totalsByArm(d){
 return Object.fromEntries(ARMS.map(arm=>{
  const cs=d.records.flatMap(r=>r.arms[arm]?.calls||[]);
  return [arm,{calls:cs.length,...sumUsage(cs)}];
 }));
}
function summary(d){
 return {schema:'ksgt.r924.safe-summary.v1',model:d.model,mode:d.mode,newModelCalls:d.newModelCalls,
  readerQualityRatings:0,trainingUpdates:0,rawTextIncluded:false,totalsByArm:totalsByArm(d),
  works:d.records.map(r=>({sourceWork:r.sourceWork,sourceSha256:r.sourceSha256,draftSha256:r.draftSha256,
   sameDraftForAllArms:ARMS.every(arm=>{const x=r.arms[arm];return !x.textSha256||x.textSha256===r.draftSha256||x.calls.every(c=>c.draftSha256===r.draftSha256);}),
   arms:Object.fromEntries(ARMS.map(arm=>{const x=r.arms[arm];return [arm,{status:x.status,calls:x.calls.length,
    usage:x.usage,outputHash:x.textSha256??null,gate:x.gate?{received:x.gate.received,accepted:x.gate.acceptedCount,rejected:x.gate.rejectedCount,
     withheld:x.gate.withheldCount,condensedChars:x.gate.condensedChars,noAccepted:x.gate.noAccepted}:null,
    diagnosisCode:x.diagnosisCode??null,proposalCode:x.proposalCode??null,hypothesisBlockChars:x.hypothesisBlockChars??null}];}))})),
  calls:d.calls.map(c=>({sourceWork:c.sourceWork,arm:c.arm,stage:c.stage,status:c.status,promptHash:c.promptSha256||null,
   outputHash:c.textSha256||null,promptChars:c.promptChars??null,promptTokens:c.usage?.prompt??null,completionTokens:c.usage?.completion??null,
   reasoningTokens:c.usage?.reasoning??null,totalTokens:c.usage?.total??null,latencyMs:c.latencyMs??null,errorClass:c.errorClass||null}))};
}
async function main(argv){
 const dry=argv[0]==='--dry-run',live=argv[0]==='--execute'&&argv[1]&&/\.json$/.test(argv[1]);
 if(!dry&&!live)throw Error('USAGE_DRY_RUN_OR_EXECUTE');
 if(live&&!process.env.GROQ_API_KEY)throw Error('GROQ_API_KEY_REQUIRED');
 const opt=n=>{const i=argv.indexOf(n);return i>=0?argv[i+1]:null;};
 const read=p=>p?JSON.parse(fs.readFileSync(p,'utf8')):{};
 const drafts=read(opt('--drafts')),proposals=read(opt('--proposals'));
 const cohort=JSON.parse(fs.readFileSync(PATH,'utf8')),d=await run(cohort,{dryRun:dry,drafts,proposals});
 if(live){const out=argv[1];
  fs.writeFileSync(out,JSON.stringify(d,null,2)+'\n',{flag:'wx',mode:0o600});
  fs.writeFileSync(out.replace(/\.json$/,'.safe.json'),JSON.stringify(summary(d),null,2)+'\n',{flag:'wx',mode:0o600});}
 console.log(JSON.stringify({mode:d.mode,sourceWorks:d.records.length,actualCalls:d.newModelCalls,
  statuses:d.records.flatMap(r=>ARMS.map(arm=>r.arms[arm].status))}));
 if(live&&ARMS.some(arm=>d.records.some(r=>r.arms[arm].textSha256&&!['GENERATED','PROVIDED_SHARED_DRAFT','NO_CHANGE_NO_ACCEPTED_HYPOTHESIS','NO_CHANGE_AFTER_GATE'].includes(r.arms[arm].status))))process.exitCode=1;
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(String(e?.message||e));process.exitCode=1});
module.exports={MODEL,ARMS,BUDGET,COMPACT_INSTRUCTION,DIAGNOSIS_INSTRUCTION,genericMessages,diagnosisMessages,compactMessages,run,summary,totalsByArm};
