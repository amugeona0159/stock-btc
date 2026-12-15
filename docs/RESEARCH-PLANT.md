# 내 주식 공장 — 쓰기 편하게, 누가 봐도 "아하!" (조사와 대응표, 2026-12-14)

사용자: "사용자가 사용하기 편하게 해야돼 … 주식에서 일어나는 모든걸 이 안에 담고 싶은거야. 주식이 오르는건 라인 생산이 많아지는거잖아.
이런 식으로 현실과 이 공간에서 서로 맞아떨어지는 그 관계성들 전부 구현 … 누가 봐도 아하! 하고 이해할 수 있도록."

## 1. 먼저 해 본 사람들

| 누가 | 무엇을 했나 | 우리가 가져올 것 |
|---|---|---|
| Fidelity Labs **StockCity**(2014, VR) | 내 포트폴리오 = 도시. 건물 높이 = 종가, 폭 = 발행 주식 수, 깊이 = 90일 평균 거래량, 동네 = 업종, 날씨 = 그날 시장, 지붕 빨강/초록 = 오늘 등락 | 우리와 같은 발상(실제 보유 → 공간)이 이미 있었다. 날씨 = 시장은 우리와 같다. 다만 **높이 = 주가** 는 "비싼 주식 = 큰 건물" 이라 내 돈과 무관 — 우리는 **내 가치**를 쌓는다. VR 어지럼증·"투자 판단에 도움이 되는지 불확실" 이 한계로 남았다 |
| Ambient Devices **Ambient Orb**(2002) | 유리구 하나가 다우지수 방향에 따라 색이 바뀐다 — 보지 않아도 곁눈으로 안다 | **한눈 읽기**(glanceable). 켜 둔 화면에서 곁눈으로 "오늘 좋다/나쁘다" 가 읽혀야 한다. 다만 주인들이 "색이 바뀌면 주식을 확인하게 됐다" 고 했다 — 재촉하지 않도록 움직임은 조용하게 |
| Pousman & Stasko 2006, 앰비언트 정보 분류 | 조용한 환경 변화로 "중요하지만 급하지 않은" 정보를 전한다 | 공장 전체가 조용히 흐르고, **급한 것(VI·상하한가)만 크게**(경광등) |
| Wattenberg **Map of the Market** | 종목 = 네모, 크기 = 시가총액, 색 = 등락 | 색 하나로 오르내림을 읽게 한다 — 우리는 **한국식 색**으로 |
| **Factorio**·**Shapez 2** | "벨트만 봐도 공장 상태가 보인다", "막힌 벨트가 한눈에 보인다". Shapez 2 원칙: **멀리서(30m) 봐도 무엇을 하는 건물인지**, 소음·복잡한 움직임 줄이기, 모든 건물이 한 디자인 언어 | 라인마다 **흐름(벨트)과 쌓임(더미)** 두 가지만으로 읽히게. 효과를 늘리지 말 것 |
| 방치형 게임 "자리 비운 사이" 화면 | 돌아오면 그동안 일어난 일을 한 장으로 보여준다(DragonScape Idle 은 일어난 일을 차례로 다시 보여준다) | **"지난번 본 뒤로"** — 그사이 내 가치·체결·배당이 어떻게 됐나. 보상이 아니라 보고 |
| **Robinhood** 꽃가루(confetti) | 매매하면 꽃가루 → 매사추세츠 규제당국 제소, $7.5M 합의, SEC 가 "디지털 참여 유도(DEP)" 로 조사. 연구: 주목 유도 매매 증가(Barber 외 2022) | **매매를 축하하지 않는다.** 사고팔기를 부추기는 장치·알림 없음 — 이 저장소의 '보상 금지' 규칙이 맞았다 |
| 토스 디자인 원칙 **Simplicity** | 단어 하나·버튼 하나까지 줄여 쉽게 | 말은 짧게, 숫자는 실제 그대로 |

## 2. 연구가 말하는 것

- **은유는 머릿속 그림과 맞아야 이해가 빨라진다**(Hiniker 외 2017: 도식 일치 + 구체적 묘사가 이해를 가장 많이 올림).
  "많을수록 위(MORE IS UP)" 가 가장 강한 도식이다(Risch, *On the Role of Metaphor in InfoVis*). → **내 가치는 쌓인 상자의 높이.**
