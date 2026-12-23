# 코드 건강 (2026-12-23, 지시 9-4)

잰 도구: 웹은 `npx knip@5`(안 쓰는 파일·export)와 `tsc --noUnusedLocals`(tsconfig 에 이미 켜져 있음),
파이썬은 `uvx vulture --min-confidence 60`. 둘 다 잘못 잡는 것이 많아 이름마다 `git grep -w` 로 쓰임을 다시 셌다.

## 고친 것 — export 만 뗌(코드는 그대로)

knip 이 「안 쓰는 export」로 잡은 46개(값 26·타입 20) 중 43개는 **자기 파일 안에서만 쓰는 이름**이었다. `export` 만 떼어
바깥에서 쓸 수 있는 것처럼 보이지 않게 했다(tsc 통과).

| 파일 | 뗀 이름 |
|---|---|
| `src/api.ts` | token · BookView · FlowView |
| `src/app/MarketApp.tsx` | stockHref |
| `src/components/Panels.tsx` | EventsCard · EvidenceLibrary |
| `src/components/Tabs.tsx` | TabItem |
| `src/factory/Journal.tsx` | journalTitle · journalWords · weekTitle · weekWords |
| `src/factory/words.ts` | crates |
| `src/order/OrderPanel.tsx` | PendingOrder |
| `src/plant/Away.tsx` | diff · AwayView |
| `src/plant/Legend.tsx` | Sprite |
| `src/plant/PlantView.tsx` | PHASE_WORDS · ONE_SCREEN · fitOf · typeOf |
| `src/plant/RankWin.tsx` | RankMarket |
| `src/plant/layout.ts` | BAND · OFFICE_MIN · NOTICE · PORT_MIN · W · MIN_H · FX_GAP |
| `src/plant/view.ts` | readView · Tf · Order · DayKey · ViewPrefs |
| `src/plant/watch.ts` | readWatch · WatchItem |
| `src/push.ts` | PushState |
| `src/say.ts` | outOfTen |
| `src/types.ts` | Draw · RecommendRecord · RecommendBackfill · Recommend · AlertOutcomePoint |
| `src/useLive.ts` | Status |

knip 이 잘못 잡은 것: `ModelInfo`·`TrainResult`(`import("./types").X` 꼴로 쓰임), `public/sw.js`(주소로 등록하는 서비스 워커).

## 안 쓰는 것 — 목록만(지우기는 삭제라 사장님 답 뒤)

정의 한 곳에만 나오고 어디서도 안 부르는 것. 지우면 되돌리기는 git 에서.

| 자리 | 이름 | 무엇 |
|---|---|---|
| `web/src/api.ts` | `setToken` | 토큰을 localStorage 에 적는 함수 — 적는 화면이 없다(읽기 `token` 은 쓰임) |
| `server/marketlens/alerts/store.py:102` | `save_rules` | 규칙 통째 저장 |
| `server/marketlens/alerts/watch.py:229` | `_utc_hour` | |
| `server/marketlens/alerts/watch.py:39` | `DEFAULT_PERIOD` | 상수 |
| `server/marketlens/core/candle.py:131` | `assert_valid` | `validate()` 를 던지는 꼴로 — 쓰는 곳은 `validate` |
| `server/marketlens/core/registry.py:95` | `min_bars` | 메서드 |
| `server/marketlens/events/sources/gdelt.py:144` | `annotate` | |
| `server/marketlens/indicators/_math.py:118·123` | `crossover` · `crossunder` | |
| `server/marketlens/context/calendar.py:30` | `cyclical` | |
| `server/marketlens/factory/sessions.py:103` | `PHASES` | 상수 |
| `scripts/study.py:143` | `FORECAST_CONDITIONS` | 상수 |

vulture 가 잘못 잡은 것: FastAPI 경로 함수(`@router.get`)·지표 함수(`@indicator`) 전부, `providers/base.py` 의
`raise` 뒤 `yield`(함수를 비동기 생성기로 만들려고 일부러 둔 줄), `toss_map.H`(상태 「보류」 이름표).

## 타입이 느슨한 곳

- `any`: **0개**(`: any`·`as any`·`any[]`).
- `as unknown as` 두 곳 — 둘 다 브라우저 바깥 값(`window.__plant` 검사용 손잡이, iOS `navigator.standalone`)이라 그대로 둔다.
- tsconfig 가 `strict`·`noUnusedLocals`·`noUnusedParameters` 를 이미 켜 두었다.

## 500줄 넘는 파일 (생성 파일 빼고 22개)

나누지 않았다 — 나누기는 고칠 곳만 고친다는 규칙과 부딪히고, 위험 없는 일이 아니다. 나눌 때 먼저 볼 순서만 적는다.

| 줄 | 파일 | 메모 |
|---|---|---|
| 1858 | `web/src/plant/PlantScene.ts` | 공장 장면 하나 — 라인·사무실·하역장·날씨를 그리는 부분이 한 클래스 |
| 1419 | `web/src/plant/PlantView.tsx` | 머리줄·창·배율(`fitOf`)·설정이 한 파일 |
| 1137 | `web/art/gen_plant.py` | 그림 생성(손그림 좌표) |
| 1057 | `web/scripts/plantcheck.mjs` | 검사 P1~P62 |
| 881 | `web/src/types.ts` | 타입 모음 |
| 826 | `web/src/plant/plant.css` | |
| 813 | `scripts/study.py` | |
| 806 | `server/marketlens/sandbox/vtoss.py` | 가상 토스 |
| 768 | `server/marketlens/providers/toss.py` | |
| 653 | `web/art/mock_map.py` | |
| 647 | `server/marketlens/api/routes.py` | |
| 631 | `web/art/brand_logos.py` | |
| 625 | `server/tests/test_recommend.py` | |
| 614 | `web/src/components/ScreenPanel.tsx` | |
| 580 | `server/marketlens/forecast/ml/model.py` | |
| 575 | `scripts/recommend.py` | |
| 550 | `web/src/theme.css` | |
| 544 | `server/marketlens/factory/order.py` | |
| 541 | `web/src/components/Chart.tsx` | |
| 535 | `web/src/App.tsx` | |
| 522 | `server/marketlens/api/factory.py` | |
| 510 | `scripts/design_map.py` | |
