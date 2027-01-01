'use strict';
// Synthetic diagnostic witnesses, not human labels or naturalness judgments.
const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../experiments/g10-p1/r928_flattening_guard_v01.cjs');

test('short emergency report is flagged even below CV sample minimum', () => {
  const d = g.analyzeFlattening('비가 왔다. 길이 잠겼다. 차가 멈췄다. 사람들은 건물 안으로 들어갔다.');
  assert.equal(d.axes.sentence_length_cv.status, 'NOT_APPLICABLE');
  assert.equal(d.axes.short_long_contrast.code, 'SHORT_RUN_3');
  assert.equal(d.axes.short_long_contrast.status, 'FAIL');
});

test('synthetic lab methods uniform endings are warned', () => {
  const d = g.analyzeFlattening('시료를 냉각하였다. 농도를 측정하였다. 결과를 기록하였다. 시료를 밀봉하였다. 시험을 종료하였다.');
  assert.equal(d.axes.sentence_length_cv.cv, 0);
  assert.equal(d.axes.ending_diversity.code, 'ENDING_RUN_3');
});

test('formulaic paragraph conclusion cues produce a closing run', () => {
  const d = g.analyzeFlattening('따라서 확인이 필요하다.\n\n따라서 자료가 필요하다.\n\n따라서 검토가 필요하다.');
  assert.equal(d.axes.paragraph_end_function.code, 'CLOSING_FUNCTION_RUN_3');
});

test('same length allows changed factual value to pass compression check', () => {
  const before = '실험의 온도는 20도다.';
  const after = '실험의 온도는 90도다.';
  const a = g.compressionBoundary(before, after);
  assert.equal(a.ratio, 1);
  assert.equal(a.status, 'PASS');
});

test('meaning can change while exact length and ending categories stay unchanged', () => {
  const a = '측정값은 20이었다. 오류는 없었다. 자료는 안전하다.';
  const b = '측정값은 90이었다. 오류는 없었다. 자료는 안전하다.';
  const x = g.analyzeFlattening(a), y = g.analyzeFlattening(b);
  assert.deepEqual(x.axes, y.axes);
  assert.notEqual(a, b);
});
