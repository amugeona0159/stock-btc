# 토스 ↔ 공장 대응표

토스증권 Open API 의 기능·필드·상태값(토스 낱말) 전부를 공장 화면의 자리에 잇는다. **원본은 `server/marketlens/factory/toss_map.py`**,
이 문서는 `scripts/toss_map_doc.py` 가 만든다(손으로 고치지 말 것). 빈칸은 `test_toss_map.py` 가 막는다.

상태: 화면 = 그림·글판·말로 나온다 · 안쪽 = 화면을 움직이는 데 쓴다 · 안 냄 = 규칙으로 숨긴다 · 보류 = 아직 안 만든 쓰기(조건주문 — 사용자가 말할 때만) · 아직 = 채울 자리

합계 578 — 화면 412 · 안쪽 105 · 안 냄 24 · 보류 37 · **아직** 0

## 공장 자리

| 자리 | 뜻 | 이어진 토스 낱말 수 |
|---|---|---|
| `line` | 종목 라인(가진 종목 하나 = 라인 하나) | 9 |
| `line.card` | 라인 명판 — 로고·종목명·수량·평가금액·등락률 | 17 |
| `line.pile` | 라인 더미 — 평가금액 ÷ 투자원금(원금 6상자) | 5 |
| `line.machine` | 라인 기계 모니터 선 — 최근 체결가 흐름(빨강 오름·파랑 내림) | 2 |
| `line.belt` | 라인 벨트·상자 — 시장 체결(박자·크기·방향), 큰 체결 쿵 — 색과 상관없이 하역장으로(내 더미엔 안 들어간다) | 5 |
| `line.mine` | 금 테 상자 — 내 체결(매수는 내 더미로 들어가고 매도는 더미에서 하역장으로) | 4 |
| `dock` | 하역장 — 내려온 체결 상자를 팔레트에 쌓고 지게차가 싣고 나간다(몰리면 지게차가 늘어난다) | 2 |
| `line.beacon` | 경광등·전화 — VI 발동, 15분 사이 큰 움직임 | 8 |
| `line.full` | 만차 — 상한가·하한가 근처 | 5 |
| `line.tape` | 노란 테이프 — 투자 유의(과열·경고·위험·신주인수권) | 8 |
| `line.chain` | 사슬·자물쇠 — 거래정지·상장폐지 | 3 |
| `line.tag` | 명판 꼬리표 — 정리매매·장외·상장 예정 | 10 |
| `line.slip` | 작업 지시서 — 체결 대기 주문(매수 빨강·매도 파랑) | 16 |
| `line.sensor` | 감시 센서 — 조건주문 | 15 |
| `line.book` | 호가 잔량 막대 — 매수(빨강)·매도(파랑) 잔량 비율 | 5 |
| `line.coins` | 기계 옆 동전 — 이 종목 올해 배당 | 2 |
| `line.chips` | 명판 딱지 — 최근 30일 들임·내보냄, 거래대금 순위, 감시 건수 | 12 |
| `line.sector` | 업종 명찰 — 토스 섹터 이름 + 오늘 섹터 방향 | 20 |
| `talk.line` | 반장 말(라인을 누르면) — 내 몫·오늘·주문·순매수 표 | 194 |
| `talk.line.order` | 반장 말 「주문」 — 주문판(사기·팔기)·확인표·체결 대기 정정·취소(27단계) | 10 |
| `app.order` | 앱 종목 「주문」 판 — 같은 주문판·확인표(`web/src/order/`) | 10 |
| `talk.line.trend` | 반장 말 「동향」 — 하루 단위 투자자·공매도·프로그램·신용·대차 | 40 |
| `board.market` | 칠판 둘 — 국내·미국 총 수익률(손익금액·평가금액·일간 손익) | 17 |
| `slate` | 글판 — 이달 배당·올해 실현수익 | 6 |
| `boss.trophy` | 배당 진열장 — 올해 배당(금괴, 통화 따로) | 2 |
| `boss.vault` | 내 금고 — 토스 전체 손익률 | 3 |
| `boss.cash` | 현금 금고 — 매수 가능 금액(원화·달러) | 3 |
| `boss.envelope` | 결제 대기 봉투 | 4 |
| `boss.ledger` | 「내 계좌」 판 — 평가금액·투자원금·결제 대기·30일 입출금 | 12 |
| `boss.tube` | 기송관 캡슐 — 입금·출금·환전·이자·수수료·배당 | 12 |
| `talk.boss` | 사장 말(사장실을 누르면) — 번 돈·드나든 돈 | 28 |
| `office.monitor` | 사무실 데스크 모니터 — 장 단계·다음 바뀜 / 체결 대기·감시 건수 | 37 |
| `talk.office` | 관제 요원 말(사무실을 누르면) — 시장·현금·주문 | 18 |
| `tv` | 전광판 — 시장 지표(지수) 선·값, 흐르는 시세 띠 | 50 |
| `outside` | 창밖 날씨 — 시장 지표 등락 | 8 |
| `notice` | 게시판 쪽지 — 급등·급락·외국인 순매수 1위 | 10 |
| `rankwin` | 순위 창 — 급등·급락·거래대금·투자자별 순매수 | 27 |
| `clock` | 벽시계·종 — 장 단계가 바뀌면 울린다 | 26 |
| `head.chips` | 머리줄 칩 — 국내·미국 장 단계 | 37 |
| `curbtn` | ₩·$ 단추 — 토스 환율로 보기 통화를 바꾼다(더하지 않는다) | 8 |
| `setup` | 공장 출입증 창 — 토스 키 넣기·계좌 고르기(첫째·둘째) | 24 |
| `offline` | 사유 한 줄·끊김 띠 — 원문 오류 대신 사람 말 | 16 |
| `chart` | 차트 프로그램 — 봉 차트·실시간 시세 | 10 |
| `app` | 앱 화면 #app — 종목·현재가·체결 | 6 |
| `search` | 종목 검색 — 전체 종목 목록 | 14 |
| `stand` | 종목 상태 판정 — 상장·장외·정리매매·거래정지(꼬리표·사슬·반장 말이 이걸 쓴다) | 7 |

## 토스 기능

| 토스 | 토스 낱말 | 상태 | 공장 자리 | 공장 낱말 · 이유 |
|---|---|---|---|---|
| `POST /oauth2/token` | OAuth2 액세스 토큰 발급 | 안쪽 | setup, offline | 출입증 · 키로 출입증(토큰)을 받는다 — 실패는 출입증 창이 사람 말로 |
| `GET /api/v1/orderbook` | 호가 조회 | 화면 | line.book, talk.line | 호가 |
| `GET /api/v1/prices` | 현재가 조회 | 화면 | line.card, talk.line, app | 현재가 · 같은 값을 보유 주식(lastPrice)·체결(trades)에서 받는다 — 따로 부르지 않는다 |
| `GET /api/v1/trades` | 최근 체결 내역 조회 | 화면 | line.belt, line.machine, dock, talk.line | 체결 |
| `GET /api/v1/price-limits` | 상/하한가 조회 | 화면 | line.full, talk.line | 상한가·하한가 |
| `GET /api/v1/candles` | 캔들 차트 조회 | 화면 | chart, line.beacon, app | 봉 |
| `GET /api/v1/stocks` | 종목 기본 정보 조회 | 화면 | stand, line.tag, line.card | 종목 기본 정보 |
| `GET /api/v1/stocks/all` | 마켓별 전체 종목 조회 | 화면 | search | 전체 종목 |
| `GET /api/v1/stocks/{symbol}/warnings` | 매수 유의사항 조회 | 화면 | line.tape, line.beacon, talk.line | 매수 유의사항 |
| `GET /api/v1/stocks/{symbol}/investor-trading` | 투자자별 매매동향 조회 | 화면 | talk.line.trend | 투자자별 매매동향 |
| `GET /api/v1/stocks/{symbol}/program-trades` | 프로그램매매 동향 조회 | 화면 | talk.line.trend | 프로그램매매 |
| `GET /api/v1/stocks/{symbol}/short-selling` | 공매도 동향 조회 | 화면 | talk.line.trend | 공매도 |
| `GET /api/v1/stocks/{symbol}/credit-trades` | 신용거래 동향 조회 | 화면 | talk.line.trend | 신용거래 |
| `GET /api/v1/stocks/{symbol}/securities-lending` | 대차거래 동향 조회 | 화면 | talk.line.trend | 대차거래 |
| `GET /api/v1/exchange-rate` | 환율 조회 | 화면 | curbtn, talk.office, tv | 환율 |
| `GET /api/v1/market-calendar/KR` | 국내 장 운영 정보 조회 | 화면 | head.chips, clock, office.monitor, line | 국내 장 운영 |
| `GET /api/v1/market-calendar/US` | 해외 장 운영 정보 조회 | 화면 | head.chips, clock, office.monitor, line | 해외 장 운영 |
| `GET /api/v1/rankings` | 주식 랭킹 조회 | 화면 | notice, rankwin, line.chips, tv | 주식 랭킹 |
| `GET /api/v1/rankings/investor-trading` | 투자자별 순매수·순매도 랭킹 조회 | 화면 | notice, rankwin | 투자자별 순매수·순매도 랭킹 |
| `GET /api/v1/market-indicators/prices` | 시장 지표 현재가 조회 | 화면 | tv, outside | 시장 지표 현재가 · 같은 값을 지수 봉의 마지막 종가에서 받는다 — 따로 부르지 않는다 |
| `GET /api/v1/market-indicators/{symbol}/candles` | 시장 지표 캔들 차트 조회 | 화면 | tv, outside | 시장 지표 봉 |
| `GET /api/v1/market-indicators/{symbol}/investor-trading` | 투자자별 매매대금 조회 | 화면 | tv | 시장 투자자별 매매대금 |
| `GET /api/v1/sectors` | 섹터 목록 조회 | 화면 | line.sector | 섹터 목록 |
| `GET /api/v1/sectors/rankings` | 섹터 랭킹 조회 | 화면 | line.sector, tv | 섹터 랭킹 |
| `GET /api/v1/sectors/{sectorId}` | 섹터 상세 조회 | 화면 | talk.line | 섹터 상세 · 섹터 한 줄 요약·기간별 등락률 → 반장 말 |
| `GET /api/v1/sectors/{sectorId}/stocks` | 섹터 구성 주식 조회 | 화면 | line.sector | 섹터 구성 주식 |
| `GET /api/v1/sectors/{sectorId}/etfs` | 섹터 관련 ETF 조회 | 화면 | talk.line | 섹터 관련 ETF · 반장 말 |
| `GET /api/v1/accounts` | 계좌 목록 조회 | 화면 | setup | 계좌 목록 |
| `GET /api/v1/holdings` | 보유 주식 조회 | 화면 | line, line.card, line.pile, board.market, boss.vault, boss.ledger | 보유 주식 |
| `GET /api/v1/transactions` | 거래내역 조회 | 화면 | boss.tube, boss.envelope, slate, boss.trophy, line.coins, line.chips, talk.boss | 거래내역 |
| `GET /api/v1/orders` | 주문 목록 조회 | 화면 | line.slip, line.chips, office.monitor, talk.line, talk.office | 주문 목록 |
| `POST /api/v1/orders` | 주문 생성 | 화면 | talk.line.order, app.order | 주문 넣기 · 확인표 → 확인 두 걸음(`factory/order.py`) — 확인표에 보인 그대로만 나간다 |
| `GET /api/v1/orders/{orderId}` | 주문 상세 조회 | 안쪽 | talk.line | 주문 상세 · 목록에 같은 내용이 오므로 목록으로 읽는다 |
| `POST /api/v1/orders/{orderId}/modify` | 주문 정정 | 화면 | talk.line.order, app.order | 정정 · 확인표 → 확인 두 걸음(`factory/order.py`) — 확인표에 보인 그대로만 나간다 — 주문 번호 대신 서버가 만든 표(ref)로 고른다 |
| `POST /api/v1/orders/{orderId}/cancel` | 주문 취소 | 화면 | talk.line.order, app.order | 취소 · 확인표 → 확인 두 걸음(`factory/order.py`) — 확인표에 보인 그대로만 나간다 — 주문 번호 대신 서버가 만든 표(ref)로 고른다 |
| `POST /api/v1/conditional-orders` | 조건주문 생성 | 보류 |  | 조건주문 생성 · 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `GET /api/v1/conditional-orders` | 조건주문 목록 조회 | 화면 | line.sensor, line.chips, office.monitor, talk.line | 조건주문 목록 |
| `GET /api/v1/conditional-orders/{conditionalOrderId}` | 조건주문 상세 조회 | 안쪽 | talk.line | 조건주문 상세 · 목록에 같은 내용이 오므로 목록으로 읽는다 |
| `DELETE /api/v1/conditional-orders/{conditionalOrderId}` | 조건주문 취소 | 보류 |  | 조건주문 취소 · 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `POST /api/v1/conditional-orders/{conditionalOrderId}/modify` | 조건주문 수정 | 보류 |  | 조건주문 수정 · 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `GET /api/v1/buying-power` | 매수 가능 금액 조회 | 화면 | boss.cash, talk.office, talk.boss | 매수 가능 금액 |
| `GET /api/v1/sellable-quantity` | 판매 가능 수량 조회 | 화면 | talk.line | 판매 가능 수량 |
| `GET /api/v1/commissions` | 매매 수수료 조회 | 화면 | talk.office | 매매 수수료 |

