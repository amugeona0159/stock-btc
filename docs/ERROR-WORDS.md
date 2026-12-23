# 화면에 뜰 수 있는 오류·경고 문장 (2026-12-23, 지시 10-3)

`~/scratch/errwords.py` 로 코드에서 뽑았다 — 서버가 화면으로 보내는 글(`HTTPException`·프로바이더 예외·`reason`·토스 오류 풀이)과
화면이 직접 띄우는 글(`setError` 류·경고 칸). 「할 일」: **있음** = 무엇을 하면 되는지까지 말함, **상태** = 할 일이 따로 없는
사실 알림(「그런 규칙이 없어요」·「이미 닫힌 포지션이에요」·정정·취소 불가·봉 종류 안내·개발용 CSV 프로바이더·「받는 시간이 아니에요(다시 되는 때 …)」처럼 뒤에 때를 붙이는 것·키 없음 신호(화면이 「토스 연결」 안내를 같이 띄움)), **없음** = 붙일 것이 남음.
`{…}` 는 그 자리에 들어가는 값이다.

## 이번에 고친 큰 줄기

| 무엇 | 전 | 뒤 |
|---|---|---|
| 서버가 사람 말을 안 준 오류(`api.ts` 의 `fail` 한 곳) | `Internal Server Error`·`Not Found` 같은 영어 상태 글, 422 는 `[object Object]` | 상태별 한 줄 — 「서버에서 처리하다 막혔어요(500) — 잠시 뒤 다시 해 보고, 계속되면 서버 창(uvicorn)의 오류를 확인해 주세요」 등 |
| 서버에 아예 못 닿음 | `Failed to fetch` | 「서버에 닿지 않아요 — 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요」 |
| 바깥 연결 실패(바이낸스·업비트·토스·야후·Finnhub·KIS) | 「…연결하지 못했어요: ConnectError(…)」 — httpx 원문 영어 | 원문은 서버 로그에만, 화면에는 「— 인터넷 연결을 확인하고 잠시 뒤 다시 해 주세요」(`providers/base.net_fail`) |
| 토스·KIS 토큰 응답이 이상할 때 | 「access_token 이 없어요: {응답 원문}」 — **토큰 응답 원문이 화면까지** | 「토스가 보낸 토큰 응답을 읽지 못했어요 — 잠시 뒤 다시 해 주세요」 |
| 실시간 연결 중 예외 | `str(exc)` 그대로 | 사람 말 사유만, 나머지는 「…서버에서 막혔어요 — 잠시 뒤 다시 붙어요…」 |
| 말투 | 「연결이 끊겼다」(반말) | 「서버와 실시간 연결이 끊겼어요 — 다시 연결하는 중이에요」 |
| 토스 주문 거절 풀이 일곱 | 무슨 일만 | 할 일까지(수량을 줄이거나 입금·가격을 범위 안으로·대기 주문을 먼저 취소·나눠서 넣기 …) |

## 전체 133문장 — 할 일 있음 81 · 상태 알림 39 · 남은 것 13

남은 것은 여러 줄 문장이 첫 줄만 잡힌 것(뒤 줄에 할 일이 있음)과 봉·캔들이 비었다는 알림이다.

