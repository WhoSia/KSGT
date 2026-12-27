# KSGT G10-P1 — R9.31: 접속 표현 장거리 간격 v0.1, R9.23 9편 + XAI 초고 2 실측

**연구일:** 2026-12-27 KST · **티켓:** `KSGT_UNAPPLIED_TRIAGE_20261227.md` §6 `L-03` / T-06 · **모델 호출:** 0회

## 가설과 반증 조건 (사전 고정)

같은 접속 표현이 짧은 칸을 두고 되풀이되고 문단 첫머리에서 여러 번 나오면 평탄하다고 본다. slop_gate v1.1.0과 같은 18개 접속 표현을 문장 첫머리에서 찾아 count, `minSentenceGap`, `minParagraphGap`, 문단 첫머리 횟수와 `transition_diversity`를 계산한다. count 2 이상이고 `minParagraphGap`이 1 이하면 경고, 문단 첫머리 2회 이상이면 경고, 첫머리 3문단 이상이고 고유 비율이 0.50 미만이면 경고다. 9편과 XAI 초고 2에서 `FAIL`·`WARN`과 `PASS`가 지표에서 겹치면(차이 1문장 이하, 경고 0건) 기각한다.

## 파일

| 파일 | 역할 |
|---|---|
| `r931_connective_long_range_gap_v01.cjs` | `analyzeConnectiveGaps`, `evaluateDocs` |
| `r931_connective_long_range_gap_v01.test.cjs` | Node 테스트 13개 |

## 실측 결과

R9.23 9편에서 18개 접속 표현은 문서당 최대 2종, 각 1회씩만 나온다. 되풀이가 없어 최소 칸이 정의되지 않고 경고가 0건이다. XAI 2027 초고 2는 601문장에서 5종이 나오며 `따라서`가 4회(`minSentenceGap` 3, `minParagraphGap` 1), `그러나`가 2회(`minSentenceGap` 54)다. 경고는 `따라서` 1건이다. 표본 10편의 R9.28 상태는 `FAIL` 5편과 `WARN` 5편뿐이라 `PASS` 군이 비어 겹침 검정이 성립하지 않았고, 경고 0건 조건도 XAI 초고 2 때문에 거짓이다. 문서별로는 DEV_WATER_01 초안에 `따라서`와 `또한`이 각 1회, DEV_NOTICE_01 초안에 `또한`과 `따라서`가 각 1회 나오고 DEV_SCENE_01은 0회다. 일반 교정과 맥락 교정에서도 어느 표현이든 1회를 넘지 않는다.

## 읽는 법과 한계

`slop_gate`의 `flat_connective_gap`는 같은 18개 목록에 count 3 이상·한 문장 이하, 또는 문단 첫머리 3회라는 단기 조건을 쓴다. 이 모듈은 그 조건이 놓치는 인접 문단 반복(count 2, 두 문장 이상 띄엄띄엄 나오는 경우)을 겨냥한다. 9편에서는 두 규칙 모두 경고가 0건이라 표본 수준에서 신호가 없고, 독립 지표로는 폐기한다. 장문 전용 보조 진단으로 코드만 남긴다.
