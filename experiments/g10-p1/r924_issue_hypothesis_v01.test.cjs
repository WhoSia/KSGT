'use strict';
const test=require('node:test'),a=require('node:assert/strict'),m=require('./r924_issue_hypothesis_v01.cjs');
const task={sourceWork:'DEV_SCENE_01',genre:'scene_essay',audience:'일반 독자',purpose:'두 인물의 동작을 관찰 가능한 범위에서 묘사한다.',
 facts:['비가 오는 오후에 은지는 도서관 게시판을 보고 있었다.','은지는 현우에게 게시판을 가리켰다.','창밖에는 계속 비가 내렸다.'],
 uncertainties:['두 사람의 감정이나 관계는 알려지지 않았다.']};
const draft='비가 내리는 오후, 은지는 게시판을 가리켰다. 현우는 책 냄새를 맡았다. 은지는 게시판을 가리켰다.';
const prop=hs=>({schema:m.PROPOSAL_SCHEMA,sourceWork:task.sourceWork,hypotheses:hs});
const span=s=>draft.indexOf(s);

test('accepts one grounded compact hypothesis and condenses it to one line',()=>{
 const g=m.gate(prop([{id:'H1',kind:'WRONG_QUALIFIER',action:'QUALIFY',draftSpan:'비가 내리는 오후',start:span('비가 내리는 오후'),
   claim:'원천의 비 표현과 시제를 맞춘다.',sourceRef:{type:'FACT',index:3,quote:'창밖에는 계속 비가 내렸다'}}]),task,draft);
 a.equal(g.acceptedCount,1);a.equal(g.rejectedCount,0);a.equal(g.noAccepted,false);
 a.ok(g.condensedText.includes('WRONG_QUALIFIER/QUALIFY'));a.ok(g.condensedText.includes('span="비가 내리는 오후"'));
 a.ok(g.condensedText.includes('[src FACT#3'));a.equal(g.condensedChars,g.condensedText.length);
 a.ok(m.editorHint(g).startsWith(m.HINT_HEADER));a.equal(m.SEMANTICS,g.semantics);
});

test('rejects a draft span that is not a verbatim draft substring or has a wrong start offset',()=>{
 const g=m.gate(prop([
  {id:1,kind:'REPETITION',action:'DELETE',draftSpan:'없는 구절',claim:'중복 제거'},
  {id:2,kind:'REPETITION',action:'DELETE',draftSpan:'은지는 게시판을 가리켰다',start:0,claim:'중복 제거'}]),task,draft);
 a.deepEqual(g.rejected.map(x=>x.code),['DRAFT_SPAN_NOT_FOUND','DRAFT_START_MISMATCH']);a.equal(g.acceptedCount,0);
});

test('source-requiring kinds need an exact quote in the declared fact or uncertainty',()=>{
 const g=m.gate(prop([
  {id:'A',kind:'MISSING_CONDITION',action:'ADD_CONDITION',draftSpan:'비가 내리는 오후',claim:'조건 추가',sourceRef:{type:'FACT',index:3,quote:'계속 비가 오지 않았다'}},
  {id:'B',kind:'WRONG_QUALIFIER',action:'QUALIFY',draftSpan:'비가 내리는 오후',claim:'자격 수정',sourceRef:{type:'FACT',index:9,quote:'계속'}},
  {id:'C',kind:'WRONG_QUALIFIER',action:'QUALIFY',draftSpan:'비가 내리는 오후',claim:'자격 수정',sourceRef:{type:'FACT',index:1,quote:'창밖에는 계속'}},
  {id:'D',kind:'UNSUPPORTED_ADDITION',action:'DELETE',draftSpan:'책 냄새',claim:'근거 없는 묘사 삭제'}]),task,draft);
 a.deepEqual(g.rejected.map(x=>x.code),['SOURCE_QUOTE_NOT_FOUND','SOURCE_INDEX_OUT_OF_RANGE','SOURCE_QUOTE_NOT_FOUND','MISSING_SOURCE_REF']);
 a.equal(g.acceptedCount,0);
});

test('R9.23 rain counterexample is withheld by the lexical overlap precheck; author confirmation can admit it',()=>{
 const h={id:'RAIN',kind:'UNSUPPORTED_ADDITION',action:'DELETE',draftSpan:'비가 내리는 오후',
  claim:'원천에 없는 계속 내리는 비 추론이다.',sourceRef:{type:'FACT',index:1,quote:'비가 오는 오후'}};
 const g=m.gate(prop([h]),task,draft);
 a.equal(g.acceptedCount,0);a.equal(g.withheldCount,1);a.equal(g.withheld[0].code,'SOURCE_LEXICAL_OVERLAP_REVIEW_REQUIRED');
 a.ok(g.withheld[0].overlap.shared>=2&&g.withheld[0].overlap.ratio>=0.40);
 a.equal(m.editorHint(g),m.NO_APPLICABLE_HINT);a.equal(g.noAccepted,true);
 const confirmed=m.gate(prop([{...h,authorConfirmed:true}]),task,draft);
 a.equal(confirmed.acceptedCount,1);a.equal(confirmed.accepted[0].authorConfirmed,true);
});

