# KSGT G10-P1 — R9.33: WILDNESS peak survival v0.1, R9.23 9편 오프라인 실측

**연구일:** 2026-12-27 KST · **티켓:** `KSGT_UNAPPLIED_TRIAGE_20261227.md` §6 `L-05` / T-04 · **모델 호출:** 0회

## 가설과 반증 조건 (사전 고정)

불완전한 날카로움은 peak 생존율 하나로 좁혀 잴 수 있다. peak 3계열은 길이 상위 20%, hapax 내용어, 도치·파편 문장(유한 서술 어미 없음)이고, 밀도는 1000어절당으로 잰다. survival_rate는 R9.29와 같은 내용어 containment 0.60 규칙을 쓴다. 여섯 쌍 모두 생존율 0.85 이상이거나 `FAIL`−`WARN` 차이가 0이면 기각하고, 자동 규칙과 수동 라벨의 Cohen κ가 0.60 미만이면 무효다.

## 파일

| 파일 | 역할 |
|---|---|
| `r933_wildness_peak_survival_v01.cjs` | `inversionFragment`, `wildnessProfile`, `survivalOf`, `cohenKappa`, `evaluateR923` |
| `r933_wildness_peak_survival_v01.test.cjs` | Node 테스트 13개 |

## 실측 결과

| 작품 | 초안 밀도 | 일반 교정 survival_rate | 맥락 교정 survival_rate | 도치·파편 |
|---|---:|---:|---:|---:|
| DEV_WATER_01 | 46.24 | 0.7500 | 1.0000 | 0 |
| DEV_NOTICE_01 | 90.09 | 0.7000 | 1.0000 | 0 |
| DEV_SCENE_01 | 106.06 | 0.7857 | 0.3571 | 0 |

`FAIL` 군 평균 0.7024, `WARN` 군 평균 0.8286, 차이 −0.1262다. 반증 조건 두 조항은 거짓이다. survival_rate 여섯 값이 L-01의 peak_survival_rate와 자리마다 같고, 9편에서 도치·파편 계열이 0건이며 hapax 계열이 전 문장을 덮어 peak 집합이 L-01과 같아졌다. 수동 라벨 86문장이 모두 peak여서 Cohen κ는 분모가 0이 되어 산출되지 않는다. 계열별 밀도는 초안 기준 DEV_WATER_01 46.24, DEV_NOTICE_01 90.09, DEV_SCENE_01 106.06이고, 길이 상위 20% 계열만 17.34·27.03·22.73이다. 도치·파편 계열은 9편 모두 0건이라 세 번째 계열이 이 표본에서 한 번도 발화하지 않았다.

## 읽는 법과 한계

L-01과의 상관은 1.000이고, R9.28 6축과의 상관도 L-01과 같은 값이다. 독립 지표는 없다. WILDNESS를 peak 생존율 하나로 좁힌다는 가설은 이 표본에서 L-01과 구분되는 수치를 만들지 못했으므로 폐기하고 L-01으로 합친다. 도치·파편 계열은 파일럿 문서에 0건이라 문체가 다른 표본(소설·쇼츠)에서 다시 재야 한다.