- **사람은 그림을 물리 장면으로 시뮬레이션해서 추론한다**(Ziemkiewicz & Kosara, *Implied Dynamics*, 2010).
  그러니 그림 속 물리가 자료와 어긋나면 틀린 결론을 낸다 — 상자가 들어오면 늘고, 나가면 준다. 그 이외의 의미를 숨겨 두지 않는다.
- **은유가 많아질수록 이득이 줄고, 묶여 있을 때만 빨라진다**(*An Empirical Study on Using Visual Metaphors*). → 비유를 한 벌(공장)로만, 라인 안에 묶어서.
- **은유는 잘못 읽힐 수 있다**(문어 지도 연구) → 모든 그림에 **실제 숫자로 답하는 설명**이 붙어야 한다(누르면 그 자리 사람이 숫자로 말한다).
- 설명 가능한 탐색(Nicky Case·Bret Victor): 결론을 말해 주기보다 **눌러 보며 스스로 알게** — 무엇이든 누르면 "이건 이 숫자다".
- 게임 UI 원칙(Game UI/UX SKILL, Sunstrike): 정보는 세 층(늘 보임 · 필요할 때 · 물을 때), 가장 중요한 것이 가장 크게, 경고는 가운데·크게, 알림 폭탄 금지.

## 3. 한국식 색

한국(그리고 일본·중국·대만)은 **오르면 빨강, 내리면 파랑**이다. 토스도 그렇다. 미국식(초록 = 오름)을 쓰면
한국 사용자는 반대로 읽는다 — 지금까지 이 화면이 초록·빨강이라 **거꾸로 읽히고 있었다.** 공장 안 모든 색(명판·칠판·모니터·상자 띠)을 바꾼다.

## 4. 현실 ↔ 공장 대응표 (한 벌, 화면 범례가 이 표를 그대로 보여준다)

