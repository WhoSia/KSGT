'use strict';
/* R9.30 Revision Dependency Cone v0.1 unit tests. Synthetic fixtures only; no model call, no prose gold. */
const test=require('node:test'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const G=require('./r930_revision_dependency_cone_v01.cjs');

const CLEAN='도서관 게시판에는 독서 모임 안내가 붙어 있었다. 은지는 그 게시판을 오래 바라보았다. 게시판 앞에는 우산을 든 학생이 서 있었다.';
const NO_ANTECEDENT='도서관 입구에는 독서 모임 안내가 붙어 있었다. 은지는 그 게시판을 오래 바라보았다. 게시판 앞에는 우산을 든 학생이 서 있었다.';
const THREE_PARA='봄이 왔다. 꽃이 폈다. 새가 울었다.\n\n바람이 불었다. 구름이 흘렀다. 해가 졌다.\n\n별이 떴다. 달이 밝았다. 밤이 깊었다.';
const THREE_PARA_EDIT='봄이 왔다. 꽃이 폈다. 새가 울었다.\n\n바람이 불었다. 구름이 빠르게 흘렀다. 해가 졌다.\n\n별이 떴다. 달이 밝았다. 밤이 깊었다.';
const DRAFT='아침 바람이 불었다. 저녁 구름이 흘렀다.';
const EDIT='아침 바람이 불었다. 저녁 하늘이 맑았다.';
const COMPLETE={schema:'ksgt.r923.real-groq-pipeline.v1',model:'mock',records:[
 {sourceWork:'W1',draft:{text:DRAFT},generic:{text:EDIT},contextual:{text:DRAFT}},
 {sourceWork:'W2',draft:{text:DRAFT},generic:{text:DRAFT},contextual:{text:EDIT}}]};

test('brokenReferences is empty for a paragraph whose demonstrative has its antecedent',()=>{
 a.deepEqual(G.brokenReferences(CLEAN),[]);
});

test('brokenReferences flags a demonstrative noun whose antecedent was removed',()=>{
 const b=G.brokenReferences(NO_ANTECEDENT);
 a.equal(b.length,1);
 a.equal(b[0].type,'DEM_N');
 a.equal(b[0].head,'게시판');
});

test('brokenReferences flags a pronoun with no entity in the preceding context',()=>{
 const b=G.brokenReferences('그는 조용히 고개를 끄덕였다. 도서관에는 사람이 없었다.');
 a.equal(b.length,1);
 a.equal(b[0].type,'PRONOUN');
 a.equal(b[0].marker,'그는');
});

test('brokenReferences resolves a pronoun when the previous sentence names an entity',()=>{
 const b=G.brokenReferences('비가 내리는 오후, 현우가 문을 열었다. 그는 우산을 들고 들어왔다.');
 a.deepEqual(b,[]);
});

test('brokenReferences skips time deictics and document-once summative nouns',()=>{
 const deictic=G.brokenReferences('비가 내리는 오후, 현우가 문을 열었다. 그 순간, 방 안이 조용해졌다.');
 a.deepEqual(deictic,[]);
 const summative=G.brokenReferences('빗속의 이 작은 만남은 오래 기억에 남았다. 그러나 사람들은 헤어졌다.');
 a.deepEqual(summative,[]);
});

test('revisionDependencyCone returns a zero cone when nothing changed',()=>{
 const c=G.revisionDependencyCone(THREE_PARA,THREE_PARA);
 a.equal(c.changedCount,0);
 a.equal(c.coneSize,0);
 a.equal(c.recheckNotRewriteRatio,null);
 a.equal(c.brokenReferenceCount,0);
});

test('revisionDependencyCone opens a cone over same and adjacent paragraphs and counts recheck-only sentences',()=>{
 const c=G.revisionDependencyCone(THREE_PARA,THREE_PARA_EDIT);
 a.equal(c.changedCount,1);
 a.deepEqual(c.changedIndices,[4]);
 a.equal(c.coneSize,9);
 a.equal(c.changedInCone,1);
 a.equal(c.recheckOnly,8);
 a.equal(c.recheckNotRewriteRatio,0.8889);
});

test('alignAfter keeps containment at or above 0.90 as unchanged',()=>{
 const before=G.parseDoc(THREE_PARA),after=G.parseDoc(THREE_PARA_EDIT);
 const rows=G.alignAfter(before,after);
 a.equal(rows[4].changed,true);
 a.equal(rows[0].changed,false);
 a.equal(rows[0].bestContainment,1);
});

test('evaluateR923 returns cone pairs, clean false positives and no raw text',()=>{
 const r=G.evaluateR923(COMPLETE,[{id:'S1',afterText:NO_ANTECEDENT},{id:'S2',afterText:NO_ANTECEDENT},{id:'S3',afterText:NO_ANTECEDENT}]);
 a.equal(r.schema,G.EVAL_SCHEMA);
 a.equal(r.pairs.length,4);
 a.equal(r.rawTextIncluded,false);
 a.equal(r.newModelCalls,0);
 a.equal(JSON.stringify(r).includes('아침 바람이 불었다'),false);
 a.equal(r.synthetic.hits,3);
 a.equal(r.falsified,false);
 a.equal(r.verdict,'NOT_REJECTED');
});

test('falsification fires when a synthetic failure is missed',()=>{
 const r=G.evaluateR923(COMPLETE,[{id:'S1',afterText:NO_ANTECEDENT},{id:'S2',afterText:CLEAN},{id:'S3',afterText:CLEAN}]);
 a.equal(r.synthetic.hits,1);
 a.equal(r.falsified,true);
 a.equal(r.verdict,'REJECTED');
});

test('falsification fires when clean documents exceed one false positive',()=>{
 const bad={schema:'ksgt.r923.real-groq-pipeline.v1',records:[
  {sourceWork:'B',draft:{text:NO_ANTECEDENT},generic:{text:NO_ANTECEDENT},contextual:{text:NO_ANTECEDENT}}]};
 const r=G.evaluateR923(bad,[{id:'S1',afterText:NO_ANTECEDENT},{id:'S2',afterText:NO_ANTECEDENT},{id:'S3',afterText:NO_ANTECEDENT}]);
 a.equal(r.cleanFalsePositives,3);
 a.equal(r.falsified,true);
});

test('evaluateR923 rejects a non-R9.23 input and empty text',()=>{
 a.throws(()=>G.evaluateR923({schema:'other',records:[]}),/R923_COMPLETE_REQUIRED/);
 a.throws(()=>G.revisionDependencyCone('',THREE_PARA),/BEFORE_TEXT_REQUIRED/);
 a.throws(()=>G.revisionDependencyCone(THREE_PARA,''),/AFTER_TEXT_REQUIRED/);
 a.throws(()=>G.evaluateSynth(null),/SYNTH_CASES_REQUIRED/);
});

test('the CLI exits with code 2 when the input argument is missing',()=>{
 const res=spawnSync(process.execPath,[require.resolve('./r930_revision_dependency_cone_v01.cjs')],{encoding:'utf8'});
 a.equal(res.status,2);
 a.ok(res.stderr.includes('usage:'));
});
