'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {profileGuard} = require('../tools/ksgt_profile_guard.cjs');
const raw = require('../experiments/g10-p1/r928_flattening_guard_v01.cjs');
const short = '비가 왔다. 길이 잠겼다. 차가 멈췄다. 사람들이 대피했다.';
test('under minimum sample, short run is review not fail', () => {
  const x = profileGuard(short);
  assert.equal(x.original.axes.short_long_contrast.status, 'FAIL');
  assert.equal(x.axes.short_long_contrast.status, 'WARN');
  assert.deepEqual(x.original, raw.analyzeFlattening(short));
});
test('profile is explicit; no blanket exemption for other axes', () => {
  const text = '비가 왔다. 길이 막혔다. 차가 멈췄다. 사람들이 모였다. 비가 그쳤다.';
  const a = profileGuard(text), b = profileGuard(text, {profile:'breaking'});
  assert.equal(a.axes.short_long_contrast.status, 'FAIL');
  assert.equal(b.axes.short_long_contrast.status, 'WARN');
  assert.equal(b.axes.sentence_length_cv.status, a.axes.sentence_length_cv.status);
  assert.deepEqual(b.original, a.original);
});
test('methods profile preserves ending review, not a false pass', () => {
  const x = profileGuard('시료를 냉각하였다. 농도를 측정하였다. 결과를 기록하였다. 시료를 밀봉하였다. 시험을 종료하였다.', {profile:'methods'});
  assert.equal(x.axes.ending_diversity.status, 'WARN');
  assert.equal(x.axes.short_long_contrast.status, 'WARN');
});
test('unknown paragraph endings generate explicit uncalibrated coverage warning', () => {
  const x = profileGuard('창문은 푸르다.\n\n강물은 깊다.\n\n바람은 차갑다.');
  assert.equal(x.closing_coverage.other, 3);
  assert.equal(x.closing_coverage.status, 'WARN');
  assert.ok(x.flags.some(f => f.code === 'CLOSING_OTHER_HIGH'));
});
test('too few paragraphs or unsupported language cannot trigger coverage', () => {
  const x = profileGuard('창문은 푸르다.\n\n강물은 깊다.');
  assert.equal(x.closing_coverage.status, 'NOT_APPLICABLE');
});
test('reject invalid profile and nonfinite thresholds', () => {
  assert.throws(() => profileGuard(short, {profile:'spoken'}), /INVALID_PROFILE/);
  assert.throws(() => profileGuard(short, {otherThreshold:NaN}), /INVALID_OTHER_CONFIG/);
  assert.throws(() => profileGuard(short, {minParagraphs:1}), /INVALID_OTHER_CONFIG/);
});