## 토스 필드

| 토스 | 토스 낱말 | 상태 | 공장 자리 | 공장 낱말 · 이유 |
|---|---|---|---|---|
| `ApiResponse.result` | 성공 응답의 페이로드 | 안쪽 | offline | 응답 봉투 — 실패면 그 칸만 비우고 사람 말 한 줄 |
| `ErrorResponse.error` | error | 안 냄 | offline | 원문 오류를 화면에 내지 않는다 — 사유 한 줄 |
| `ApiError.requestId` | 요청을 식별하는 고유 ID | 안 냄 | offline | 원문 오류·요청 ID 를 화면에 내지 않는다 — 사유 한 줄 |
| `ApiError.code` | 에러 코드 | 안 냄 | offline | 원문 오류·요청 ID 를 화면에 내지 않는다 — 사유 한 줄 |
| `ApiError.message` | 사용자에게 노출 가능한 에러 메시지 | 안 냄 | offline | 원문 오류·요청 ID 를 화면에 내지 않는다 — 사유 한 줄 |
| `ApiError.data` | 에러 해결 힌트 | 안 냄 | offline | 원문 오류·요청 ID 를 화면에 내지 않는다 — 사유 한 줄 |
| `OAuth2TokenRequest.grant_type` | 인증 방식 | 안쪽 | setup | 출입증 창에 넣은 키로 출입증을 받는다 — 비밀값은 다시 안 보인다 |
| `OAuth2TokenRequest.client_id` | 발급받은 클라이언트 ID | 안쪽 | setup | 출입증 창에 넣은 키로 출입증을 받는다 — 비밀값은 다시 안 보인다 |
| `OAuth2TokenRequest.client_secret` | 발급받은 클라이언트 시크릿 | 안쪽 | setup | 출입증 창에 넣은 키로 출입증을 받는다 — 비밀값은 다시 안 보인다 |
| `OAuth2TokenResponse.access_token` | JWT 형식의 access token | 안쪽 | setup | 출입증(토큰) — 만료 전에 새로 받는다 |
| `OAuth2TokenResponse.token_type` | 토큰 타입 | 안쪽 | setup | 출입증(토큰) — 만료 전에 새로 받는다 |
| `OAuth2TokenResponse.expires_in` | 토큰 만료까지 남은 초 | 안쪽 | setup | 출입증(토큰) — 만료 전에 새로 받는다 |
| `OAuth2ErrorResponse.error` | 에러 코드 | 안 냄 | setup, offline | 원문 대신 출입증 창이 'IP 막힘·키 틀림' 을 사람 말로 |
| `OAuth2ErrorResponse.error_description` | 에러 상세 설명 (선택) | 안 냄 | setup, offline | 원문 대신 출입증 창이 'IP 막힘·키 틀림' 을 사람 말로 |
| `OAuth2ErrorResponse.error_uri` | 에러 정보가 게시된 페이지 URI (선택) | 안 냄 | setup, offline | 원문 대신 출입증 창이 'IP 막힘·키 틀림' 을 사람 말로 |
| `OrderbookEntry.price` | 호가 | 화면 | talk.line | 매수·매도 1호가 |
| `OrderbookEntry.volume` | 잔량 | 화면 | line.book, talk.line | 잔량 |
| `OrderbookResponse.timestamp` | 데이터 시각 | 안쪽 | line.book | 호가 시각 — 오래되면 막대를 안 그린다 |
| `OrderbookResponse.currency` | currency | 화면 | talk.line | ₩·$ |
| `OrderbookResponse.asks` | 매도호가 목록 (낮은 가격순) | 화면 | line.book, talk.line | 매도호가(파랑) |
| `OrderbookResponse.bids` | 매수호가 목록 (높은 가격순) | 화면 | line.book, talk.line | 매수호가(빨강) |
| `PriceResponse.symbol` | 종목 심볼 | 안쪽 | app |  |
| `PriceResponse.timestamp` | 데이터 시각 | 안쪽 | app |  |
| `PriceResponse.lastPrice` | 현재가 | 화면 | app, line.card | 현재가 |
| `PriceResponse.currency` | currency | 화면 | app | ₩·$ |
| `Trade.price` | 체결가 | 화면 | line.machine, line.belt, talk.line | 체결가 — 직전과 견줘 상자 색 |
| `Trade.volume` | 체결 수량 | 화면 | line.belt, dock | 체결 수량(상자 크기) |
| `Trade.timestamp` | 체결 시각 | 화면 | line.belt, talk.line | 체결 시각(박자) |
| `Trade.currency` | currency | 안쪽 | line.belt |  |
| `PriceLimitResponse.timestamp` | 데이터 시각 | 안쪽 | line.full |  |
| `PriceLimitResponse.upperLimitPrice` | 상한가 | 화면 | line.full, talk.line | 상한가 |
| `PriceLimitResponse.lowerLimitPrice` | 하한가 | 화면 | line.full, talk.line | 하한가 |
| `PriceLimitResponse.currency` | currency | 안쪽 | line.full |  |
| `CandlePageResponse.candles` | 캔들 목록 | 화면 | chart, line.beacon | 봉 |
| `CandlePageResponse.nextBefore` | 다음 페이지 조회 시 `before` 쿼리 파라미터에 그대로 전달 | 안쪽 | chart | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `Candle.timestamp` | 봉 기준 시각 | 화면 | chart | 봉 시각 |
| `Candle.openPrice` | 시가 | 화면 | chart | 시가 |
| `Candle.highPrice` | 고가 | 화면 | chart | 고가 |
| `Candle.lowPrice` | 저가 | 화면 | chart | 저가 |
| `Candle.closePrice` | 종가 | 화면 | chart, line.beacon | 종가 |
| `Candle.volume` | 거래량 | 화면 | chart, talk.line | 거래량(평소의 n배) |
| `Candle.currency` | currency | 안쪽 | chart |  |
| `StockInfo.symbol` | 종목 심볼 | 안쪽 | stand |  |
| `StockInfo.name` | 종목명 (한글) | 화면 | line.card, talk.line | 종목명 |
| `StockInfo.englishName` | 영문 종목명 | 화면 | talk.line | 영문 종목명 |
| `StockInfo.isinCode` | 국제증권식별번호 (ISO 6166) | 안 냄 |  | 표준 코드 — 사람이 읽을 이름·기호가 이미 있다(같은 종목을 이어 붙이는 데만) |
| `StockInfo.market` | 상장 시장 | 화면 | stand, line.tag, talk.line | 상장 시장(장외) |
| `StockInfo.securityType` | 종목 유형 | 화면 | talk.line | 종목 유형 |
| `StockInfo.isCommonShare` | 보통주 여부 | 화면 | talk.line | 보통주·우선주 |
| `StockInfo.status` | 상장 상태 | 화면 | stand, line.tag, line.chain | 상장 상태 |
| `StockInfo.currency` | currency | 안쪽 | line.card |  |
| `StockInfo.listDate` | 상장일 (YYYY-MM-DD, KST 기준) | 화면 | talk.line | 상장일 |
| `StockInfo.delistDate` | 상장폐지일 (YYYY-MM-DD, KST 기준) | 화면 | talk.line, line.tag | 상장폐지일 |
| `StockInfo.sharesOutstanding` | 발행주식수 | 화면 | talk.line | 발행주식수 |
| `StockInfo.leverageFactor` | 레버리지 배수 | 화면 | talk.line | 레버리지 배수 |
| `StockInfo.koreanMarketDetail` | 국내 시장 상세 정보 | 화면 | stand | 국내 시장 상세 |
| `KrMarketDetail.liquidationTrading` | 정리매매 여부 (상장폐지 절차 진행 중) | 화면 | line.tag, stand | 정리매매 |
| `KrMarketDetail.nxtSupported` | NXT 대체거래소 지원 여부 | 화면 | talk.line | NXT 거래 가능 |
| `KrMarketDetail.krxTradingSuspended` | KRX 거래정지 여부 | 화면 | line.chain, stand | 거래정지(KRX) |
| `KrMarketDetail.nxtTradingSuspended` | NXT 거래정지 여부 | 화면 | talk.line | NXT 거래정지 |
| `StockWarning.warningType` | 유의사항 유형 | 화면 | line.tape, line.beacon, talk.line | 유의사항 |
| `StockWarning.exchange` | 거래소 코드 (KRX, NXT 등 물리적 거래소 단위) | 안쪽 | line.tape |  |
| `StockWarning.startDate` | 적용 시작일 (inclusive, YYYY-MM-DD, KST 기준) | 화면 | talk.line | 적용 시작일 |
| `StockWarning.endDate` | 적용 종료일 (inclusive, YYYY-MM-DD, KST 기준) | 화면 | talk.line | 적용 종료일 |
| `ListedStock.symbol` | 종목 심볼 | 화면 | search | 종목 기호 |
| `ListedStock.name` | 종목명 (한글) | 화면 | search | 종목명 |
| `ListedStock.securityType` | 종목 유형 | 안쪽 | search | 검색 목록의 종류 구분 |
| `ListedStock.isCommonShare` | 보통주 여부 | 안쪽 | search | 종목 검색에서 보통주를 우선주 앞에 둔다 |
| `ListedStock.isinCode` | ISIN 코드 | 안 냄 |  | 표준 코드 — 이름·기호로 고른다 |
| `StockInvestorTradingResponse.nextUntil` | 다음 페이지 조회 기준일 | 안쪽 | talk.line.trend | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `StockInvestorTradingResponse.records` | 일별 투자자 매매동향 기록 목록 (최신순) | 화면 | talk.line.trend, talk.line | 일별 투자자 매매동향 |
| `StockInvestorTradingRecord.date` | 매매 기준일 | 화면 | talk.line | 매매 기준일 |
| `StockInvestorTradingRecord.updatedAt` | 기록 전체의 마지막 갱신 시각 (투자자별 매매동향과 `foreignerHolding`·`cfd` 반영 포함) | 안쪽 | talk.line | 잠정·확정 가름 |
| `StockInvestorTradingRecord.individual` | 개인 | 화면 | talk.line | 개인 |
| `StockInvestorTradingRecord.foreigner` | 등록외국인 | 화면 | talk.line | 외국인 |
| `StockInvestorTradingRecord.institution` | 기관 합계 | 화면 | talk.line | 기관 |
| `StockInvestorTradingRecord.otherCorporation` | 기타법인 | 화면 | talk.line | 기타법인 |
| `StockInvestorTradingRecord.foreignerHolding` | 외국인 보유 현황 | 화면 | talk.line | 외국인 보유 |
| `StockInvestorTradingRecord.cfd` | CFD(차액결제거래) 잔고 현황 | 화면 | talk.line | CFD 잔고 |
| `InvestorTradingVolume.buyVolume` | 매수 거래량 (주, 정수) | 화면 | talk.line | 매수량 |
| `InvestorTradingVolume.sellVolume` | 매도 거래량 (주, 정수) | 화면 | talk.line | 매도량 |
| `InvestorTradingVolume.netBuyVolume` | 순매수 거래량 (주, 정수) | 화면 | talk.line | 순매수 |
| `StockInstitutionTradingVolume.buyVolume` | 기관 합계 매수 거래량 (주, 정수) | 화면 | talk.line | 기관 매수량 |
| `StockInstitutionTradingVolume.sellVolume` | 기관 합계 매도 거래량 (주, 정수) | 화면 | talk.line | 기관 매도량 |
| `StockInstitutionTradingVolume.netBuyVolume` | 기관 합계 순매수 거래량 (주, 정수) | 화면 | talk.line | 기관 순매수 |
| `StockInstitutionTradingVolume.breakdown` | 기관 세부 7개 분류별 거래량 | 화면 | talk.line | 기관 세부 |
| `StockInstitutionTradingBreakdown.financialInvestment` | 금융투자 | 화면 | talk.line | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `StockInstitutionTradingBreakdown.insurance` | 보험 | 화면 | talk.line | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `StockInstitutionTradingBreakdown.trust` | 투신 | 화면 | talk.line | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `StockInstitutionTradingBreakdown.privateEquityFund` | 사모펀드 | 화면 | talk.line | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `StockInstitutionTradingBreakdown.bank` | 은행 | 화면 | talk.line | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `StockInstitutionTradingBreakdown.otherFinancialInstitution` | 기타금융 | 화면 | talk.line | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `StockInstitutionTradingBreakdown.pensionFund` | 연기금 | 화면 | talk.line | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `ForeignerHolding.holdingQuantity` | 외국인 보유 주식 수 (주, 정수) | 화면 | talk.line | 외국인 보유 주식 수 |
| `ForeignerHolding.limitQuantity` | 외국인 보유 한도 주식 수 (주, 정수) | 화면 | talk.line | 외국인 보유 한도 |
| `ForeignerHolding.holdingRate` | 외국인 보유 비율 (소수 비율) | 화면 | talk.line | 외국인 보유율 |
| `CfdBalance.buyBalanceQuantity` | CFD 매수 잔고 수량 (주, 정수) | 화면 | talk.line.trend | CFD 매수·매도 잔고 |
| `CfdBalance.buyBalanceRate` | CFD 매수 잔고 비율 (소수 비율) | 화면 | talk.line.trend | CFD 매수·매도 잔고 |
| `CfdBalance.sellBalanceQuantity` | CFD 매도 잔고 수량 (주, 정수) | 화면 | talk.line.trend | CFD 매수·매도 잔고 |
| `CfdBalance.sellBalanceRate` | CFD 매도 잔고 비율 (소수 비율) | 화면 | talk.line.trend | CFD 매수·매도 잔고 |
| `ProgramTradesResponse.nextUntil` | 다음 페이지 조회 기준일 | 안쪽 | talk.line.trend | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `ProgramTradesResponse.records` | 일별 프로그램매매 기록 목록 (최신순) | 화면 | talk.line.trend | 일별 프로그램매매 |
| `ProgramTradeRecord.date` | 매매 기준일 | 화면 | talk.line.trend | 기준일 |
| `ProgramTradeRecord.arbitrage` | 차익거래 | 화면 | talk.line.trend | 차익거래 |
| `ProgramTradeRecord.nonArbitrage` | 비차익거래 | 화면 | talk.line.trend | 비차익거래 |
| `ProgramTradingVolume.buyVolume` | 프로그램 매수 거래량 (주, 정수) | 화면 | talk.line.trend | 프로그램 매수 |
| `ProgramTradingVolume.sellVolume` | 프로그램 매도 거래량 (주, 정수) | 화면 | talk.line.trend | 프로그램 매도 |
| `ProgramTradingVolume.netBuyVolume` | 프로그램 순매수 거래량 (주, 정수) | 화면 | talk.line | 프로그램 순매수 |
| `ShortSellingResponse.nextUntil` | 다음 페이지 조회 기준일 | 안쪽 | talk.line.trend | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `ShortSellingResponse.records` | 일별 공매도 기록 목록 (최신순) | 화면 | talk.line.trend | 일별 공매도 |
| `ShortSellingRecord.date` | 매매 기준일 | 화면 | talk.line.trend | 기준일 |
| `ShortSellingRecord.updatedAt` | 해당 기록의 마지막 갱신 시각 | 안쪽 | talk.line.trend |  |
| `ShortSellingRecord.shortSellingVolume` | 공매도 거래량 (주, 정수) | 화면 | talk.line.trend | 공매도 거래량 |
| `ShortSellingRecord.shortSellingAmount` | 공매도 거래대금 (KRW, 정수) | 화면 | talk.line.trend | 공매도 거래대금 |
| `ShortSellingRecord.shortSellingVolumeRate` | 공매도 거래량 비중 (소수 비율, 소수 다섯째 자리까지) | 화면 | talk.line | 공매도 비중 |
| `ShortSellingRecord.shortSellingAmountRate` | 공매도 거래대금 비중 (소수 비율, 소수 넷째 자리까지) | 화면 | talk.line.trend | 공매도 거래대금 비중 |
| `CreditTradesResponse.nextUntil` | 다음 페이지 조회 기준일 | 안쪽 | talk.line.trend | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `CreditTradesResponse.records` | 일별 신용거래 기록 목록 (최신순) | 화면 | talk.line.trend | 일별 신용거래 |
| `CreditTradeRecord.date` | 매매 기준일 | 화면 | talk.line | 기준일 |
| `CreditTradeRecord.updatedAt` | 해당 기록의 마지막 갱신 시각 | 안쪽 | talk.line.trend |  |
| `CreditTradeRecord.marginLoan` | 신용융자 (돈을 빌려 매수하는 신용거래) | 화면 | talk.line | 신용융자 |
| `CreditTradeRecord.stockLoan` | 신용대주 (주식을 빌려 매도하는 개인 신용거래) | 화면 | talk.line.trend | 신용대주 |
| `CreditTradeDetail.newQuantity` | 신규 수량 (주, 정수) | 화면 | talk.line.trend | 신규 |
| `CreditTradeDetail.returnQuantity` | 상환 수량 (주, 정수) | 화면 | talk.line.trend | 상환 |
| `CreditTradeDetail.balanceQuantity` | 잔고 수량 (주, 정수) | 화면 | talk.line.trend | 잔고 수량 |
| `CreditTradeDetail.balanceRate` | 잔고 비율 (소수 비율) | 화면 | talk.line | 신용 잔고율 |
| `CreditTradeDetail.tradingRate` | 공여율 (소수 비율) | 화면 | talk.line.trend | 공여율 |
| `SecuritiesLendingResponse.nextUntil` | 다음 페이지 조회 기준일 | 안쪽 | talk.line.trend | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `SecuritiesLendingResponse.records` | 일별 대차거래 기록 목록 (최신순) | 화면 | talk.line.trend | 일별 대차거래 |
| `SecuritiesLendingRecord.date` | 매매 기준일 | 화면 | talk.line.trend | 기준일 |
| `SecuritiesLendingRecord.updatedAt` | 해당 기록의 마지막 갱신 시각 | 안쪽 | talk.line.trend |  |
| `SecuritiesLendingRecord.executionQuantity` | 대차 체결 수량 (주, 정수) | 화면 | talk.line.trend | 대차 체결 |
| `SecuritiesLendingRecord.repaymentQuantity` | 대차 상환 수량 (주, 정수) | 화면 | talk.line.trend | 대차 상환 |
| `SecuritiesLendingRecord.balanceQuantity` | 대차 잔고 수량 (주, 정수) | 화면 | talk.line | 대차 잔고 |
| `SecuritiesLendingRecord.balanceAmount` | 대차 잔고 금액 (KRW, 정수) | 화면 | talk.line.trend | 대차 잔고 금액 |
| `ExchangeRateResponse.baseCurrency` | 기준 통화 | 안쪽 | curbtn |  |
| `ExchangeRateResponse.quoteCurrency` | 표시 통화 (quote currency) | 안쪽 | curbtn |  |
| `ExchangeRateResponse.rate` | 매수 환율 (1 baseCurrency = ? quoteCurrency) | 화면 | curbtn, talk.office, tv | 매수 환율 |
| `ExchangeRateResponse.midRate` | 매매기준율 (은행간 mid rate) | 화면 | talk.office | 매매기준율 |
| `ExchangeRateResponse.basisPoint` | 매매기준율(midRate) 대비 basis points | 화면 | talk.office | 매매기준율 대비 |
| `ExchangeRateResponse.rateChangeType` | 등락 구분 | 화면 | talk.office, tv | ▲·▼ |
| `ExchangeRateResponse.validFrom` | 환율 유효 시작 시각 | 안쪽 | curbtn |  |
| `ExchangeRateResponse.validUntil` | 환율 유효 종료 시각 | 안쪽 | curbtn | 이 시각이 지나면 다시 받는다 |
| `KrMarketCalendarResponse.today` | today | 화면 | head.chips, clock, office.monitor | 오늘·전·다음 영업일 |
| `KrMarketCalendarResponse.previousBusinessDay` | previousBusinessDay | 화면 | head.chips, clock, office.monitor | 오늘·전·다음 영업일 |
| `KrMarketCalendarResponse.nextBusinessDay` | nextBusinessDay | 화면 | head.chips, clock, office.monitor | 오늘·전·다음 영업일 |
| `KrMarketDay.date` | 영업일 (KST 기준) | 화면 | head.chips | 영업일(휴장) |
| `KrMarketDay.integrated` | 거래 가능 시간 (통합 모드 (KRX+NXT) 기준) | 화면 | head.chips, clock, office.monitor | 거래 가능 시간 |
| `IntegratedHour.preMarket` | 프리마켓 (NXT 접속매매) | 화면 | head.chips, clock, office.monitor | 프리마켓·정규장·애프터마켓 |
| `IntegratedHour.regularMarket` | 정규장 | 화면 | head.chips, clock, office.monitor | 프리마켓·정규장·애프터마켓 |
| `IntegratedHour.afterMarket` | 애프터마켓 | 화면 | head.chips, clock, office.monitor | 프리마켓·정규장·애프터마켓 |
| `PreMarketSession.startTime` | 프리마켓 시작 | 화면 | head.chips, clock, office.monitor | 프리마켓·시가단일가 |
| `PreMarketSession.singlePriceAuctionStartTime` | 프리마켓 내 시가단일가 구간 시작 (NXT 프리마켓 접속매매 종료) | 화면 | head.chips, clock, office.monitor | 프리마켓·시가단일가 |
| `PreMarketSession.endTime` | 프리마켓 종료 (시가단일가 종료) | 화면 | head.chips, clock, office.monitor | 프리마켓·시가단일가 |
| `RegularMarketSession.startTime` | 정규장 시작 | 화면 | head.chips, clock, office.monitor | 정규장·종가단일가 |
| `RegularMarketSession.singlePriceAuctionStartTime` | 정규장 내 종가단일가 구간 시작 (KRX 기준) | 화면 | head.chips, clock, office.monitor | 정규장·종가단일가 |
| `RegularMarketSession.endTime` | 정규장 종료 (종가단일가 종료) | 화면 | head.chips, clock, office.monitor | 정규장·종가단일가 |
| `AfterMarketSession.startTime` | 애프터마켓 시작 | 화면 | head.chips, clock, office.monitor | 애프터마켓 |
| `AfterMarketSession.singlePriceAuctionEndTime` | 애프터마켓 내 시가단일가 구간 종료 (NXT 기준) | 화면 | head.chips, clock, office.monitor | 애프터마켓 |
| `AfterMarketSession.endTime` | 애프터마켓 전체 종료 | 화면 | head.chips, clock, office.monitor | 애프터마켓 |
| `UsMarketCalendarResponse.today` | today | 화면 | head.chips, clock, office.monitor | 오늘·전·다음 영업일 |
| `UsMarketCalendarResponse.previousBusinessDay` | previousBusinessDay | 화면 | head.chips, clock, office.monitor | 오늘·전·다음 영업일 |
| `UsMarketCalendarResponse.nextBusinessDay` | nextBusinessDay | 화면 | head.chips, clock, office.monitor | 오늘·전·다음 영업일 |
| `UsMarketDay.date` | 영업일 (미국 현지 기준) | 화면 | head.chips, clock, office.monitor | 데이마켓·프리마켓·정규장·애프터마켓 |
| `UsMarketDay.dayMarket` | 데이마켓 세션 (토스증권) | 화면 | head.chips, clock, office.monitor | 데이마켓·프리마켓·정규장·애프터마켓 |
| `UsMarketDay.preMarket` | 프리마켓 세션 | 화면 | head.chips, clock, office.monitor | 데이마켓·프리마켓·정규장·애프터마켓 |
| `UsMarketDay.regularMarket` | 정규장 세션 | 화면 | head.chips, clock, office.monitor | 데이마켓·프리마켓·정규장·애프터마켓 |
| `UsMarketDay.afterMarket` | 애프터마켓 세션 | 화면 | head.chips, clock, office.monitor | 데이마켓·프리마켓·정규장·애프터마켓 |
| `UsDayMarketSession.startTime` | 데이마켓 시작 | 화면 | head.chips, office.monitor | 데이마켓 |
| `UsDayMarketSession.endTime` | 데이마켓 종료 | 화면 | head.chips, office.monitor | 데이마켓 |
| `UsPreMarketSession.startTime` | 프리마켓 시작 | 화면 | head.chips, office.monitor | 프리마켓 |
| `UsPreMarketSession.endTime` | 프리마켓 종료 | 화면 | head.chips, office.monitor | 프리마켓 |
| `UsRegularMarketSession.startTime` | 정규장 시작 | 화면 | head.chips, office.monitor | 정규장 |
| `UsRegularMarketSession.endTime` | 정규장 종료 | 화면 | head.chips, office.monitor | 정규장 |
| `UsAfterMarketSession.startTime` | 애프터마켓 시작 | 화면 | head.chips, office.monitor | 애프터마켓 |
| `UsAfterMarketSession.endTime` | 애프터마켓 종료 | 화면 | head.chips, office.monitor | 애프터마켓 |
| `RankingResponse.rankedAt` | 랭킹 집계 기준 시각 | 화면 | rankwin | 기준 시각 |
| `RankingResponse.rankings` | 랭킹 종목 목록 (순위 오름차순) | 화면 | notice, rankwin, line.chips | 랭킹 |
| `RankingItem.rank` | 순위 | 화면 | rankwin, line.chips, notice | 순위 |
| `RankingItem.symbol` | 종목 심볼 | 안쪽 | rankwin |  |
| `RankingItem.currency` | currency | 안쪽 | rankwin |  |
| `RankingItem.price` | price | 화면 | rankwin | 현재가·등락률 |
| `RankingItem.tradingVolume` | 거래량 (`duration` 누적) | 화면 | rankwin | 거래량 |
| `RankingItem.tradingAmount` | 거래대금 (`duration` 누적) | 화면 | rankwin | 거래대금 |
| `RankingPrice.lastPrice` | 현재가 | 화면 | rankwin | 현재가 |
| `RankingPrice.basePrice` | 기준가 | 화면 | rankwin | 기준가 |
| `RankingPrice.changeRate` | 등락률, 소수비율 (`0.0125` = 1.25%) | 화면 | rankwin, notice, tv | 등락률 |
| `InvestorTradingRankingResponse.foreigner` | 외국인 | 화면 | rankwin, notice | 외국인·기관·개인 |
| `InvestorTradingRankingResponse.institution` | 기관 | 화면 | rankwin, notice | 외국인·기관·개인 |
| `InvestorTradingRankingResponse.individual` | 개인 | 화면 | rankwin, notice | 외국인·기관·개인 |
| `InvestorNetTradingRanking.rankedAt` | 해당 투자자 랭킹의 마지막 갱신 시각입니다 | 화면 | rankwin | 기준 시각 |
| `InvestorNetTradingRanking.netBuyRankings` | 순매수 상위 종목 (`netBuyAmount` 내림차순) | 화면 | rankwin, notice | 순매수 상위 |
| `InvestorNetTradingRanking.netSellRankings` | 순매도 상위 종목 (`netSellAmount` 내림차순) | 화면 | rankwin | 순매도 상위 |
| `NetBuyRankingItem.rank` | 순위 | 화면 | rankwin | 순위 |
| `NetBuyRankingItem.symbol` | 종목 심볼 | 안쪽 | rankwin |  |
| `NetBuyRankingItem.currency` | currency | 안쪽 | rankwin |  |
| `NetBuyRankingItem.netBuyAmount` | 순매수 거래액 (매수 − 매도) | 화면 | rankwin, notice | 순매수 거래액 |
| `NetSellRankingItem.rank` | 순위 | 화면 | rankwin | 순위 |
| `NetSellRankingItem.symbol` | 종목 심볼 | 안쪽 | rankwin |  |
| `NetSellRankingItem.currency` | currency | 안쪽 | rankwin |  |
| `NetSellRankingItem.netSellAmount` | 순매도 거래액 (매도 − 매수) | 화면 | rankwin | 순매도 거래액 — 「외인 순매도」 탭 |
| `MarketIndicatorPriceResponse.symbol` | 시장 지표 심볼 | 안쪽 | tv |  |
| `MarketIndicatorPriceResponse.timestamp` | 데이터 시각 | 안쪽 | tv |  |
| `MarketIndicatorPriceResponse.lastPrice` | 현재가 | 화면 | tv, outside | 지수 현재가 |
| `MarketIndicatorCandlePageResponse.candles` | 캔들 목록 | 화면 | tv, outside | 지수 봉 |
| `MarketIndicatorCandlePageResponse.nextBefore` | 다음 페이지 조회 시 `before` 쿼리 파라미터에 그대로 전달 | 안쪽 | tv | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `MarketIndicatorCandle.timestamp` | 봉 시작 시각 | 안쪽 | tv |  |
| `MarketIndicatorCandle.openPrice` | 시가 | 안쪽 | tv |  |
| `MarketIndicatorCandle.highPrice` | 고가 | 안쪽 | tv |  |
| `MarketIndicatorCandle.lowPrice` | 저가 | 안쪽 | tv |  |
| `MarketIndicatorCandle.closePrice` | 종가 | 화면 | tv, outside | 지수 선·등락 |
| `MarketIndicatorCandle.volume` | 거래량 | 안쪽 | tv |  |
| `InvestorTradingResponse.nextUntil` | 다음 페이지 조회 기준일 | 안쪽 | tv | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `InvestorTradingResponse.records` | 집계 기간별 매매대금 기록 목록 (최신순) | 화면 | tv | 시장 투자자별 매매대금 |
| `InvestorTradingRecord.date` | 집계 기준일 | 화면 | tv | 집계 기준일(잠정) |
| `InvestorTradingRecord.updatedAt` | 해당 기록의 마지막 갱신 시각 | 안쪽 | tv |  |
| `InvestorTradingRecord.individual` | 개인 | 화면 | tv | 개인 |
| `InvestorTradingRecord.foreigner` | 외국인 합계 (등록·미등록 외국인 포함) | 화면 | tv | 외국인 |
| `InvestorTradingRecord.institution` | 기관 합계 | 화면 | tv | 기관 |
| `InvestorTradingRecord.otherCorporation` | 기타법인 | 화면 | tv | 기타법인 |
| `InvestorTradingAmount.buyAmount` | 매수 거래대금 (KRW, 정수) | 안쪽 | tv | 순매수 = 매수 − 매도로 띠에 적는다 |
| `InvestorTradingAmount.sellAmount` | 매도 거래대금 (KRW, 정수) | 안쪽 | tv | 순매수 = 매수 − 매도로 띠에 적는다 |
| `InstitutionTradingAmount.buyAmount` | 기관 합계 매수 거래대금 (KRW, 정수) | 안쪽 | tv |  |
| `InstitutionTradingAmount.sellAmount` | 기관 합계 매도 거래대금 (KRW, 정수) | 안쪽 | tv |  |
| `InstitutionTradingAmount.breakdown` | breakdown | 화면 | tv | 기관 세부(전광판 띠) |
| `InstitutionTradingBreakdown.financialInvestment` | 금융투자 | 화면 | tv | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `InstitutionTradingBreakdown.insurance` | 보험 | 화면 | tv | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `InstitutionTradingBreakdown.trust` | 투신 | 화면 | tv | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `InstitutionTradingBreakdown.privateEquityFund` | 사모펀드 | 화면 | tv | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `InstitutionTradingBreakdown.bank` | 은행 | 화면 | tv | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `InstitutionTradingBreakdown.otherFinancialInstitution` | 기타금융 | 화면 | tv | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `InstitutionTradingBreakdown.pensionFund` | 연기금 | 화면 | tv | 기관 세부(금융투자·보험·투신·사모·은행·기타금융·연기금) |
| `SectorsResponse.sectors` | 섹터 목록 (`depth` 오름차순, 같은 depth 안에서는 `sectorId` 오름차순) | 화면 | line.sector | 섹터 목록 |
| `Sector.sectorId` | 섹터 식별자 | 안쪽 | line.sector |  |
| `Sector.name` | 섹터명 | 화면 | line.sector | 섹터명 |
| `Sector.depth` | 계층 깊이 | 안쪽 | line.sector | 가장 잘게 나뉜 섹터를 고른다 |
| `Sector.parentSectorId` | 상위 섹터의 `sectorId` | 안쪽 | line.sector |  |
| `SectorDetailResponse.sectorId` | 섹터 식별자 | 안쪽 | talk.line |  |
| `SectorDetailResponse.name` | 섹터명 | 화면 | line.sector | 섹터명 |
| `SectorDetailResponse.depth` | 계층 깊이 | 안쪽 | line.sector |  |
| `SectorDetailResponse.parentSectorId` | 상위 섹터의 `sectorId` | 안쪽 | line.sector |  |
| `SectorDetailResponse.summary` | 섹터 한 줄 요약 | 화면 | talk.line | 섹터 한 줄 요약 |
| `SectorDetailResponse.performance` | performance | 화면 | talk.line | 기간별 등락률 |
| `SectorPerformance.changeRates` | 기간별 등락률 | 화면 | talk.line | 기간별 등락률 |
| `SectorChangeRate.duration` | 등락률 산정 기간 | 화면 | talk.line | 기간 |
| `SectorChangeRate.changeRate` | 기간 등락률, 소수비율 (`0.0179` = 1.79%) | 화면 | line.sector, tv | 섹터 등락률 |
| `SectorStocksResponse.stocks` | 구성 주식 목록 (시가총액 내림차순) | 화면 | line.sector | 구성 주식 |
| `SectorStock.symbol` | 종목 심볼 | 안쪽 | line.sector |  |
| `SectorStock.name` | 종목명 | 안쪽 | line.sector |  |
| `SectorStock.volume` | 당일 누적 거래량 (주) | 화면 | talk.line | 거래량 |
| `SectorStock.tradingAmount` | 당일 누적 거래대금 | 화면 | talk.line | 거래대금 |
| `SectorStock.marketCapitalization` | 시가총액 (매일 갱신) | 화면 | talk.line | 시가총액 |
| `SectorStock.currency` | currency | 안쪽 | line.sector |  |
| `SectorEtfsResponse.etfs` | 관련 ETF 목록 (직전 분기 시가총액이 큰 순서, 시가총액 정보가 없는 ETF 는 뒤) | 화면 | talk.line | 관련 ETF |
| `SectorEtf.symbol` | ETF 심볼 | 안쪽 | talk.line |  |
| `SectorEtf.name` | ETF 명 | 화면 | talk.line | 관련 ETF |
| `SectorRankingResponse.rankings` | 섹터 랭킹 목록 (순위 오름차순, 최대 100건) | 화면 | line.sector, tv | 섹터 랭킹 |
| `SectorRankingItem.rank` | 순위 | 안쪽 | tv |  |
| `SectorRankingItem.sectorId` | 섹터 식별자 | 안쪽 | line.sector |  |
| `SectorRankingItem.name` | 섹터명 | 화면 | tv | 섹터명 |
| `SectorRankingItem.changeRate` | `duration` 기간 등락률, 소수비율 (`0.0179` = 1.79%) | 화면 | line.sector, tv | 섹터 등락률 |
| `SectorRankingItem.tradingAmount` | `duration` 누적 거래대금 | 화면 | talk.line | 섹터 거래대금 |
| `SectorRankingItem.marketCapitalization` | 이 섹터에 속한 종목들의 시가총액 합계 | 화면 | talk.line | 섹터 시가총액 |
| `SectorRankingItem.currency` | currency | 안쪽 | tv |  |
| `Account.accountNo` | 계좌번호 | 안 냄 | setup | 계좌번호는 화면에 안 낸다 — 출입증 창은 '첫째·둘째' 로 고른다 |
| `Account.accountSeq` | 계좌 식별 키 | 안 냄 | setup | 계좌 식별 키도 안 낸다 |
| `Account.accountType` | 계좌 유형 | 화면 | boss.ledger | 계좌 유형 — 「내 계좌(종합매매)」 머리줄 |
| `HoldingsOverview.totalPurchaseAmount` | 투자원금 | 화면 | boss.ledger, board.market | 투자원금 |
| `HoldingsOverview.marketValue` | marketValue | 화면 | board.market, boss.ledger | 평가금액 |
| `HoldingsOverview.profitLoss` | profitLoss | 화면 | board.market, boss.vault | 손익 |
| `HoldingsOverview.dailyProfitLoss` | dailyProfitLoss | 화면 | board.market | 일간 손익 |
| `HoldingsOverview.items` | 보유 종목 목록 | 화면 | line | 보유 종목 |
| `HoldingsItem.symbol` | 종목 심볼 | 안쪽 | line |  |
| `HoldingsItem.name` | 종목명 | 화면 | line.card, talk.line | 종목명 |
| `HoldingsItem.marketCountry` | marketCountry | 화면 | line, board.market | 국내·미국 |
| `HoldingsItem.currency` | currency | 화면 | line.card | ₩·$ |
| `HoldingsItem.quantity` | 보유 수량 | 화면 | line.card, talk.line | 보유 수량 |
| `HoldingsItem.lastPrice` | 현재가 | 화면 | talk.line | 현재가 |
| `HoldingsItem.averagePurchasePrice` | 매수 평균가 | 화면 | talk.line | 매수 평균가 |
| `HoldingsItem.marketValue` | marketValue | 화면 | line.card, line.pile, talk.line | 평가금액 |
| `HoldingsItem.profitLoss` | profitLoss | 화면 | line.card, line.pile, talk.line | 손익 |
| `HoldingsItem.dailyProfitLoss` | dailyProfitLoss | 화면 | line.card, talk.line | 일간 손익 |
| `HoldingsItem.cost` | cost | 화면 | talk.line | 예상 세금·수수료 |
| `Price.krw` | KRW로 거래되는 국내 종목의 합산 금액 | 화면 | board.market, boss.ledger | 원화 |
| `Price.usd` | USD로 거래되는 해외 종목의 합산 금액 | 화면 | board.market, boss.ledger | 달러 |
| `OverviewMarketValue.amount` | 시장 평가금액 | 화면 | board.market, boss.ledger | 평가금액 |
| `OverviewMarketValue.amountAfterCost` | 세금/수수료 공제 후 평가금액 | 화면 | boss.ledger | 세금·수수료 공제 후 평가금액 |
| `OverviewProfitLoss.amount` | 손익금액 | 화면 | board.market | 손익금액 |
| `OverviewProfitLoss.amountAfterCost` | 세금/수수료 공제 후 손익금액 | 화면 | talk.office | 세금·수수료 공제 후 손익금액 |
| `OverviewProfitLoss.rate` | 손익률 (소수비율) | 화면 | board.market, boss.vault | 손익률 |
| `OverviewProfitLoss.rateAfterCost` | 세금/수수료 공제 후 손익률 (소수비율) | 화면 | talk.office | 세금·수수료 공제 후 손익률 |
| `OverviewDailyProfitLoss.amount` | 일간 손익금액 | 화면 | board.market | 일간 손익금액 |
| `OverviewDailyProfitLoss.rate` | 일간 손익률 (소수비율) | 화면 | board.market, outside | 일간 손익률 |
| `MarketValue.purchaseAmount` | 매입금액 | 화면 | line.pile, talk.line | 매입금액 |
| `MarketValue.amount` | 시장 평가금액 | 화면 | line.card, line.pile, talk.line | 평가금액 |
| `MarketValue.amountAfterCost` | 세금/수수료 공제 후 평가금액 | 화면 | talk.line | 세금·수수료 공제 후 평가금액 |
| `ProfitLoss.amount` | 손익금액 | 화면 | talk.line | 손익금액 |
| `ProfitLoss.amountAfterCost` | 세금/수수료 공제 후 손익금액 | 화면 | talk.line | 세금·수수료 공제 후 손익금액 |
| `ProfitLoss.rate` | 손익률 | 화면 | line.card, talk.line | 손익률 |
| `ProfitLoss.rateAfterCost` | 세금/수수료 공제 후 손익률 | 화면 | talk.line | 세금·수수료 공제 후 손익률 |
| `DailyProfitLoss.amount` | 일간 손익금액 | 화면 | talk.line | 일간 손익금액 |
| `DailyProfitLoss.rate` | 일간 손익률 | 화면 | line.card, talk.line | 일간 손익률 |
| `Cost.commission` | 수수료 | 화면 | talk.line | 예상 수수료 |
| `Cost.tax` | 세금 | 화면 | talk.line | 예상 세금 |
| `OrderModifyRequest.orderType` | 변경할 호가 유형 | 화면 | talk.line.order, app.order | 정정 방식(지정가·시장가) |
| `OrderModifyRequest.quantity` | 변경할 수량 | 화면 | talk.line.order, app.order | 정정 수량(국내만) |
| `OrderModifyRequest.price` | 변경할 가격 | 화면 | talk.line.order, app.order | 새 가격 |
| `OrderModifyRequest.confirmHighValueOrder` | 착오주문 방지를 위한 주문 확인 플래그 | 화면 | talk.line.order, app.order | 1억 원 이상 — 확인표의 확인 칸 |
| `OrderResponse.orderId` | 서버 생성 주문 식별자 | 안 냄 |  | 식별 번호는 화면에 안 낸다(주문 번호·계좌 번호 규칙) — 화면은 서버가 만든 표(ref)만 받는다 |
| `OrderResponse.clientOrderId` | 요청 시 전달한 값 그대로 반환 | 안쪽 | talk.line.order, app.order | 같은 주문이 두 번 나가지 않게 하는 표 — 재시도해도 한 번만 들어간다 |
| `OrderOperationResponse.orderId` | 정정/취소로 새로 발급된 주문 식별자 | 안 냄 |  | 식별 번호는 화면에 안 낸다(주문 번호·계좌 번호 규칙) — 정정·취소 뒤 새 번호도 표(ref)로만 |
| `ConditionalOrderCreateRequest.symbol` | 종목 심볼 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.type` | 조건주문 타입 (조건의 개수와 관계) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.quantity` | 매매 수량 (주 단위) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.orderType` | 호가유형 (그룹 공통) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.clientOrderId` | 멱등키 (선택) — 주문 생성 API 와 동일 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.expireDate` | 조건주문 만료일 (YYYY-MM-DD, 필수) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.first` | 첫번째 감시 조건 (필수) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.second` | 두번째 감시 조건 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.confirmHighValueOrder` | 1억원 이상 주문 동의 여부 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.type` | 변경 결과 타입 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.quantity` | 매매 수량 (주 단위, 그룹 공통) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.orderType` | 호가유형 (그룹 공통) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.expireDate` | 조건주문 만료일 (수정 시 필수) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.first` | 첫번째 감시 조건 (필수) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.second` | 두번째 감시 조건 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.confirmHighValueOrder` | 1억원 이상 주문 동의 여부 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionRequest.orderSide` | 매매 유형 (매수/매도) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionRequest.triggerPrice` | 감시 가격 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionRequest.orderPrice` | [orderType=LIMIT] 주문 가격(지정가) | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderResponse.conditionalOrderId` | 조건주문 식별자 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `PaginatedConditionalOrderResponse.conditionalOrders` | conditionalOrders | 화면 | line.sensor, talk.line | 조건주문 |
| `PaginatedConditionalOrderResponse.nextCursor` | 다음 페이지 커서 | 안쪽 | line.sensor | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `PaginatedConditionalOrderResponse.hasNext` | 다음 페이지 존재 여부 | 안쪽 | line.sensor | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `ConditionalOrderDetailResponse.conditionalOrderId` | 조건주문 식별자 | 안 냄 |  | 식별 번호는 화면에 안 낸다(주문 번호·계좌 번호 규칙) |
| `ConditionalOrderDetailResponse.type` | 조건주문 타입 | 화면 | talk.line | 한 조건·OCO·OTO |
| `ConditionalOrderDetailResponse.status` | 조건주문(그룹) 상태 — 살아있는 조건(leg)의 상태를 대표로 따릅니다 | 화면 | line.sensor, talk.line | 감시 중·일시중지 |
| `ConditionalOrderDetailResponse.symbol` | 종목 심볼 | 안쪽 | line.sensor |  |
| `ConditionalOrderDetailResponse.market` | 시장 구분 | 안쪽 | line.sensor |  |
| `ConditionalOrderDetailResponse.quantity` | 매매 수량 (주 단위, 그룹 공통) | 화면 | talk.line | 매매 수량 |
| `ConditionalOrderDetailResponse.orderType` | 호가유형 (그룹 공통) | 화면 | talk.line | 지정가·시장가 |
| `ConditionalOrderDetailResponse.expireDate` | 조건주문 만료일 (조건주문 1건의 모든 감시 조건이 공유) | 화면 | talk.line | 만료일 |
| `ConditionalOrderDetailResponse.first` | 첫번째 감시 조건 (OTO 는 부모) | 화면 | talk.line | 첫번째 감시 조건 |
| `ConditionalOrderDetailResponse.second` | 두번째 감시 조건 | 화면 | talk.line | 두번째 감시 조건 |
| `ConditionalOrderDetailResponse.createdAt` | 조건주문 등록 시각 (KST) | 화면 | talk.line | 등록 시각 |
| `ConditionalOrderCondition.type` | 감시 조건 세부 타입 (그룹 타입을 구성하는 단위) | 화면 | talk.line | 감시 가격·목표 수익률 |
| `ConditionalOrderCondition.status` | 조건(leg) 단위 상태 | 화면 | talk.line | 조건 상태 |
| `ConditionalOrderCondition.orderSide` | 매매 유형 (매수/매도) | 화면 | talk.line | 매수·매도 |
| `ConditionalOrderCondition.triggerPrice` | 이 가격에 닿으면 트리거됩니다 | 화면 | talk.line | 감시 가격 |
| `ConditionalOrderCondition.targetProfitRate` | [PROFIT_RATE 전용] 감시 수익률 | 화면 | talk.line | 목표 수익률 |
| `ConditionalOrderCondition.orderPrice` | 주문 가격(지정가) | 화면 | talk.line | 주문 가격 |
| `ConditionalOrderCondition.triggeredOrderId` | 조건 충족으로 생성된 주문의 ID | 안 냄 |  | 식별 번호는 화면에 안 낸다(주문 번호·계좌 번호 규칙) |
| `PaginatedOrderResponse.orders` | 주문 목록 | 화면 | line.slip, talk.line | 주문 목록 |
| `PaginatedOrderResponse.nextCursor` | 다음 페이지 커서 | 안쪽 | line.slip | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `PaginatedOrderResponse.hasNext` | 다음 페이지 존재 여부 | 안쪽 | line.slip | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `Order.orderId` | 주문 식별자 | 안 냄 |  | 식별 번호는 화면에 안 낸다(주문 번호·계좌 번호 규칙) |
| `Order.symbol` | 종목 심볼 | 안쪽 | line.slip |  |
| `Order.side` | 주문 방향 | 화면 | line.slip, talk.line | 매수·매도 |
| `Order.orderType` | 호가 유형 | 화면 | talk.line | 지정가·시장가 |
| `Order.timeInForce` | 주문 유효 조건 (Time In Force) | 화면 | talk.line | 당일·장 마감·장 개시 |
| `Order.status` | status | 화면 | talk.line, line.slip | 주문 상태 |
| `Order.price` | 주문 가격 (native currency) | 화면 | talk.line | 주문 가격 |
| `Order.quantity` | 주문 수량 | 화면 | talk.line, line.chips | 주문 수량 |
| `Order.orderAmount` | 주문 금액 (USD) | 화면 | talk.line | 주문 금액 |
| `Order.currency` | currency | 안쪽 | talk.line |  |
| `Order.orderedAt` | 주문 시간 (ISO 8601, KST) | 화면 | talk.line | 주문 시간 |
| `Order.canceledAt` | 취소 시간 (ISO 8601, KST) | 화면 | talk.line | 취소 시간 — 반장 말 「취소 완료 12/14 10:20」 |
| `Order.execution` | 체결 결과 | 화면 | talk.line | 체결 결과 |
| `OrderExecution.filledQuantity` | 체결 수량 | 화면 | talk.line, line.mine | 체결 수량 — 늘면 금 테 상자 |
| `OrderExecution.averageFilledPrice` | 평균 체결 가격 (native currency) | 화면 | talk.line | 평균 체결 가격 |
| `OrderExecution.filledAmount` | 총 체결 금액 (native currency) | 화면 | talk.line | 총 체결 금액 |
| `OrderExecution.commission` | 총 체결 수수료 (native currency) | 화면 | talk.line | 체결 수수료 |
| `OrderExecution.tax` | 총 체결 세금 (native currency) | 화면 | talk.line | 체결 세금 |
| `OrderExecution.filledAt` | 최종 체결 시간 (ISO 8601, KST) | 화면 | talk.line | 최종 체결 시간 |
| `OrderExecution.settlementDate` | 결제 예정일 (YYYY-MM-DD, KST 기준) | 화면 | talk.line, boss.envelope | 결제 예정일 |
| `BuyingPowerResponse.currency` | currency | 화면 | boss.cash | 원화·달러 |
| `BuyingPowerResponse.cashBuyingPower` | 현금 기반 매수 가능 금액 (미수 미발생 기준) | 화면 | boss.cash, talk.office, talk.boss | 매수 가능 금액 |
| `SellableQuantityResponse.sellableQuantity` | 판매 가능 수량 | 화면 | talk.line | 판매 가능 수량 |
| `Commission.marketCountry` | marketCountry | 화면 | talk.office | 국내·해외 |
| `Commission.commissionRate` | 매매 수수료율 (소수 비율) | 화면 | talk.office | 매매 수수료율 |
| `Commission.startDate` | 수수료 적용 시작일 (YYYY-MM-DD, KST 기준) | 화면 | talk.office | 적용 시작일 |
| `Commission.endDate` | 수수료 적용 종료일 (YYYY-MM-DD, KST 기준) | 화면 | talk.office | 적용 종료일 |
| `PaginatedTransactionResponse.transactions` | 거래 목록 | 화면 | talk.boss, boss.tube | 거래내역 |
| `PaginatedTransactionResponse.nextCursor` | 다음 페이지 커서 | 안쪽 | talk.boss | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `PaginatedTransactionResponse.hasNext` | 다음 페이지 존재 여부 | 안쪽 | talk.boss | 쪽 넘김 — 여러 쪽을 이어 읽는 데 쓴다 |
| `Transaction.transactionType` | transactionType | 화면 | boss.tube, talk.boss | 거래 유형 |
| `Transaction.marketCountry` | 거래가 속한 시장 | 안쪽 | talk.boss |  |
| `Transaction.currency` | 이 거래의 모든 금액이 표시된 통화 | 화면 | boss.tube, talk.boss | ₩·$ |
| `Transaction.symbol` | 종목 심볼 | 화면 | talk.boss, line.chips | 종목 |
| `Transaction.assetClass` | 거래 상품을 구분하는 값입니다 | 화면 | talk.boss | 주식·채권·옵션 |
| `Transaction.isinCode` | 국제증권식별번호 (ISO 6166) | 안 냄 |  | 표준 코드 — 종목 이름으로 적는다 |
| `Transaction.quantity` | 수량 | 화면 | line.chips, talk.line | 수량 |
| `Transaction.filledPrice` | 매매 단가 | 안쪽 | slate | 실현손익 셈 |
| `Transaction.amount` | `currency` 통화 기준 거래금액 | 화면 | boss.tube, talk.boss, slate | 거래금액 |
| `Transaction.commission` | 수수료 | 화면 | talk.boss | 매매 수수료 |
| `Transaction.tax` | 해당 거래에 기록된 세금 합계 | 화면 | talk.boss | 세금 |
| `Transaction.netAmount` | 수수료와 세금을 반영한 정산 금액입니다 | 안쪽 | slate | 실현손익 셈 |
| `Transaction.exchangeRate` | 해당 거래의 환율 (1 USD당 KRW) | 화면 | talk.boss | 거래 환율 |
| `Transaction.settlementDate` | KST 기준 결제일 (YYYY-MM-DD) | 화면 | boss.envelope, talk.boss | 결제일 |
| `Transaction.settled` | 결제 완료 여부 | 화면 | boss.envelope, boss.ledger | 결제 완료 여부 |
| `Transaction.transactionTime` | 결제 완료 내역의 거래 처리일시(KST, +09:00) | 화면 | talk.boss, line.chips | 거래 시각 |
| `Transaction.isCancellation` | 국내 거래의 취소 여부 | 안쪽 | slate | 취소된 거래를 셈에서 뺀다 |
| `ConditionalOrderCreateResponse.conditionalOrderId` | 서버가 생성한 조건주문 식별자 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateResponse.clientOrderId` | 요청에 사용한 멱등키(`clientOrderId`)를 그대로 반환합니다 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |

