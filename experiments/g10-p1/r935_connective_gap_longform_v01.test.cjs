'use strict';
// R9.35 tests. Every Korean text below is a SYNTHETIC fixture written for these tests;
// none is a sample from a real author and none counts toward the R9.35 verdict.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const m=require('./r935_connective_gap_longform_v01.cjs');

const P=s=>s; // readability marker for paragraph strings
const FILL='골목 끝의 가게는 오후 내내 문을 열어 두었고 손님은 거의 오지 않았다.';
const plainParas=k=>Array.from({length:k},(_,i)=>P(`${i+1}번째 문단에서 ${FILL} 주인은 계산대 뒤에서 장부를 넘겼다.`)).join('\n\n');

// SYNTHETIC shorts-script style: fragments, a quoted fragment, adjacent-paragraph connective repeat.
const SHORTS=[
 '새벽 네 시의 편의점. 형광등 아래 빈 진열대와 졸린 점원 한 명이 화면을 가득 채우고, 냉장고 모터 소리만 길게 이어진다.',
 '그런데 문이 열린다. 비에 흠뻑 젖은 남자가 우산도 없이 들어와 계산대 앞에 말없이 서서 점원을 오래 바라본다.',
 '그런데 남자는 아무것도 사지 않는다. 외투 주머니에서 낡고 구겨진 영수증 한 장을 꺼내 계산대 위에 조심스레 내민다.',
 '“삼 년 전 그 우산.” 점원은 영수증에 찍힌 날짜와 시각을 한참 들여다보다가 남자의 젖은 어깨로 눈을 옮긴다.',
 '같은 시각, 같은 계산대. 점원은 대답 대신 고개를 천천히 끄덕이고, 진열대 아래에서 접힌 우산 하나를 꺼내 놓는다.',
].join('\n\n');

test('eligibility needs five prose paragraphs in Korean',()=>{
 assert.equal(m.eligibility(plainParas(3)).reason,'TOO_FEW_PARAGRAPHS');
 assert.equal(m.eligibility(plainParas(5)).eligible,true);
 const en=Array.from({length:6},()=>'The shop stayed open all afternoon and almost nobody came in to buy anything at all.').join('\n\n');
 assert.equal(m.eligibility(en).reason,'NOT_KO');
 assert.equal(m.eligibility('  ').reason,'EMPTY');
});

test('tables, headings and short paragraphs do not count as prose paragraphs',()=>{
 const doc=['# 제목','| 열 | 값 |\n|---|---|\n| 가 | 1 |','짧은 문단이다.',plainParas(4)].join('\n\n');
 assert.equal(m.proseParagraphs(doc).length,4);
 assert.equal(m.eligibility(doc).eligible,false);
});

test('short rule restated from r931 header: count 3 with gap <= 1, or three openings',()=>{
 assert.equal(m.shortRuleWarns({a:{count:3,minSentenceGap:1,paragraphInitialCount:0}}),true);
 assert.equal(m.shortRuleWarns({a:{count:3,minSentenceGap:2,paragraphInitialCount:0}}),false);
 assert.equal(m.shortRuleWarns({a:{count:2,minSentenceGap:0,paragraphInitialCount:0}}),false);
 assert.equal(m.shortRuleWarns({a:{count:3,minSentenceGap:5,paragraphInitialCount:3}}),true);
});

test('SYNTHETIC shorts script: r931 warns on an adjacent-paragraph repeat the short rule misses',()=>{
 const r=m.measureDoc('synthetic-shorts',SHORTS);
 assert.equal(r.proseParagraphs,5);
 assert.equal(r.connective.warnedR931,true);
 assert.equal(r.connective.warnedShortRule,false);
 assert.ok(r.connective.warnings.some(w=>w.key==='그런데'));
});

test('SYNTHETIC shorts script: fragment family fires and splits quoted from narration',()=>{
 const r=m.measureDoc('synthetic-shorts',SHORTS);
 assert.ok(r.fragment.count>=3,`fragments ${r.fragment.count}`);
 assert.equal(r.fragment.inQuote,1);
 assert.equal(r.fragment.inQuote+r.fragment.outsideQuote,r.fragment.count);
 assert.ok(r.fragment.share>0&&r.fragment.share<1);
});

test('plain declarative synthetic prose yields no fragment and no connective warning',()=>{
 const r=m.measureDoc('plain',plainParas(6));
 assert.equal(r.fragment.count,0);
 assert.equal(r.connective.warningCount,0);
 assert.equal(r.fragment.jaccardWithLengthTop20,0);
});

test('jaccard, pearson and median edge cases',()=>{
 assert.equal(m.jaccard(new Set(),new Set()),null);
 assert.equal(m.jaccard(new Set([1,2]),new Set([2,3])),1/3);
 assert.equal(m.pearson([1,2,3],[2,4,6]),1);
 assert.equal(m.pearson([1,1,1],[1,2,3]),null);
 assert.equal(m.pearson([1,2],[1,2]),null);
 assert.equal(m.median([3,null,1,2]),2);
 assert.equal(m.median([4,1,2,3]),2.5);
 assert.equal(m.median([null]),null);
});

test('audit sample is deterministic, sized min(k, n) and seed-sensitive',()=>{
 const keys=Array.from({length:50},(_,i)=>`d#${String(i).padStart(5,'0')}`);
 const a=m.auditSample(keys),b=m.auditSample([...keys].reverse());
 assert.deepEqual(a,b);
 assert.equal(a.length,30);
 assert.equal(new Set(a).size,30);
 assert.notDeepEqual(m.auditSample(keys,30,1),a);
 assert.equal(m.auditSample(keys.slice(0,4)).length,4);
});
