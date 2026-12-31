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

const row=(id,o={})=>({id,sentenceCount:o.s??20,connective:{warnedR931:!!o.w,warnedShortRule:!!o.sr,warningCount:o.wc??(o.w?1:0),
 warningsPer100Sentences:0},fragment:{count:o.f??0,share:o.fs??0,jaccardWithLengthTop20:o.j??0,inQuote:0,inversionCount:0,indices:[]}});

test('F1 silent and G1 silent fire on an all-quiet sample',()=>{
 const e=m.evaluate([row('a'),row('b'),row('c')]);
 assert.equal(e.connective.verdict,'REJECTED_SILENT');
 assert.equal(e.fragment.verdict,'REJECTED_SILENT');
});

test('F2 saturated, F3 length proxy and F4 short-rule duplicate',()=>{
 const sat=m.evaluate(Array.from({length:10},(_,i)=>row(`d${i}`,{w:true,sr:false,wc:1,s:20+(i%3)})));
 assert.equal(sat.connective.F2_saturated,true);
 const len=m.evaluate([row('a',{w:true,wc:1,s:10}),row('b',{w:true,wc:2,s:20}),row('c',{w:true,wc:3,s:30}),row('d',{s:4}),row('e',{s:2})]);
 assert.equal(len.connective.F3_lengthProxy,true);
 const dup=m.evaluate([row('a',{w:true,sr:true,wc:2,s:30}),row('b',{s:31}),row('c',{s:12}),row('d',{s:50})]);
 assert.equal(dup.connective.F4_shortRuleDuplicate,true);
 assert.equal(dup.connective.addedByR931Count,0);
});

test('G2 saturated, G3 duplicate, pending audit and V1 invalid',()=>{
 assert.equal(m.evaluate([row('a',{f:5,fs:0.6}),row('b',{f:5,fs:0.7})]).fragment.G2_saturated,true);
 assert.equal(m.evaluate([row('a',{f:2,fs:0.1,j:0.95}),row('b',{f:2,fs:0.1,j:0.92})]).fragment.G3_duplicate,true);
 const live=[row('a',{f:2,fs:0.1,j:0.2}),row('b',{f:1,fs:0.05,j:0.1})];
 assert.equal(m.evaluate(live).fragment.verdict,'PENDING_AUDIT');
 const bad={k1:'ARTIFACT',k2:'ARTIFACT',k3:'FRAGMENT'};
 assert.equal(m.evaluate(live,bad).fragment.verdict,'INVALID');
 const good={k1:'FRAGMENT',k2:'FRAGMENT',k3:'ARTIFACT'};
 assert.equal(m.evaluate(live,good).fragment.verdict,'NOT_REJECTED');
 assert.throws(()=>m.evaluate(live,{k1:'MAYBE'}),/AUDIT_LABEL_VALUES/);
});

test('evaluate output carries no prose and no sentence indices',()=>{
 const e=m.evaluate([m.measureDoc('synthetic-shorts',SHORTS),m.measureDoc('plain',plainParas(6))]);
 assert.equal(e.rawTextIncluded,false);
 assert.equal(e.newModelCalls,0);
 const s=JSON.stringify(e);
 assert.ok(!s.includes('편의점'));
 assert.ok(e.docs.every(d=>d.fragment.indices===undefined));
});

test('runCorpus skips ineligible files and the R9.35 report itself',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'r935-'));
 try{
  fs.mkdirSync(path.join(root,'experiments','x'),{recursive:true});
  fs.writeFileSync(path.join(root,'experiments','x','long.md'),SHORTS);
  fs.writeFileSync(path.join(root,'experiments','x','short.md'),plainParas(2));
  fs.writeFileSync(path.join(root,'experiments','x','R9_35_CONNECTIVE_GAP_LONGFORM_20261231.md'),plainParas(8));
  const files=m.listMarkdown(root);
  assert.deepEqual(files,[path.join('experiments','x','long.md'),path.join('experiments','x','short.md')]);
  const {rows,skipped,fragmentKeys}=m.runCorpus(root,files);
  assert.equal(rows.length,1);
  assert.equal(skipped.TOO_FEW_PARAGRAPHS,1);
  assert.equal(fragmentKeys.length,rows[0].fragment.count);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('EXPLORATORY language rule: r931 calls a 90% Hangul text mixed, hangul-majority calls it ko',()=>{
 const t='가'.repeat(90)+'a'.repeat(10);
 assert.equal(m.languageOf(t),'mixed');
 assert.equal(m.languageOf(t,'hangul-majority'),'ko');
 assert.equal(m.languageOf('가'.repeat(40)+'a'.repeat(60),'hangul-majority'),'en');
 assert.throws(()=>m.languageOf(t,'other'),/LANG_RULE/);
});

test('EXPLORATORY inline-code mask keeps file names from splitting sentences',()=>{
 const t='결과는 `KSGT_L01_RESULTS.json` 파일에 남겼다.';
 assert.equal(m.maskInlineCode(t),'결과는 코드 파일에 남겼다.');
 assert.equal(require('./r931_connective_long_range_gap_v01.cjs').splitSentences(m.maskInlineCode(t)).length,1);
});

test('an empty sample gets NO_ELIGIBLE_DOCS on both measures',()=>{
 const e=m.evaluate([]);
 assert.equal(e.connective.verdict,'NO_ELIGIBLE_DOCS');
 assert.equal(e.fragment.verdict,'NO_ELIGIBLE_DOCS');
});