## 토스 상태값

| 토스 | 토스 낱말 | 상태 | 공장 자리 | 공장 낱말 · 이유 |
|---|---|---|---|---|
| `Currency=KRW` | 한국 원화 | 화면 | line.card, curbtn, board.market | ₩·$ — 통화는 더하지 않는다 |
| `Currency=USD` | 미국 달러 | 화면 | line.card, curbtn, board.market | ₩·$ — 통화는 더하지 않는다 |
| `MarketCountry=KR` | 국내 주식 (KRX) | 화면 | head.chips, board.market, line | 국내·미국 |
| `MarketCountry=US` | 미국 주식 (NYSE, NASDAQ 등) | 화면 | head.chips, board.market, line | 국내·미국 |
| `OAuth2TokenRequest.grant_type=client_credentials` | client_credentials | 안쪽 | setup |  |
| `OAuth2TokenResponse.token_type=Bearer` | Bearer | 안쪽 | setup |  |
| `OAuth2ErrorResponse.error=invalid_request` | invalid_request | 안 냄 | setup, offline | 원문 오류 코드 대신 출입증 창의 사람 말 |
| `OAuth2ErrorResponse.error=invalid_client` | invalid_client | 안 냄 | setup, offline | 원문 오류 코드 대신 출입증 창의 사람 말 |
| `OAuth2ErrorResponse.error=invalid_grant` | invalid_grant | 안 냄 | setup, offline | 원문 오류 코드 대신 출입증 창의 사람 말 |
| `OAuth2ErrorResponse.error=unauthorized_client` | unauthorized_client | 안 냄 | setup, offline | 원문 오류 코드 대신 출입증 창의 사람 말 |
| `OAuth2ErrorResponse.error=unsupported_grant_type` | unsupported_grant_type | 안 냄 | setup, offline | 원문 오류 코드 대신 출입증 창의 사람 말 |
| `OAuth2ErrorResponse.error=access_denied` | access_denied | 안 냄 | setup, offline | 원문 오류 코드 대신 출입증 창의 사람 말 |
| `StockInfo.market=KOSPI` | KOSPI | 화면 | talk.line, outside | 코스피 |
| `StockInfo.market=KOSDAQ` | KOSDAQ | 화면 | talk.line, outside | 코스닥 |
| `StockInfo.market=NYSE` | NYSE | 화면 | talk.line | 뉴욕 |
| `StockInfo.market=NASDAQ` | NASDAQ | 화면 | talk.line | 나스닥 |
| `StockInfo.market=AMEX` | AMEX | 화면 | talk.line | 아멕스 |
| `StockInfo.market=KR_ETC` | KR_ETC | 화면 | line.tag, talk.line | 장외(국내) |
| `StockInfo.market=US_ETC` | US_ETC | 화면 | line.tag, talk.line | 장외(미국) |
| `StockInfo.securityType=STOCK` | STOCK | 화면 | talk.line | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권) |
| `StockInfo.securityType=FOREIGN_STOCK` | FOREIGN_STOCK | 화면 | talk.line | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권) |
| `StockInfo.securityType=DEPOSITARY_RECEIPT` | DEPOSITARY_RECEIPT | 화면 | talk.line | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권) |
| `StockInfo.securityType=INFRASTRUCTURE_FUND` | INFRASTRUCTURE_FUND | 화면 | talk.line | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권) |
| `StockInfo.securityType=REIT` | REIT | 화면 | talk.line | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권) |
| `StockInfo.securityType=ETF` | ETF | 화면 | talk.line | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권) |
| `StockInfo.securityType=FOREIGN_ETF` | FOREIGN_ETF | 화면 | talk.line | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권) |
| `StockInfo.securityType=ETN` | ETN | 화면 | talk.line | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권) |
| `StockInfo.securityType=STOCK_WARRANTS` | STOCK_WARRANTS | 화면 | talk.line | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권) |
| `StockInfo.status=SCHEDULED` | SCHEDULED | 화면 | line.tag | 상장 예정 |
| `StockInfo.status=ACTIVE` | ACTIVE | 화면 | line | 상장(거래 중) |
| `StockInfo.status=DELISTED` | DELISTED | 화면 | line.chain, line.tag | 상장폐지 |
| `StockWarning.warningType=LIQUIDATION_TRADING` | 정리매매 (상장폐지 절차 진행 중) | 화면 | line.tag, line.tape | 정리매매 |
| `StockWarning.warningType=OVERHEATED` | 단기과열종목 지정 | 화면 | line.tape | 단기과열 |
| `StockWarning.warningType=INVESTMENT_WARNING` | 투자경고종목 지정 | 화면 | line.tape | 투자경고 |
| `StockWarning.warningType=INVESTMENT_RISK` | 투자위험종목 지정 | 화면 | line.tape | 투자위험 |
| `StockWarning.warningType=VI_STATIC_AND_DYNAMIC` | 변동성 완화장치(VI) 정적 + 동적 동시 발동 | 화면 | line.beacon | VI 정적+동적 |
| `StockWarning.warningType=VI_STATIC` | 변동성 완화장치(VI) 정적 발동 | 화면 | line.beacon | VI 정적 |
| `StockWarning.warningType=VI_DYNAMIC` | 변동성 완화장치(VI) 동적 발동 | 화면 | line.beacon | VI 동적 |
| `StockWarning.warningType=STOCK_WARRANTS` | 신주인수권증서/증권 | 화면 | line.tape | 신주인수권 |
| `ListedStock.securityType=STOCK` | STOCK | 안쪽 | search | 검색 목록의 종류 구분 |
| `ListedStock.securityType=FOREIGN_STOCK` | FOREIGN_STOCK | 안쪽 | search | 검색 목록의 종류 구분 |
| `ListedStock.securityType=DEPOSITARY_RECEIPT` | DEPOSITARY_RECEIPT | 안쪽 | search | 검색 목록의 종류 구분 |
| `ListedStock.securityType=INFRASTRUCTURE_FUND` | INFRASTRUCTURE_FUND | 안쪽 | search | 검색 목록의 종류 구분 |
| `ListedStock.securityType=REIT` | REIT | 안쪽 | search | 검색 목록의 종류 구분 |
| `ListedStock.securityType=ETF` | ETF | 안쪽 | search | 검색 목록의 종류 구분 |
| `ListedStock.securityType=FOREIGN_ETF` | FOREIGN_ETF | 안쪽 | search | 검색 목록의 종류 구분 |
| `ListedStock.securityType=ETN` | ETN | 안쪽 | search | 검색 목록의 종류 구분 |
| `ListedStock.securityType=STOCK_WARRANTS` | STOCK_WARRANTS | 안쪽 | search | 검색 목록의 종류 구분 |
| `ExchangeRateResponse.rateChangeType=UP` | UP | 화면 | talk.office, tv | ▲ |
| `ExchangeRateResponse.rateChangeType=EQUAL` | EQUAL | 화면 | talk.office, tv | · |
| `ExchangeRateResponse.rateChangeType=DOWN` | DOWN | 화면 | talk.office, tv | ▼ |
| `SectorChangeRate.duration=1d` | 1d | 화면 | line.sector, tv | 오늘 |
| `SectorChangeRate.duration=1w` | 1w | 화면 | talk.line | 1주·1달·3달·6달·1년 |
| `SectorChangeRate.duration=1mo` | 1mo | 화면 | talk.line | 1주·1달·3달·6달·1년 |
| `SectorChangeRate.duration=3mo` | 3mo | 화면 | talk.line | 1주·1달·3달·6달·1년 |
| `SectorChangeRate.duration=6mo` | 6mo | 화면 | talk.line | 1주·1달·3달·6달·1년 |
| `SectorChangeRate.duration=1y` | 1y | 화면 | talk.line | 1주·1달·3달·6달·1년 |
| `Account.accountType=BROKERAGE` | 종합매매 | 화면 | boss.ledger | 종합매매 |
| `Account.accountType=OVERSEAS_DERIVATIVES` | 해외파생 | 안쪽 | setup | 공장은 종합매매 계좌만 고른다(토스 Open API 가 지금 종합매매만 지원) — 다른 유형은 건너뛴다 |
| `Account.accountType=PENSION_SAVINGS` | 연금저축 | 안쪽 | setup | 공장은 종합매매 계좌만 고른다(토스 Open API 가 지금 종합매매만 지원) — 다른 유형은 건너뛴다 |
| `Account.accountType=RESHORING_INVESTMENT` | RIA 계좌 | 안쪽 | setup | 공장은 종합매매 계좌만 고른다(토스 Open API 가 지금 종합매매만 지원) — 다른 유형은 건너뛴다 |
| `OrderModifyRequest.orderType=LIMIT` | 지정가 | 화면 | talk.line.order, app.order | 지정가 |
| `OrderModifyRequest.orderType=MARKET` | 시장가 | 화면 | talk.line.order, app.order | 시장가 |
| `ConditionalOrderCreateRequest.type=SINGLE` | 한 조건만 감시 | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.type=OCO` | OCO | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.type=OTO` | OTO | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.orderType=LIMIT` | LIMIT | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderCreateRequest.orderType=MARKET` | MARKET | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.type=SINGLE` | SINGLE | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.type=OCO` | OCO | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.type=OTO` | OTO | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.orderType=LIMIT` | LIMIT | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderModifyRequest.orderType=MARKET` | MARKET | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionRequest.orderSide=BUY` | BUY | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionRequest.orderSide=SELL` | SELL | 보류 |  | 조건주문 쓰기 — 아직 안 만들었다. 일반 주문(27단계)처럼 사용자가 분명히 말할 때 확인표 두 걸음으로 만든다 |
| `ConditionalOrderDetailResponse.type=SINGLE` | 한 조건만 감시 | 화면 | talk.line | 한 조건·OCO(둘 중 하나)·OTO(먼저 하나 뒤 하나) |
| `ConditionalOrderDetailResponse.type=OCO` | OCO | 화면 | talk.line | 한 조건·OCO(둘 중 하나)·OTO(먼저 하나 뒤 하나) |
| `ConditionalOrderDetailResponse.type=OTO` | OTO | 화면 | talk.line | 한 조건·OCO(둘 중 하나)·OTO(먼저 하나 뒤 하나) |
| `ConditionalOrderDetailResponse.status=WATCHING` | 조건 감시 중 | 화면 | line.sensor | 감시 중 |
| `ConditionalOrderDetailResponse.status=PAUSED` | 일시중지 | 화면 | line.sensor, talk.line | 쉬는 중 |
| `ConditionalOrderDetailResponse.status=ORDERING` | 조건 충족 — 주문 생성 진행 중 | 안쪽 | line.sensor | 감시가 끝난 조건주문은 목록에서 빠진다 — 센서를 끈다 |
| `ConditionalOrderDetailResponse.status=ORDERED` | 주문 생성됨 | 안쪽 | line.sensor | 감시가 끝난 조건주문은 목록에서 빠진다 — 센서를 끈다 |
| `ConditionalOrderDetailResponse.status=COMPLETED` | 완료 | 안쪽 | line.sensor | 감시가 끝난 조건주문은 목록에서 빠진다 — 센서를 끈다 |
| `ConditionalOrderDetailResponse.status=EXPIRED` | 만료 | 안쪽 | line.sensor | 감시가 끝난 조건주문은 목록에서 빠진다 — 센서를 끈다 |
| `ConditionalOrderDetailResponse.market=KR` | KR | 안쪽 | line.sensor |  |
| `ConditionalOrderDetailResponse.market=US` | US | 안쪽 | line.sensor |  |
| `ConditionalOrderDetailResponse.orderType=LIMIT` | LIMIT | 화면 | talk.line | 지정가·시장가 |
| `ConditionalOrderDetailResponse.orderType=MARKET` | MARKET | 화면 | talk.line | 지정가·시장가 |
| `ConditionalOrderCondition.type=STOP` | 가격 트리거 | 화면 | talk.line | 값에 닿으면 |
| `ConditionalOrderCondition.type=PROFIT_RATE` | 목표 수익률(%) 트리거 | 화면 | talk.line | 수익률에 닿으면 |
| `ConditionalOrderCondition.status=WATCHING` | WATCHING | 화면 | talk.line | 조건(leg) 상태 |
| `ConditionalOrderCondition.status=HOLDING` | 선행 조건(OTO first) 체결 전 대기 (leg 전용) | 화면 | talk.line | 조건(leg) 상태 |
| `ConditionalOrderCondition.status=PAUSED` | PAUSED | 화면 | talk.line | 조건(leg) 상태 |
| `ConditionalOrderCondition.status=ORDERING` | ORDERING | 화면 | talk.line | 조건(leg) 상태 |
| `ConditionalOrderCondition.status=ORDERED` | ORDERED | 화면 | talk.line | 조건(leg) 상태 |
| `ConditionalOrderCondition.status=COMPLETED` | COMPLETED | 화면 | talk.line | 조건(leg) 상태 |
| `ConditionalOrderCondition.status=EXPIRED` | EXPIRED | 화면 | talk.line | 조건(leg) 상태 |
| `ConditionalOrderCondition.status=CANCELED` | 취소됨 (완료된 OCO 에서 자동취소된 반대편 조건) | 화면 | talk.line | 조건(leg) 상태 |
| `ConditionalOrderCondition.orderSide=BUY` | BUY | 화면 | talk.line | 매수 |
| `ConditionalOrderCondition.orderSide=SELL` | SELL | 화면 | talk.line | 매도 |
| `Order.side=BUY` | BUY | 화면 | line.slip, line.mine, talk.line | 매수(빨강 지시서·빨간 금 테 상자가 더미로) |
| `Order.side=SELL` | SELL | 화면 | line.slip, line.mine, talk.line | 매도(파랑 지시서·파란 금 테 상자가 하역장으로) |
| `Order.orderType=LIMIT` | 지정가 | 화면 | talk.line | 지정가 |
| `Order.orderType=MARKET` | 시장가 | 화면 | talk.line | 시장가 |
| `Order.timeInForce=DAY` | 당일 유효 (Day) | 화면 | talk.line | 당일·장 마감(LOC/MOC)·장 개시 |
| `Order.timeInForce=CLS` | 장 마감 주문 (At the Close) | 화면 | talk.line | 당일·장 마감(LOC/MOC)·장 개시 |
| `Order.timeInForce=OPG` | 장 개시 주문 (At the Opening, 국내 시가단일가) | 화면 | talk.line | 당일·장 마감(LOC/MOC)·장 개시 |
| `OrderStatus=PENDING` | 체결 대기 | 화면 | line.slip, talk.line, office.monitor | 체결 대기 |
| `OrderStatus=PENDING_CANCEL` | 취소 대기 | 화면 | talk.line | 취소 대기 |
| `OrderStatus=PENDING_REPLACE` | 정정 대기 | 화면 | talk.line | 정정 대기 |
| `OrderStatus=PARTIAL_FILLED` | 부분 체결 | 화면 | talk.line, line.mine | 부분 체결(n주 체결) — 금 테 상자 |
| `OrderStatus=FILLED` | 체결 완료 | 화면 | talk.line, line.slip | 끝난 주문 — 지시서를 걷고, 반장 말에 「체결 완료·취소 완료·거부됨·취소 거부·정정 거부·정정됨」 + 시각(최근 7일) |
| `OrderStatus=CANCELED` | 취소 완료 | 화면 | talk.line, line.slip | 끝난 주문 — 지시서를 걷고, 반장 말에 「체결 완료·취소 완료·거부됨·취소 거부·정정 거부·정정됨」 + 시각(최근 7일) |
| `OrderStatus=REJECTED` | 거부됨 | 화면 | talk.line, line.slip | 끝난 주문 — 지시서를 걷고, 반장 말에 「체결 완료·취소 완료·거부됨·취소 거부·정정 거부·정정됨」 + 시각(최근 7일) |
| `OrderStatus=CANCEL_REJECTED` | 취소 거부 | 화면 | talk.line, line.slip | 끝난 주문 — 지시서를 걷고, 반장 말에 「체결 완료·취소 완료·거부됨·취소 거부·정정 거부·정정됨」 + 시각(최근 7일) |
| `OrderStatus=REPLACE_REJECTED` | 정정 거부 | 화면 | talk.line, line.slip | 끝난 주문 — 지시서를 걷고, 반장 말에 「체결 완료·취소 완료·거부됨·취소 거부·정정 거부·정정됨」 + 시각(최근 7일) |
| `OrderStatus=REPLACED` | 정정됨 | 화면 | talk.line, line.slip | 끝난 주문 — 지시서를 걷고, 반장 말에 「체결 완료·취소 완료·거부됨·취소 거부·정정 거부·정정됨」 + 시각(최근 7일) |
| `TransactionType=BUY` | 매수 | 화면 | line.chips, talk.line | 매수(들임) |
| `TransactionType=SELL` | 매도 | 화면 | line.chips, talk.line | 매도(내보냄) |
| `TransactionType=SECURITIES_TRANSFER_IN` | 증권 입고 (타사 이관, 주식배당 등) | 화면 | talk.boss | 주식 입고 |
| `TransactionType=SECURITIES_TRANSFER_OUT` | 증권 출고 (타사 이관, 옵션 만기 청산 등) | 화면 | talk.boss | 주식 출고 |
| `TransactionType=DEPOSIT` | 현금 입금 (은행 이체, 채권 만기 원리금 등) | 화면 | boss.tube, boss.ledger, talk.boss | 입금 |
| `TransactionType=WITHDRAWAL` | 현금 출금 (은행 이체, 채권 이자 세금 등) | 화면 | boss.tube, boss.ledger, talk.boss | 출금 |
| `TransactionType=EXCHANGE_IN` | 환전으로 받은 통화의 입금 | 화면 | boss.tube, talk.boss | 환전 받음 |
| `TransactionType=EXCHANGE_OUT` | 환전으로 낸 통화의 출금 | 화면 | boss.tube, talk.boss | 환전 냄 |
| `TransactionType=DIVIDEND` | 배당금 입금 | 화면 | boss.trophy, line.coins, slate, boss.tube | 배당 |
| `TransactionType=INTEREST` | 이자 입금 (예탁금이용료, 채권 이자) | 화면 | boss.tube, talk.boss | 이자 |
| `TransactionType=FEE` | 수수료 출금(외화보관수수료 등) | 화면 | boss.tube, talk.boss | 수수료 |
| `AssetClass=STOCK` | 주식 | 화면 | talk.boss | 주식 |
| `AssetClass=BOND` | 채권 | 화면 | talk.boss | 채권(실현손익에서 뺀다) |
| `AssetClass=OPTION` | 옵션 | 화면 | talk.boss | 옵션(실현손익에서 뺀다) |
