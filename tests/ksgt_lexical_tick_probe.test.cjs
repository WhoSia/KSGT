'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {analyzeLexicalTicks, T02, TOPIC: TOPIC_RULE} = require('../tools/ksgt_lexical_tick_probe.cjs');
const r929 = require('../experiments/g10-p1/r929_peak_preservation_guard_v01.cjs');
// Fixtures are authored synthetic Korean prose; no corpus text is read.
const TICK = '모델이 정확했다. 모델이 빨랐다. 모델이 안정적이었다. 모델이 저렴했다. 모델이 다시 확인되었다.';
const TOPIC = ['조선업은 거제 경제의 중심 산업이다. 오래전부터 마을의 일자리가 여기서 나왔다. 조선업이 흔들리면 지역 상권도 함께 흔들린다.',
  '조선업 호황기에는 청년 노동자가 몰려들었다. 아파트 단지가 빠르게 늘어났다. 조선업 구조조정 뒤에는 인구가 줄었다.',
  '조선업 위기는 세수 감소로 이어졌다. 학교와 병원의 재정도 영향을 받았다. 조선업 의존도가 높은 도시일수록 충격이 컸다.',
  '조선업 다각화는 오래된 숙제다. 새로운 업종을 키우려는 시도가 이어졌다. 조선업 하나에 기대는 구조를 바꿔야 한다.'].join('\n\n');
const BURST = ['패턴이 먼저 나타났다. 패턴은 곧 사라졌다. 사람들은 패턴을 의심했다.',
  '패턴은 다시 돌아왔다. 오후에는 비가 내렸다. 거리의 소음도 줄었다.',
  '상점 주인은 창밖을 보았다. 손님은 거의 없었다. 저녁 무렵 바람이 불었다.',
  '다음 날 아침은 조용했다. 버스는 늦게 도착했다. 사람들은 평소처럼 걸었다.'].join('\n\n');

test('T-02 recall fixture is a burst tic and the topic guard keeps it', () => {
  const x = analyzeLexicalTicks(TICK, {topicGuard: true});
  assert.equal(x.findings.length, 1);
  const f = x.findings[0];
  assert.deepEqual([f.word, f.count, f.adjacentPairs, f.maxInWindow], ['모델', 5, 4, 5]);
  assert.equal(f.burstShare, 1);
  assert.equal(f.status, 'LEXICAL_TICK_WARN');
  assert.equal(f.topicExempt, false);
});
test('without the opt-in flag the probe reports the raw T-02 predicate', () => {
  const x = analyzeLexicalTicks(TOPIC);
  assert.equal(x.topicGuard, false);
  assert.equal(x.findings[0].word, '조선업');
  assert.equal(x.findings[0].status, 'LEXICAL_TICK_WARN');
  assert.equal(x.findings[0].topicExempt, false);
});
test('document-wide topic recurrence is separated from a lexical tic', () => {
  const x = analyzeLexicalTicks(TOPIC, {topicGuard: true});
  assert.equal(x.findings.length, 1);
  const f = x.findings[0];
  assert.equal(f.word, '조선업');
  assert.deepEqual([f.count, f.adjacentPairs, f.maxInWindow, f.paragraphCoverage, f.spanRatio, f.burstShare],
    [8, 3, 4, 1, 1, 0.5]);
  assert.equal(f.rawWarn, true);
  assert.equal(f.topicExempt, true);
  assert.equal(f.status, 'TOPIC_RECURRENCE_REVIEW');
});
test('a local burst in a longer document stays a lexical tick', () => {
  const x = analyzeLexicalTicks(BURST, {topicGuard: true});
  assert.equal(x.findings.length, 1);
  const f = x.findings[0];
  assert.deepEqual([f.word, f.count, f.maxInWindow, f.burstShare, f.status], ['패턴', 4, 4, 1, 'LEXICAL_TICK_WARN']);
  assert.equal(f.topicExempt, false);
});
test('the T-02 density floor spares the same tick inside a long document', () => {
  const filler = Array.from({length: 40}, () => '연구실 창가의 화분에 물을 주었다. 오후 바람이 창문을 흔들었다.').join(' ');
  const tick = '표본 하나가 달랐다. 표본 둘은 비슷했다. 표본 셋은 달랐다. 표본 넷도 남았다. 표본 다섯은 작았다.';
  const x = analyzeLexicalTicks(filler + ' ' + tick, {topicGuard: true});
  assert.deepEqual(x.findings, []);
  const c = x.candidates.find(c => c.word === '표본');
  assert.deepEqual([c.count, c.per1000Words, c.rawWarn], [5, 13.3333, false]);
});
test('sentence incidence counts a word once per sentence, not per token', () => {
  const x = analyzeLexicalTicks('표본, 표본, 표본 모두 달랐다.');
  const c = x.candidates.find(c => c.word === '표본');
  assert.deepEqual([c.count, c.tokenOccurrences, c.rawWarn], [1, 3, false]);
});
test('particle stripping is asymmetric: bare noun merges with an adjective', () => {
  assert.equal(r929.contentWord('어린이'), '어린');
  assert.equal(r929.contentWord('어린이는'), '어린이');
  const x = analyzeLexicalTicks('어린이 하나가 웃었다. 어린 나무가 자랐다. 어린이는 울었다.');
  const merged = x.candidates.find(c => c.word === '어린');
  const attached = x.candidates.find(c => c.word === '어린이');
  assert.deepEqual(merged.forms, ['어린이', '어린']);
  assert.deepEqual(attached.forms, ['어린이는']);
});
test('thresholds are the T-02 values and bad input is rejected', () => {
  assert.deepEqual(T02, {minCount: 4, per1000WordsWarn: 15, adjacentPairsWarn: 4, window: 5, windowMaxWarn: 4});
  assert.equal(TOPIC_RULE.maxBurstShare, 0.5);
  assert.throws(() => analyzeLexicalTicks(null), /TEXT_REQUIRED/);
  assert.throws(() => analyzeLexicalTicks('   '), /TEXT_REQUIRED/);
});