test('a genuinely new draft detail with low lexical overlap is accepted',()=>{
 const g=m.gate(prop([{id:'SMELL',kind:'UNSUPPORTED_ADDITION',action:'DELETE',draftSpan:'책 냄새',
   claim:'원천에 없는 냄새 묘사를 삭제한다.',sourceRef:{type:'FACT',index:2,quote:'은지는 현우에게 게시판을 가리켰다'}}]),task,draft);
 const ov=m.lexicalOverlap('책 냄새',m.sourcePacketText(task));
 a.equal(ov.shared,0);a.equal(g.acceptedCount,1);a.equal(g.withheldCount,0);
});

test('duplicates by id or by kind-span-action are rejected',()=>{
 const h={id:'X',kind:'REPETITION',action:'DELETE',draftSpan:'은지는 게시판을 가리켰다',claim:'같은 문장 삭제'};
 const g=m.gate(prop([h,{...h,claim:'다시 삭제'},{...h,id:'Y',claim:'같은 대상 재삭제'}]),task,draft);
 a.deepEqual(g.rejected.map(x=>x.code),['DUPLICATE_ID','DUPLICATE_HYPOTHESIS']);a.equal(g.acceptedCount,1);
});

test('caps at five hypotheses and at 600 condensed characters without silent truncation',()=>{
 const d='가나다라마바사. 나다라마바사아. 다라마바사아자. 라마바사아자차. 마바사아자차카. 바사아자차카타.';
 const spans=['가나다라마바사','나다라마바사아','다라마바사아자','라마바사아자차','마바사아자차카','바사아자차카타'];
 const many=m.gate(prop(spans.map((s,i)=>({id:i+1,kind:'REPETITION',action:'DELETE',draftSpan:s,claim:'중복 구절 삭제'}))),task,d);
 a.equal(many.acceptedCount,5);a.deepEqual(many.rejected.map(x=>x.code),['CAP_EXCEEDED']);
 const long=m.gate(prop(spans.slice(0,5).map((s,i)=>({id:i+1,kind:'REPETITION',action:'DELETE',draftSpan:s,claim:'가'.repeat(140)}))),task,d);
 a.ok(long.acceptedCount<5);a.ok(long.rejected.some(x=>x.code==='CAP_CONDENSED_CHARS_EXCEEDED'));
 a.ok(long.condensedChars<=600);
});

test('invalid claims, unknown kinds and malformed proposals are rejected',()=>{
 const g=m.gate(prop([
  {id:'1',kind:'REPETITION',action:'DELETE',draftSpan:'책 냄새',claim:'줄바꿈\n금지'},
  {id:'2',kind:'QUALITY_SCORE',action:'DELETE',draftSpan:'책 냄새',claim:'점수'},
  {id:'3',kind:'REPETITION',action:'DELETE',draftSpan:'책 냄새',claim:'가'.repeat(141)}]),task,draft);
 a.deepEqual(g.rejected.map(x=>x.code),['INVALID_CLAIM','UNKNOWN_KIND','INVALID_CLAIM']);
 const bad=m.gate({schema:'other',hypotheses:[]},task,draft);
 a.equal(bad.proposalValid,false);a.equal(bad.rejected[0].code,'PROPOSAL_SHAPE_INVALID');
});

test('diagnosis JSON parser accepts fenced valid JSON and never repairs invalid text',()=>{
 const good=m.parseDiagnosis('```json\n'+JSON.stringify(prop([{id:'A',kind:'OTHER',action:'REWRITE',draftSpan:'책 냄새',claim:'다시 쓰기'}]))+'\n```',task);
 a.equal(good.ok,true);a.equal(good.proposal.hypotheses.length,1);
 a.equal(m.parseDiagnosis('물론입니다. 비평: 초안이 나쁩니다.',task).code,'DIAGNOSIS_JSON_INVALID');
 a.equal(m.parseDiagnosis(JSON.stringify({...prop([]),schema:'two'}),task).code,'DIAGNOSIS_SHAPE_INVALID');
 a.equal(m.parseDiagnosis(JSON.stringify({...prop([]),sourceWork:'OTHER'}),task).code,'DIAGNOSIS_SHAPE_INVALID');
});

test('safe summary exposes only counts, codes and hashes, never draft, source or claim prose',()=>{
 const g=m.gate(prop([{id:'H1',kind:'REPETITION',action:'DELETE',draftSpan:'은지는 게시판을 가리켰다',claim:'같은 절을 지운다'},{id:'R',kind:'UNSUPPORTED_ADDITION',action:'DELETE',draftSpan:'비가 내리는 오후',claim:'비 추론',sourceRef:{type:'FACT',index:1,quote:'비가 오는 오후'}}]),task,draft);
 const s=m.safeSummary(g),txt=JSON.stringify(s);
 for(const raw of ['은지는 게시판을 가리켰다','같은 절을 지운다','비가 내리는 오후','비가 오는 오후','창밖에는 계속 비가 내렸다'])a.equal(txt.includes(raw),false);
 a.equal(s.rawTextIncluded,false);a.equal(s.acceptedCount,1);a.equal(s.withheldCount,1);a.equal(s.accepted[0].draftSpanSha256.length,64);
});
