'use strict';
/* R9.29 Peak Preservation Guard v0.1 unit tests. Synthetic fixtures only; no model call, no prose gold. */
const test=require('node:test'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const G=require('./r929_peak_preservation_guard_v01.cjs');

const NO_HAPAX_PARA='아침 바람. 아침 바람 구름 나무 강물. 저녁 구름 나무. 저녁 강물. 아침 구름.';
const DRAFT='아침 바람이 불었다. 저녁 구름이 흘렀다.';
const EDIT='아침 바람이 불었다. 저녁 하늘이 맑았다.';
const AGG=(statuses)=>statuses.map(([sourceWork,stage,status])=>({sourceWork,stage,flattening:{status}}));
const COMPLETE={schema:'ksgt.r923.real-groq-pipeline.v1',model:'mock',records:[
 {sourceWork:'W1',draft:{text:DRAFT},generic:{text:EDIT},contextual:{text:DRAFT}},
 {sourceWork:'W2',draft:{text:DRAFT},generic:{text:DRAFT},contextual:{text:EDIT}},
 {sourceWork:'W3',draft:{text:DRAFT},generic:{text:EDIT},contextual:{text:DRAFT}}]};
const STATUSES=[['W1','generic_revision','FAIL'],['W1','contextual_revision','WARN'],['W2','generic_revision','WARN'],
 ['W2','contextual_revision','FAIL'],['W3','generic_revision','FAIL'],['W3','contextual_revision','WARN']];

test('length_top20 flags only the paragraph top 20 percent sentences',()=>{
 const r=G.peakLabels(NO_HAPAX_PARA);
 a.equal(r.sentenceCount,5);
 a.deepEqual(r.peaks,[1]);
 a.equal(r.familyCounts.length_top20,1);
 a.equal(r.familyCounts.hapax_content,0);
 a.equal(r.familyCounts.speaker_marker,0);
});

test('hapax_content flags a sentence carrying a document-once content word',()=>{
 const r0=G.peakLabels('아침 바람이 불었다. 아침 바람이 불었다.');
 a.equal(r0.familyCounts.hapax_content,0);
 const r=G.peakLabels('아침 바람이 불었다. 아침 바람이 오늘 불었다.');
 a.equal(r.sentences[0].families.includes('hapax_content'),false);
 a.equal(r.sentences[1].families.includes('hapax_content'),true);
 a.ok(r.hapaxSentenceShare>0);
});

test('speaker_marker flags a quotation and a speech verb sentence',()=>{
 const quoted=G.peakLabels('“다음 주에 보자.”\n\n창밖에는 비가 내렸다.');
 a.equal(quoted.sentences[0].families.includes('speaker_marker'),true);
 a.equal(quoted.sentences[1].families.includes('speaker_marker'),false);
 const verb=G.peakLabels('그는 조용히 말했다. 창밖에는 비가 내렸다.');
 a.equal(verb.sentences[0].families.includes('speaker_marker'),true);
 a.equal(verb.sentences[1].families.includes('speaker_marker'),false);
});

test('peakLabels reports the union of families and no composite score field',()=>{
 const r=G.peakLabels(NO_HAPAX_PARA);
 a.equal(r.schema,G.SCHEMA);
 a.equal(r.peakCount,r.peaks.length);
 const keys=JSON.stringify(Object.keys(r)).toLowerCase();
 a.equal(keys.includes('score'),false);
 const pair=G.pairPeaks(NO_HAPAX_PARA,NO_HAPAX_PARA);
 a.equal(JSON.stringify(Object.keys(pair)).toLowerCase().includes('score'),false);
});

test('containment is content-word overlap and survival holds at the 0.60 boundary',()=>{
 a.equal(G.containment(new Set(['가나','다라']),new Set(['가나','다라','마바'])),1);
 a.equal(G.containment(new Set(['가나','다라']),new Set(['가나'])),0.5);
 const labels={sentences:[{index:0,isPeak:true,families:['length_top20'],contentWords:['가나','다라','마바','바사','아자']}]};
 const at=G.survivalOf(labels,'가나 다라 마바.');
 a.equal(at.survivedCount,1);
 a.equal(at.outcome[0].bestContainment,0.6);
 a.equal(at.outcome[0].survived,true);
 const under=G.survivalOf(labels,'가나 다라.');
 a.equal(under.peakSurvivalRate,0);
 a.equal(under.survivedCount,0);
 a.equal(under.outcome[0].bestContainment,0.4);
});

test('pairPeaks keeps every peak when the edit repeats the draft',()=>{
 const p=G.pairPeaks(DRAFT,DRAFT);
 a.equal(p.draftPeakCount,2);
 a.equal(p.survivedCount,2);
 a.equal(p.peakSurvivalRate,1);
});

test('pairPeaks drops a peak that the edit deleted',()=>{
 const p=G.pairPeaks(NO_HAPAX_PARA,'저녁 하늘 바다.');
 a.equal(p.draftPeakCount,1);
 a.equal(p.survivedCount,0);
 a.equal(p.peakSurvivalRate,0);
});

test('evaluateR923 groups six pairs by R9.28 status and reports the FAIL minus WARN difference',()=>{
 const r=G.evaluateR923(COMPLETE,{documents:AGG(STATUSES)});
 a.equal(r.schema,G.EVAL_SCHEMA);
 a.equal(r.pairs.length,6);
 a.deepEqual(r.pairs.map(p=>p.r928Status),['FAIL','WARN','WARN','FAIL','FAIL','WARN']);
 a.equal(r.failMean,0.5);
 a.equal(r.warnMean,1);
 a.equal(r.difference,-0.5);
 a.equal(r.falsified,false);
 a.equal(r.verdict,'NOT_REJECTED');
 a.equal(r.newModelCalls,0);
 a.equal(r.rawTextIncluded,false);
});

test('falsification fires when all six pairs are at least 0.90',()=>{
 const pairs=Array.from({length:6},()=>({r928Status:'FAIL',peakSurvivalRate:0.95}));
 const s=G.summarizePairs(pairs);
 a.equal(s.allAtLeast,true);
 a.equal(s.falsified,true);
 a.equal(s.falsifiedBy,'ALL_PAIRS_AT_LEAST_0_90');
});

test('falsification fires when the FAIL minus WARN difference is zero',()=>{
 const pairs=[...Array.from({length:3},()=>({r928Status:'FAIL',peakSurvivalRate:0.5})),
  ...Array.from({length:3},()=>({r928Status:'WARN',peakSurvivalRate:0.5}))];
 const s=G.summarizePairs(pairs);
 a.equal(s.allAtLeast,false);
 a.equal(s.difference,0);
 a.equal(s.falsified,true);
 a.equal(s.falsifiedBy,'FAIL_WARN_DIFFERENCE_ZERO');
});

test('manual agreement below 0.70 invalidates the rule',()=>{
 const rule=G.peakLabels(NO_HAPAX_PARA);
 const good=G.manualAgreement({docs:[{sourceWork:'W',stage:'draft',peakIndices:[1]}]},{'W::draft':rule});
 a.equal(good.agreement,1);
 a.equal(good.valid,true);
 const empty=G.manualAgreement({docs:[{sourceWork:'W',stage:'draft',peakIndices:[]}]},{'W::draft':rule});
 a.equal(empty.agreement,0.8);
 a.equal(empty.valid,true);
 const bad=G.manualAgreement({docs:[{sourceWork:'W',stage:'draft',peakIndices:[3]}]},{'W::draft':rule});
 a.equal(bad.agreement,0.6);
 a.equal(bad.valid,false);
});

test('evaluateR923 rejects a non-R9.23 input and never copies raw text into the result',()=>{
 a.throws(()=>G.evaluateR923({schema:'other',records:[]},{documents:[]}),/R923_COMPLETE_REQUIRED/);
 a.throws(()=>G.evaluateR923(COMPLETE,{}),/R928_AGGREGATE_REQUIRED/);
 const r=G.evaluateR923(COMPLETE,{documents:AGG(STATUSES)});
 const text=JSON.stringify(r);
 a.equal(text.includes('아침 바람이 불었다'),false);
 a.equal(text.includes('저녁 하늘이 맑았다'),false);
 a.equal(r.pairs[0].draftTextSha256.length,64);
});

test('the CLI exits with code 2 when required arguments are missing',()=>{
 const res=spawnSync(process.execPath,[require.resolve('./r929_peak_preservation_guard_v01.cjs')],{encoding:'utf8'});
 a.equal(res.status,2);
 a.ok(res.stderr.includes('usage:'));
});

test('empty input raises explicit error codes',()=>{
 a.throws(()=>G.peakLabels(''),/TEXT_REQUIRED/);
 a.throws(()=>G.pairPeaks('',DRAFT),/BEFORE_TEXT_REQUIRED/);
 a.throws(()=>G.pairPeaks(DRAFT,''),/AFTER_TEXT_REQUIRED/);
 a.throws(()=>G.manualAgreement({docs:[{sourceWork:'X',stage:'draft',peakIndices:[0]}]},{'W::draft':G.peakLabels(DRAFT)}),/RULE_LABELS_MISSING/);
});