| 현실(토스 계좌·시세) | 공장 | 왜 맞아떨어지나 |
|---|---|---|
| 종목을 가지고 있다 | 그 종목의 **생산 라인**이 있다 | 가진 만큼만 라인 |
| 종목이 많다 | 창 크기에 맞춰 **한 화면에 다** 놓는다(가장 큰 정수 배율). 2배로도 안 들어가면 그때 **1창고·2창고** 탭(한 창고 = 그 창에 들어가는 라인 수) | 스크롤 없이 한눈에(사용자 "스크롤 없애고 … 한 화면에 전부") |
| 산 값(원금) | 라인 끝 창고의 **노란 원금선** | 기준선 |
| 지금 가치(평가액) | 원금선까지 쌓인 **상자 더미의 높이** — 원금 6상자, 한 상자 ≈ 원금의 1/6 | 많을수록 위. 위로 넘치면 번 것, 모자라면 잃은 것 |
| 수익(원금 위) | 원금선 위 상자에 **빨간 띠** | 한국식 오름 색 |
| 손실(원금 아래) | 원금선 아래 **빈 자리(파란 점선)** | 있어야 할 상자가 없다 |
| 값이 오른 체결(= 사는 쪽이 붙은 체결로 추정, 틱 규칙) | 기계가 **빨간 상자**를 만들어 벨트로 더미에 보낸다(24단계 — 사용자: "사는 건 빨간 박스, 파는 건 파란 박스") | 오르면 생산이 늘어 쌓인다 |
| 값이 내린 체결(= 파는 쪽으로 추정) | 더미에서 **파란 상자** 하나가 **빠져** 열 끝 세로 벨트 → 아래 벨트로 창고에 나간다. 값이 그대로면 골판지 상자 | 내리면 가치가 빠져나간다. 토스 체결엔 사고판 쪽이 없다 — 직전 체결가와 견준다 |
| 체결 크기 | 상자 크기 — 평소(최근 체결 중앙값) 이하 작은 상자, 3배 미만 중간, 3배 이상 큰 상자 + 지게차 | 많이 사고팔면 큰 상자 |
| 체결이 잦다(거래 활발) | 벨트가 바쁘다, 상자가 연달아 | |
| 평소보다 거래량이 많다(최근 15분) | **작업자 수**(1~3명) | 일이 많으면 사람이 붙는다 |
| 최근 체결가 흐름 | 기계 **모니터의 선**(빨강 = 오름, 파랑 = 내림) | |
| 오늘 등락 | 명판의 오늘 %와 **기계 램프 색**(빨강·파랑) | |
| 15분 사이 크게 움직임 | **경광등** | 급한 것만 크게 |
| 큰 체결 한 번 | 기계가 **쿵** 흔들리고 먼지 — 큰 상자 | 무거운 짐 |
| 어느 라인이든 VI·경광등 | 사무실 가운데(전화 담당) 책상 **전화가 울린다** | 비상 연락 |
| 나(계좌 주인) | 아래 **사장실**(나무 마루 — 배당 진열장·내 금고·현금 금고)을 오가는 양복 입은 **사장**, 자리가 넉넉하면 사장 책상에 앉았다 일어난다(26단계 5차, 사용자: "저기를 사장실이라고 하고 플레이어 캐릭터 하나") | 돈이 모이는 제일 중요한 방에 내가 있다. 움직임은 뜻 없이 둘러보는 것뿐 — 손익으로 기뻐하거나 재촉하지 않는다 |
| VI 발동 | **비상 정지** — 경보등·경광등, 벨트 멈춤 | 거래소가 잠깐 멈추는 것 = 라인 일시 정지 |
| 상한가 근처 | 더미 위에 **'만차'**, 벨트 끝 정체 — 더 들어갈 자리가 없다 | 사려는 사람만 쌓이고 체결이 안 된다 |
| 하한가 근처 | 벨트 끝 정체 — 팔려는 상자가 줄을 섰다 | |
| 투자 유의(경고·과열·정리매매) | 라인 아래 **노란 안전 테이프** | 조심할 곳 |
| 장 전·장 후·데이마켓 | **야간조** — 체결이 난 라인만 불이 켜진다 | 실제로 거래되는 것만 돈다 |
| 시가·종가 단일가 | 기계는 켜졌는데 **벨트가 멈춤** — 주문만 모은다 | |
| 장 마감·휴장 | **소등** | |
| 장 단계가 바뀜(개장·단일가·마감) | **벽시계 종**이 울리고 위에 한 줄 알림. 시계는 지금 시각(초침까지) | 공장 종소리 = 근무 교대 |
| 시장 지수(코스피·QQQ) | **창밖 날씨**(맑음·흐림·비), 밤에는 밤하늘 | 공장 밖 세상 |
| 지금 도는 시장의 지수 수준·흐름 | 가운데 **전광판** — 국장 시간엔 코스피·코스닥, 미장 시간엔 나스닥100·S&P 500(지수 ETF), 최근 20일 종가 선 + 오늘 등락 | 공장 밖 시세판 |
| 시장별 총 수익률 | 사무실 **칠판**(국장 ₩ · 미장 $ 따로) — 수익률·손익·평가·오늘 변화·종목 수 | |
| 전체 수익률 | 창고 **내 금고** 이름표(오늘 변화까지) | |
| 최근 30일 더 산 것·판 것 | 명판의 **납품·출하 딱지**(+3주 들임 · −2주 내보냄) | 실제 거래가 공장의 설비 변화로 |
| 보는 사이 배당이 들어옴 | **동전이 배당 진열장으로 떨어진다**(축하·보상 없음) | 들어온 돈 |
| 배당을 받았다 | 그 라인 기계 발치 **동전**, 창고 배당 진열장 **금괴**(₩1,000·$1 에 하나, 통화 따로) | 들어온 돈 |
| 아직 안 가진 자리 | 생산동 바닥의 **노란 점선 구획** — 새 종목을 사면 라인이 들어설 자리 | 빈 바닥을 소품으로 메우면 뜻 없는 그림이 생긴다 |
| 계좌 전체 가치(토스 전체 수익률) | 창고 **내 금고 진열장의 지폐 줄** — 노란 선(4줄)까지가 산 값, 맨 위(8줄) 2배. 수익률 숫자는 진열장 위 탭 | 라인 더미와 같은 규칙을 계좌 전체에 |
| 판 것의 실현손익 | 사무실 아래 글판 둘(이달 배당 · 올해 실현수익) | |
| (뜻 없음) 라인 모자·기계 띠 색 | 라인을 가르는 이름표일 뿐 — **빨강·파랑은 쓰지 않는다**(오름·내림과 헷갈린다) | 없는 뜻을 만들지 않는다 |
| 지난번 본 뒤로 바뀐 것 | 들어올 때 **"지난번 본 뒤로"** 한 장 | 방치형의 "자리 비운 사이" |
| **(22단계) 토스에 걸어 둔 대기 주문** | **작업 지시서** — 매수는 기계 앞 빨간 집게, 매도는 선반 앞 파란 집게. 명판 위 「매수 대기·매도 대기 n주」 딱지 | 들일·내보낼 작업이 지시돼 있다. 색은 토스의 매수 빨강·매도 파랑 |
| 조건주문(감시 가격·목표 수익률) | 선반 지붕 위 **감시 센서** — 노란 불 감시 중, 회색 쉬는 중. 「감시 n」 딱지 | 값이 닿으면 저절로 움직이는 장치 |
| 안 가진 종목에 건 매수 주문 | 빈 구획의 **입고 대기 팔레트**(점선 상자) + 점선 명판 | 라인이 들어설 자리에 짐이 먼저 와 있다 |
| 주문 가능 현금(원화·달러) | 창고 옆 **현금 금고** — 문에 통화별 금액 | 다음 매수에 쓸 돈. 금액으로 무엇을 키우지 않는다 |
| 시장 전체 거래대금 순위(실시간 100위 안) | 명판 위 회색 **「거래대금 n위」** 딱지 | 사람이 많이 몰리는 라인 |
| 오늘 오른 업종 · 코스피 투자자별 순매수 · 달러 환율 | **전광판이 6초마다 넘긴다**(지수 → 업종 → 투자자/환율) | 공장 밖 시세판 |
| **(23단계) 오늘 시장에서 눈에 띈 종목**(토스 실시간 순위: 급등·급락 1d, 투자 유의 뺌 · 외국인 순매수, 국내만) | 위 벽 전광판 오른쪽 **코르크 게시판**의 크림 쪽지 — 급등 1위(빨강) · 급락 1위(파랑) · 외국인 순매수 1위. 지금 시장이 비었으면 다른 시장 것을 이름 붙여, 순위가 어제 것이면 날짜로 | 공장 벽 게시판 = 바깥 소식. 내 종목과 상관없고 "사라" 는 말이 없다. 장 직후 섞여 오는 반대 부호·0 은 뺀다 |
| **(23단계) 내 종목의 업종**(토스 섹터 중분류 · 오늘 업종 등락) | 명판 아래 왼쪽에 매단 **철판 꼬리표** — 업종 이름 + 오늘 업종 방향 ▲▼(한국식 색, % 는 마우스 — 토스 업종 이름이 길어 "자동차브랜드"). ETF 는 없음 | 이 라인이 같은 업종과 같이 움직이는지 견준다. 섹터 나무는 하루 묵힘(`store_data/sector_map.json`) |
| **(23단계) 시장이 바쁘게 움직임** — 실제 체결의 박자 · 체결 속도 · 실시간 거래대금 위 | 체결 하나 = 상자 하나를 **실제 체결 시각 간격대로**(몇 초 늦춰) 낸다 — 몰리면 우르르, 뜸하면 띄엄띄엄. 체결이 잦은 라인은 **벨트가 빨리 돈다**(초당 1건마다 +10px/s, 20~60). 전광판 아랫줄은 **흐르는 시세 띠**(다른 지수 → 거래대금 위 ▲▼ → 오른 업종 → 투자자 → 환율). 사무실 직원은 도는 라인이 있으면 **자판을 두드린다**(빠르기 = 전체 체결 속도). 세로 벨트는 그 열에서, 아래 벨트는 전체에서 가장 바쁜 라인 속도로 돈다. **대량 체결**(평소 체결의 3배 이상)이면 창고 바닥 **지게차**가 오른쪽 벽 ↔ 더미를 오간다 — 오른 체결은 빨강 리본 큰 상자를 싣고 들어오고(입고), 내린 체결은 빈 채로 와서 파랑 리본 상자를 싣고 나간다(출고) | 사용자: "주식시장은 바쁘게 여러 가지가 움직이잖아 — 이 안에서도". 움직임은 전부 실제 체결·순위에서 온다(지어낸 움직임 없음) |
| **(24단계) 호가** — 사려는·팔려는 주문 줄(토스 `/orderbook`, 5호가 잔량) | 명판 아랫단 **잔량 막대**(왼쪽 빨강 사려는 · 오른쪽 파랑 팔려는 · 가운데 눈금 반반). 반장이 1호가·잔량을 숫자로 | 토스 호가창 아래 잔량 막대 그대로 — 주식 앱에 있는 모양 |
| **(24단계) 결제** — 산·판 돈이 아직 결제 전(토스 거래내역 `settled=false`, 국내 D+2) | 현금 금고 문 아래 **봉투** + 「결제 대기 n」 꼬리표, 사장실을 누르면 결제일·금액 | 돈이 오는 중 |
| **(24단계) 계좌를 드나드는 돈** — 입금·출금·환전·이자·수수료·배당(거래내역 첫 쪽, 1분) | 금고방 천장에서 현금 금고로 이어진 **기송관** — 들어오면 캡슐이 내려오고 나가면 올라간다. 띠 노랑 원화 · 초록 달러. 처음 읽은 내역은 안 보내고 보는 사이 새로 생긴 것만 | 은행과 이은 관 — 돈의 길 |
| **(24단계) 거래정지·상장폐지·정리매매·상장 예정**(토스 종목 정보 `status`·`krxTradingSuspended`·`liquidationTrading`, 10분) | 거래정지·상장폐지 = 벨트를 가로지르는 **쇠사슬 + 노란 자물쇠**, 작업자 없음. 넷 다 명판 아래 꼬리표 | 라인을 잠갔다 |
| **(24단계) 장외 종목** — 정규 거래소 밖(토스 시장 US_ETC·KR_ETC). 상장폐지 뒤 장외로 옮겨 거래되는 종목도 토스에선 `ACTIVE` 로 온다(사용자 계좌에서 확인, 2026-12-15) | 토스가 시세를 안 주면(현재가 0) 명판 「시세 없음 · 장외」, 더미는 비우고 원금선만, 칠판에 「장외 n 시세 없음」(토스 합계에 0 으로 든다). 시세가 있으면 명판 아래 「장외」 꼬리표 | 0원이 아니라 모르는 것 — 없는 손실을 그리지 않는다 |
| 수수료율 · 팔 수 있는 수량 · 종목 수급(외국인·기관·개인)·공매도·프로그램·신용·대차 | 그림 없음 — 사무실·라인을 누르면 사람이 말한다(하루 단위 기록은 날짜를 같이) | 하루 한 번 바뀌는 숫자를 움직임으로 그리면 없는 뜻이 생긴다 |

