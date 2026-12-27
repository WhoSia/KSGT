# KSGT G10-P1 — R9.30: Revision Dependency Cone v0.1, R9.23 9편 재검사 범위 실측

**연구일:** 2026-12-27 KST · **티켓:** `KSGT_UNAPPLIED_TRIAGE_20261227.md` §6 `L-02` / T-05 · **모델 호출:** 0회

## 가설과 반증 조건 (사전 고정)

절 하나를 고치면 같은 문단·인접 문단의 지시어·용어·리듬을 다시 검사할 범위가 생긴다. `cone_size`는 재검사 대상 절 수, `recheck_not_rewrite_ratio`는 cone에서 다시 쓰지 않은 절의 비율, `broken_reference_count`는 앞 문맥에 선행사가 없는 지시어·대명사 수다. 합성 고장 3건을 모두 잡지 못하거나 깨끗한 9편에서 오탐이 1건을 넘으면 기각한다.

## 파일

| 파일 | 역할 |
|---|---|
| `r930_revision_dependency_cone_v01.cjs` | `brokenReferences`, `alignAfter`, `revisionDependencyCone`, `evaluateSynth`, `evaluateR923` |
| `r930_revision_dependency_cone_v01.test.cjs` | Node 테스트 13개 |

## 실측 결과

| 쌍 | 고친 절 | cone 크기 | 재검사 전용 비율 | 끊긴 지시어 |
|---|---:|---:|---:|---:|
| DEV_WATER_01 일반 교정 | 5 | 9 | 0.4444 | 0 |
| DEV_WATER_01 맥락 교정 | 0 | 0 | — | 0 |
| DEV_NOTICE_01 일반 교정 | 4 | 7 | 0.4286 | 0 |
| DEV_NOTICE_01 맥락 교정 | 0 | 0 | — | 0 |
| DEV_SCENE_01 일반 교정 | 3 | 10 | 0.7000 | 0 |
| DEV_SCENE_01 맥락 교정 | 7 | 10 | 0.3000 | 0 |

합성 고장 3건은 모두 1건씩 잡혔다. 선행사 절을 지운 지시어(`그 글자`), 선행 용어를 바꾼 지시어(`이와 같은 종수`), 앞 문맥 없이 시작하는 대명사(`그는`)다. 깨끗한 9편의 오탐은 0건이다. 고친 절이 있는 4쌍의 cone 크기는 각각 편집문 전체 절 수(9, 7, 10, 10)와 같다.

## 읽는 법과 한계

3문단짜리 짧은 글에서는 인접 문단 규칙만으로 문서 전체가 cone에 들어가 크기가 포화한다. 이 포화 상태에서 `recheck_not_rewrite_ratio`는 1 − (고친 절 비율)과 같아진다. DEV_WATER_01과 DEV_NOTICE_01의 맥락 교정은 초안과 글자까지 같아 고친 절이 0개이고 cone도 비어 있다. R9.28 6축에는 지시어 끊김이 없으므로 이 검출기는 직교하는 새 정보다. cone 수치는 문단 5개 이상의 긴 글에서 다시 재야 한다.
