'use strict';
/* R9.33 WILDNESS Peak Survival v0.1 unit tests. Synthetic fixtures only; no model call. */
const test=require('node:test'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const G=require('./r933_wildness_peak_survival_v01.cjs');

const NO_HAPAX_PARA='아침 바람이 불었다. 아침 바람 구름 강물이 보였다. 저녁 구름 강물이 보였다. 저녁 바람이 불었다. 아침 구름이 보였다.';
const DRAFT='아침 바람이 불었다. 저녁 구름이 흘렀다.';
const EDIT='아침 바람이 불었다. 저녁 하늘이 맑았다.';
const COMPLETE={schema:'ksgt.r923.real-groq-pipeline.v1',model:'mock',records:[
 {sourceWork:'W1',draft:{text:DRAFT},generic:{text:EDIT},contextual:{text:DRAFT}},
 {sourceWork:'W2',draft:{text:DRAFT},generic:{text:DRAFT},contextual:{text:EDIT}},
 {sourceWork:'W3',draft:{text:DRAFT},generic:{text:EDIT},contextual:{text:DRAFT}}]};
const AGG=(statuses)=>statuses.map(([sourceWork,stage,status])=>({sourceWork,stage,flattening:{status}}));
const STATUSES=[['W1','generic_revision','FAIL'],['W1','contextual_revision','WARN'],['W2','generic_revision','WARN'],
 ['W2','contextual_revision','FAIL'],['W3','generic_revision','FAIL'],['W3','contextual_revision','WARN']];

test('inversionFragment flags a predicate-less sentence as a fragment',()=>{
 a.equal(G.inversionFragment('도서관 앞, 조용한 오후.').fragment,true);
 a.equal(G.inversionFragment('도서관 앞, 조용한 오후.').peak,true);
 a.equal(G.inversionFragment('그는 조용히 말했다.').fragment,false);
 a.equal(G.inversionFragment('비가 왔다.').peak,false);
});

test('inversionFragment flags a particle-final sentence as inversion',()=>{
 const r=G.inversionFragment('그가 본 것은 작은 책을.');
 a.equal(r.fragment,true);
 a.equal(r.inversion,true);
 a.equal(r.peak,true);
});

test('length_top20 marks only the paragraph top 20 percent sentences',()=>{
 const r=G.wildnessProfile(NO_HAPAX_PARA);
 a.deepEqual(r.peaks,[1]);
 a.equal(r.familyCounts.length_top20,1);
 a.equal(r.familyCounts.hapax_content,0);
 a.equal(r.familyCounts.inversion_fragment,0);
});

test('hapax_content marks a sentence with a document-once content word',()=>{
 const r0=G.wildnessProfile('아침 바람이 불었다. 아침 바람이 불었다.');
 a.equal(r0.familyCounts.hapax_content,0);
 const r=G.wildnessProfile('아침 바람이 불었다. 아침 바람이 오늘 불었다.');
 a.equal(r.sentences[0].families.includes('hapax_content'),false);
 a.equal(r.sentences[1].families.includes('hapax_content'),true);
});

test('wildnessProfile reports peak density per 1000 tokens',()=>{
 const r=G.wildnessProfile('아침 바람 구름. 저녁 하늘 별빛 바다.');
 a.equal(r.totalTokens>0,true);
 a.equal(r.densityPer1000,Number((r.peakCount*1000/r.totalTokens).toFixed(2)));
 a.equal(r.familyDensity.length_top20,r.schema?r.familyDensity.length_top20:null);
 a.equal(JSON.stringify(Object.keys(r)).toLowerCase().includes('score'),false);
});

test('survival holds at the 0.60 containment boundary',()=>{
 const labels={sentences:[{index:0,isPeak:true,families:['length_top20'],contentWords:['가나','다라','마바','바사','아자']}]};
 const at=G.survivalOf(labels,'가나 다라 마바.');
 a.equal(at.survivedCount,1);
 a.equal(at.draftPeakCount,1);
 a.equal(at.survivalRate,1);
 const under=G.survivalOf(labels,'가나 다라.');
 a.equal(under.survivedCount,0);
 a.equal(under.survivalRate,0);
});

test('pairSurvival keeps peaks on an identical edit and drops deleted peaks',()=>{
 const same=G.pairSurvival(DRAFT,DRAFT);
 a.equal(same.survivalRate,1);
 const gone=G.pairSurvival(NO_HAPAX_PARA,'저녁 하늘 바다.');
 a.equal(gone.survivalRate,0);
});

test('cohenKappa reports 1 for perfect agreement and null for degenerate all-positive labels',()=>{
 const perfect=G.cohenKappa([1,1,0,0],[1,1,0,0]);
 a.equal(perfect.kappa,1);
 a.equal(perfect.degenerate,false);
 const degenerate=G.cohenKappa([1,1,1,1],[1,1,1,1]);
 a.equal(degenerate.kappa,null);
 a.equal(degenerate.degenerate,true);
 a.equal(degenerate.agreement,1);
 const known=G.cohenKappa([...Array(20).fill(1),...Array(5).fill(1),...Array(5).fill(0),...Array(20).fill(0)],
  [...Array(20).fill(1),...Array(5).fill(0),...Array(5).fill(1),...Array(20).fill(0)]);
 a.equal(known.kappa,0.6);
 a.equal(known.agreement,0.8);
});

test('summarizePairs falsifies at 0.85 all pairs or a zero FAIL minus WARN difference',()=>{
 const high=G.summarizePairs(Array.from({length:6},()=>({r928Status:'FAIL',survivalRate:0.9})));
 a.equal(high.allAtLeast,true);
 a.equal(high.falsifiedBy,'ALL_PAIRS_AT_LEAST_0_85');
 const flat=G.summarizePairs([...Array.from({length:3},()=>({r928Status:'FAIL',survivalRate:0.5})),
  ...Array.from({length:3},()=>({r928Status:'WARN',survivalRate:0.5}))]);
 a.equal(flat.allAtLeast,false);
 a.equal(flat.difference,0);
 a.equal(flat.falsifiedBy,'FAIL_WARN_DIFFERENCE_ZERO');
 const open=G.summarizePairs([...Array.from({length:3},()=>({r928Status:'FAIL',survivalRate:0.3})),
  ...Array.from({length:3},()=>({r928Status:'WARN',survivalRate:0.6}))]);
 a.equal(open.falsified,false);
});

test('evaluateR923 returns six pairs, density rows and a FAIL minus WARN difference',()=>{
 const r=G.evaluateR923(COMPLETE,{documents:AGG(STATUSES)});
 a.equal(r.pairs.length,6);
 a.equal(r.densityRows.length,9);
 a.equal(r.failMean,0.5);
 a.equal(r.warnMean,1);
 a.equal(r.difference,-0.5);
 a.equal(r.falsified,false);
 a.equal(r.verdict,'NOT_REJECTED');
 a.equal(r.rawTextIncluded,false);
 a.equal(JSON.stringify(r).includes('아침 바람이 불었다'),false);
});

test('manual labels feed the kappa test and a low kappa invalidates the rule',()=>{
 const docs=[{sourceWork:'W1',stage:'draft',peakIndices:[]}];
 const r=G.evaluateR923(COMPLETE,{documents:AGG(STATUSES)}, {docs});
 a.equal(r.manualKappa.kappa,0);
 a.equal(r.valid,false);
 a.equal(r.verdict,'INVALID_LABEL_KAPPA');
 const allOnes=[{sourceWork:'W1',stage:'draft',peakIndices:[0,1]}];
 const r2=G.evaluateR923(COMPLETE,{documents:AGG(STATUSES)}, {docs:allOnes});
 a.equal(r2.manualKappa.kappa,null);
 a.equal(r2.manualKappa.degenerate,true);
 a.equal(r2.verdict,'NOT_REJECTED');
 const bad={schema:'ksgt.r923.real-groq-pipeline.v1',records:[{sourceWork:'B',draft:{text:DRAFT},generic:{text:DRAFT},contextual:{text:DRAFT}}]};
 const b=G.evaluateR923(bad,{documents:AGG([['B','generic_revision','WARN'],['B','contextual_revision','WARN']])},
  {docs:[{sourceWork:'B',stage:'draft',peakIndices:[0]}]});
 a.ok(b.manualKappa.kappa!==null);
 a.equal(b.valid,false);
 a.equal(b.verdict,'INVALID_LABEL_KAPPA');
});

test('evaluateR923 rejects bad input and empty text',()=>{
 a.throws(()=>G.evaluateR923({schema:'other',records:[]},{documents:[]}),/R923_COMPLETE_REQUIRED/);
 a.throws(()=>G.wildnessProfile(''),/TEXT_REQUIRED/);
 a.throws(()=>G.pairSurvival('',DRAFT),/BEFORE_TEXT_REQUIRED/);
 a.throws(()=>G.cohenKappa([],[1]),/LABEL_ARRAYS_REQUIRED/);
 a.throws(()=>G.cohenKappa([1],[1,0]),/LABEL_ARRAYS_REQUIRED/);
});

test('the CLI exits with code 2 when required arguments are missing',()=>{
 const res=spawnSync(process.execPath,[require.resolve('./r933_wildness_peak_survival_v01.cjs')],{encoding:'utf8'});
 a.equal(res.status,2);
 a.ok(res.stderr.includes('usage:'));
});
