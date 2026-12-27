# KSGT G10-P1 — R9.29: Peak Preservation Guard (PPGu) v0.1, R9.23 9편 오프라인 실측

**연구일:** 2026-12-27 KST · **티켓:** `KSGT_UNAPPLIED_TRIAGE_20261227.md` §6 `L-01` / T-03 · **모델 호출:** 0회 · **판독 대상:** R9.23 9편(3작품 × 초안·일반 교정·맥락 교정)

## 가설과 반증 조건 (사전 고정)

선택적 교정이 지우는 국소 peak는 R9.28 `FAIL` 문서에서 더 많다. `peak_survival_rate` = 생존 peak 수 / 초안 peak 수. peak는 문단 내 문장 길이 상위 20%, 문서 내 1회 내용어(hapax), 화자 표지의 합집합이다. 생존은 편집문 문장과의 내용어 containment 0.60 이상으로 정한다. 여섯 교정 쌍 모두 생존율 0.90 이상이거나 `FAIL`−`WARN` 차이가 0이면 기각하고, 규칙과 수동 라벨 일치율이 0.70 미만이면 무효다.

## 파일

| 파일 | 역할 |
|---|---|
| `r929_peak_preservation_guard_v01.cjs` | `peakLabels`, `survivalOf`, `pairPeaks`, `manualAgreement`, `evaluateR923` |
| `r929_peak_preservation_guard_v01.test.cjs` | Node 테스트 14개 |
| `fixtures/r929_manual_peak_labels_v01.json` | 9편 86문장 수동 peak 라벨(작성자 1인, §6 정의 그대로 적용) |

## 실측 결과

| 작품 | 단계 | R9.28 | 초안 peak | 생존 | 생존율 | 길이 상위 20% 계열 |
|---|---|---|---:|---:|---:|---:|
| DEV_WATER_01 | 일반 교정 | `FAIL` | 8 | 6 | 0.7500 | 0.3333 |
| DEV_WATER_01 | 맥락 교정 | `FAIL` | 8 | 8 | 1.0000 | 1.0000 |
| DEV_NOTICE_01 | 일반 교정 | `WARN` | 10 | 7 | 0.7000 | 0.6667 |
| DEV_NOTICE_01 | 맥락 교정 | `WARN` | 10 | 10 | 1.0000 | 1.0000 |
| DEV_SCENE_01 | 일반 교정 | `WARN` | 14 | 11 | 0.7857 | 0.6667 |
| DEV_SCENE_01 | 맥락 교정 | `FAIL` | 14 | 5 | 0.3571 | 0.3333 |

`FAIL` 군 평균 0.7024, `WARN` 군 평균 0.8286, 차이 −0.1262. 여섯 쌍이 모두 0.90 이상은 아니고 차이값도 0이 아니라서 반증 조건은 충족되지 않았다. 길이 상위 20% 계열만 보면 `FAIL` 0.5556, `WARN` 0.7778로 격차 −0.2222다.

## 읽는 법과 한계

9편 전 문장이 문서 1회 내용어를 품어 hapax 계열 점유율이 9편 모두 1.0이다. peak 집합이 사실상 전 문장이 되고, 수동 라벨과의 일치율 1.000도 그 포화에서 나온다. 정의가 짧은 글에서 무너진 셈이다. R9.28 6축과의 상관은 `compression_boundary` 0.944, `ending_diversity` −0.843, `short_long_contrast` −0.797, `paragraph_length_cv` −0.774, `sentence_length_cv` −0.690, `paragraph_end_function` 0.245다. 압축 경계와 겹치므로 독립 지표로 세우지 않고 R9.28 압축 경계의 보조 진단(peak 소실 목록)으로 흡수하며, hapax 계열은 단문에서 변별력이 없어 폐기한다.