## 5. 쓰기 편하게 — 적용 목록

1. 한국식 색(빨강 오름·파랑 내림).
2. 라인마다 **더미 + 원금선** — 숫자를 안 읽어도 "벌었나 잃었나" 가 높이로 보인다.
3. 체결이 **더미에 들어가고 나가는** 흐름 — 오르면 쌓이고 내리면 빠진다.
4. **그림 범례**: 문단 대신 작은 그림 + 한 줄 뜻(표 4를 그대로).
5. **무엇이든 누르면 숫자로 답한다**(라인 = 반장, 사무실, 금고).
6. **"지난번 본 뒤로"** — 보상 없이 바뀐 것만.
7. 매매 축하·재촉 없음. 움직임은 조용하게, 경고만 크게.

## 6. 무료 에셋 비교 (2026-12-14, 사용자: "pinterest 나 다른 곳에서 찾고 무료 에셋 비교해 가면서, 따와도 된다")

공개 저장소라 **재배포가 되는 라이선스(CC0)만** 그림 파일로 들인다. 돈 쓰지 않기.

| 후보 | 라이선스 | 시점·크기 | 판단 |
|---|---|---|---|
| **Kenney Tiny Factory** (130칸, 2026-09) | CC0 | 위에서 본 16×16 — 컨베이어·기계·안전모 작업자·상자·선반·배관·안전 줄무늬 | **채택.** 참고 그림과 가장 가까운 말투(주황 바닥·푸른 철판·2px 외곽선). OpenGameArt 거울에서 받음 |
| rubberduck "factory tileset" (OpenGameArt) | CC0 | 16×16, Kenney 와 어울리게 그림 | 보류 — 겹치는 칸이 많다(사이트가 자동 접속을 막아 미리보기 못 봄) |
| RGS_Dev CC0 Top Down Template | CC0 | 일반 지형 견본 | 공장 칸이 없다 |
| BELTWORKS 16×16 Factory & Conveyor (무료 데모) | 밝혀지지 않음 | 컨베이어 이음매가 좋다 | 라이선스가 불분명해 안 씀 |
| reodesuxz Factory & Industrial (16×16) | 무료·상업 허용 | **옆에서 본** 플랫포머 | 시점이 다르다 |
| CraftPix Industrial Zone | CraftPix 라이선스 | 32×32 플랫포머 | 재배포 조건 때문에 안 씀 |
| Modern Factory & Warehouse 등 itch 유료 팩 | 유료 | — | 돈 안 쓰기 |
| Pixelcoon Factory/Tycoon UI Kit | 유료 | 공장·방치형 UI 조각 | 참고만(명판·칠판 말투) |
| Pinterest "Idle Game UI"·"Pixel Art Factory Layout" | — | 참고 그림 | 구도·UI 말투 참고만. 그림을 가져오지 않는다(저작권 불명) |

