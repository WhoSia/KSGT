'use strict';
/* R9.28 flattening guard v0.1 unit tests. Synthetic fixtures only; no model call, no prose gold. */
const test=require('node:test'),a=require('node:assert/strict');
const G=require('./r928_flattening_guard_v01.cjs');

const FLAT_SLOP=[
 '이 결과는 복원 사업이 긍정적인 영향을 미쳤음을 보여주는 것으로 해석됩니다. 복원 전후의 조사는 동일한 방법으로 진행되었습니다. 그러나 여러 변수들이 완전히 통제되지 않았다는 점을 확인할 수 있습니다. 따라서 이 결과만으로는 인과효과를 확정할 수 없습니다.',
 '첫해의 강수량은 전년도보다 많았고 수온은 측정되지 않았습니다. 이러한 요인들은 종수 변화에 영향을 미쳤을 가능성이 있습니다. 상류 지점의 변화 역시 알려지지 않은 상태입니다. 그러므로 현재의 자료만으로는 효과를 단정하기 어렵습니다.',
 '주민 모니터링은 사업 이후에 새로 시작되었습니다. 관찰 기간이 충분하지 않아 장기적 경향은 아직 알려지지 않았습니다. 추가 조사가 이루어진다면 더 정확한 해석이 가능할 것입니다. 결론적으로 현재 시점에서는 충분한 근거가 부족합니다.',
].join('\n\n');

const HUMAN_RHYTHM=[
 '비가 그치자 마당의 젖은 흙에서는 오래된 나무 냄새가 천천히 올라왔다. 나는 창가에 서서 그 냄새를 오래 맡으며 잠시 눈을 감고 있었다. 그런데 이 오래된 냄새는 왜 이렇게 오랫동안 마음속에 남아 있을까?',
 '나는 처마 밑에 놓여 있던 오래된 장부를 집어 들어 첫 장을 천천히 넘겼다. 장부에는 열두 해 전 여름의 날씨와 작은 일들이 빼곡하게 적혀 있군요. 정말이지 그해는 유난히 길었다. 가장자리에 번진 잉크와 손때는 누군가 이 책을 수도 없이 되읽었고, 오래된 종이 사이사이에 남은 메모는 그때의 날씨와 마음까지도 조심스럽게 적어 두었음을 조용히 보여준다. 그러나 장부의 마지막 줄은 누군가에 의해 찢겨 나가 있어 그 내용을 끝내 확인할 수 없다.',
 '창밖의 빗소리는 어느새 잦아들었고 멀리 골목에서는 아이들이 뛰노는 웃음소리가 들려온다. 나는 읽던 장부를 조심스럽게 덮어 책상 위에 가지런히 놓았다. 다음 장에서 찢긴 줄의 행방을 확인해 주세요.',
].join('\n\n');

const META_TABLE=[
 '# 요약 표',
 '',
 '$E = mc^2$',
 '',
 '| 항목 | 값 |',
 '| --- | --- |',
 '| a | 1 |',
 '| b | 2 |',
 '',
 '짧은 메모: 결과만 적는다.',
].join('\n');

test('a flat AI-slop fixture fails the rhythm and closing-function axes',()=>{
 const r=G.analyzeFlattening(FLAT_SLOP);
 a.equal(r.schema,G.SCHEMA);
 a.equal(r.axes.sentence_length_cv.status,'FAIL');
 a.equal(r.axes.paragraph_end_function.status,'FAIL');
 a.equal(r.axes.paragraph_end_function.longestRun,3);
 a.equal(r.axes.ending_diversity.status,'WARN');
 a.equal(r.status,'FAIL');
 a.ok(r.flags.length>=3);
});

test('a rhythm-varied human fixture passes every axis',()=>{
 const r=G.analyzeFlattening(HUMAN_RHYTHM);
 a.equal(r.axes.sentence_length_cv.status,'PASS');
 a.ok(r.axes.sentence_length_cv.cv>=0.35);
 a.equal(r.axes.paragraph_length_cv.status,'PASS');
 a.equal(r.axes.short_long_contrast.status,'PASS');
 a.equal(r.axes.paragraph_end_function.status,'PASS');
 a.equal(r.axes.ending_diversity.status,'PASS');
 a.equal(r.status,'PASS',JSON.stringify(r.flags));
 a.deepEqual(r.flags,[]);
});

test('short formula, table and meta text raises no flag',()=>{
 const r=G.analyzeFlattening(META_TABLE);
 a.equal(r.status,'PASS',JSON.stringify(r.flags));
 a.equal(r.axes.sentence_length_cv.status,'NOT_APPLICABLE');
 a.equal(r.axes.paragraph_length_cv.status,'NOT_APPLICABLE');
 a.equal(r.axes.paragraph_end_function.status,'NOT_APPLICABLE');
 a.deepEqual(r.flags,[]);
});

test('there is no single composite score field anywhere in the report',()=>{
 const r=G.analyzeFlattening(HUMAN_RHYTHM);
 const keys=JSON.stringify(Object.keys(r)).toLowerCase();
 a.equal(keys.includes('score'),false);
 for(const axis of Object.values(r.axes))a.equal(Object.keys(axis).some(k=>/score/i.test(k)),false);
});

