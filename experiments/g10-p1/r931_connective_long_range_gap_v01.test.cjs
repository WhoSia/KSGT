'use strict';
/* R9.31 Connective Long-Range Gap v0.1 unit tests. Synthetic fixtures only; no model call. */
const test=require('node:test'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const G=require('./r931_connective_long_range_gap_v01.cjs');

const ADJACENT='따라서 하나다. 둘째다. 셋째다.\n\n따라서 넷째다.';
const FAR_APART='첫째다. 따라서 하나다.\n\n둘째다. 셋째다.\n\n넷째다. 따라서 둘이다.';
const TWO_OPENINGS='따라서 하나다. 둘째다.\n\n또한 셋째다. 넷째다.';
const THREE_SAME_OPENINGS='따라서 하나다. 둘째다.\n\n따라서 셋째다.\n\n따라서 넷째다.';

test('the module carries the same 18 connective keys as slop_gate v1.1.0',()=>{
 a.equal(G.CONNECTIVES.length,18);
 a.deepEqual(G.CONNECTIVES.map(c=>c[0]),['그러나','그런데','따라서','또한','그리고','반면','한편','즉','특히','결국','나아가',
  '예컨대','이처럼','그래서','먼저','다음으로','무엇보다','마지막으로']);
});

test('analyzeConnectiveGaps counts connectives and distinct types per document',()=>{
 const r=G.analyzeConnectiveGaps('따라서 우리는 간다. 또한 그들은 온다.');
 a.equal(r.distinctConnectives,2);
 a.equal(r.perConnective['따라서'].count,1);
 a.equal(r.perConnective['또한'].count,1);
 a.equal(r.sentenceCount,2);
 a.equal(r.paragraphCount,1);
});

test('sentence gap and paragraph gap are measured between repeated occurrences',()=>{
 const r=G.analyzeConnectiveGaps(ADJACENT);
 const c=r.perConnective['따라서'];
 a.equal(c.count,2);
 a.equal(c.minSentenceGap,2);
 a.equal(c.minParagraphGap,1);
 a.equal(c.paragraphInitialCount,2);
});

test('a connective repeated in adjacent paragraphs raises the long-gap and opening warnings',()=>{
 const r=G.analyzeConnectiveGaps(ADJACENT);
 a.ok(r.warnings.some(w=>w.rule==='flat_connective_long_gap'&&w.key==='따라서'));
 a.ok(r.warnings.some(w=>w.rule==='flat_paragraph_opening_repeat'&&w.key==='따라서'));
 a.ok(r.warningCount>=2);
});

test('a connective repeated two paragraphs apart without opening repeats raises no warning',()=>{
 const r=G.analyzeConnectiveGaps(FAR_APART);
 const c=r.perConnective['따라서'];
 a.equal(c.count,2);
 a.equal(c.minParagraphGap,2);
 a.equal(c.paragraphInitialCount,0);
 a.equal(r.warnings.filter(w=>w.key==='따라서').length,0);
});

test('this module warns on an adjacent-paragraph repeat that the slop_gate short-gap rule misses',()=>{
 const r=G.analyzeConnectiveGaps(ADJACENT);
 const c=r.perConnective['따라서'];
 const slopGateWouldWarn=c.count>=3&&c.minSentenceGap<=1;
 a.equal(slopGateWouldWarn,false);
 a.equal(r.warnings.some(w=>w.rule==='flat_connective_long_gap'),true);
});

test('transition diversity is the share of distinct connectives among paragraph openings',()=>{
 const r=G.analyzeConnectiveGaps(TWO_OPENINGS);
 a.equal(r.transitionDiversity.openingParagraphsWithConnective,2);
 a.equal(r.transitionDiversity.distinctOpeningConnectives,2);
 a.equal(r.transitionDiversity.ratio,1);
 const low=G.analyzeConnectiveGaps(THREE_SAME_OPENINGS);
 a.equal(low.transitionDiversity.ratio,0.3333);
 a.ok(low.warnings.some(w=>w.rule==='flat_transition_diversity_low'));
});

test('repeatedMinSentenceGap is null when no connective repeats',()=>{
 const r=G.analyzeConnectiveGaps('따라서 하나다. 또한 둘째다.');
 a.equal(r.repeatedMinSentenceGap,null);
 a.equal(r.warningCount,0);
});

test('analyzeConnectiveGaps rejects empty input',()=>{
 a.throws(()=>G.analyzeConnectiveGaps(''),/TEXT_REQUIRED/);
 a.throws(()=>G.analyzeConnectiveGaps(null),/TEXT_REQUIRED/);
});

test('evaluateDocs flags zero warnings across the sample as falsification',()=>{
 const r=G.evaluateDocs([{id:'A',text:'따라서 하나다. 또한 둘째다.',r928Status:'FAIL'},
  {id:'B',text:'평범한 문장이다. 또 다른 문장이다.',r928Status:'WARN'}]);
 a.equal(r.warningsTotal,0);
 a.equal(r.overlapByNoWarnings,true);
 a.equal(r.falsified,true);
 a.equal(r.falsifiedBy,'ZERO_WARNINGS');
});

test('evaluateDocs compares FAIL WARN and PASS repeated gaps within one sentence',()=>{
 const failDoc={id:'F',text:'가다. 나다. 따라서 다다.\n\n라다. 마다. 따라서 바다.',r928Status:'FAIL'};
 const passDoc={id:'P',text:'따라서 하나다. 둘째다.\n\n셋째다. 넷째다.\n\n다섯째다. 따라서 여섯째다.',r928Status:'PASS'};
 const r=G.evaluateDocs([failDoc,passDoc]);
 a.equal(r.fwMeanRepeatedSentenceGap,2);
 a.equal(r.passMeanRepeatedSentenceGap,4);
 a.equal(r.overlapByGap,false);
 a.equal(r.falsified,false);
 a.equal(r.verdict,'NOT_REJECTED');
 const closer={id:'P2',text:'따라서 하나다. 둘째다.\n\n셋째다. 넷째다.\n\n따라서 다섯째다. 여섯째다. 일곱째다.',r928Status:'PASS'};
 const r2=G.evaluateDocs([failDoc,closer]);
 a.equal(r2.passMeanRepeatedSentenceGap,3);
 a.equal(r2.overlapByGap,true);
 a.equal(r2.falsified,true);
});

test('evaluateDocs notes a missing R9.28 PASS group',()=>{
 const r=G.evaluateDocs([{id:'A',text:ADJACENT,r928Status:'FAIL'},{id:'B',text:'아무 문장이다.',r928Status:'WARN'}]);
 a.equal(r.passGroupSize,0);
 a.equal(r.falsificationNote,'NO_R928_PASS_DOC_IN_SAMPLE');
 a.equal(r.falsified,false);
});

test('the CLI exits with code 2 when required arguments are missing',()=>{
 const res=spawnSync(process.execPath,[require.resolve('./r931_connective_long_range_gap_v01.cjs')],{encoding:'utf8'});
 a.equal(res.status,2);
 a.ok(res.stderr.includes('usage:'));
});
