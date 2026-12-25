# 오류 글 전부 (지시 26-4)

`.venv/Scripts/python scripts/error_words.py` 가 만든다. 화면 코드와 서버가 화면으로 보내는 글에서 오류 낱말이 든 문자열만 뽑았다.
「할 일」 칸은 어림(「주세요·확인·다시·켜…」가 있나)이다 — 빈 줄을 사람이 읽고, 할 일이 정말 없으면 고친다.

모두 165개 · 할 일 말이 안 보이는 것 123개

12-24 읽은 결과: 할 일이 안 보이는 것 대부분은 화면 글이 아니다 — 서버 로그(`%s` 가 든 줄)·대응표 설명(`toss_map.py`)·학습 스크립트 안 오류, 또는 할 일이 없는 상태 글(「아직 매도 완료한 종목이 없어요」·「이 주문은 정정할 수 없어요」)이다. 화면에 나가는데 할 일이 없던 것은 붙였다 — 토스 인증 만료·풀림·로그인 정보(→ 「토스 연결」에서 「연결 확인」), 키 없음, 통합 검색 시간 초과, 알림 신청 실패 둘, 종목 목록·거래내역 못 받음.

| 어디 | 글 | 할 일 |
|---|---|---|
| `web/src/api.ts:45` | 서버에 그 자료가 없어요 — 서버를 새로 띄운 뒤 다시 해 주세요 | ○ |
| `web/src/api.ts:47` | 서버에서 처리하다 막혔어요(${res.status}) — 잠시 뒤 다시 해 보고, 계속되면 서버 창(uvicorn)의 오류를 확인해 주세요 | ○ |
| `web/src/api.ts:55` | 서버와 연결이 끊겼어요 — 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요 | ○ |
| `web/src/App.tsx:396` | ${acct.reason ?? "토스 계좌를 못 받았어요"} · 앱 화면으로 |  |
| `web/src/components/AlertLog.tsx:275` | 이 조건에 맞는 기록이 없어요. 기간을 넓혀 보세요. | ○ |
| `web/src/components/AlertLog.tsx:276` | 아직 나간 알림이 없어요. 알림 탭에서 규칙을 걸면 그 값에 닿을 때 여기 쌓여요. |  |
| `web/src/components/AlertLog.tsx:327` | 잘했다/못했다 |  |
| `web/src/components/AlertsPanel.tsx:121` | 보낼 곳이 없어요 (알림을 켠 기기 ${r.subscriptions}대, 서버 알림 ${r.push ? "켜짐" : "꺼짐"}) | ○ |
| `web/src/components/LearnPanel.tsx:150` | 다만 이 모델의 방향은 기준선을 못 넘어 참고만 할 값이에요. |  |
| `web/src/components/PositionsPanel.tsx:130` | 아직 매도 완료한 종목이 없어요. |  |
| `web/src/components/PositionsPanel.tsx:340` | 시세 못 받음 |  |
| `web/src/components/SymbolPicker.tsx:44` | 목록을 못 받았어요 — 잠시 뒤 다시 열어 주세요 | ○ |
| `web/src/factory/SoloFactory.tsx:138` | 다시 볼 봉이 없어요. | ○ |
| `web/src/factory/SoloFactory.tsx:144` | 1분봉을 받지 못했어요. 잠시 뒤 다시 눌러 주세요. | ○ |
| `web/src/factory/words.ts:112` | 1분봉을 받지 못했어요 — 마지막으로 받은 값을 보여 줘요. |  |
| `web/src/order/CondPanel.tsx:87` | 확인표를 못 받았어요 — 서버와 연결이 끊겼어요. 주문은 나가지 않았어요 | ○ |
| `web/src/order/OrderPanel.tsx:93` | 토스의 답을 받지 못했어요 — 주문이 들어갔을 수 있으니, 다시 넣기 전에 체결 대기 목록을 꼭 확인해 주세요 | ○ |
| `web/src/plant/Legend.tsx:55` | 벨트 끝 정체 — 더 들어갈(나갈) 자리가 없어요 |  |
| `web/src/plant/PlantView.tsx:87` | 대표 종목 체결이 ${Math.max(2, Math.floor((r.quietMs ?? 0) / 60_000))}분째 없어요 |  |
| `web/src/plant/PlantView.tsx:752` | 토스 거래내역을 받지 못했어요 — 잠시 뒤 다시 열어 주세요. | ○ |
| `web/src/plant/PlantView.tsx:788` | 관심 종목 — 이 브라우저 관심 목록에 넣은 종목이에요. 보유하지 않아 손익이 없어요. |  |
| `web/src/plant/PlantView.tsx:1119` | 환율을 아직 못 받아 국내는 원화, 미국은 달러로만 적어요 |  |
| `web/src/plant/PlantView.tsx:1134` | 계좌를 읽지 못했어요. |  |
| `web/src/plant/PlantView.tsx:1284` | 토스 업종 '${sec.name}' — 오늘 업종 전체 등락${sec.change == null ? "은 아직 없어요" : |  |
| `web/src/plant/PlantView.tsx:1334` | 거래내역 못 받음 |  |
| `web/src/plant/Setup.tsx:8` | 토스 API 키가 없어요 — 아래 두 칸을 채우면 계좌가 연결돼요. |  |
| `web/src/plant/Setup.tsx:11` | : ""}를 막았어요 — 「허용 IP 관리」에 이 IP가 들어가면 풀려요. 집 인터넷은 IP가 가끔 바뀌어, 잘 되다가 이렇게 막히기도 해요. |  |
| `web/src/plant/Setup.tsx:12` | 토스에 연결되지 않았어요 — 인터넷이 끊겼거나 토스 서버가 잠시 멈췄을 수 있어요. 조금 뒤 다시 확인해 주세요. | ○ |
| `web/src/plant/Setup.tsx:13` | 키는 맞지만 주식 계좌가 없어요 — 토스증권 종합(주식) 계좌만 연결돼요. 연금저축·해외선물 계좌는 안 돼요. |  |
| `web/src/plant/Setup.tsx:108` | IP를 찾지 못했어요 |  |
| `web/src/push.ts:66` | 알림을 받을 준비(서비스 워커 등록)를 하지 못했어요 — 페이지를 새로 고친 뒤 다시 눌러 주세요 | ○ |
| `web/src/push.ts:79` | 서버가 알림 신청을 받지 못했어요 — 잠시 뒤 다시 눌러 주세요 | ○ |
| `web/src/say.ts:87` | 오늘은 뚜렷하게 앞선 종목이 없어요 — 순위 차이가 작아 아래 순서는 참고만 하세요 |  |
| `web/src/say.ts:114` | 후보 종목을 모두 똑같이 산 것보다 못했어요 |  |
| `web/src/say.ts:121` | 아직 판이 적어 어느 쪽으로도 단정할 수는 없어요. |  |
| `web/src/say.ts:147` | (규칙 쏠림 ${pct}% — 24%에 못 미쳐 관망이에요) |  |
| `web/src/say.ts:268` | 아직 매도 완료한 종목이 없어요. 다 팔고 나면 여기에 손익이 쌓여요. |  |
| `web/src/say.ts:329` | **다만 사례가 적거나 서로 흩어져 있어요.** 폭이 실제를 못 담고 있을 수 있으니 방향보다 폭을 보는 데만 쓰는 게 맞아요. |  |
| `web/src/say.ts:431` | ${md} 추천이에요 — 그 뒤로 새 추천이 없어요 |  |
| `web/src/useLive.ts:65` | 서버와 연결이 끊겼어요 — 다시 연결하는 중이에요. 오래 이러면 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요 | ○ |
| `server/marketlens/alerts/followup.py:86` | 기록 뒷값 실패 %s:%s — %s |  |
| `server/marketlens/alerts/followup.py:89` | 확정된 일봉이 없어요 |  |
| `server/marketlens/alerts/push.py:53` | 푸시 실패 (%s) %s |  |
| `server/marketlens/alerts/watch.py:120` | 알림 감시 한 바퀴 실패 |  |
| `server/marketlens/alerts/watch.py:140` | 시세 실패 %s — %s |  |
| `server/marketlens/alerts/watch.py:170` | 포지션 갱신 실패 — 알림은 그대로 나가요 |  |
| `server/marketlens/alerts/watch.py:197` | 알림 전송 실패 — 기록은 남았어요 |  |
| `server/marketlens/analog/projection.py:90` | 비슷했던 구간을 찾지 못했어요 |  |
| `server/marketlens/api/alerts.py:73` | 그런 규칙이 없어요 |  |
| `server/marketlens/api/alerts.py:158` | 추천이 없어요 |  |
| `server/marketlens/api/app.py:194` | 웹소켓 처리 실패 |  |
| `server/marketlens/api/app.py:197` | 실시간 연결을 처리하다 서버에서 막혔어요 — 잠시 뒤 다시 붙어요. 계속되면 서버 창(uvicorn)의 오류를 확인해 주세요 | ○ |
| `server/marketlens/api/factory.py:82` | 공장 시세 실패 %s:%s — %s |  |
| `server/marketlens/api/factory.py:117` | 1분봉을 못 받았어요 — 잠시 뒤 다시 | ○ |
| `server/marketlens/api/learning.py:116` | 겨룬 횟수가 많을수록 「이겼다」를 곧이곧대로 읽으면 안 돼요 — 같은 자료로 여러 번 겨루면 |  |
| `server/marketlens/api/positions.py:114` | 그런 포지션이 없어요 |  |
| `server/marketlens/api/positions.py:135` | 정할 것이 없어요 — 닿은 값이 없어요 |  |
| `server/marketlens/api/positions.py:153` | 고칠 값이 없어요 |  |
| `server/marketlens/api/screening.py:130` | 시세를 받은 종목이 {len(loaded)}개뿐 — 횡단면 순위가 안 돼요 |  |
| `server/marketlens/api/search.py:104` | {TIMEOUT}초 안에 못 받았어요 — 다시 찾아 주세요 | ○ |
| `server/marketlens/api/setup.py:143` | 그런 계좌가 없어요 |  |
| `server/marketlens/api/ws.py:116` | %s 스트림 실패 |  |
| `server/marketlens/api/ws.py:122` | 실시간 연결이 {failures}번 실패해 멈췄어요. 새로고침하면 다시 시도해요. | ○ |
| `server/marketlens/events/sources/attention.py:88` | 위키백과 조회수 요청 실패: {exc} |  |
| `server/marketlens/events/sources/finnhub_news.py:52` | Finnhub 뉴스 요청 실패: {exc} |  |
| `server/marketlens/events/sources/finnhub_news.py:79` | Finnhub 암호화폐 뉴스 실패: {exc} |  |
| `server/marketlens/events/sources/fred.py:71` | FRED {series_id} 요청 실패: {exc} |  |
| `server/marketlens/events/sources/gdelt.py:53` | GDELT 요청 실패: {exc} |  |
| `server/marketlens/factory/account.py:328` | 토스 API 키가 없어 계좌를 연결하지 못했어요 — 공장 화면의 「토스 연결」에서 넣어 주세요. | ○ |
| `server/marketlens/factory/conditional.py:78` | 한 조건 주문에는 둘째 조건이 없어요 |  |
| `server/marketlens/factory/conditional.py:116` | 지금 판매 가능 수량은 {qty_word(Decimal(str(can)))}예요 — 발동 때 모자라면 토스가 주문을 못 내요 |  |
| `server/marketlens/factory/conditional.py:184` | 그 조건주문을 찾지 못했어요 — 이미 발동·만료·취소됐거나 화면이 오래됐어요(목록이 곧 새로 읽혀요) |  |
| `server/marketlens/factory/order.py:111` | 이 종목은 지금 주문이 막혀 있어요(거래정지·정리매매 등) — 토스증권 앱에서 종목 상태를 확인해 주세요 | ○ |
| `server/marketlens/factory/order.py:113` | 지금은 이 주문 방식을 쓸 수 없어요 — 지정가·시장가를 바꿔 다시 해 주세요 | ○ |
| `server/marketlens/factory/order.py:115` | 이 종목은 이 시장에서 거래할 수 없어요 |  |
| `server/marketlens/factory/order.py:116` | 토스 설정의 투자자지시 거래소가 '통합(SOR)'이 아니라 주문이 안 돼요 |  |
| `server/marketlens/factory/order.py:119` | 같은 확인표로 다른 내용이 나가려 해서 토스가 막았어요 — 주문은 나가지 않았어요 | ○ |
| `server/marketlens/factory/order.py:126` | 그 주문을 토스에서 찾지 못했어요(이미 끝났을 수 있어요) — 대기 주문 목록을 다시 확인해 주세요 | ○ |
| `server/marketlens/factory/order.py:127` | 토스가 계좌를 찾지 못했어요 — 공장 화면의 「토스 연결」에서 계좌를 다시 골라 주세요 | ○ |
| `server/marketlens/factory/order.py:131` | 거부된 주문은 정정·취소할 수 없어요 |  |
| `server/marketlens/factory/order.py:132` | 이 주문은 정정할 수 없어요 |  |
| `server/marketlens/factory/order.py:133` | 이 주문은 취소할 수 없어요 |  |
| `server/marketlens/factory/order.py:137` | 토스에 닿지 못했어요 — 주문이 들어갔는지는 주문 목록에서 확인할 수 있어요 | ○ |
| `server/marketlens/factory/order.py:139` | 토스 로그인 정보를 찾지 못했어요 — 공장 화면의 「토스 연결」에서 키를 다시 넣어 주세요 | ○ |
| `server/marketlens/factory/order.py:140` | 계좌를 고르지 못했어요 — 공장 화면의 「토스 연결」에서 계좌를 골라 주세요 | ○ |
| `server/marketlens/factory/order.py:141` | 그 조건주문을 토스에서 찾지 못했어요(이미 발동·만료됐을 수 있어요) — 조건주문 목록을 다시 확인해 주세요 | ○ |
| `server/marketlens/factory/order.py:310` | 장외로 옮긴 종목이라 시세가 없어요 |  |
| `server/marketlens/factory/order.py:350` | 판매 가능 수량을 못 받았어요 — 토스가 정해요 |  |
| `server/marketlens/factory/order.py:411` | 그 대기 주문을 찾지 못했어요 — 이미 체결·취소됐거나 화면이 오래됐어요(목록이 곧 새로 읽혀요) |  |
| `server/marketlens/factory/order.py:444` | 남은 수량 {qty_word(left)}보다 늘릴 수 없어요 — 수량을 늘리려면 새 주문을 넣어 주세요 | ○ |
| `server/marketlens/factory/order.py:450` | 미국 주식 주문은 가격만 정정할 수 있어요 — 시장가로는 바꿀 수 없어요 |  |
| `server/marketlens/factory/order.py:543` | 토스의 답을 확인하지 못했어요 — 들어갔을 수 있으니 다시 넣기 전에 체결 대기·조건주문 목록을 먼저 봐요 | ○ |
| `server/marketlens/factory/toss_map.py:67` | 사유 한 줄·끊김 띠 — 원문 오류 대신 사람 말 |  |
| `server/marketlens/factory/toss_map.py:89` | 키로 출입증(토큰)을 받는다 — 실패는 출입증 창이 사람 말로 |  |
| `server/marketlens/factory/toss_map.py:136` | 응답 봉투 — 실패면 그 칸만 비우고 사람 말 한 줄 |  |
| `server/marketlens/factory/toss_map.py:137` | 원문 오류를 화면에 내지 않는다 — 사유 한 줄 |  |
| `server/marketlens/factory/toss_map.py:138` | 원문 오류·요청 ID 를 화면에 내지 않는다 — 사유 한 줄 |  |
| `server/marketlens/factory/toss_map.py:318` | 원문 오류 코드 대신 출입증 창의 사람 말 |  |
| `server/marketlens/forecast/ml/model.py:238` | 피처를 만들 만큼 봉이 있는 종목이 없어요 |  |
| `server/marketlens/forecast/ml/model.py:434` | 이 종목·봉에서는 지표·과거 사례·관심도가 지금 변동성 이상을 알려 주지 못했어요. |  |
| `server/marketlens/forecast/ml/model.py:474` | 학습된 모델이 없어요: {name} |  |
| `server/marketlens/forecast/ml/model.py:479` | 피처를 만들 만큼 봉이 없어요 |  |
| `server/marketlens/forecast/ml/model.py:487` | 변동성을 잴 수 없어요 (ATR 이 0이거나 비었어요) |  |
| `server/marketlens/forecast/overfit.py:147` | 구간이 {rows}개뿐 — {splits}조각으로 못 자른다 |  |
| `server/marketlens/forecast/stat.py:37` | 봉이 30개보다 적어 통계 구간을 낼 수 없어요 |  |
| `server/marketlens/forecast/stat.py:42` | 수익률 변동이 없어 구간을 낼 수 없어요 |  |
| `server/marketlens/forecast/stat.py:96` | 봉이 60개보다 적어 시뮬레이션을 못 돌려요 |  |
| `server/marketlens/positions/advice.py:55` | {horizon or '단기'}일 예측은 **다 쓴 것**이라 지금 값에 대한 말이 없어요. |  |
| `server/marketlens/positions/advice.py:57` | {what} 을 손으로 닫았어요. 계획 밖이라 이 도구가 댈 근거가 없어요. |  |
| `server/marketlens/positions/advice.py:66` | 이 도구가 보는 시간은 1~3일이라 그보다 먼 계획은 못 내요. |  |
| `server/marketlens/positions/advice.py:69` | 오늘 추천 목록에는 이 종목이 없어요. |  |
| `server/marketlens/positions/advice.py:77` | 쉬는 기간을 날짜로 셀 필요가 없어요 — 새 근거가 이미 나왔어요. |  |
| `server/marketlens/positions/manage.py:94` | 밴드도 변동성도 없어 손절·목표를 못 냈어요 — |  |
| `server/marketlens/positions/quotes.py:47` | 시세 실패 %s:%s — %s |  |
| `server/marketlens/positions/quotes.py:61` | ATR 실패 %s:%s — %s |  |
| `server/marketlens/providers/binance.py:75` | Binance 에 '{symbol.upper()}' 종목이 없어요 |  |
| `server/marketlens/providers/binance.py:78` | Binance 가 오류({exc.response.status_code})로 답했어요 — 잠시 뒤 다시 해 주세요 | ○ |
| `server/marketlens/providers/binance.py:81` | Binance 에 연결하지 못했어요 |  |
| `server/marketlens/providers/binance.py:137` | Binance 종목 목록을 못 받았어요 |  |
| `server/marketlens/providers/csv_file.py:58` | CSV 가 없어요: {path} |  |
| `server/marketlens/providers/csv_file.py:77` | {path} 에서 캔들을 읽지 못했어요 |  |
| `server/marketlens/providers/finnhub.py:78` | Finnhub 시세를 못 받았어요 |  |
| `server/marketlens/providers/finnhub.py:89` | Finnhub 종목 검색을 못 했어요 |  |
| `server/marketlens/providers/kis.py:87` | KIS 토큰을 못 받았어요 |  |
| `server/marketlens/providers/kis.py:91` | KIS 가 보낸 토큰 응답을 읽지 못했어요 — 잠시 뒤 다시 해 주세요 | ○ |
| `server/marketlens/providers/kis.py:111` | KIS 승인키를 못 받았어요 |  |
| `server/marketlens/providers/kis.py:131` | KIS 조회를 못 했어요 |  |
| `server/marketlens/providers/kis.py:134` | KIS 가 거절했어요: {body.get('msg1') or '사유 없음'} |  |
| `server/marketlens/providers/kis.py:228` | KIS 분봉이 비었어요 ({symbol}) — 장 시작 전이거나 종목코드가 틀렸어요 |  |
| `server/marketlens/providers/toss.py:50` | 토스 응답이 늦어요 — 조금 뒤 저절로 다시 읽어요. 계속 이러면 토스 앱이 열리는지 확인해 주세요 | ○ |
| `server/marketlens/providers/toss.py:173` | 토스 인증에 실패했어요 — API 키와, 토스에 등록한 이 PC 의 IP 를 공장 화면의 「토스 연결」에서 확인해 주세요 | ○ |
| `server/marketlens/providers/toss.py:177` | 토스 응답이 늦어요 |  |
| `server/marketlens/providers/toss.py:180` | 토스에 연결하지 못했어요 |  |
| `server/marketlens/providers/toss.py:186` | 토스가 보낸 토큰 응답을 읽지 못했어요 — 잠시 뒤 다시 해 주세요 | ○ |
| `server/marketlens/providers/toss.py:212` | 토스에 그 종목이 없어요: {params.get('symbol')} |  |
| `server/marketlens/providers/toss.py:221` | 토스가 조회에 오류({code})로 답했어요 — 잠시 뒤 다시 해 주세요 | ○ |
| `server/marketlens/providers/toss.py:228` | 토스 조회 실패 — 재시도를 다 썼어요 |  |
| `server/marketlens/providers/toss.py:300` | 토스 시장 지표에 '{symbol}' 이 없어요 (KOSPI·KOSDAQ 만) |  |
| `server/marketlens/providers/upbit.py:86` | Upbit 에 '{symbol.upper()}' 마켓이 없어요 (예: KRW-BTC) |  |
| `server/marketlens/providers/upbit.py:95` | Upbit 이 오류({exc.response.status_code})로 답했어요 — 잠시 뒤 다시 해 주세요 | ○ |
| `server/marketlens/providers/upbit.py:98` | Upbit 에 연결하지 못했어요 |  |
| `server/marketlens/providers/upbit.py:158` | Upbit 종목 목록을 못 받았어요 |  |
| `server/marketlens/providers/yahoo.py:79` | 야후에 '{symbol}' 종목이 없어요 — 기호(예: AAPL, 005930.KS)를 확인해 주세요 | ○ |
| `server/marketlens/providers/yahoo.py:80` | 야후가 오류({exc.response.status_code})로 답했어요 — 잠시 뒤 다시 해 주세요 | ○ |
| `server/marketlens/providers/yahoo.py:82` | 야후에 연결하지 못했어요 |  |
| `server/marketlens/providers/yahoo.py:84` | 야후 응답을 읽지 못했어요 — 잠시 뒤 다시 해 주세요 | ○ |
| `server/marketlens/providers/yahoo.py:88` | 야후가 이 종목을 거절했어요 — 기호(예: AAPL, 005930.KS)를 확인해 주세요 | ○ |
| `server/marketlens/providers/yahoo.py:91` | 야후에 '{symbol}' 캔들이 없어요 |  |
| `server/marketlens/providers/yahoo.py:116` | '{symbol}' 응답에 쓸 수 있는 봉이 없어요 |  |
| `server/marketlens/providers/yahoo.py:132` | 야후 종목 검색을 못 했어요 |  |
| `server/marketlens/research/library.py:22` | '이후가 비슷한 것'을 보장하지 않아요 — 거리만으로 고른 사례는 과신하면 안 돼요. |  |
| `server/marketlens/research/library.py:55` | 시장은 '패턴이 반복되는 계열'이라는 보장이 없어요. 사례 수가 적으면 |  |
| `server/marketlens/research/library.py:98` | 독립성이 깨져요. 사건일을 잘못 잡으면(정보가 미리 샜다면) 효과가 창 밖으로 나가요. |  |
| `server/marketlens/research/library.py:303` | 시험 횟수를 세지 않은 백테스트 성적은 그대로 믿을 수 없어요. |  |
| `server/marketlens/research/library.py:356` | 그대로 쓰는 것에 이론적 근거는 없어요 — 관행일 뿐이에요. |  |
| `server/marketlens/research/library.py:371` | 계열의 자기상관이 정해요. 손으로 고르면 안 돼요. |  |
| `server/marketlens/research/library.py:392` | 집합**을 내야 해요 — 그 집합이 여럿이면 그중 무엇을 고르든 근거가 없어요. |  |
| `server/marketlens/research/library.py:395` | 표본이 적으면 거의 모든 후보가 살아남아 아무 말도 못 해요. 반대로 손실이 |  |
| `server/marketlens/scenario/engine.py:83` | 조건에 맞는 사건을 과거에서 찾지 못했어요 — 사건 조건을 빼고 찾았어요 |  |
| `server/marketlens/scenario/engine.py:144` | {scenario.horizon_text} 뒤를 볼 만한 과거 사례를 찾지 못했어요. |  |
| `server/marketlens/scenario/engine.py:161` | 다만 조건에 맞는 사건이 과거에 없어 사건 조건은 적용하지 못했어요. |  |
| `server/marketlens/scenario/engine.py:204` | 조건에 맞는 사건이 없어요 |  |
| `server/marketlens/scenario/parser.py:199` | Claude 질문 해석 실패, 규칙 결과를 쓴다: %s |  |
| `server/marketlens/screen/ic.py:116` | 폴드가 {len(chunks)}개뿐이라 부호 안정성을 못 봐요 |  |
| `server/marketlens/signals/presets.py:179` | 볼린저가 켈트너 안 — 변동성 압축 중, 방향은 아직 없어요 |  |
