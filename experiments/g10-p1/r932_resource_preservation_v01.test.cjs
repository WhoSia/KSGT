'use strict';
/* R9.32 Resource Preservation v0.1 unit tests. Synthetic fixtures only; no model call. */
const test=require('node:test'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const G=require('./r932_resource_preservation_v01.cjs');

const BEFORE='차분한 오후에 그 소녀는 작은 책을 읽었다.';
const AFTER='그 소녀는 책을 읽었다.';

test('the colour lexicon catches a colour word and skips an ordinary noun',()=>{
 const r=G.resourceTypes('붉은 노을이 번졌다. 바람이 불었다.');
 a.ok(r.color.includes('붉'));
 a.equal(r.typeCounts.color,1);
 a.equal(r.mimetic.length,0);
});

test('the mimetic lexicon catches an onomatopoeia',()=>{
 const r=G.resourceTypes('빗방울이 톡톡 떨어졌다. 창밖은 조용했다.');
 a.ok(r.mimetic.includes('톡톡'));
 a.equal(r.typeCounts.mimetic,1);
});

test('the adnominal detector counts determiners, genitive forms and adnominal forms',()=>{
 const r=G.resourceTypes(BEFORE);
 a.ok(r.adnominal.includes('차분한'));
 a.ok(r.adnominal.includes('그'));
 a.ok(r.adnominal.includes('작은'));
 a.equal(r.typeCounts.adnominal,3);
 const gen=G.resourceTypes('그날의 빗소리와 사람의 발걸음, 거의 다 왔다.');
 a.ok(gen.adnominal.includes('그날의'));
 a.ok(gen.adnominal.includes('사람의'));
 a.equal(gen.adnominal.includes('거의'),false);
});

test('endingType separates formal polite, past, present, question and copula forms',()=>{
 a.equal(G.endingType('조사는 동일하게 진행되었습니다.'),'습니다');
 a.equal(G.endingType('그해 여름은 길었다.'),'PAST');
 a.equal(G.endingType('그는 책을 읽는다.'),'다');
 a.equal(G.endingType('비가 그칠까?'),'까');
 a.equal(G.endingType('이것은 오래된 기록이다.'),'이다');
 a.equal(G.endingType('날씨가 참 좋군요.'),'요');
});

test('preservation gives after over before types and a loss rate',()=>{
 const p=G.preservation(BEFORE,AFTER);
 a.equal(p.categories.adnominal.beforeTypes,3);
 a.equal(p.categories.adnominal.afterTypes,1);
 a.equal(p.categories.adnominal.preservation,0.3333);
 a.equal(p.categories.adnominal.lossRate,0.6667);
 a.deepEqual(p.categories.adnominal.lost.sort(),['작은','차분한'].sort());
 a.equal(p.categories.adnominal.added.length,0);
});

test('a category absent before the edit reports a null preservation rate',()=>{
 const p=G.preservation('바람이 불었다. 구름이 흘렀다.','바람이 불었다. 구름이 흘렀다.');
 a.equal(p.categories.color.preservation,null);
 a.equal(p.categories.mimetic.preservation,null);
 a.deepEqual(p.activeCategories,['ending']);
});

test('preservation rejects empty input',()=>{
 a.throws(()=>G.preservation('',AFTER),/BEFORE_TEXT_REQUIRED/);
 a.throws(()=>G.preservation(BEFORE,''),/AFTER_TEXT_REQUIRED/);
 a.throws(()=>G.resourceTypes(''),/TEXT_REQUIRED/);
});

test('evaluatePilot pools types and treats a net loss below five percent as no signal',()=>{
 const same=G.evaluatePilot([{id:'P1',beforeText:BEFORE,afterText:BEFORE}]);
 a.equal(same.netLossRate,0);
 a.equal(same.falsified,true);
 a.equal(same.verdict,'REJECTED');
 const lost=G.evaluatePilot([{id:'P1',beforeText:BEFORE,afterText:AFTER}]);
 a.ok(lost.netLossRate>=0.05);
 a.equal(lost.falsified,false);
 a.equal(lost.verdict,'NOT_REJECTED');
});

test('evaluatePilot invalidates the pilot when lexicon recall is below 0.80',()=>{
 const pairs=[{id:'P1',beforeText:BEFORE,afterText:AFTER}];
 const good=G.evaluatePilot(pairs,{items:[{id:'P1',category:'adnominal',type:'차분한'},{id:'P1',category:'adnominal',type:'그'}]});
 a.equal(good.recall.recall,1);
 a.equal(good.recall.valid,true);
 const bad=G.evaluatePilot(pairs,{items:[{id:'P1',category:'adnominal',type:'없는말'},{id:'P1',category:'adnominal',type:'또없는말'},{id:'P1',category:'adnominal',type:'차분한'}]});
 a.equal(bad.recall.recall,0.3333);
 a.equal(bad.valid,false);
 a.equal(bad.verdict,'INVALID_LEXICON_RECALL');
});

test('evaluatePilot reports lost types and never copies raw text',()=>{
 const r=G.evaluatePilot([{id:'P1',beforeText:BEFORE,afterText:AFTER}]);
 a.ok(r.lostTypes.some(x=>x.type==='차분한'));
 a.equal(JSON.stringify(r).includes('차분한 오후에'),false);
 a.equal(r.rawTextIncluded,false);
 a.equal(r.newModelCalls,0);
 a.throws(()=>G.evaluatePilot(null),/PAIRS_REQUIRED/);
});

test('the CLI exits with code 2 when required arguments are missing',()=>{
 const res=spawnSync(process.execPath,[require.resolve('./r932_resource_preservation_v01.cjs')],{encoding:'utf8'});
 a.equal(res.status,2);
 a.ok(res.stderr.includes('usage:'));
});