test('ending types separate formal, polite, past, present, predicate and question forms',()=>{
 a.equal(G.endingType('조사는 동일하게 진행되었습니다.'),'NIDA');
 a.equal(G.endingType('날씨가 적혀 있군요.'),'YO');
 a.equal(G.endingType('그해 여름은 길었다.'),'PAST');
 a.equal(G.endingType('그는 책을 읽는다.'),'PRES');
 a.equal(G.endingType('이것은 오래된 기록이다.'),'PRED');
 a.equal(G.endingType('비가 그칠 기미가 보이나요?'),'QUESTION');
});

test('closing function classifies limitation, action, result, interpretation and question endings',()=>{
 a.equal(G.closingFunction('따라서 이 결과만으로는 인과효과를 확정할 수 없습니다.'),'LIMITATION');
 a.equal(G.closingFunction('행사 당일에는 신청자에게 명찰이 제공됩니다.'),'RESULT');
 a.equal(G.closingFunction('최신 정보를 확인하시기 바랍니다.'),'ACTION');
 a.equal(G.closingFunction('잠시 멈춘 순간이었을 뿐이다.'),'INTERPRETATION');
 a.equal(G.closingFunction('그런데 비가 그칠 기미가 보이나요?'),'QUESTION');
});

test('compression boundary holds exactly at 0.60 warn and 0.50 fail',()=>{
 const before='가'.repeat(100);
 const at60=G.compressionBoundary(before,'나'.repeat(60));
 a.deepEqual([at60.ratio,at60.status,at60.code],[0.6,'PASS',null]);
 const under60=G.compressionBoundary(before,'나'.repeat(59));
 a.deepEqual([under60.ratio,under60.status,under60.code],[0.59,'WARN','COMPRESSION_BELOW_0_60']);
 const at50=G.compressionBoundary(before,'나'.repeat(50));
 a.deepEqual([at50.ratio,at50.status],[0.5,'WARN']);
 const under50=G.compressionBoundary(before,'나'.repeat(49));
 a.deepEqual([under50.ratio,under50.status,under50.code],[0.49,'FAIL','COMPRESSION_BELOW_0_50']);
});

test('compression boundary reports deleted sentences from an edited revision',()=>{
 const before='첫 문장이다. 둘째 문장이다. 셋째 문장이다. 넷째 문장이다.';
 const after='첫 문장이다. 셋째 문장이다.';
 const c=G.compressionBoundary(before,after);
 a.equal(c.beforeSentences,4);
 a.equal(c.afterSentences,2);
 a.equal(c.deletedSentences,2);
 a.equal(c.deletedChars,before.length-after.length);
});

test('an English document skips Korean-only axes but still measures sentence CV',()=>{
 const en='The corridor lamp hummed above the locked archive door while the rain kept falling outside. Mira counted the keys twice. "Take the silver one," she said. The door closed behind them with a dry click and the hallway went quiet again for a long moment. Nobody spoke until the stairs.'
  .replace(/"Take the silver one," she said\./,'Take the silver one, she said.');
 const r=G.analyzeFlattening(en);
 a.equal(r.language,'en');
 a.equal(r.axes.sentence_length_cv.status,'PASS');
 a.equal(r.axes.paragraph_end_function.status,'NOT_APPLICABLE');
 a.equal(r.axes.ending_diversity.status,'NOT_APPLICABLE');
});

test('rescoreR923 rejects a non-R9.23 document and never copies raw text',()=>{
 a.throws(()=>G.rescoreR923({schema:'other',records:[]}),/R923_COMPLETE_REQUIRED/);
 const complete={schema:'ksgt.r923.real-groq-pipeline.v1',model:'mock',records:[{sourceWork:'W',draft:{text:HUMAN_RHYTHM},
  generic:{text:FLAT_SLOP},contextual:{text:HUMAN_RHYTHM}}]};
 const r=G.rescoreR923(complete);
 a.equal(r.schema,G.AGGREGATE_SCHEMA);
 a.equal(r.documentCount,3);
 a.equal(r.rawTextIncluded,false);
 a.equal(r.newModelCalls,0);
 const text=JSON.stringify(r);
 a.equal(text.includes('젖은 흙에서는'),false);
 a.equal(text.includes('이 결과는 복원 사업이'),false);
 a.deepEqual(r.documents.map(d=>d.stage),['draft','generic_revision','contextual_revision']);
 a.equal(r.documents[0].flattening.axes.compression_boundary,undefined);
 a.equal(r.documents[1].flattening.axes.compression_boundary.beforeChars,HUMAN_RHYTHM.length);
 a.equal(r.documents[1].flattening.axes.compression_boundary.ratio,G.compressionBoundary(HUMAN_RHYTHM,FLAT_SLOP).ratio);
 a.equal(r.documents[2].flattening.axes.compression_boundary.ratio,G.compressionBoundary(HUMAN_RHYTHM,HUMAN_RHYTHM).ratio);
});

test('empty or non-string input raises explicit error codes',()=>{
 a.throws(()=>G.analyzeFlattening(''),/TEXT_REQUIRED/);
 a.throws(()=>G.analyzeFlattening(null),/TEXT_REQUIRED/);
 a.throws(()=>G.compressionBoundary('x',null),/BEFORE_AND_AFTER_REQUIRED/);
});
