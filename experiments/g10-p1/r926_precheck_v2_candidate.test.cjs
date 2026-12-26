'use strict';
/* R9.26 candidate precheck v2 unit tests. Synthetic probes on the committed development cohort.
 * No provider call, no prose judgement.
 */
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const V=require('./r926_precheck_v2_candidate.cjs');
const cohort=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','global_document_dev_v01.json'),'utf8'));
const tasks=Object.fromEntries(cohort.tasks.map(t=>[t.sourceWork,t]));
const probe=(sourceWork,kind,draftSpan,sourceRef)=>({id:'T',kind,action:'DELETE',draftSpan,claim:'검증용 가설.',sourceRef,sourceWork});

test('quote overlap reports counts against the cited quote, not the packet',()=>{
 a.deepEqual(V.quoteOverlap('비가 내리는 오후','비가 오는 오후'),{spanBigrams:6,quoteBigrams:5,minBigrams:5,shared:3,coefficient:0.6,ratio:0.5});
 a.deepEqual(V.quoteOverlap('비가 내리는 오후','도서관 게시판'),{spanBigrams:6,quoteBigrams:5,minBigrams:5,shared:0,coefficient:0,ratio:0});
});

test('a four-bigram floor blocks short verbatim source spans',()=>{
 const short=V.quoteOverlap('도서관','도서관 게시판');
 a.deepEqual([short.spanBigrams,short.shared,short.coefficient],[2,2,1]);
 a.equal(V.isWithheldV2(short),false);
 a.equal(V.v2Decision(probe('DEV_SCENE_01','UNSUPPORTED_ADDITION','도서관',{type:'FACT',index:1,quote:'도서관 게시판'}),tasks.DEV_SCENE_01).outcome,'ACCEPTED');
});

test('the coefficient threshold holds exactly at one half and rejects one shared bigram',()=>{
 const exact=V.quoteOverlap('신청 마감은 오후 6시다','수요일 오후 6시');
 a.deepEqual([exact.shared,exact.minBigrams,exact.coefficient],[3,6,0.5]);
 a.equal(V.isWithheldV2(exact),true);
 const weak=V.quoteOverlap('수온이 상승했다','수온은 측정하지 않았다');
 a.deepEqual([weak.shared,weak.coefficient],[1,0.167]);
 a.equal(V.isWithheldV2(weak),false);
});

test('the rain span is withheld while it cites the rain quote and accepted while it cites another quote',()=>{
 const rain=probe('DEV_SCENE_01','UNSUPPORTED_ADDITION','비가 내리는 오후',{type:'FACT',index:1,quote:'비가 오는 오후'});
 const other=probe('DEV_SCENE_01','UNSUPPORTED_ADDITION','비가 내리는 오후',{type:'FACT',index:1,quote:'도서관 게시판'});
 const d1=V.v2Decision(rain,tasks.DEV_SCENE_01),d2=V.v2Decision(other,tasks.DEV_SCENE_01);
 a.deepEqual([d1.outcome,d1.code,d1.overlap.coefficient],['WITHHELD',V.V2_CODE,0.6]);
 a.deepEqual([d2.outcome,d2.overlap.shared],['ACCEPTED',0]);
});

test('the kind bypass closes for WRONG_QUALIFIER and MISSING_CONDITION that cite the echoed quote',()=>{
 for(const kind of ['WRONG_QUALIFIER','MISSING_CONDITION']){
  const d=V.v2Decision(probe('DEV_SCENE_01',kind,'비가 내리는 오후',{type:'FACT',index:1,quote:'비가 오는 오후'}),tasks.DEV_SCENE_01);
  a.equal(d.applies,true,kind);a.equal(d.outcome,'WITHHELD',kind);a.equal(d.code,V.V2_CODE,kind);
 }
 const relabel=probe('DEV_SCENE_01','WRONG_QUALIFIER','비가 내리는 오후',{type:'FACT',index:10,quote:'계속 비가 내렸다'});
 const r=V.v2Decision(relabel,tasks.DEV_SCENE_01);
 a.deepEqual([r.outcome,r.overlap.shared,r.overlap.coefficient],['ACCEPTED',2,0.333]);
});

test('non-source kinds and author-confirmed hypotheses are not checked',()=>{
 for(const kind of ['REPETITION','META_LANGUAGE','ENDING_FIT','OTHER']){
  const d=V.v2Decision(probe('DEV_SCENE_01',kind,'비가 내리는 오후',{type:'FACT',index:1,quote:'비가 오는 오후'}),tasks.DEV_SCENE_01);
  a.deepEqual([d.applies,d.outcome,d.overlap],[false,'NOT_APPLICABLE',null],kind);
 }
 const confirmed=V.v2Decision({...probe('DEV_SCENE_01','UNSUPPORTED_ADDITION','비가 내리는 오후',{type:'FACT',index:1,quote:'비가 오는 오후'}),authorConfirmed:true},tasks.DEV_SCENE_01);
 a.deepEqual([confirmed.applies,confirmed.outcome],[false,'NOT_APPLICABLE']);
});

test('an invalid source quote is rejected with the frozen R9.24 code instead of held',()=>{
 const d=V.v2Decision(probe('DEV_SCENE_01','UNSUPPORTED_ADDITION','비가 내리는 오후',{type:'FACT',index:1,quote:'원천에 없는 문장'}),tasks.DEV_SCENE_01);
 a.deepEqual([d.applies,d.outcome,d.code,d.overlap],[true,'REJECTED','SOURCE_QUOTE_NOT_FOUND',null]);
});

test('malformed inputs raise explicit error codes',()=>{
 a.throws(()=>V.v2Decision(null,tasks.DEV_SCENE_01),/HYPOTHESIS_REQUIRED/);
 a.throws(()=>V.v2Decision(probe('DEV_SCENE_01','UNSUPPORTED_ADDITION','책 냄새',{type:'FACT',index:1,quote:'비가 오는 오후'}),null),/SOURCE_TASK_REQUIRED/);
 a.throws(()=>V.v2Decision(probe('DEV_SCENE_01','NOT_A_KIND','책 냄새',{type:'FACT',index:1,quote:'비가 오는 오후'}),tasks.DEV_SCENE_01),/UNKNOWN_KIND/);
 a.throws(()=>V.quoteOverlap('x',null),/SPAN_AND_QUOTE_REQUIRED/);
});
