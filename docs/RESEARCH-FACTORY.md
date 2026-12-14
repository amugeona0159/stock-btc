# 시장조사 — "내 주식을 세계로 보여 주는" 것들 (2026-12-13)

> 투자 공장과 비슷한 것이 이미 있나, 있다면 어떻게 만들었고 **무엇을 가져올까**를 적는다.
> 결론부터: **"내가 실제로 가진 종목"을 "1분 단위로 움직이는 공장"으로 보여 주는 것은 찾지 못했다.**
> 가까운 것은 ① 시장 전체를 도시로 그린 시각화, ② 가짜 돈으로 하는 경영 게임, ③ 증권 앱의 게임화 셋이다.

## 1. 찾은 것

| 이름 | 무엇 | 데이터 → 그림 | 실제 내 보유? |
|---|---|---|---|
| [Market City](https://www.robertcreative.com/city) (2025~) | S&P500 섹터를 구역, 큰 종목을 탑으로 그린 3D 도시 | 높이 = √시총 · 창문 불빛 = 오늘 등락 · **날씨 = SPY 최근 20분 변동성** · **교통량 = 거래량 ÷ 20일 같은 분 평균** · 불꽃놀이 = +5% · 음악 템포 = 교통량. **30초마다** 갱신, **장이 닫히면 지난 장을 다시 튼다**(1×·5×·20×) · "표시용, 투자 조언 아님" | 아니오(시장 전체) |
| [Fidelity StockCity](https://www.forbes.com/sites/frankbi/2014/11/19/fidelitys-virtual-city-lets-you-visualize-your-stock-portfolio/) (2014 시제품) | 내 포트폴리오를 VR 도시로 | 건물 = 종목, 높이 = 가격, 맑음/비 = 시장 등락, 같은 섹터는 같은 동네 | **예** — 그러나 시제품으로 끝남 |
| [Stock Market City](https://github.com/YENCHUN-L/Stock-Market-City) | 미국·대만 시장 3D 도시 | 바닥 면적 = 시총, 높이 = 움직인 폭, 색 = 방향, 기간 1D~1Y | 아니오 |
| [Market City (klystrn)](https://github.com/klystrn/Market-City) | 같은 시장을 도시 셋으로 배치 | 시총을 **부피**(면적×높이)로 | 아니오 |
| [City of Life](https://github.com/legendkong/CityOfLife) | 증권사 포트폴리오를 가져와 도시로 | ESG 등급 → 도시 오염·환경 사건 | **예**(해커톤) |
| [GameStock](https://playgamestock.com/en) (일본) | 보유 종목을 경기장 선수로 | 선수 = 종목, 예측 대회·소셜 | 예(모의) |
| [Stock Market: Investor Tycoon](https://play.google.com/store/apps/details?id=ru.borik.manager&hl=en_US) | 방치형 경영 + 도시 짓기 | 가짜 시장, "금 공장" 건물, 자동화 | 아니오(가짜 돈) |
| [StockTouch](https://en.wikipedia.org/wiki/StockTouch) | 게임 엔진으로 시장 히트맵 | 2016 종료 | 아니오 |
| 국내 증권사 — [이투데이 기사](https://www.etoday.co.kr/news/view/2586479), [대한데일리](https://www.dhdaily.co.kr/news/articleView.html?idxno=23889) | 토스 출석체크(보유 종목 오를지 내릴지 맞히면 적립금), 하나 스탁크래프트(AI 와 수익률 대결), 키움 영웅전 | 배지·포인트·푸시 | 예 — **그리고 비판받는다**(복권처럼 소비, 영국 FCA 2024 상시 감시 발표) |

다마고치처럼 "포트폴리오 따라 자라는 펫" 은 [찾지 못했다](https://zen-labo.com/blog/en/best-virtual-pet-apps/) — 펫 앱은 운동·자기관리 같은 **실생활 목표**에 붙는 게 보통이다.

## 2. 가져올 것 (→ 어디에)

| # | 배운 것 | 우리에게 | 상태 |
|---|---|---|---|
| G1 | Market City: **교통량 = 거래량 ÷ "20일 같은 분" 평균** | 우리 작업자 수는 "최근 240분 중앙값" 대비라, **장 시작·마감 직후에는 원래 붐비는데도 '바쁘다'로 읽힌다**(거래량은 하루 중 U 자). 같은 시각대 평균으로 나누면 정직해진다 | 다음 할 일(서버 `pulse.py`) |
| G2 | Market City: **장이 닫히면 지난 장을 다시 튼다** | 지금은 셔터만 내린다. "지난 장 다시 보기"(1분봉 재생)를 셔터 위 버튼으로 | 후보 |
| G3 | 크기는 √ 로 눌러 그린다(Market City), 부피로 그린다(klystrn) | **주 수는 크기가 아니라 개수로**(아이소타입: 상자 하나 = 1·10·100주). 크기를 키우면 두 배가 두 배로 안 보인다 | **이번에 함** |
| G4 | Fidelity: 같은 섹터 = 같은 동네 | 우리는 시장(서울·크립토·뉴욕·도쿄) = 지역. 섹터 구획은 후보 | 후보 |
| G5 | 모두 "표시용, 투자 조언 아님" 을 적는다 | 라인 설명에 "(추정)"·"체결 내역 아님" 이미 있음. 문구 유지 | 했음 |
| G6 | 30초 갱신 + 서버 캐시로 보는 사람이 같은 호출을 나눈다 | 우리와 같다(`PULSE_TTL` 30초) | 했음 |
| G7 | 불꽃놀이 같은 **보상 연출의 문턱은 디자인 선택이지 신호가 아니다** | 경광등 문턱(3σ·0.5%)을 문서에 밝혀 둠 | 했음 |

## 3. 가져오지 않을 것

- **출석 보상·예측 적립금·수익률 대결·배지**(토스·하나·키움). 매매를 부추기는 장치라 규제 당국이 보고 있고, 이 저장소의 원칙(매매 횟수를 목표로 만들지 않는다)과 정면으로 부딪힌다.
- **가짜 시장**(Investor Tycoon). 우리 그림은 실제 시세에서만 나온다.
- **높이 = 가격**(StockCity). 가격은 종목끼리 비교가 안 된다(5만원 주식 vs 200만원 주식). 우리는 등락률·평가액처럼 무차원·통화별 값만 쓴다.

## 4. 이번 작업에 반영한 것

1. **보유 수만큼만 라인이 돈다.** 하나면 하나. 게임 판일 때만 옆에 "공사 예정 부지" 하나(사기로 가는 문).
2. **주 수는 창고 상자로**(G3). 상자 하나 = 1·10·100…주(아홉 상자를 넘지 않게 단위를 고른다) — 상자 개수가 곧 맨 앞자리 숫자다.
   남는 몫은 덜 찬 상자. 명판에는 정확한 수("37주", 코인은 "0.001개").

## 5. 방치형 게임 설계 (추가 조사, 2026-12-13)

| 출처 | 배운 것 |
|---|---|
| [Onirealms — 출시한 게임 넷의 공식](https://onirealms.com/guides/how-to-design-an-idle-game/) | 자리 비운 시간은 저장한 시각에서 재고, **상한을 둔다**(8시간·2→8시간 연구·24시간 예). 보상은 시간이 아니라 진행에 맞춘다 |
| [Game Developer — The Math of Idle Games III](https://www.gamedeveloper.com/design/the-math-of-idle-games-part-iii) | 상한 2시간 게임 vs 상한 없는 Clicker Heroes — 상한이 다시 들를 이유를 정한다 |
| [Machinations — idle 설계](https://machinations.io/articles/idle-games-and-how-to-design-them) | 벌고-쓰고-더 빨리 버는 고리 + 그 위의 큰 고리 |
| [Game-Ace — idle 개발](https://game-ace.com/blog/idle-game-development/) | 잔존율을 가장 움직이는 건 보상 속도·오프라인 상한·첫 환생 위치 |

→ 반영: `docs/PLAN-IDLE.md`. 시간 단축 과금·환생 보상은 가져오지 않는다(설계 문서 2장·5장).

## 2026-12-14 — 도트 세상(20단계)을 위해 찾아본 것

사용자: "디자인 해야 하면 이런 거 기술 알아와서 하고 … 돈만 쓰지 마." 찾아서 써 본 것과 안 쓴 것.

- **쓴 것 — Kenney CC0 팩**(Roguelike Modern City·Indoor, 받은 곳 OpenGameArt). 16×16, 3/4 위에서, 퍼블릭 도메인이라 공개 저장소에 둬도 된다.
  사람 1칸·승용차 3칸이라 **세상의 자(1칸 ≈ 1.5m)를 여기서 정했다**(`docs/WORLD.md`). 캐릭터 팩은 정면뿐이고 걷기가 없어 안 썼다.
- **쓴 기법**
  - SLYNYRD Pixelblog 20 "Top Down Tiles" — 16×16 3/4 위에서 타일. https://www.slynyrd.com/blog/2019/8/27/pixelblog-20-top-down-tiles
  - Gridwright "3/4 View Pixel Art" — 바닥은 정사각형, 서 있는 것은 제 키, 발은 칸에. 문 앞 사람·탁자 옆 사람으로 크기 시험. https://gridwright.store/blog/three-quarter-view-pixel-art
  - pixnote "How to Make Pixel Art Game Assets" — 격자 하나·팔레트 하나·빛 방향 하나·정수 배율. https://pixnote.net/en/learn/game-assets/
  - 크기 맞추기: 캐릭터 크기를 먼저 정하고 그걸 자로 쓴다, 픽셀 크기를 섞지 않는다(pixor sprite sizes · gridwright tile size).
  - 유튜브: Saltoon "Pixel Art Tileset Tutorial (Top Down)" https://www.youtube.com/watch?v=gij7lpQv-qo ·
    Brandon James Greer "Top-Down Pixel Art Practice" https://www.youtube.com/watch?v=9u535Rr4KJM
- **안 쓴 것(돈)** — PixelLab(AI 도트, MCP 있음 — 구독 필요) · itch "Modern Factory & Warehouse 16x16"(£4.99, 도크·셔터·지게차가 다 있어 제일 가까웠다).
- **토스 Open API 에서 새로 찾은 것** — 체결(`/trades`)·호가(`/orderbook`)·상하한가(`/price-limits`)·유의사항(`/warnings`)·
  투자자별 매매(`/investor-trading`)·환율. 장 운영 정보에 프리마켓·시가/종가 단일가·애프터마켓·미국 데이마켓까지 있어
  "마감 뒤에도 거래되는 것만 움직인다" 를 표가 아니라 데이터로 할 수 있다.