| 자리 | 종류 | 문장 | 할 일 |
|---|---|---|---|
| `server/marketlens/api/alerts.py:52` | 서버 오류 | 모르는 종류: {body.kind} (가능: {', '.join(store.KINDS)}) | 상태 |
| `server/marketlens/api/alerts.py:73` | 서버 오류 | 그런 규칙이 없어요 | 상태 |
| `server/marketlens/api/alerts.py:80` | 서버 오류 | 그런 규칙이 없어요 | 상태 |
| `server/marketlens/api/alerts.py:107` | 서버 오류 | 모르는 종류: {kind} (가능: {', '.join(store.KINDS)}) | 상태 |
| `server/marketlens/api/app.py:117` | 서버 사유 | 첫 메시지는 subscribe 여야 해요 | 상태 |
| `server/marketlens/api/app.py:171` | 서버 사유 | 빠진 항목: {exc} | 상태 |
| `server/marketlens/api/factory.py:33` | 서버 오류 | 일봉이 모자라요 | 상태 |
| `server/marketlens/api/factory.py:117` | 서버 오류 | 1분봉을 못 받았어요 — 잠시 뒤 다시 | 있음 |
| `server/marketlens/api/factory.py:392` | 서버 오류 | 로고 없음 | 상태 |
| `server/marketlens/api/factory.py:429` | 서버 오류 | 토스 API 키가 아직 없어요 — 공장 화면의 「토스 연결」에서 키를 넣어 주세요 | 있음 |
| `server/marketlens/api/factory.py:436` | 서버 사유 | 토스 종합매매 계좌를 찾지 못했어요 — 토스증권 앱에서 종합매매 계좌가 열려 있는지 확인해 주세요 | 있음 |
| `server/marketlens/api/factory.py:439` | 서버 사유 | 토스에 묻다가 막혔어요 — 잠시 뒤 다시 시도해 주세요 | 있음 |
| `server/marketlens/api/positions.py:114` | 서버 오류 | 그런 포지션이 없어요 | 상태 |
| `server/marketlens/api/positions.py:123` | 서버 오류 | 이미 닫힌 포지션이에요 | 상태 |
| `server/marketlens/api/positions.py:133` | 서버 오류 | 이미 닫힌 포지션이에요 | 상태 |
| `server/marketlens/api/positions.py:135` | 서버 오류 | 정할 것이 없어요 — 닿은 값이 없어요 | 있음 |
| `server/marketlens/api/positions.py:143` | 서버 오류 | 이미 닫힌 포지션이에요 | 상태 |
| `server/marketlens/api/positions.py:151` | 서버 오류 | 이미 닫힌 포지션이에요 | 상태 |
| `server/marketlens/api/positions.py:153` | 서버 오류 | 고칠 값이 없어요 | 상태 |
| `server/marketlens/api/positions.py:174` | 서버 오류 | 아직 안 닫힌 포지션이에요 | 상태 |
| `server/marketlens/api/positions.py:187` | 서버 오류 | 지금 시세를 못 받았어요 — 잠시 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/api/positions.py:191` | 서버 오류 | 변동성(ATR)을 잴 일봉이 모자라요 | 상태 |
| `server/marketlens/api/positions.py:194` | 서버 오류 | 계좌 크기를 0보다 크게 적어 주세요 | 있음 |
| `server/marketlens/api/recommend.py:208` | 서버 사유 | {provider} 의 추천이 없어요 — | 있음 |
| `server/marketlens/api/recommend.py:215` | 서버 사유 | {days}일 지평은 그날 못 뽑았어요 | 상태 |
| `server/marketlens/api/recommend.py:274` | 서버 사유 | {name} 추천이 아직 없어요 — 그 시장을 한 번 뽑아야 해요 | 있음 |
| `server/marketlens/api/routes.py:56` | 서버 오류 | {symbol} 캔들이 비어 있어요 | 없음 |
| `server/marketlens/api/routes.py:203` | 서버 오류 | 사례를 찾을 만큼 과거가 없어요 — 기간을 늘리거나 창을 줄여 주세요 | 있음 |
| `server/marketlens/api/routes.py:257` | 서버 오류 | 질문이나 조건 중 하나는 있어야 해요 | 없음 |
| `server/marketlens/api/routes.py:267` | 서버 오류 | 조건 칸의 값이 맞지 않아요 — 비어 있거나 범위를 벗어난 칸이 없는지 확인해 주세요 | 있음 |
| `server/marketlens/api/routes.py:297` | 서버 사유 | {symbol} {timeframe} 로 학습된 모델이 없어요 — '학습' 에서 만들 수 있어요 | 있음 |
| `server/marketlens/api/routes.py:352` | 서버 오류 | 사건을 저장하지 못했어요 — 날짜와 이름을 확인해 주세요 | 있음 |
| `server/marketlens/api/routes.py:359` | 서버 오류 | 그런 사건이 없어요 | 상태 |
| `server/marketlens/api/screening.py:94` | 서버 오류 | {symbol}: 봉이 {len(closed)}개뿐 | 없음 |
| `server/marketlens/api/screening.py:109` | 서버 사유 | {provider} 는 아직 안 쟀어요 — | 있음 |
| `server/marketlens/api/screening.py:117` | 서버 사유 | {provider} 는 {measured_tf} 봉으로 쟀는데 {timeframe} 봉을 | 없음 |
| `server/marketlens/api/screening.py:130` | 서버 사유 | 시세를 받은 종목이 {len(loaded)}개뿐 — 횡단면 순위가 안 돼요 | 있음 |
| `server/marketlens/api/search.py:32` | 서버 사유 | {with_josa(found.info.name, '은는')} 전체 목록을 | 없음 |
| `server/marketlens/api/setup.py:35` | 서버 오류 | 키는 이 PC 에서만 바꿀 수 있어요 | 상태 |
| `server/marketlens/api/setup.py:102` | 서버 오류 | 가상 토스로 띄운 동안에는 토스 API 키를 바꾸지 않아요 | 상태 |
| `server/marketlens/api/setup.py:143` | 서버 오류 | 그런 계좌가 없어요 | 상태 |
| `server/marketlens/factory/account.py:327` | 서버 사유 | 토스 API 키가 없어 계좌를 연결하지 못했어요. | 상태 |
| `server/marketlens/factory/account.py:333` | 서버 사유 | 토스에 연결되지 않음 — 잠시 뒤 다시 시도해요. | 있음 |
| `server/marketlens/factory/order.py:107` | 토스 오류 풀이 | 매수 가능 금액이 모자라 토스가 받지 않았어요 — 수량을 줄이거나 입금한 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/factory/order.py:108` | 토스 오류 풀이 | 지금은 토스가 이 주문을 받는 시간이 아니에요 | 상태 |
| `server/marketlens/factory/order.py:109` | 토스 오류 풀이 | 이 종목은 지금 주문이 막혀 있어요(거래정지·정리매매 등) — 토스증권 앱에서 종목 상태를 확인해 주세요 | 있음 |
| `server/marketlens/factory/order.py:110` | 토스 오류 풀이 | 가격이 오늘 주문할 수 있는 범위(상·하한가) 밖이에요 — 가격을 범위 안으로 고쳐 주세요 | 있음 |
| `server/marketlens/factory/order.py:111` | 토스 오류 풀이 | 지금은 이 주문 방식을 쓸 수 없어요 — 지정가·시장가를 바꿔 다시 해 주세요 | 있음 |
| `server/marketlens/factory/order.py:112` | 토스 오류 풀이 | 토스가 요구하는 주문 전 자격(동의·확인 등)이 아직 안 됐어요 — 토스 앱에서 확인할 수 있어요 | 있음 |
| `server/marketlens/factory/order.py:113` | 토스 오류 풀이 | 이 종목은 이 시장에서 거래할 수 없어요 | 없음 |
| `server/marketlens/factory/order.py:114` | 토스 오류 풀이 | 토스 설정의 투자자지시 거래소가 '통합(SOR)'이 아니라 주문이 안 돼요 | 있음 |
| `server/marketlens/factory/order.py:115` | 토스 오류 풀이 | 계좌 상태가 주문을 허용하지 않아요 — 토스증권 앱에서 계좌 상태를 확인해 주세요 | 있음 |
| `server/marketlens/factory/order.py:116` | 토스 오류 풀이 | 한 번에 넣을 수 있는 최대 금액(30억 원)을 넘었어요 — 나눠서 넣어 주세요 | 있음 |
| `server/marketlens/factory/order.py:117` | 토스 오류 풀이 | 같은 확인표로 다른 내용이 나가려 해서 토스가 막았어요 — 주문은 나가지 않았어요 | 있음 |
| `server/marketlens/factory/order.py:118` | 토스 오류 풀이 | 금액 주문은 미국 정규장 시작부터 끝나기 1시간 전까지만 받아요 | 있음 |
| `server/marketlens/factory/order.py:119` | 토스 오류 풀이 | 소수점 수량 주문은 미국 정규장 시작부터 끝나기 1시간 전까지만 받아요 | 있음 |
| `server/marketlens/factory/order.py:120` | 토스 오류 풀이 | 1억 원 이상 주문은 금액 확인 표시가 있어야 토스가 받아요 | 있음 |
| `server/marketlens/factory/order.py:121` | 토스 오류 풀이 | 같은 종목에 반대쪽(매수↔매도) 체결 대기 주문이 있어 토스가 받지 않았어요 — 그 대기 주문을 먼저 취소해 주세요 | 있음 |
| `server/marketlens/factory/order.py:122` | 토스 오류 풀이 | 같은 주문을 토스가 처리하는 중이에요 — 잠시 뒤 주문 목록에 나타나요 | 있음 |
| `server/marketlens/factory/order.py:123` | 토스 오류 풀이 | 토스가 이 주문을 처리하는 중이에요 — 잠시 뒤 다시 할 수 있어요 | 있음 |
| `server/marketlens/factory/order.py:124` | 토스 오류 풀이 | 그 주문을 토스에서 찾지 못했어요(이미 끝났을 수 있어요) — 대기 주문 목록을 다시 확인해 주세요 | 있음 |
| `server/marketlens/factory/order.py:125` | 토스 오류 풀이 | 토스가 계좌를 찾지 못했어요 — 공장 화면의 「토스 연결」에서 계좌를 다시 골라 주세요 | 있음 |
| `server/marketlens/factory/order.py:126` | 토스 오류 풀이 | 이미 체결된 주문이에요 | 상태 |
| `server/marketlens/factory/order.py:127` | 토스 오류 풀이 | 이미 취소된 주문이에요 | 상태 |
| `server/marketlens/factory/order.py:128` | 토스 오류 풀이 | 이미 정정된 주문이에요 — 정정된 새 주문으로 다시 골라 주세요 | 있음 |
| `server/marketlens/factory/order.py:129` | 토스 오류 풀이 | 거부된 주문은 정정·취소할 수 없어요 | 상태 |
| `server/marketlens/factory/order.py:130` | 토스 오류 풀이 | 이 주문은 정정할 수 없어요 | 상태 |
| `server/marketlens/factory/order.py:131` | 토스 오류 풀이 | 이 주문은 취소할 수 없어요 | 상태 |
| `server/marketlens/factory/order.py:132` | 토스 오류 풀이 | 미국 주식 주문은 가격만 정정할 수 있어요 | 상태 |
| `server/marketlens/factory/order.py:133` | 토스 오류 풀이 | 토스가 점검 중이에요 — 점검이 끝난 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/factory/order.py:134` | 토스 오류 풀이 | 토스가 처리 중 문제가 생겼다고 했어요 — 주문이 들어갔는지는 주문 목록에서 확인할 수 있어요 | 있음 |
| `server/marketlens/factory/order.py:135` | 토스 오류 풀이 | 토스에 닿지 못했어요 — 주문이 들어갔는지는 주문 목록에서 확인할 수 있어요 | 있음 |
| `server/marketlens/factory/order.py:138` | 토스 오류 풀이 | 계좌를 고르지 못했어요 — 공장 화면의 「토스 연결」에서 계좌를 골라 주세요 | 있음 |
| `server/marketlens/factory/order.py:139` | 토스 오류 풀이 | 그 조건주문을 토스에서 찾지 못했어요(이미 발동·만료됐을 수 있어요) — 조건주문 목록을 다시 확인해 주세요 | 있음 |
| `server/marketlens/factory/order.py:535` | 서버 사유 | 토스의 답을 확인하지 못했어요 — 들어갔을 수 있으니 다시 넣기 전에 체결 대기·조건주문 목록을 먼저 봐요 | 있음 |
| `server/marketlens/providers/base.py:147` | 서버 오류 | {self.info.name} 은 실시간을 지원하지 않아요 | 상태 |
| `server/marketlens/providers/base.py:285` | 서버 오류 | 등록되지 않은 프로바이더: {key!r} | 상태 |
| `server/marketlens/providers/binance.py:51` | 서버 오류 | Binance 는 {timeframe} 봉을 주지 않아요 | 상태 |
| `server/marketlens/providers/binance.py:81` | 서버 오류 | Binance 에 연결하지 못했어요 | 있음 |
| `server/marketlens/providers/binance.py:137` | 서버 오류 | Binance 종목 목록을 못 받았어요 | 있음 |
| `server/marketlens/providers/csv_file.py:52` | 서버 오류 | 허용되지 않는 경로: {symbol!r} | 상태 |
| `server/marketlens/providers/csv_file.py:58` | 서버 오류 | CSV 가 없어요: {path} | 상태 |
| `server/marketlens/providers/csv_file.py:77` | 서버 오류 | {path} 에서 캔들을 읽지 못했어요 | 상태 |
| `server/marketlens/providers/finnhub.py:78` | 서버 오류 | Finnhub 시세를 못 받았어요 | 있음 |
| `server/marketlens/providers/finnhub.py:89` | 서버 오류 | Finnhub 종목 검색을 못 했어요 | 있음 |
| `server/marketlens/providers/kis.py:87` | 서버 오류 | KIS 토큰을 못 받았어요 | 있음 |
| `server/marketlens/providers/kis.py:91` | 서버 오류 | KIS 가 보낸 토큰 응답을 읽지 못했어요 — 잠시 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/providers/kis.py:111` | 서버 오류 | KIS 승인키를 못 받았어요 | 있음 |
| `server/marketlens/providers/kis.py:114` | 서버 오류 | KIS 승인키 응답이 비었어요 | 없음 |
| `server/marketlens/providers/kis.py:131` | 서버 오류 | KIS 조회를 못 했어요 | 있음 |
| `server/marketlens/providers/kis.py:134` | 서버 오류 | KIS 가 거절했어요: {body.get('msg1') or '사유 없음'} | 없음 |
| `server/marketlens/providers/kis.py:144` | 서버 오류 | KIS 는 {timeframe} 봉을 주지 않아요 | 상태 |
| `server/marketlens/providers/kis.py:228` | 서버 오류 | KIS 분봉이 비었어요 ({symbol}) — 장 시작 전이거나 종목코드가 틀렸어요 | 있음 |
| `server/marketlens/providers/kis.py:289` | 서버 오류 | KIS 는 종목명 검색을 제공하지 않아요 — 6자리 종목코드를 넣어 주세요 | 있음 |
| `server/marketlens/providers/toss.py:174` | 서버 오류 | 토스가 토큰을 주지 않았어요({exc.response.status_code}) — 잠시 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/providers/toss.py:176` | 서버 오류 | 토스에 연결하지 못했어요 | 있음 |
| `server/marketlens/providers/toss.py:182` | 서버 오류 | 토스가 보낸 토큰 응답을 읽지 못했어요 — 잠시 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/providers/toss.py:216` | 서버 오류 | 토스 호출 한도를 넘었어요 — 1분쯤 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/providers/toss.py:217` | 서버 오류 | 토스가 조회에 오류({code})로 답했어요 — 잠시 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/providers/toss.py:219` | 서버 오류 | 토스에 연결하지 못했어요 | 있음 |
| `server/marketlens/providers/toss.py:220` | 서버 오류 | 토스 조회 실패 — 재시도를 다 썼어요 | 있음 |
| `server/marketlens/providers/toss.py:292` | 서버 오류 | 토스 시장 지표에 '{symbol}' 이 없어요 (KOSPI·KOSDAQ 만) | 없음 |
| `server/marketlens/providers/toss.py:639` | 서버 오류 | 토스에 '{symbol}' 캔들이 없어요 — 종목 코드를 확인해 주세요 | 있음 |
| `server/marketlens/providers/toss.py:669` | 서버 오류 | 가상 토스는 실시간 시세를 주지 않아요 — 시세는 가상 토스의 손잡이로만 움직여요 | 있음 |
| `server/marketlens/providers/toss.py:728` | 서버 오류 | 토스 종목 목록을 못 받았어요: | 없음 |
| `server/marketlens/providers/upbit.py:62` | 서버 오류 | Upbit 는 {timeframe} 봉을 주지 않아요 | 상태 |
| `server/marketlens/providers/upbit.py:98` | 서버 오류 | Upbit 에 연결하지 못했어요 | 있음 |
| `server/marketlens/providers/upbit.py:158` | 서버 오류 | Upbit 종목 목록을 못 받았어요 | 있음 |
| `server/marketlens/providers/yahoo.py:54` | 서버 오류 | 야후는 {timeframe} 봉을 주지 않아요 | 상태 |
| `server/marketlens/providers/yahoo.py:79` | 서버 오류 | 야후에 '{symbol}' 종목이 없어요 — 기호(AAPL·005930.KS)를 확인해 주세요 | 있음 |
| `server/marketlens/providers/yahoo.py:80` | 서버 오류 | 야후가 오류({exc.response.status_code})로 답했어요 — 잠시 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/providers/yahoo.py:82` | 서버 오류 | 야후에 연결하지 못했어요 | 있음 |
| `server/marketlens/providers/yahoo.py:84` | 서버 오류 | 야후 응답을 읽지 못했어요 — 잠시 뒤 다시 해 주세요 | 있음 |
| `server/marketlens/providers/yahoo.py:88` | 서버 오류 | 야후가 이 종목을 거절했어요 — 기호(AAPL·005930.KS)를 확인해 주세요 | 있음 |
| `server/marketlens/providers/yahoo.py:91` | 서버 오류 | 야후에 '{symbol}' 캔들이 없어요 | 없음 |
| `server/marketlens/providers/yahoo.py:97` | 서버 오류 | '{symbol}' 의 {timeframe} 캔들이 비어 있어요 | 없음 |
| `server/marketlens/providers/yahoo.py:116` | 서버 오류 | '{symbol}' 응답에 쓸 수 있는 봉이 없어요 | 없음 |
| `server/marketlens/providers/yahoo.py:132` | 서버 오류 | 야후 종목 검색을 못 했어요 | 있음 |
| `web/src/api.ts:52` | 화면 오류 | 이 서버는 접속 토큰이 있어야 열려요 — 서버를 띄운 사람에게 토큰을 받아 주세요 | 있음 |
| `web/src/api.ts:53` | 화면 오류 | 이 PC 주소에서 연 화면만 받아요 — http://localhost:5173 으로 열어 주세요 | 있음 |
| `web/src/api.ts:54` | 화면 오류 | 서버에 그 자료가 없어요 — 서버를 새로 띄운 뒤 다시 해 주세요 | 있음 |
| `web/src/api.ts:55` | 화면 오류 | 보낸 값의 모양이 맞지 않아요 — 칸을 다시 확인해 주세요 | 있음 |
| `web/src/api.ts:56` | 화면 오류 | 서버에서 처리하다 막혔어요(${res.status}) — 잠시 뒤 다시 해 보고, 계속되면 서버 창(uvicorn)의 오류를 확인해 주세요 | 있음 |
| `web/src/api.ts:64` | 화면 오류 | 서버에 닿지 않아요 — 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요 | 있음 |
| `web/src/useLive.ts:73` | 화면 오류 | 서버에서 40초째 소식이 없어요 — 다시 연결하는 중이에요 | 있음 |
| `web/src/app/MarketApp.tsx:105` | 화면 경고 | 서버와 연결이 끊겼어요 — 다시 연결하는 중이에요. 오래 이러면 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요. | 있음 |
| `web/src/components/AlertsPanel.tsx:224` | 화면 오류 | 가격을 숫자로 넣어 주세요 | 있음 |
| `web/src/components/AlertsPanel.tsx:237` | 화면 오류 | 오늘 추천에서 ${r.made.length}개 만들었어요 | 상태 |
| `web/src/components/PositionsPanel.tsx:211` | 화면 오류 | 진입가와 주수를 숫자로 넣어 주세요 | 있음 |
| `web/src/components/PositionsPanel.tsx:396` | 화면 오류 | 판 값과 주수를 숫자로 넣어 주세요 | 있음 |
| `web/src/components/ScreenPanel.tsx:404` | 화면 오류 | 진입가와 주수를 숫자로 넣어 주세요 | 있음 |
| `web/src/order/OrderPanel.tsx:93` | 화면 오류 | 토스에 묻다가 막혔어요 — 주문이 들어갔는지는 대기 주문 목록에서 확인할 수 있어요 | 있음 |
| `web/src/plant/PlantView.tsx:1122` | 화면 경고 | 서버와 연결이 끊겼어요. 다시 연결하는 중이고, 화면은 마지막으로 받은 값이에요. 오래 이러면 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요. | 있음 |