- 쓰는 법: 뜻이 없는 것(바닥·사람·서랍장)은 칸을 그대로, 뜻이 실린 것(기계 화면·등·선반·상자 띠)은 같은 색·외곽선으로 우리가 그린다(`docs/WORLD.md`).
- 출처 표기: `web/public/sprites/CREDITS.md`.

- (26단계) **Kenney Pixel UI Pack**(CC0, 750개, OpenGameArt) — `9-Slice/Ancient` 판을 8배로 보고 짜임만 배움(그림은 손으로 다시 찍음, `docs/WORLD.md` 「AI 티 걷기」).
  OpenGameArt 「Simple Clock 16x16」(MSavioti) — 시계 짜임(깨끗한 원·바늘 둘·가운데 점). 9칸 나눔 길잡이: 테 두께만 배율로 곱하고 자르는 폭은 그림 그대로.

## 출처

- [CNBC — Fidelity StockCity](https://www.cnbc.com/2014/11/18/coming-soon-a-virtual-world-for-your-real-stock-portfolio.html)
- [Ambient device (Wikipedia)](https://en.wikipedia.org/wiki/Ambient_device) · [Pousman & Stasko, A Taxonomy of Ambient Information Systems](https://faculty.cc.gatech.edu/~stasko/papers/avi06.pdf)
- [Risch, On the Role of Metaphor in Information Visualization](https://arxiv.org/pdf/0809.0884) · [Hiniker 외, Toward the Operationalization of Visual Metaphor](https://faculty.washington.edu/aragon/pubs/Hiniker2017_Visual_Metaphor.pdf)
- [An Empirical Study on Using Visual Metaphors in Visualization](https://philpapers.org/archive/FLOAES-2.pdf) · [Ziemkiewicz & Kosara, Implied Dynamics](https://kosara.net/papers/2010/Ziemkiewicz-AVI-2010.pdf)
- [The Many Tendrils of the Octopus Map](https://arxiv.org/html/2501.14903) · [Stock Market Visualization (Map of the Market 포함)](https://arxiv.org/pdf/1802.05264)
- [Shapez 2 Devlog 013 — The visuals](https://steamcommunity.com/games/1318690/announcements/detail/3821928016070944259) · [Factorio Friday Facts #276](https://factorio.com/blog/post/fff-276) · [Factory games where watching the machine run is the point](https://gamefoundry.games/blog/factory-games-most-satisfying-automation)
- [Idle and Incremental Game Design: The Design of Waiting](https://gamedesign.gg/articles/idle-and-incremental-game-design/) · [DragonScape Idle](https://gapko.itch.io/dragonscape-idle)
- [Robinhood $7.5M "gamification" 합의](https://www.velaw.com/insights/game-over-robinhood-pays-7-5-million-to-resolve-gamification-securities-violations/) · [Tierney, Gamification and securities regulation](https://am.aals.org/wp-content/uploads/sites/4/2022/02/Tierney-Securities-Regulation.pdf)
- [Why Korean Stock Charts Use Red Instead of Green](https://rebeccas-korean-note.ghost.io/why-korean-stock-charts-use-red-instead-of-green/)
- [토스 Simplicity 21](https://toss.im/tossfeed/article/toss-simplicity21) · [Nicky Case, Explorable Explanations design patterns](https://blog.ncase.me/explorable-explanations-4-more-design-patterns/)
- [Kenney Tiny Factory](https://kenney.nl/assets/tiny-factory) · [OpenGameArt 거울](https://opengameart.org/content/tiny-factory) · [rubberduck factory tileset](https://opengameart.org/content/factory-tileset) · [RGS_Dev CC0 template](https://rgsdev.itch.io/free-cc0-top-down-tileset-template-pixel-art) · [itch Factory+Pixel Art 태그](https://itch.io/game-assets/tag-factory/tag-pixel-art) · [Pixelcoon](https://pixelcoon.itch.io/) · [Pinterest Idle Game UI](https://www.pinterest.com/ideas/idle-game-ui/902373545358/)
- [Game UI/UX Designer SKILL.md](https://www.thepromptindex.com/skill/1352-game-ui-ux) · [Sunstrike — What Is Game UI](https://sunstrikestudios.com/en/blog/what-is-game-ui/) · [Zap Code — UI & UX through idle games](https://www.zapcode.dev/learn/clicker-idle-games-with-ui-ux-design)


## 7. 주식의 모든 과정 → 게임 (24단계 점검표, 2026-12-15 사용자: "주식에서 일어나는 모든 과정이 게임 안에 담겨야 해")

| 과정 | 게임 | 근거(토스) |
|---|---|---|
| 돈을 넣고 뺀다·환전 | 기송관 캡슐 · 현금 금고 | transactions DEPOSIT·WITHDRAWAL·EXCHANGE_* |
| 주문을 건다(대기·부분 체결·정정·취소 접수) | 작업 지시서·딱지, 반장 말("2주 체결", "취소 접수 중") | orders OPEN |
| 조건을 걸어 둔다 | 감시 센서 | conditional-orders |
| 호가에 줄을 선다 | 명판 잔량 막대 | orderbook |
| 체결된다(박자·크기·방향) | 상자·벨트 속도·지게차 | trades |
| 단일가·VI·상하한가 | 벨트 멈춤·경광등·전화·만차 | market-calendar · warnings · price-limits |
| 투자 유의·거래정지·정리매매·상장폐지 | 노란 테이프 · 사슬·자물쇠 · 꼬리표 | warnings · stocks |
| 상장폐지 뒤 장외 거래 | 「장외」, 시세가 없으면 「시세 없음」(손실로 안 그림) | stocks market US_ETC·KR_ETC |
| 결제(D+2) | 결제 대기 봉투 | transactions settled |
| 가진 것의 가치 | 더미·원금선·금고 지폐 | holdings |
| 배당·이자 | 동전·금괴·캡슐 | transactions DIVIDEND·INTEREST |
| 판 것의 손익·수수료·세금 | 글판·사장실 말 | transactions |
| 시장 전체(지수·업종·순위·수급·환율) | 창밖 날씨·전광판·게시판·업종 꼬리표 | market-indicators · sectors · rankings · exchange-rate |
| **아직 없는 것** | 주문 넣기(쓰기 API — 사용자가 분명히 말할 때만) · 서킷브레이커/사이드카(토스 API 에 없음) · 유상증자·분할 같은 기업 행사 예정(API 에 없음, 지난 입고는 캡슐/말로만) | — |
