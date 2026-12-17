# 대응 설계 — 토스증권 Open API 개념 ↔ 공장 단지 물건

**원본은 `scripts/design_map.py`** — 이 문서는 그 스크립트가 만든다(손으로 고치지 말 것). 토스 명세 낱말 하나라도 물건에 안 이어지면 스크립트가 실패한다.

사용자(2026-12-17): "우리는 내 계좌를 꾸민 거지, 토스증권 UI 속 개념들을 일대일·일대다·다대다 대응으로 나타낸 게 아니거든." → 대응 설계부터 다시. 지금 공장 그림은 전제로 두지 않았다(코드는 그대로 — 같은 결이면 다시 쓴다).

## 0. 왜 다시 짰나

- 지금 낱말 대응표(`factory/toss_map.py`)는 **「이 낱말이 화면 어딘가에 나온다」** 까지다. 578 낱말 중 **194개가 라인을 누르면 뜨는 글 창 하나**(`talk.line`)에 몰려 있다 — 개념이 물건이 못 되고 글로 들어갔다.
- 지금 공장은 **계좌 한 화면(보유)** 을 키운 그림이다. 토스에서 사람이 오래 보는 **종목 화면(차트·호가·체결)** 과 **시장(순위·업종·지표)** 은 조각만 있다.
- 그래서 **화면 → 구역 → 물건 → 모양** 넷으로 짠다. 낱말이 아니라 **개념 하나 = 물건 하나**, 그 필드는 물건의 **모양 한 군데**.

## 1. 지킬 것

1. **출처는 토스 Open API 명세와 일반 증권 개념뿐.** 토스 앱 화면의 배치·그림을 보고 옮기지 않는다(CLAUDE.md — 우리 디자인).
2. **물건 하나 = 뜻 하나.** 한 물건에 뜻이 둘이면 사람이 하나로 읽는다. 움직임은 그 뜻의 물리와 맞아야 한다(줄이 쌓이면 = 기다리는 사람이 많다).
3. **하루 단위 숫자는 움직이지 않는다** — 기록판·장부에 날짜 도장. 살아 움직이는 건 실시간(체결·호가·주문 상태)뿐.
4. **추정은 늘 「추정」**(사고판 쪽 색·서킷브레이커), **없는 값은 그리지 않는다**(장외 현재가 0 = 시세 없음).
5. **보상·재촉·명령형 없음**, 색은 한국식(오름 빨강·내림 파랑), 통화는 더하지 않는다.
6. **주인 보유·계좌번호를 화면·문서·저장소에 내지 않는다.**

## 2. 화면 셋 — 토스의 큰 화면 하나 = 공장의 층 하나

| 층 | 이름 | 토스 쪽 | 물건 수 |
|---|---|---|---|
| L0 | 단지 전경 | 토스 홈·발견·시장 — 내 공장들이 선 산업 단지 전체. 날씨·시계·게시판·업종 구역·환전 다리 | 12 |
| L1 | 공장 안 | 토스 종목 화면 — 공장 한 동을 누르면 안으로 들어간다. 정문(호가)·벨트(체결)·일지판(차트)·내 창고(보유) | 31 |
| L2 | 사옥 | 토스 계좌·자산·거래내역·주문 — 사장실·금고실·장부·주문 데스크 | 7 |
| -- | 안쪽 | 화면에 그리지 않는다 — 연결·쪽 넘김·오류 원문. 사람 말 한 줄로만 바뀐다 | 3 |

**들어가는 길**: 단지 전경(L0)에서 공장을 누르면 그 공장 안(L1), 사옥을 누르면 사옥(L2). 공장 안에서 「내 몫」 부분은 가진 종목에만 붙는다.

## 3. 물건 — 구역별

지금: **있음** = 같은 뜻의 물건이 지금 공장에 있다 · **글** = 지금은 글 창에만 있다(물건으로 새로 만들 것) · **새** = 지금 없다

### L0 단지 전경

| 물건 | 토스 개념 | 모양 | 움직임·규칙 | 지금 | 이어진 낱말 |
|---|---|---|---|---|---|
| **단지 하늘(날씨)** `park.sky` | 시장 지표 현재가 등락(코스피·코스닥·나스닥·S&P) | 국내 단지·미국 단지 위 하늘이 따로 — 맑음·구름·비·폭우 | 등락 폭에 따라 날씨 단계. 지표 시세가 없으면 하늘을 안 그린다(지어내지 않음) | 있음 | 4 |
| **기상 기록판** `park.weatherlog` | 시장 지표 캔들 | 하늘 옆 작은 기록판 — 하루 = 막대 하나 | 지수 일봉. 공장 일지판과 같은 그림 규칙 | 글 | 9 |
| **단지 정문 출입 통계판** `park.flows` | 시장 지표 투자자별 매매대금(개인·외국인·기관 7분류) | 단지 정문의 출입 집계판 — 손님 셋(개인 소형차·외국인 컨테이너·기관 트레일러)의 들어옴/나감 막대 | 하루 단위 — 움직이지 않고 날짜를 붙인다 | 글 | 21 |
| **단지 시계탑** `park.clock` | 장 운영 정보(오늘·전·다음 영업일, 세션 시각) | 시계탑 + 아래 근무표 판 | 실제 시각. 휴장일은 시계탑에 「휴무」 판 | 있음 | 15 |
| **근무 조명·교대** `park.shift` | 세션 단계(프리·정규·단일가·애프터·미국 데이마켓·휴장) | 단지 조명색과 교대 사이렌 — 아침 교대(프리)·주간(정규)·정문 차단기(단일가)·야간(애프터)·해외 단지 밤샘(데이마켓)·셔터(휴장) | 국내·미국 단지가 따로 교대한다. 단계가 바뀔 때만 사이렌 | 있음 | 22 |
| **단지 게시판** `park.board` | 주식 랭킹(거래대금·거래량·등락)·투자자별 순매수/순매도 랭킹 | 마당의 철제 게시대 — 탭마다 쪽지(순위·종목·숫자) | 갱신 시각을 늘 적는다. 쪽지를 누르면 그 공장 자리(없으면 「이웃 공장」) | 있음 | 27 |
| **업종 구역** `park.zone` | 섹터(대·중·소 나무)·섹터 랭킹(기간별 등락·거래대금·시가총액) | 단지를 업종별 구역으로 나눈 노면 표시 + 구역 간판(이름·화살표) | 내 공장은 자기 업종 구역에 선다. 간판 화살표 = 섹터 오늘 등락(한국식 색) | 새 | 20 |
| **이웃 공장** `park.neighbors` | 섹터 구성 주식(내가 안 가진 것)·전체 종목 목록 | 업종 구역 안의 회색 실루엣 건물 — 누르면 이름·시총, 들어가 볼 수 있다(견학) | 내 것이 아니라 더미·내 창고가 없다(없는 손익을 그리지 않음) | 새 | 9 |
| **업종 조합 건물** `park.coop` | 섹터 관련 ETF | 구역 끝의 조합 사무소 — 그 업종 ETF 이름판 | 누르면 그 ETF 공장으로 | 글 | 4 |
| **환전 다리** `park.bridge` | 환율(매수 환율·매매기준율·bp·등락·유효 시간)·환전 입출금 | 국내 단지 ↔ 미국 단지를 잇는 다리 + 톨게이트 요금판 | 요금판 = 환율, 화살표 = 등락. 환전 거래가 나면 돈 수레가 다리를 건넌다 | 새 | 18 |
| **단지 전원 차단(추정)** `park.breaker` | 토스 밖 — 지수 기준선 + 대표 종목 체결 끊김(31단계) | 그 시장 단지 전체 조명 꺼짐 + 「매매 정지(추정)」 띠 | 늘 「추정」. 기준선 하나만으로 끄지 않는다 | 있음 | 1 |
| **단지 지도** `park.map` | 마켓별 전체 종목 | 단지 입구 안내도 — 검색해서 새 공장 자리 찾기 | 새 종목 사기 = 빈 터에 공사 시작 | 있음 | 15 |

### L1 공장 안

| 물건 | 토스 개념 | 모양 | 움직임·규칙 | 지금 | 이어진 낱말 |
|---|---|---|---|---|---|
| **공장 건물** `plant` | 종목(심볼·이름·영문명) | 건물 한 동 + 지붕 위 로고 간판 | 가진 종목·관심 종목·이웃 공장 모두 같은 건물 꼴, 내 몫이 있을 때만 내 창고가 붙는다 | 있음 | 5 |
| **건물 종류** `plant.kind` | 종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권)·레버리지 배수·보통주 여부 | 주식 = 생산 공장 · ETF = 여러 공장 부품을 모아 담는 조립 공장 · ETN = 증서 보관 창고 · 리츠 = 임대 창고 · 인프라펀드 = 발전소 · DR = 해외 지사 · 신주인수권 = 입장권 부스 · 우선주 = 별관 | 레버리지 배수만큼 기계에 증폭 코일(2배 = 둘) | 새 | 13 |
| **머릿돌** `plant.stone` | 상장일·ISIN·상장 시장·영문명·발행주식수 | 정문 옆 머릿돌 + 거래소 깃발(KOSPI·KOSDAQ·NYSE·NASDAQ·AMEX) | 누르면 글로 — 움직이지 않는다 | 글 | 20 |
| **가동 상태** `plant.status` | 상장 상태(상장 예정·상장·상장폐지)·장외(KR_ETC·US_ETC) | 상장 예정 = 공사 가림막 · 상장 = 가동 · 상장폐지 = 판자 친 폐공장 · 장외 = 뒷문 노점(시세판 꺼짐) | 장외의 현재가 0 은 「시세 없음」 — 손실로 그리지 않는다 | 있음 | 8 |
| **정문 가격판** `plant.price` | 현재가·데이터 시각 | 정문 위 숫자판 + 오늘 등락 깃발(빨강 오름·파랑 내림) | 체결이 날 때마다 숫자가 한 칸 넘어간다 | 있음 | 14 |
| **가격판 천장·바닥** `plant.limits` | 상한가·하한가 | 가격판 위아래 철판 — 닿으면 「만차」·「정체」 등 | 근처(5% 안)면 철판이 깜빡 | 있음 | 5 |
| **정문 대기열(호가)** `plant.gate` | 호가(매도호가·매수호가 — 가격·잔량) | 정문 앞 두 줄 — 왼쪽 사려는 트럭 줄(매수호가, 빨강 짐), 오른쪽 팔려는 트럭 줄(매도호가, 파랑 짐). 차선 = 호가 한 칸, 짐 높이 = 잔량, 두 줄 사이 틈 = 호가 차이 | 잔량이 늘면 짐이 쌓이고 줄면 빠진다. 가격 차선 순서는 토스 순서 그대로 | 있음(막대만) | 7 |
| **정문 통과(체결)** `plant.trade` | 최근 체결(체결가·수량·시각) | 두 줄의 맨 앞 트럭이 만나 상자를 넘기고, 상자가 벨트로 들어간다 — 크기 = 수량, 박자 = 실제 시각 | 사고판 쪽(빨강·파랑)은 틱 규칙 추정이라 범례가 밝힌다. 시장 체결은 내 창고로 안 들어간다 | 있음 | 5 |
| **생산 일지판(차트)** `plant.chart` | 캔들(시가·고가·저가·종가·거래량·시각)·다음 쪽 | 공장 벽 큰 일지판 — 하루 = 상자 탑 하나(몸통 = 시가~종가, 크레인 줄 = 고가~저가), 아래 줄 = 그날 트럭 수(거래량) | 오름 빨강·내림 파랑. 기간(1분~월)을 바꾸면 일지를 넘긴다. 지표 계산은 서버(차트 프로그램과 같은 값) | 새 | 10 |
| **안전 경고판** `plant.signs` | 매수 유의사항(단기과열·투자경고·투자위험·신주인수권)·적용 거래소·기간 | 정문 옆 경고판 — 과열 노랑 · 경고 주황 · 위험 빨강 테두리, 거래소(KRX·NXT)마다 따로 | 기간이 끝나면 판을 뗀다 | 있음 | 9 |
| **정문 차단기** `plant.barrier` | VI(정적·동적·동시)·단일가 구간(시가·종가·애프터 시가 단일가) | 차단기가 내려가면 줄만 쌓이고 아무도 못 지나간다 → 올라가면 한꺼번에 통과(단일가 체결) | VI 는 경광등도 같이. 차단기 시간은 토스 세션 시각 그대로 | 새(지금은 경광등만) | 15 |
| **정문 사슬** `plant.chain` | KRX 거래정지·NXT 거래정지·NXT 지원 여부 | 정문 둘 — KRX 정문과 NXT 옆문(지원 안 하면 옆문이 벽). 정지된 문에 사슬 | 한 문만 멈출 수 있다 | 있음(한 문) | 6 |
| **철거 표지** `plant.demolish` | 정리매매(상장폐지 절차)·상장폐지일 | 건물에 철거 예정 현수막 + 날짜 | 마지막 반출만 — 들어가는 트럭 없음 | 있음 | 7 |
| **손님 기록판** `plant.visitors` | 투자자별 매매동향(개인·외국인·기관 7분류·기타법인 — 거래량·대금·순매수) | 정문 옆 일일 방문 장부 — 손님 종류별 들고 온 상자·가져간 상자 막대 | 하루 단위 — 날짜 도장, 움직이지 않음 | 글 | 25 |
| **외국인 보관 칸** `plant.foreign` | 외국인 보유 수량·한도·비율 | 창고 한쪽 외국인 전용 칸 — 한도까지 칸, 채운 만큼 상자 | 하루 단위 | 글 | 5 |
| **로봇팔** `plant.robot` | 프로그램매매(차익·비차익 — 매수·매도·순매수) | 벨트 위 로봇팔 둘(차익·비차익) + 그날 집은 상자 수 판 | 하루 단위 — 팔은 쉬는 자세 | 글 | 9 |
| **빌린 상자 꼬리표** `plant.short` | 공매도(거래량·대금·비중) | 벨트로 나간 상자 중 빌린 것 비율만큼 빨간 꼬리표 판 | 하루 단위 | 글 | 9 |
| **외상 장부** `plant.credit` | 신용융자·신용대주(신규·상환·잔고·잔고율·공여율) | 창고 옆 외상 장부 칠판 — 빌린 돈으로 산 상자·빌린 주식으로 판 상자 | 하루 단위 | 글 | 12 |
| **대여 창고** `plant.lending` | 대차거래(체결·상환·잔고 수량·금액) | 공장 뒤 대여 창고 — 남에게 빌려준 상자 더미 | 하루 단위 | 글 | 9 |
| **그림자 상자** `plant.cfd` | CFD 잔고(매수·매도 수량·비율) | 반투명 상자 두 더미 — 실물 없이 값만 오가는 상자 | 하루 단위 | 글 | 6 |
| **공문 게시판** `plant.notice` | 토스 밖 — DART 기업 행사 공시(34단계) | 정문 옆 종이 공문 — 행사 이름·날짜, 누르면 원문 | 자회사 공시는 뺀다. 일정은 지어내지 않는다 | 있음 | 0 |
| **업종 명찰** `plant.sector` | 섹터 상세(이름·요약·기간별 등락)·섹터 안 이 종목 거래량·대금·시가총액 | 건물 간판 아래 업종 명찰 + 구역 안 크기 순위 | 섹터 등락은 화살표(한국식 색) | 있음 | 24 |
| **내 창고 더미** `mine.pile` | 보유 수량·평가금액·매입금액·매수 평균가 | 공장 안 내 창고 — 상자 더미 높이 = 평가금액 ÷ 투자원금(원금 = 노란 선) | 높이는 계좌 값으로만. 체결 수로 쌓지 않는다 | 있음 | 17 |
| **내 손익판** `mine.pnl` | 손익금액·손익률(공제 전·후)·일간 손익 | 창고 앞 작은 판 — 숫자 그대로(한국식 색) | 축하·보상 없음 | 있음 | 9 |
| **통행료 영수증** `mine.cost` | 보유의 수수료·세금(cost)·매매 수수료율·적용 기간 | 창고 문에 붙은 영수증 + 정문 통행료 요금표 | 요금표 = 수수료율, 영수증 = 실제 낸 것 | 글 | 9 |
| **출고 가능 상자** `mine.sellable` | 판매 가능 수량 | 더미 중 묶인 상자(주문·결제 대기)에 자물쇠 꼬리표 | 판매 가능 < 보유일 때만 | 글 | 2 |
| **줄 속 내 트럭** `mine.orders` | 주문(방향·호가 유형·가격·수량·금액·유효 조건·상태·시각) | 정문 대기열의 그 가격 차선에 금색 내 트럭 — 지정가 = 그 차선, 시장가 = 맨 앞, 장 개시·마감 주문 = 단일가 차선 | 상태마다 움직임이 다르다(아래 상태표). 내 주문을 남의 잔량과 섞어 세지 않는다 | 있음(지시서) | 35 |
| **내 체결** `mine.exec` | 체결 결과(체결 수량·평균가·금액·수수료·세금·시각·결제 예정일) | 통과한 내 트럭의 금 테 상자가 내 창고로(매도는 창고에서 나감) + 결제 예정일 꼬리표 | 결제가 끝나면 꼬리표를 뗀다 | 있음 | 11 |
| **감시 센서** `mine.sensors` | 조건주문(한 조건·익절손절 OCO·산 뒤 팔기 OTO, 가격·수익률 트리거, 만료일) | 가격 트리거 = 가격판 기둥의 눈금 센서 · 수익률 트리거 = 내 더미 옆 높이 센서 · OCO = 두 센서를 잇는 줄(하나 울리면 다른 하나 꺼짐) · OTO = 화살표(첫 센서가 울려야 둘째가 켜짐) | 불빛 = 상태(아래 상태표) | 있음(센서 하나) | 74 |
| **배당 동전** `mine.coins` | 이 종목 배당 입금 | 기계 옆 동전 — 받은 배당만 | 손익으로 늘리지 않는다 | 있음 | 2 |
| **이관 트럭** `mine.transfer` | 증권 입고·출고(타사 이관·주식배당·만기 청산) | 회색 트럭이 상자를 싣고 오거나 가져감 | 산 값을 모르는 몫은 「어림」 | 새 | 4 |

### L2 사옥

| 물건 | 토스 개념 | 모양 | 움직임·규칙 | 지금 | 이어진 낱말 |
|---|---|---|---|---|---|
| **금고실 칸** `hq.accounts` | 계좌 목록(종합매매·해외파생·연금저축·RIA) | 금고실의 계좌별 칸 — 이름은 '첫째·둘째', 번호는 안 보임 | 계좌번호·식별 키는 화면으로 안 낸다 | 있음 | 8 |
| **사장실 현황판** `hq.overview` | 보유 전체(투자원금·평가금액·손익·일간 손익·공제 후, 원화·달러 따로) | 사장실 벽 현황판 | 통화를 더하지 않는다 | 있음 | 16 |
| **현금 금고** `hq.cash` | 매수 가능 금액(통화별) | 작은 금고 — 지폐 단 | 원화·달러 따로 | 있음 | 3 |
| **거래 장부** `hq.ledger` | 거래내역(유형·수량·단가·금액·수수료·세금·정산·환율·결제일·결제 여부·취소) | 장부 + 유형별 배달(아래 상태표: 현금 수송차·금괴·이자 동전·고지서·환전 수레·이관 트럭) | 결제 완료 = 도장, 취소 = 반송 도장 | 있음(일부) | 28 |
| **배당 진열장** `hq.trophy` | 올해 받은 배당(거래내역 배당 입금의 합) | 유리 진열장 금괴(₩1,000·$1 에 하나, 통화 따로) | 받은 배당만 | 있음 | 2 |
| **주문 데스크** `hq.desk` | 주문 생성·정정·취소, 조건주문 생성·수정·취소, 멱등키, 1억 원 이상 확인 | 지시서 쓰기 — 확인표 두 걸음, 1억 원 이상은 사장 도장 한 번 더 | 토스로 나가는 문은 하나(order.confirm) | 있음 | 42 |
| **주문 대장** `hq.orderlog` | 주문 목록·상세(쪽 넘김) | 데스크 옆 대장 — 지난 주문 줄 | 상태 도장 | 있음 | 3 |

### -- 안쪽

| 물건 | 토스 개념 | 모양 | 움직임·규칙 | 지금 | 이어진 낱말 |
|---|---|---|---|---|---|
| **출입증** `hq.pass` | OAuth 토큰·클라이언트 ID·시크릿·오류 | 공장 출입증 창(키·IP 안내) | 비밀값은 화면으로 다시 안 낸다 | 있음 | 18 |
| **쪽 넘김** `inner.page` | 다음 쪽 커서·기준일·존재 여부 | 그리지 않음 | 더 읽기에만 쓴다 | 있음 | 9 |
| **오류 원문** `inner.error` | API 오류(요청 ID·코드·메시지·힌트) | 그리지 않음 — 끊김 띠 하나 + 사람 말 | 원문 오류를 화면에 내지 않는다 | 있음 | 6 |

## 4. 상태가 모양을 바꾸는 곳(상태값 → 모양)

| 토스 상태값 | 뜻(토스 말) | 물건 | 모양 |
|---|---|---|---|
| `Currency=KRW` | 한국 원화 | 환전 다리 | 다리 이쪽 — 국내 단지 돈 |
| `Currency=USD` | 미국 달러 | 환전 다리 | 다리 저쪽 — 미국 단지 돈 |
| `MarketCountry=KR` | 국내 주식 (KRX) | 업종 구역 | 국내 단지 |
| `MarketCountry=US` | 미국 주식 (NYSE, NASDAQ 등) | 업종 구역 | 미국 단지 |
| `StockInfo.market=KOSPI` | KOSPI | 머릿돌 | 코스피 깃발 |
| `StockInfo.market=KOSDAQ` | KOSDAQ | 머릿돌 | 코스닥 깃발 |
| `StockInfo.market=NYSE` | NYSE | 머릿돌 | NYSE 깃발 |
| `StockInfo.market=NASDAQ` | NASDAQ | 머릿돌 | 나스닥 깃발 |
| `StockInfo.market=AMEX` | AMEX | 머릿돌 | AMEX 깃발 |
| `StockInfo.market=KR_ETC` | KR_ETC | 가동 상태 | 국내 장외 — 뒷문 노점 |
| `StockInfo.market=US_ETC` | US_ETC | 가동 상태 | 미국 장외 — 뒷문 노점(시세판 꺼짐) |
| `StockInfo.securityType=STOCK` | STOCK | 건물 종류 | 생산 공장 |
| `StockInfo.securityType=FOREIGN_STOCK` | FOREIGN_STOCK | 건물 종류 | 해외 단지의 생산 공장 |
| `StockInfo.securityType=DEPOSITARY_RECEIPT` | DEPOSITARY_RECEIPT | 건물 종류 | 해외 지사(본사는 바다 건너) |
| `StockInfo.securityType=INFRASTRUCTURE_FUND` | INFRASTRUCTURE_FUND | 건물 종류 | 발전소 |
| `StockInfo.securityType=REIT` | REIT | 건물 종류 | 임대 창고 |
| `StockInfo.securityType=ETF` | ETF | 건물 종류 | 조립 공장(여러 공장 부품을 담음) |
| `StockInfo.securityType=FOREIGN_ETF` | FOREIGN_ETF | 건물 종류 | 해외 단지의 조립 공장 |
| `StockInfo.securityType=ETN` | ETN | 건물 종류 | 증서 보관 창고 |
| `StockInfo.securityType=STOCK_WARRANTS` | STOCK_WARRANTS | 건물 종류 | 입장권 부스 |
| `StockInfo.status=SCHEDULED` | SCHEDULED | 가동 상태 | 공사 가림막(상장 예정) |
| `StockInfo.status=ACTIVE` | ACTIVE | 가동 상태 | 가동 |
| `StockInfo.status=DELISTED` | DELISTED | 가동 상태 | 판자 친 폐공장 |
| `StockWarning.warningType=LIQUIDATION_TRADING` | 정리매매 (상장폐지 절차 진행 중) | 철거 표지 | 철거 예정 현수막 |
| `StockWarning.warningType=OVERHEATED` | 단기과열종목 지정 | 안전 경고판 | 노란 경고판 — 단기과열 |
| `StockWarning.warningType=INVESTMENT_WARNING` | 투자경고종목 지정 | 안전 경고판 | 주황 경고판 — 투자경고 |
| `StockWarning.warningType=INVESTMENT_RISK` | 투자위험종목 지정 | 안전 경고판 | 빨간 테 경고판 — 투자위험 |
| `StockWarning.warningType=VI_STATIC_AND_DYNAMIC` | 변동성 완화장치(VI) 정적 + 동적 동시 발동 | 정문 차단기 | 차단기 내려감 + 경광등 둘 |
| `StockWarning.warningType=VI_STATIC` | 변동성 완화장치(VI) 정적 발동 | 정문 차단기 | 차단기 내려감 + 경광등(정적 VI) |
| `StockWarning.warningType=VI_DYNAMIC` | 변동성 완화장치(VI) 동적 발동 | 정문 차단기 | 차단기 내려감 + 경광등(동적 VI) |
| `StockWarning.warningType=STOCK_WARRANTS` | 신주인수권증서/증권 | 안전 경고판 | 입장권 부스 표지 — 신주인수권 |
| `ExchangeRateResponse.rateChangeType=UP` | UP | 환전 다리 | 요금판 빨간 화살표 |
| `ExchangeRateResponse.rateChangeType=EQUAL` | EQUAL | 환전 다리 | 요금판 화살표 없음 |
| `ExchangeRateResponse.rateChangeType=DOWN` | DOWN | 환전 다리 | 요금판 파란 화살표 |
| `SectorChangeRate.duration=1d` | 1d | 업종 명찰 | 명찰 화살표(오늘) |
| `Account.accountType=BROKERAGE` | 종합매매 | 금고실 칸 | 종합매매 칸 |
| `Account.accountType=OVERSEAS_DERIVATIVES` | 해외파생 | 금고실 칸 | 해외파생 칸 |
| `Account.accountType=PENSION_SAVINGS` | 연금저축 | 금고실 칸 | 연금저축 칸 |
| `Account.accountType=RESHORING_INVESTMENT` | RIA 계좌 | 금고실 칸 | RIA 칸 |
| `OrderModifyRequest.orderType=LIMIT` | 지정가 | 주문 데스크 | 정정 지시서 — 지정가로 |
| `OrderModifyRequest.orderType=MARKET` | 시장가 | 주문 데스크 | 정정 지시서 — 시장가로 |
| `ConditionalOrderCreateRequest.type=SINGLE` | 한 조건만 감시 | 감시 센서 | 센서 하나 |
| `ConditionalOrderCreateRequest.type=OCO` | OCO | 감시 센서 | 센서 둘을 잇는 줄 |
| `ConditionalOrderCreateRequest.type=OTO` | OTO | 감시 센서 | 센서 둘을 잇는 화살표 |
| `ConditionalOrderDetailResponse.status=WATCHING` | 조건 감시 중 | 감시 센서 | 노란 불 — 감시 중 |
| `ConditionalOrderDetailResponse.status=PAUSED` | 일시중지 | 감시 센서 | 회색 — 일시중지 |
| `ConditionalOrderDetailResponse.status=ORDERING` | 조건 충족 — 주문 생성 진행 중 | 감시 센서 | 빨간 불 깜빡 — 조건 충족, 지시서 쓰는 중 |
| `ConditionalOrderDetailResponse.status=ORDERED` | 주문 생성됨 | 감시 센서 | 불 꺼지고 내 트럭이 줄에 선다 |
| `ConditionalOrderDetailResponse.status=COMPLETED` | 완료 | 감시 센서 | 초록 도장 — 끝 |
| `ConditionalOrderDetailResponse.status=EXPIRED` | 만료 | 감시 센서 | 먼지 낀 센서 — 만료 |
| `ConditionalOrderCondition.type=STOP` | 가격 트리거 | 감시 센서 | 가격판 기둥 눈금 센서 |
| `ConditionalOrderCondition.type=PROFIT_RATE` | 목표 수익률(%) 트리거 | 감시 센서 | 내 더미 옆 높이 센서 |
| `ConditionalOrderCondition.status=WATCHING` | WATCHING | 감시 센서 | 그 센서 노란 불 |
| `ConditionalOrderCondition.status=HOLDING` | 선행 조건(OTO first) 체결 전 대기 (leg 전용) | 감시 센서 | OTO 둘째 센서 — 첫 센서가 울리길 기다림(희미한 불) |
| `ConditionalOrderCondition.status=PAUSED` | PAUSED | 감시 센서 | 그 센서 회색 |
| `ConditionalOrderCondition.status=ORDERING` | ORDERING | 감시 센서 | 그 센서 빨간 불 깜빡 |
| `ConditionalOrderCondition.status=ORDERED` | ORDERED | 감시 센서 | 그 센서 꺼짐 → 내 트럭 |
| `ConditionalOrderCondition.status=COMPLETED` | COMPLETED | 감시 센서 | 그 센서 초록 |
| `ConditionalOrderCondition.status=EXPIRED` | EXPIRED | 감시 센서 | 그 센서 먼지 |
| `ConditionalOrderCondition.status=CANCELED` | 취소됨 (완료된 OCO 에서 자동취소된 반대편 조건) | 감시 센서 | OCO 반대편 센서 — 짝이 울려 자동으로 꺼짐(줄이 끊김) |
| `Order.side=BUY` | BUY | 줄 속 내 트럭 | 사려는 줄(왼쪽, 빨간 짐) |
| `Order.side=SELL` | SELL | 줄 속 내 트럭 | 팔려는 줄(오른쪽, 파란 짐) |
| `Order.orderType=LIMIT` | 지정가 | 줄 속 내 트럭 | 정한 가격 차선에 |
| `Order.orderType=MARKET` | 시장가 | 줄 속 내 트럭 | 차선 없이 맨 앞으로 |
| `Order.timeInForce=DAY` | 당일 유효 (Day) | 줄 속 내 트럭 | 근무가 끝나면 퇴근(줄에서 빠짐) |
| `Order.timeInForce=CLS` | 장 마감 주문 (At the Close) | 줄 속 내 트럭 | 마감 차단기 앞(종가 단일가) 줄에 |
| `Order.timeInForce=OPG` | 장 개시 주문 (At the Opening, 국내 시가단일가) | 줄 속 내 트럭 | 아침 차단기 앞(시가 단일가) 줄에 |
| `OrderStatus=PENDING` | 체결 대기 | 줄 속 내 트럭 | 그 가격 차선에 서 있다 |
| `OrderStatus=PENDING_CANCEL` | 취소 대기 | 줄 속 내 트럭 | 깜빡이를 켜고 빠지는 중 |
| `OrderStatus=PENDING_REPLACE` | 정정 대기 | 줄 속 내 트럭 | 깜빡이를 켜고 차선을 바꾸는 중 |
| `OrderStatus=PARTIAL_FILLED` | 부분 체결 | 줄 속 내 트럭 | 짐 일부만 넘기고 줄에 남는다(넘긴 만큼 금 테 상자가 창고로) |
| `OrderStatus=FILLED` | 체결 완료 | 줄 속 내 트럭 | 정문을 지나 사라진다 — 상자는 내 창고로 |
| `OrderStatus=CANCELED` | 취소 완료 | 줄 속 내 트럭 | 줄에서 빠져 돌아 나간다 |
| `OrderStatus=REJECTED` | 거부됨 | 줄 속 내 트럭 | 정문에서 돌려보낸다 — 빨간 반송 도장 |
| `OrderStatus=CANCEL_REJECTED` | 취소 거부 | 줄 속 내 트럭 | 빠지려다 못 빠짐 — 깜빡이 끄고 제자리 |
| `OrderStatus=REPLACE_REJECTED` | 정정 거부 | 줄 속 내 트럭 | 차선 변경 실패 — 원래 차선 그대로 |
| `OrderStatus=REPLACED` | 정정됨 | 줄 속 내 트럭 | 새 차선에 선다(옛 트럭은 빠짐) |
| `TransactionType=BUY` | 매수 | 거래 장부 | 매수 — 금 테 상자 들어옴 |
| `TransactionType=SELL` | 매도 | 거래 장부 | 매도 — 금 테 상자 나감 |
| `TransactionType=SECURITIES_TRANSFER_IN` | 증권 입고 (타사 이관, 주식배당 등) | 이관 트럭 | 회색 이관 트럭이 상자를 싣고 옴 |
| `TransactionType=SECURITIES_TRANSFER_OUT` | 증권 출고 (타사 이관, 옵션 만기 청산 등) | 이관 트럭 | 회색 이관 트럭이 상자를 가져감 |
| `TransactionType=DEPOSIT` | 현금 입금 (은행 이체, 채권 만기 원리금 등) | 거래 장부 | 현금 수송차가 금고로 |
| `TransactionType=WITHDRAWAL` | 현금 출금 (은행 이체, 채권 이자 세금 등) | 거래 장부 | 현금 수송차가 금고에서 나감 |
| `TransactionType=EXCHANGE_IN` | 환전으로 받은 통화의 입금 | 환전 다리 | 다리를 건너 들어온 돈 수레 |
| `TransactionType=EXCHANGE_OUT` | 환전으로 낸 통화의 출금 | 환전 다리 | 다리를 건너 나간 돈 수레 |
| `TransactionType=DIVIDEND` | 배당금 입금 | 배당 진열장 | 금괴 배달 → 진열장(그 공장엔 동전) |
| `TransactionType=INTEREST` | 이자 입금 (예탁금이용료, 채권 이자) | 거래 장부 | 이자 동전 몇 닢 |
| `TransactionType=FEE` | 수수료 출금(외화보관수수료 등) | 거래 장부 | 관리비 고지서 |
| `AssetClass=STOCK` | 주식 | 거래 장부 | 상자 |
| `AssetClass=BOND` | 채권 | 거래 장부 | 채권 증서(공장 밖 — 장부에만) |
| `AssetClass=OPTION` | 옵션 | 거래 장부 | 옵션 증서(장부에만) |

## 5. 관계 — 1:1 · 1:다 · 다:1 · 다:다

개념 = 토스 기능 하나. 기능 하나가 물건 몇 개가 되나(1 / 다) × 그 물건이 기능 몇 개에서 오나(1 / 다). (낱말 단위로 세면 필드 여럿이 물건 하나의 모양 여러 군데로 가므로 거의 다 「다:1」이다 — 그게 맞다: 필드 = 모양 한 군데.)

| 관계 | 기능 수 | 기능 |
|---|---|---|
| 1:1 | 13 | OAuth2 액세스 토큰 발급 · 호가 조회 · 상/하한가 조회 · 프로그램매매 동향 조회 · 공매도 동향 조회 · 신용거래 동향 조회 · 대차거래 동향 조회 · 시장 지표 현재가 조회 · 투자자별 매매대금 조회 · 섹터 관련 ETF 조회 · 계좌 목록 조회 · 매수 가능 금액 조회 · 판매 가능 수량 조회 |
| 1:다 | 2 | 투자자별 매매동향 조회 · 시장 지표 캔들 차트 조회 |
| 다:1 | 9 | 현재가 조회 · 환율 조회 · 주식 랭킹 조회 · 투자자별 순매수·순매도 랭킹 조회 · 섹터 목록 조회 · 섹터 랭킹 조회 · 조건주문 목록 조회 · 조건주문 상세 조회 · 매매 수수료 조회 |
| 다:다 | 19 | 최근 체결 내역 조회 · 캔들 차트 조회 · 종목 기본 정보 조회 · 마켓별 전체 종목 조회 · 매수 유의사항 조회 · 국내 장 운영 정보 조회 · 해외 장 운영 정보 조회 · 섹터 상세 조회 · 섹터 구성 주식 조회 · 보유 주식 조회 · 거래내역 조회 · 주문 목록 조회 · 주문 생성 · 주문 상세 조회 · 주문 정정 · 주문 취소 · 조건주문 생성 · 조건주문 취소 · 조건주문 수정 |

뜻: **1:1** 은 그 기능만의 물건(호가 = 정문 대기열). **1:다** 는 한 기능이 여러 물건으로 갈라짐(투자자별 매매동향 = 손님 기록판·외국인 칸·그림자 상자). **다:1** 은 여러 기능이 한 물건에 모임(랭킹 둘 = 게시판 하나). **다:다** 는 갈라지면서 모이기도 하는 것 — 종목 기본 정보 = 건물·종류·머릿돌·상태·사슬·철거, 그중 철거 표지는 유의사항에서도 온다. 주문·거래내역도 이 꼴.


**한 물건에 몰리는 곳**(낱말 많은 순 — 많을수록 그 물건 안을 더 나눠 그려야 한다):

- 감시 센서 `mine.sensors` — 74
- 주문 데스크 `hq.desk` — 42
- 줄 속 내 트럭 `mine.orders` — 35
- 거래 장부 `hq.ledger` — 28
- 단지 게시판 `park.board` — 27
- 손님 기록판 `plant.visitors` — 25
- 업종 명찰 `plant.sector` — 24
- 근무 조명·교대 `park.shift` — 22
- 단지 정문 출입 통계판 `park.flows` — 21
- 머릿돌 `plant.stone` — 20

## 6. 토스 기능 43개 → 물건

| 기능 | 토스 말 | 물건 |
|---|---|---|
| `POST /oauth2/token` | OAuth2 액세스 토큰 발급 | 출입증 |
| `GET /api/v1/orderbook` | 호가 조회 | 정문 대기열(호가) |
| `GET /api/v1/prices` | 현재가 조회 | 정문 가격판 |
| `GET /api/v1/trades` | 최근 체결 내역 조회 | 정문 통과(체결) · 정문 가격판 |
| `GET /api/v1/price-limits` | 상/하한가 조회 | 가격판 천장·바닥 |
| `GET /api/v1/candles` | 캔들 차트 조회 | 생산 일지판(차트) · 정문 가격판 |
| `GET /api/v1/stocks` | 종목 기본 정보 조회 | 공장 건물 · 건물 종류 · 머릿돌 · 가동 상태 · 정문 사슬 · 철거 표지 |
| `GET /api/v1/stocks/all` | 마켓별 전체 종목 조회 | 단지 지도 · 이웃 공장 |
| `GET /api/v1/stocks/{symbol}/warnings` | 매수 유의사항 조회 | 안전 경고판 · 정문 차단기 · 철거 표지 |
| `GET /api/v1/stocks/{symbol}/investor-trading` | 투자자별 매매동향 조회 | 손님 기록판 · 외국인 보관 칸 · 그림자 상자 |
| `GET /api/v1/stocks/{symbol}/program-trades` | 프로그램매매 동향 조회 | 로봇팔 |
| `GET /api/v1/stocks/{symbol}/short-selling` | 공매도 동향 조회 | 빌린 상자 꼬리표 |
| `GET /api/v1/stocks/{symbol}/credit-trades` | 신용거래 동향 조회 | 외상 장부 |
| `GET /api/v1/stocks/{symbol}/securities-lending` | 대차거래 동향 조회 | 대여 창고 |
| `GET /api/v1/exchange-rate` | 환율 조회 | 환전 다리 |
| `GET /api/v1/market-calendar/KR` | 국내 장 운영 정보 조회 | 단지 시계탑 · 근무 조명·교대 · 정문 차단기 |
| `GET /api/v1/market-calendar/US` | 해외 장 운영 정보 조회 | 단지 시계탑 · 근무 조명·교대 |
| `GET /api/v1/rankings` | 주식 랭킹 조회 | 단지 게시판 |
| `GET /api/v1/rankings/investor-trading` | 투자자별 순매수·순매도 랭킹 조회 | 단지 게시판 |
| `GET /api/v1/market-indicators/prices` | 시장 지표 현재가 조회 | 단지 하늘(날씨) |
| `GET /api/v1/market-indicators/{symbol}/candles` | 시장 지표 캔들 차트 조회 | 기상 기록판 · 단지 전원 차단(추정) |
| `GET /api/v1/market-indicators/{symbol}/investor-trading` | 투자자별 매매대금 조회 | 단지 정문 출입 통계판 |
| `GET /api/v1/sectors` | 섹터 목록 조회 | 업종 구역 |
| `GET /api/v1/sectors/rankings` | 섹터 랭킹 조회 | 업종 구역 |
| `GET /api/v1/sectors/{sectorId}` | 섹터 상세 조회 | 업종 명찰 · 업종 구역 |
| `GET /api/v1/sectors/{sectorId}/stocks` | 섹터 구성 주식 조회 | 이웃 공장 · 업종 명찰 |
| `GET /api/v1/sectors/{sectorId}/etfs` | 섹터 관련 ETF 조회 | 업종 조합 건물 |
| `GET /api/v1/accounts` | 계좌 목록 조회 | 금고실 칸 |
| `GET /api/v1/holdings` | 보유 주식 조회 | 내 창고 더미 · 내 손익판 · 사장실 현황판 · 통행료 영수증 |
| `GET /api/v1/transactions` | 거래내역 조회 | 거래 장부 · 배당 진열장 · 배당 동전 · 이관 트럭 · 환전 다리 |
| `GET /api/v1/orders` | 주문 목록 조회 | 줄 속 내 트럭 · 주문 대장 |
| `POST /api/v1/orders` | 주문 생성 | 주문 데스크 · 줄 속 내 트럭 |
| `GET /api/v1/orders/{orderId}` | 주문 상세 조회 | 줄 속 내 트럭 · 내 체결 · 주문 대장 |
| `POST /api/v1/orders/{orderId}/modify` | 주문 정정 | 주문 데스크 · 줄 속 내 트럭 |
| `POST /api/v1/orders/{orderId}/cancel` | 주문 취소 | 주문 데스크 · 줄 속 내 트럭 |
| `POST /api/v1/conditional-orders` | 조건주문 생성 | 주문 데스크 · 감시 센서 |
| `GET /api/v1/conditional-orders` | 조건주문 목록 조회 | 감시 센서 |
| `GET /api/v1/conditional-orders/{conditionalOrderId}` | 조건주문 상세 조회 | 감시 센서 |
| `DELETE /api/v1/conditional-orders/{conditionalOrderId}` | 조건주문 취소 | 주문 데스크 · 감시 센서 |
| `POST /api/v1/conditional-orders/{conditionalOrderId}/modify` | 조건주문 수정 | 주문 데스크 · 감시 센서 |
| `GET /api/v1/buying-power` | 매수 가능 금액 조회 | 현금 금고 |
| `GET /api/v1/sellable-quantity` | 판매 가능 수량 조회 | 출고 가능 상자 |
| `GET /api/v1/commissions` | 매매 수수료 조회 | 통행료 영수증 |

## 7. 토스 앱엔 있지만 Open API 에 없는 것

| 개념 | API | 어떻게 |
|---|---|---|
| 관심종목 | API 에 없음 | 우리 쪽 목록으로 만들 수 있다 — 단지의 「견학 공장」(이웃 공장과 같은 꼴, 내 창고 없음). **사용자 결정 필요** |
| 뉴스·종목 토론 | API 에 없음 | 안 한다. 공시는 DART(34단계)로 대신 |
| 실시간 밀어주기(스트림) | API 는 조회만 | 지금처럼 짧은 주기로 묻는다(탭이 안 보이면 안 묻는다) |
| 차트 보조지표(이동평균 등) | API 는 캔들만 | 차트 프로그램 서버가 이미 계산한다 — 일지판에 얹을 수 있다(같은 값 한 벌) |
| 증권사 리포트·목표가 | API 에 없음 | 안 한다(예측을 지어내지 않는다) |
| 자산 분석·수익 달력 | API 는 거래내역까지 | 거래내역에서 계산 가능 — 사옥 장부 쪽 |

## 8. 토스 밖에서 더한 것

- 공문 게시판 `plant.notice` — DART 기업 행사 공시(34단계). 단지 전원 차단 `park.breaker` — 서킷브레이커 추정(31단계).

## 9. 지금 공장과 다른 점(요약)

- 물건 53개 중 지금 있음 33 · 글로만 13 · 새로 7.
- **새로 생기는 큰 셋**: ① 공장 **안**(L1) — 정문 대기열(호가 줄)·차단기(단일가·VI)·생산 일지판(차트)이 한 화면에. ② 단지의 **업종 구역 + 이웃 공장** — 내 공장이 업종별로 서고, 안 가진 종목도 회색 실루엣으로 자리가 있다. ③ **환전 다리**(국내 ↔ 미국 단지).
- **글에서 물건으로**: 투자자별 동향·외국인 보유·프로그램·공매도·신용·대차·CFD 가 공장 안 기록판·창고·로봇팔이 된다(하루 단위라 움직이지 않음).

## 10. 정한 것과 남은 것(사용자, 2026-12-17)

1. **관심종목** — 사용자: "내가 로그인한 토스증권 API 잖아, 관심종목 뜨잖아". 공개 명세 최신판(1.2.32, 기능 43)을 다시 받아 봤지만 **관심종목 기능이 없다**(`watch` 는 조건주문 상태 WATCHING, `interest` 는 이자 거래뿐). 웹 로그인 화면의 관심종목은 토스 앱 안쪽 주소라 Open API 가 아니고, 그걸 쓰는 건 앱을 뜯어 쓰는 일이라 하지 않는다(CLAUDE.md — 토스 앱 코드·그림 베끼지 않기). **정함**(사용자 "그렇게 하는 게 좋을 것 같아"): 우리 쪽 관심 목록(로컬) → 「견학 공장」 — 제 색 건물 + 견학 깃발, 내 마당(더미)·창고는 없다(없는 손익을 그리지 않는다).
2. **단지 배치** — 사용자: "업종 구역별로 묶고 그 안에서 평가금액 순" → 그대로. 구역 순서도 구역 안 평가금액 합이 큰 순, 국내·미국 단지는 따로(통화를 더하지 않으므로 합도 시장 안에서만).
3. **차트 기간** — 사용자: "사람마다 보는 게 다르고 상황마다 바뀌니까 사용자가 설정할 수 있게, 이런 게 한두 가지가 아니라서" → 아래 **보기 설정 한 벌**로 모은다. 기본값만 설계가 정한다.
4. **공장 크기** — 사용자: "UI 가 어떻게 나오는지 보고 다듬을 부분" → 목업은 모두 같은 크기로 그리고, 화면을 보며 정한다.

### 보기 설정 한 벌(사람마다·상황마다 다른 것)

설정은 **표 한 곳**에만 둔다(화면마다 따로 두면 같은 공장이 화면마다 다르게 보인다). 바꾸는 곳은 단지 입구 「보기 설정」 판 하나.

| 설정 | 기본값 | 고를 수 있는 것 | 이어진 물건 |
|---|---|---|---|
| 일지판 봉 | 일 | 1분 · 일(토스 캔들이 주는 둘) · 주(서버가 일봉을 묶음, 차트 프로그램과 같은 `resample`) | 생산 일지판 |
| 일지판 길이 | 30개 | 20 · 30 · 60 · 120개(토스 한 번에 200개까지) | 생산 일지판 |
| 일지판 보조선 | 없음 | 차트 프로그램 지표 목록(`GET /api/indicators`)에서 고름 — 계산은 서버 | 생산 일지판 |
| 단지 배치 | 업종 구역 → 평가금액 순 | 업종 구역 → 평가금액 · 수익률 · 이름 / 구역 없이 평가금액 순 | 업종 구역 · 공장 |
| 이웃 공장 | 구역마다 시총 큰 셋 | 끔 · 셋 · 다섯 | 이웃 공장 |
| 하루 기록판 | 손님·외국인 | 손님·외국인·로봇팔·빌린 상자·외상·대여·그림자 상자 중 골라 켜기 | 공장 안 기록판들 |
| 단지 게시판 탭 | 시장 거래대금 | 시장·토스 거래대금 · 시장·토스 거래량 · 오름 · 내림 · 투자자별 순매수/순매도 | 단지 게시판 |
| 하늘 지표 | 코스피·나스닥 | 토스 시장 지표 중 골라 단지마다 하나 | 단지 하늘 |
| 움직임 | 보통 | 보통 · 줄임(체결 박자만, 작업자 쉼) | 정문 통과 · 작업자 |

## 부록 — 낱말 578개 전부

| 토스 낱말 | 뜻 | 갈래 | 물건 | 상태 모양 |
|---|---|---|---|---|
| `POST /oauth2/token` | OAuth2 액세스 토큰 발급 | endpoint | 출입증 |  |
| `GET /api/v1/orderbook` | 호가 조회 | endpoint | 정문 대기열(호가) |  |
| `GET /api/v1/prices` | 현재가 조회 | endpoint | 정문 가격판 |  |
| `GET /api/v1/trades` | 최근 체결 내역 조회 | endpoint | 정문 통과(체결) · 정문 가격판 |  |
| `GET /api/v1/price-limits` | 상/하한가 조회 | endpoint | 가격판 천장·바닥 |  |
| `GET /api/v1/candles` | 캔들 차트 조회 | endpoint | 생산 일지판(차트) · 정문 가격판 |  |
| `GET /api/v1/stocks` | 종목 기본 정보 조회 | endpoint | 공장 건물 · 건물 종류 · 머릿돌 · 가동 상태 · 정문 사슬 · 철거 표지 |  |
| `GET /api/v1/stocks/all` | 마켓별 전체 종목 조회 | endpoint | 단지 지도 · 이웃 공장 |  |
| `GET /api/v1/stocks/{symbol}/warnings` | 매수 유의사항 조회 | endpoint | 안전 경고판 · 정문 차단기 · 철거 표지 |  |
| `GET /api/v1/stocks/{symbol}/investor-trading` | 투자자별 매매동향 조회 | endpoint | 손님 기록판 · 외국인 보관 칸 · 그림자 상자 |  |
| `GET /api/v1/stocks/{symbol}/program-trades` | 프로그램매매 동향 조회 | endpoint | 로봇팔 |  |
| `GET /api/v1/stocks/{symbol}/short-selling` | 공매도 동향 조회 | endpoint | 빌린 상자 꼬리표 |  |
| `GET /api/v1/stocks/{symbol}/credit-trades` | 신용거래 동향 조회 | endpoint | 외상 장부 |  |
| `GET /api/v1/stocks/{symbol}/securities-lending` | 대차거래 동향 조회 | endpoint | 대여 창고 |  |
| `GET /api/v1/exchange-rate` | 환율 조회 | endpoint | 환전 다리 |  |
| `GET /api/v1/market-calendar/KR` | 국내 장 운영 정보 조회 | endpoint | 단지 시계탑 · 근무 조명·교대 · 정문 차단기 |  |
| `GET /api/v1/market-calendar/US` | 해외 장 운영 정보 조회 | endpoint | 단지 시계탑 · 근무 조명·교대 |  |
| `GET /api/v1/rankings` | 주식 랭킹 조회 | endpoint | 단지 게시판 |  |
| `GET /api/v1/rankings/investor-trading` | 투자자별 순매수·순매도 랭킹 조회 | endpoint | 단지 게시판 |  |
| `GET /api/v1/market-indicators/prices` | 시장 지표 현재가 조회 | endpoint | 단지 하늘(날씨) |  |
| `GET /api/v1/market-indicators/{symbol}/candles` | 시장 지표 캔들 차트 조회 | endpoint | 기상 기록판 · 단지 전원 차단(추정) |  |
| `GET /api/v1/market-indicators/{symbol}/investor-trading` | 투자자별 매매대금 조회 | endpoint | 단지 정문 출입 통계판 |  |
| `GET /api/v1/sectors` | 섹터 목록 조회 | endpoint | 업종 구역 |  |
| `GET /api/v1/sectors/rankings` | 섹터 랭킹 조회 | endpoint | 업종 구역 |  |
| `GET /api/v1/sectors/{sectorId}` | 섹터 상세 조회 | endpoint | 업종 명찰 · 업종 구역 |  |
| `GET /api/v1/sectors/{sectorId}/stocks` | 섹터 구성 주식 조회 | endpoint | 이웃 공장 · 업종 명찰 |  |
| `GET /api/v1/sectors/{sectorId}/etfs` | 섹터 관련 ETF 조회 | endpoint | 업종 조합 건물 |  |
| `GET /api/v1/accounts` | 계좌 목록 조회 | endpoint | 금고실 칸 |  |
| `GET /api/v1/holdings` | 보유 주식 조회 | endpoint | 내 창고 더미 · 내 손익판 · 사장실 현황판 · 통행료 영수증 |  |
| `GET /api/v1/transactions` | 거래내역 조회 | endpoint | 거래 장부 · 배당 진열장 · 배당 동전 · 이관 트럭 · 환전 다리 |  |
| `GET /api/v1/orders` | 주문 목록 조회 | endpoint | 줄 속 내 트럭 · 주문 대장 |  |
| `POST /api/v1/orders` | 주문 생성 | endpoint | 주문 데스크 · 줄 속 내 트럭 |  |
| `GET /api/v1/orders/{orderId}` | 주문 상세 조회 | endpoint | 줄 속 내 트럭 · 내 체결 · 주문 대장 |  |
| `POST /api/v1/orders/{orderId}/modify` | 주문 정정 | endpoint | 주문 데스크 · 줄 속 내 트럭 |  |
| `POST /api/v1/orders/{orderId}/cancel` | 주문 취소 | endpoint | 주문 데스크 · 줄 속 내 트럭 |  |
| `POST /api/v1/conditional-orders` | 조건주문 생성 | endpoint | 주문 데스크 · 감시 센서 |  |
| `GET /api/v1/conditional-orders` | 조건주문 목록 조회 | endpoint | 감시 센서 |  |
| `GET /api/v1/conditional-orders/{conditionalOrderId}` | 조건주문 상세 조회 | endpoint | 감시 센서 |  |
| `DELETE /api/v1/conditional-orders/{conditionalOrderId}` | 조건주문 취소 | endpoint | 주문 데스크 · 감시 센서 |  |
| `POST /api/v1/conditional-orders/{conditionalOrderId}/modify` | 조건주문 수정 | endpoint | 주문 데스크 · 감시 센서 |  |
| `GET /api/v1/buying-power` | 매수 가능 금액 조회 | endpoint | 현금 금고 |  |
| `GET /api/v1/sellable-quantity` | 판매 가능 수량 조회 | endpoint | 출고 가능 상자 |  |
| `GET /api/v1/commissions` | 매매 수수료 조회 | endpoint | 통행료 영수증 |  |
| `ApiResponse.result` | 성공 응답의 페이로드 | field | 오류 원문 |  |
| `ErrorResponse.error` | error | field | 오류 원문 |  |
| `ApiError.requestId` | 요청을 식별하는 고유 ID | field | 오류 원문 |  |
| `ApiError.code` | 에러 코드 | field | 오류 원문 |  |
| `ApiError.message` | 사용자에게 노출 가능한 에러 메시지 | field | 오류 원문 |  |
| `ApiError.data` | 에러 해결 힌트 | field | 오류 원문 |  |
| `Currency=KRW` | 한국 원화 | enum | 환전 다리 | 다리 이쪽 — 국내 단지 돈 |
| `Currency=USD` | 미국 달러 | enum | 환전 다리 | 다리 저쪽 — 미국 단지 돈 |
| `MarketCountry=KR` | 국내 주식 (KRX) | enum | 업종 구역 | 국내 단지 |
| `MarketCountry=US` | 미국 주식 (NYSE, NASDAQ 등) | enum | 업종 구역 | 미국 단지 |
| `OAuth2TokenRequest.grant_type` | 인증 방식 | field | 출입증 |  |
| `OAuth2TokenRequest.grant_type=client_credentials` | client_credentials | enum | 출입증 | client_credentials |
| `OAuth2TokenRequest.client_id` | 발급받은 클라이언트 ID | field | 출입증 |  |
| `OAuth2TokenRequest.client_secret` | 발급받은 클라이언트 시크릿 | field | 출입증 |  |
| `OAuth2TokenResponse.access_token` | JWT 형식의 access token | field | 출입증 |  |
| `OAuth2TokenResponse.token_type` | 토큰 타입 | field | 출입증 |  |
| `OAuth2TokenResponse.token_type=Bearer` | Bearer | enum | 출입증 | Bearer |
| `OAuth2TokenResponse.expires_in` | 토큰 만료까지 남은 초 | field | 출입증 |  |
| `OAuth2ErrorResponse.error` | 에러 코드 | field | 출입증 |  |
| `OAuth2ErrorResponse.error=invalid_request` | invalid_request | enum | 출입증 | invalid_request |
| `OAuth2ErrorResponse.error=invalid_client` | invalid_client | enum | 출입증 | invalid_client |
| `OAuth2ErrorResponse.error=invalid_grant` | invalid_grant | enum | 출입증 | invalid_grant |
| `OAuth2ErrorResponse.error=unauthorized_client` | unauthorized_client | enum | 출입증 | unauthorized_client |
| `OAuth2ErrorResponse.error=unsupported_grant_type` | unsupported_grant_type | enum | 출입증 | unsupported_grant_type |
| `OAuth2ErrorResponse.error=access_denied` | access_denied | enum | 출입증 | access_denied |
| `OAuth2ErrorResponse.error_description` | 에러 상세 설명 (선택) | field | 출입증 |  |
| `OAuth2ErrorResponse.error_uri` | 에러 정보가 게시된 페이지 URI (선택) | field | 출입증 |  |
| `OrderbookEntry.price` | 호가 | field | 정문 대기열(호가) |  |
| `OrderbookEntry.volume` | 잔량 | field | 정문 대기열(호가) |  |
| `OrderbookResponse.timestamp` | 데이터 시각 | field | 정문 대기열(호가) · 정문 가격판 |  |
| `OrderbookResponse.currency` | currency | field | 정문 대기열(호가) |  |
| `OrderbookResponse.asks` | 매도호가 목록 (낮은 가격순) | field | 정문 대기열(호가) |  |
| `OrderbookResponse.bids` | 매수호가 목록 (높은 가격순) | field | 정문 대기열(호가) |  |
| `PriceResponse.symbol` | 종목 심볼 | field | 정문 가격판 |  |
| `PriceResponse.timestamp` | 데이터 시각 | field | 정문 가격판 |  |
| `PriceResponse.lastPrice` | 현재가 | field | 정문 가격판 |  |
| `PriceResponse.currency` | currency | field | 정문 가격판 |  |
| `Trade.price` | 체결가 | field | 정문 통과(체결) · 정문 가격판 |  |
| `Trade.volume` | 체결 수량 | field | 정문 통과(체결) |  |
| `Trade.timestamp` | 체결 시각 | field | 정문 통과(체결) · 정문 가격판 |  |
| `Trade.currency` | currency | field | 정문 통과(체결) |  |
| `PriceLimitResponse.timestamp` | 데이터 시각 | field | 가격판 천장·바닥 |  |
| `PriceLimitResponse.upperLimitPrice` | 상한가 | field | 가격판 천장·바닥 |  |
| `PriceLimitResponse.lowerLimitPrice` | 하한가 | field | 가격판 천장·바닥 |  |
| `PriceLimitResponse.currency` | currency | field | 가격판 천장·바닥 |  |
| `CandlePageResponse.candles` | 캔들 목록 | field | 생산 일지판(차트) |  |
| `CandlePageResponse.nextBefore` | 다음 페이지 조회 시 `before` 쿼리 파라미터에 그대로 전달 | field | 생산 일지판(차트) |  |
| `Candle.timestamp` | 봉 기준 시각 | field | 생산 일지판(차트) |  |
| `Candle.openPrice` | 시가 | field | 생산 일지판(차트) |  |
| `Candle.highPrice` | 고가 | field | 생산 일지판(차트) |  |
| `Candle.lowPrice` | 저가 | field | 생산 일지판(차트) |  |
| `Candle.closePrice` | 종가 | field | 생산 일지판(차트) · 정문 가격판 |  |
| `Candle.volume` | 거래량 | field | 생산 일지판(차트) |  |
| `Candle.currency` | currency | field | 생산 일지판(차트) |  |
| `StockInfo.symbol` | 종목 심볼 | field | 머릿돌 · 공장 건물 |  |
| `StockInfo.name` | 종목명 (한글) | field | 머릿돌 · 공장 건물 |  |
| `StockInfo.englishName` | 영문 종목명 | field | 머릿돌 |  |
| `StockInfo.isinCode` | 국제증권식별번호 (ISO 6166) | field | 머릿돌 |  |
| `StockInfo.market` | 상장 시장 | field | 머릿돌 · 가동 상태 |  |
| `StockInfo.market=KOSPI` | KOSPI | enum | 머릿돌 | 코스피 깃발 |
| `StockInfo.market=KOSDAQ` | KOSDAQ | enum | 머릿돌 | 코스닥 깃발 |
| `StockInfo.market=NYSE` | NYSE | enum | 머릿돌 | NYSE 깃발 |
| `StockInfo.market=NASDAQ` | NASDAQ | enum | 머릿돌 | 나스닥 깃발 |
| `StockInfo.market=AMEX` | AMEX | enum | 머릿돌 | AMEX 깃발 |
| `StockInfo.market=KR_ETC` | KR_ETC | enum | 가동 상태 | 국내 장외 — 뒷문 노점 |
| `StockInfo.market=US_ETC` | US_ETC | enum | 가동 상태 | 미국 장외 — 뒷문 노점(시세판 꺼짐) |
| `StockInfo.securityType` | 종목 유형 | field | 머릿돌 · 건물 종류 |  |
| `StockInfo.securityType=STOCK` | STOCK | enum | 건물 종류 | 생산 공장 |
| `StockInfo.securityType=FOREIGN_STOCK` | FOREIGN_STOCK | enum | 건물 종류 | 해외 단지의 생산 공장 |
| `StockInfo.securityType=DEPOSITARY_RECEIPT` | DEPOSITARY_RECEIPT | enum | 건물 종류 | 해외 지사(본사는 바다 건너) |
| `StockInfo.securityType=INFRASTRUCTURE_FUND` | INFRASTRUCTURE_FUND | enum | 건물 종류 | 발전소 |
| `StockInfo.securityType=REIT` | REIT | enum | 건물 종류 | 임대 창고 |
| `StockInfo.securityType=ETF` | ETF | enum | 건물 종류 | 조립 공장(여러 공장 부품을 담음) |
| `StockInfo.securityType=FOREIGN_ETF` | FOREIGN_ETF | enum | 건물 종류 | 해외 단지의 조립 공장 |
| `StockInfo.securityType=ETN` | ETN | enum | 건물 종류 | 증서 보관 창고 |
| `StockInfo.securityType=STOCK_WARRANTS` | STOCK_WARRANTS | enum | 건물 종류 | 입장권 부스 |
| `StockInfo.isCommonShare` | 보통주 여부 | field | 머릿돌 · 건물 종류 |  |
| `StockInfo.status` | 상장 상태 | field | 머릿돌 · 가동 상태 |  |
| `StockInfo.status=SCHEDULED` | SCHEDULED | enum | 가동 상태 | 공사 가림막(상장 예정) |
| `StockInfo.status=ACTIVE` | ACTIVE | enum | 가동 상태 | 가동 |
| `StockInfo.status=DELISTED` | DELISTED | enum | 가동 상태 | 판자 친 폐공장 |
| `StockInfo.currency` | currency | field | 머릿돌 · 정문 가격판 |  |
| `StockInfo.listDate` | 상장일 (YYYY-MM-DD, KST 기준) | field | 머릿돌 |  |
| `StockInfo.delistDate` | 상장폐지일 (YYYY-MM-DD, KST 기준) | field | 머릿돌 · 철거 표지 |  |
| `StockInfo.sharesOutstanding` | 발행주식수 | field | 머릿돌 |  |
| `StockInfo.leverageFactor` | 레버리지 배수 | field | 머릿돌 · 건물 종류 |  |
| `StockInfo.koreanMarketDetail` | 국내 시장 상세 정보 | field | 머릿돌 · 정문 사슬 · 철거 표지 |  |
| `KrMarketDetail.liquidationTrading` | 정리매매 여부 (상장폐지 절차 진행 중) | field | 정문 사슬 · 철거 표지 |  |
| `KrMarketDetail.nxtSupported` | NXT 대체거래소 지원 여부 | field | 정문 사슬 |  |
| `KrMarketDetail.krxTradingSuspended` | KRX 거래정지 여부 | field | 정문 사슬 |  |
| `KrMarketDetail.nxtTradingSuspended` | NXT 거래정지 여부 | field | 정문 사슬 |  |
| `StockWarning.warningType` | 유의사항 유형 | field | 안전 경고판 · 정문 차단기 · 철거 표지 |  |
| `StockWarning.warningType=LIQUIDATION_TRADING` | 정리매매 (상장폐지 절차 진행 중) | enum | 철거 표지 | 철거 예정 현수막 |
| `StockWarning.warningType=OVERHEATED` | 단기과열종목 지정 | enum | 안전 경고판 | 노란 경고판 — 단기과열 |
| `StockWarning.warningType=INVESTMENT_WARNING` | 투자경고종목 지정 | enum | 안전 경고판 | 주황 경고판 — 투자경고 |
| `StockWarning.warningType=INVESTMENT_RISK` | 투자위험종목 지정 | enum | 안전 경고판 | 빨간 테 경고판 — 투자위험 |
| `StockWarning.warningType=VI_STATIC_AND_DYNAMIC` | 변동성 완화장치(VI) 정적 + 동적 동시 발동 | enum | 정문 차단기 | 차단기 내려감 + 경광등 둘 |
| `StockWarning.warningType=VI_STATIC` | 변동성 완화장치(VI) 정적 발동 | enum | 정문 차단기 | 차단기 내려감 + 경광등(정적 VI) |
| `StockWarning.warningType=VI_DYNAMIC` | 변동성 완화장치(VI) 동적 발동 | enum | 정문 차단기 | 차단기 내려감 + 경광등(동적 VI) |
| `StockWarning.warningType=STOCK_WARRANTS` | 신주인수권증서/증권 | enum | 안전 경고판 | 입장권 부스 표지 — 신주인수권 |
| `StockWarning.exchange` | 거래소 코드 (KRX, NXT 등 물리적 거래소 단위) | field | 안전 경고판 |  |
| `StockWarning.startDate` | 적용 시작일 (inclusive, YYYY-MM-DD, KST 기준) | field | 안전 경고판 |  |
| `StockWarning.endDate` | 적용 종료일 (inclusive, YYYY-MM-DD, KST 기준) | field | 안전 경고판 |  |
| `ListedStock.symbol` | 종목 심볼 | field | 단지 지도 |  |
| `ListedStock.name` | 종목명 (한글) | field | 단지 지도 |  |
| `ListedStock.securityType` | 종목 유형 | field | 단지 지도 |  |
| `ListedStock.securityType=STOCK` | STOCK | enum | 단지 지도 | STOCK |
| `ListedStock.securityType=FOREIGN_STOCK` | FOREIGN_STOCK | enum | 단지 지도 | FOREIGN_STOCK |
| `ListedStock.securityType=DEPOSITARY_RECEIPT` | DEPOSITARY_RECEIPT | enum | 단지 지도 | DEPOSITARY_RECEIPT |
| `ListedStock.securityType=INFRASTRUCTURE_FUND` | INFRASTRUCTURE_FUND | enum | 단지 지도 | INFRASTRUCTURE_FUND |
| `ListedStock.securityType=REIT` | REIT | enum | 단지 지도 | REIT |
| `ListedStock.securityType=ETF` | ETF | enum | 단지 지도 | ETF |
| `ListedStock.securityType=FOREIGN_ETF` | FOREIGN_ETF | enum | 단지 지도 | FOREIGN_ETF |
| `ListedStock.securityType=ETN` | ETN | enum | 단지 지도 | ETN |
| `ListedStock.securityType=STOCK_WARRANTS` | STOCK_WARRANTS | enum | 단지 지도 | STOCK_WARRANTS |
| `ListedStock.isCommonShare` | 보통주 여부 | field | 단지 지도 |  |
| `ListedStock.isinCode` | ISIN 코드 | field | 단지 지도 |  |
| `StockInvestorTradingResponse.nextUntil` | 다음 페이지 조회 기준일 | field | 손님 기록판 |  |
| `StockInvestorTradingResponse.records` | 일별 투자자 매매동향 기록 목록 (최신순) | field | 손님 기록판 |  |
| `StockInvestorTradingRecord.date` | 매매 기준일 | field | 손님 기록판 |  |
| `StockInvestorTradingRecord.updatedAt` | 기록 전체의 마지막 갱신 시각 (투자자별 매매동향과 `foreignerHolding`·`cfd` 반영 포함) | field | 손님 기록판 |  |
| `StockInvestorTradingRecord.individual` | 개인 | field | 손님 기록판 |  |
| `StockInvestorTradingRecord.foreigner` | 등록외국인 | field | 손님 기록판 |  |
| `StockInvestorTradingRecord.institution` | 기관 합계 | field | 손님 기록판 |  |
| `StockInvestorTradingRecord.otherCorporation` | 기타법인 | field | 손님 기록판 |  |
| `StockInvestorTradingRecord.foreignerHolding` | 외국인 보유 현황 | field | 손님 기록판 · 외국인 보관 칸 |  |
| `StockInvestorTradingRecord.cfd` | CFD(차액결제거래) 잔고 현황 | field | 손님 기록판 · 그림자 상자 |  |
| `InvestorTradingVolume.buyVolume` | 매수 거래량 (주, 정수) | field | 손님 기록판 |  |
| `InvestorTradingVolume.sellVolume` | 매도 거래량 (주, 정수) | field | 손님 기록판 |  |
| `InvestorTradingVolume.netBuyVolume` | 순매수 거래량 (주, 정수) | field | 손님 기록판 |  |
| `StockInstitutionTradingVolume.buyVolume` | 기관 합계 매수 거래량 (주, 정수) | field | 손님 기록판 |  |
| `StockInstitutionTradingVolume.sellVolume` | 기관 합계 매도 거래량 (주, 정수) | field | 손님 기록판 |  |
| `StockInstitutionTradingVolume.netBuyVolume` | 기관 합계 순매수 거래량 (주, 정수) | field | 손님 기록판 |  |
| `StockInstitutionTradingVolume.breakdown` | 기관 세부 7개 분류별 거래량 | field | 손님 기록판 |  |
| `StockInstitutionTradingBreakdown.financialInvestment` | 금융투자 | field | 손님 기록판 |  |
| `StockInstitutionTradingBreakdown.insurance` | 보험 | field | 손님 기록판 |  |
| `StockInstitutionTradingBreakdown.trust` | 투신 | field | 손님 기록판 |  |
| `StockInstitutionTradingBreakdown.privateEquityFund` | 사모펀드 | field | 손님 기록판 |  |
| `StockInstitutionTradingBreakdown.bank` | 은행 | field | 손님 기록판 |  |
| `StockInstitutionTradingBreakdown.otherFinancialInstitution` | 기타금융 | field | 손님 기록판 |  |
| `StockInstitutionTradingBreakdown.pensionFund` | 연기금 | field | 손님 기록판 |  |
| `ForeignerHolding.holdingQuantity` | 외국인 보유 주식 수 (주, 정수) | field | 외국인 보관 칸 |  |
| `ForeignerHolding.limitQuantity` | 외국인 보유 한도 주식 수 (주, 정수) | field | 외국인 보관 칸 |  |
| `ForeignerHolding.holdingRate` | 외국인 보유 비율 (소수 비율) | field | 외국인 보관 칸 |  |
| `CfdBalance.buyBalanceQuantity` | CFD 매수 잔고 수량 (주, 정수) | field | 그림자 상자 |  |
| `CfdBalance.buyBalanceRate` | CFD 매수 잔고 비율 (소수 비율) | field | 그림자 상자 |  |
| `CfdBalance.sellBalanceQuantity` | CFD 매도 잔고 수량 (주, 정수) | field | 그림자 상자 |  |
| `CfdBalance.sellBalanceRate` | CFD 매도 잔고 비율 (소수 비율) | field | 그림자 상자 |  |
| `ProgramTradesResponse.nextUntil` | 다음 페이지 조회 기준일 | field | 로봇팔 |  |
| `ProgramTradesResponse.records` | 일별 프로그램매매 기록 목록 (최신순) | field | 로봇팔 |  |
| `ProgramTradeRecord.date` | 매매 기준일 | field | 로봇팔 |  |
| `ProgramTradeRecord.arbitrage` | 차익거래 | field | 로봇팔 |  |
| `ProgramTradeRecord.nonArbitrage` | 비차익거래 | field | 로봇팔 |  |
| `ProgramTradingVolume.buyVolume` | 프로그램 매수 거래량 (주, 정수) | field | 로봇팔 |  |
| `ProgramTradingVolume.sellVolume` | 프로그램 매도 거래량 (주, 정수) | field | 로봇팔 |  |
| `ProgramTradingVolume.netBuyVolume` | 프로그램 순매수 거래량 (주, 정수) | field | 로봇팔 |  |
| `ShortSellingResponse.nextUntil` | 다음 페이지 조회 기준일 | field | 빌린 상자 꼬리표 |  |
| `ShortSellingResponse.records` | 일별 공매도 기록 목록 (최신순) | field | 빌린 상자 꼬리표 |  |
| `ShortSellingRecord.date` | 매매 기준일 | field | 빌린 상자 꼬리표 |  |
| `ShortSellingRecord.updatedAt` | 해당 기록의 마지막 갱신 시각 | field | 빌린 상자 꼬리표 |  |
| `ShortSellingRecord.shortSellingVolume` | 공매도 거래량 (주, 정수) | field | 빌린 상자 꼬리표 |  |
| `ShortSellingRecord.shortSellingAmount` | 공매도 거래대금 (KRW, 정수) | field | 빌린 상자 꼬리표 |  |
| `ShortSellingRecord.shortSellingVolumeRate` | 공매도 거래량 비중 (소수 비율, 소수 다섯째 자리까지) | field | 빌린 상자 꼬리표 |  |
| `ShortSellingRecord.shortSellingAmountRate` | 공매도 거래대금 비중 (소수 비율, 소수 넷째 자리까지) | field | 빌린 상자 꼬리표 |  |
| `CreditTradesResponse.nextUntil` | 다음 페이지 조회 기준일 | field | 외상 장부 |  |
| `CreditTradesResponse.records` | 일별 신용거래 기록 목록 (최신순) | field | 외상 장부 |  |
| `CreditTradeRecord.date` | 매매 기준일 | field | 외상 장부 |  |
| `CreditTradeRecord.updatedAt` | 해당 기록의 마지막 갱신 시각 | field | 외상 장부 |  |
| `CreditTradeRecord.marginLoan` | 신용융자 (돈을 빌려 매수하는 신용거래) | field | 외상 장부 |  |
| `CreditTradeRecord.stockLoan` | 신용대주 (주식을 빌려 매도하는 개인 신용거래) | field | 외상 장부 |  |
| `CreditTradeDetail.newQuantity` | 신규 수량 (주, 정수) | field | 외상 장부 |  |
| `CreditTradeDetail.returnQuantity` | 상환 수량 (주, 정수) | field | 외상 장부 |  |
| `CreditTradeDetail.balanceQuantity` | 잔고 수량 (주, 정수) | field | 외상 장부 |  |
| `CreditTradeDetail.balanceRate` | 잔고 비율 (소수 비율) | field | 외상 장부 |  |
| `CreditTradeDetail.tradingRate` | 공여율 (소수 비율) | field | 외상 장부 |  |
| `SecuritiesLendingResponse.nextUntil` | 다음 페이지 조회 기준일 | field | 대여 창고 |  |
| `SecuritiesLendingResponse.records` | 일별 대차거래 기록 목록 (최신순) | field | 대여 창고 |  |
| `SecuritiesLendingRecord.date` | 매매 기준일 | field | 대여 창고 |  |
| `SecuritiesLendingRecord.updatedAt` | 해당 기록의 마지막 갱신 시각 | field | 대여 창고 |  |
| `SecuritiesLendingRecord.executionQuantity` | 대차 체결 수량 (주, 정수) | field | 대여 창고 |  |
| `SecuritiesLendingRecord.repaymentQuantity` | 대차 상환 수량 (주, 정수) | field | 대여 창고 |  |
| `SecuritiesLendingRecord.balanceQuantity` | 대차 잔고 수량 (주, 정수) | field | 대여 창고 |  |
| `SecuritiesLendingRecord.balanceAmount` | 대차 잔고 금액 (KRW, 정수) | field | 대여 창고 |  |
| `ExchangeRateResponse.baseCurrency` | 기준 통화 | field | 환전 다리 |  |
| `ExchangeRateResponse.quoteCurrency` | 표시 통화 (quote currency) | field | 환전 다리 |  |
| `ExchangeRateResponse.rate` | 매수 환율 (1 baseCurrency = ? quoteCurrency) | field | 환전 다리 |  |
| `ExchangeRateResponse.midRate` | 매매기준율 (은행간 mid rate) | field | 환전 다리 |  |
| `ExchangeRateResponse.basisPoint` | 매매기준율(midRate) 대비 basis points | field | 환전 다리 |  |
| `ExchangeRateResponse.rateChangeType` | 등락 구분 | field | 환전 다리 |  |
| `ExchangeRateResponse.rateChangeType=UP` | UP | enum | 환전 다리 | 요금판 빨간 화살표 |
| `ExchangeRateResponse.rateChangeType=EQUAL` | EQUAL | enum | 환전 다리 | 요금판 화살표 없음 |
| `ExchangeRateResponse.rateChangeType=DOWN` | DOWN | enum | 환전 다리 | 요금판 파란 화살표 |
| `ExchangeRateResponse.validFrom` | 환율 유효 시작 시각 | field | 환전 다리 |  |
| `ExchangeRateResponse.validUntil` | 환율 유효 종료 시각 | field | 환전 다리 |  |
| `KrMarketCalendarResponse.today` | today | field | 단지 시계탑 |  |
| `KrMarketCalendarResponse.previousBusinessDay` | previousBusinessDay | field | 단지 시계탑 |  |
| `KrMarketCalendarResponse.nextBusinessDay` | nextBusinessDay | field | 단지 시계탑 |  |
| `KrMarketDay.date` | 영업일 (KST 기준) | field | 단지 시계탑 |  |
| `KrMarketDay.integrated` | 거래 가능 시간 (통합 모드 (KRX+NXT) 기준) | field | 단지 시계탑 |  |
| `IntegratedHour.preMarket` | 프리마켓 (NXT 접속매매) | field | 근무 조명·교대 |  |
| `IntegratedHour.regularMarket` | 정규장 | field | 근무 조명·교대 |  |
| `IntegratedHour.afterMarket` | 애프터마켓 | field | 근무 조명·교대 |  |
| `PreMarketSession.startTime` | 프리마켓 시작 | field | 근무 조명·교대 · 정문 차단기 |  |
| `PreMarketSession.singlePriceAuctionStartTime` | 프리마켓 내 시가단일가 구간 시작 (NXT 프리마켓 접속매매 종료) | field | 근무 조명·교대 · 정문 차단기 |  |
| `PreMarketSession.endTime` | 프리마켓 종료 (시가단일가 종료) | field | 근무 조명·교대 · 정문 차단기 |  |
| `RegularMarketSession.startTime` | 정규장 시작 | field | 근무 조명·교대 · 정문 차단기 |  |
| `RegularMarketSession.singlePriceAuctionStartTime` | 정규장 내 종가단일가 구간 시작 (KRX 기준) | field | 근무 조명·교대 · 정문 차단기 |  |
| `RegularMarketSession.endTime` | 정규장 종료 (종가단일가 종료) | field | 근무 조명·교대 · 정문 차단기 |  |
| `AfterMarketSession.startTime` | 애프터마켓 시작 | field | 근무 조명·교대 · 정문 차단기 |  |
| `AfterMarketSession.singlePriceAuctionEndTime` | 애프터마켓 내 시가단일가 구간 종료 (NXT 기준) | field | 근무 조명·교대 · 정문 차단기 |  |
| `AfterMarketSession.endTime` | 애프터마켓 전체 종료 | field | 근무 조명·교대 · 정문 차단기 |  |
| `UsMarketCalendarResponse.today` | today | field | 단지 시계탑 |  |
| `UsMarketCalendarResponse.previousBusinessDay` | previousBusinessDay | field | 단지 시계탑 |  |
| `UsMarketCalendarResponse.nextBusinessDay` | nextBusinessDay | field | 단지 시계탑 |  |
| `UsMarketDay.date` | 영업일 (미국 현지 기준) | field | 단지 시계탑 |  |
| `UsMarketDay.dayMarket` | 데이마켓 세션 (토스증권) | field | 단지 시계탑 |  |
| `UsMarketDay.preMarket` | 프리마켓 세션 | field | 단지 시계탑 |  |
| `UsMarketDay.regularMarket` | 정규장 세션 | field | 단지 시계탑 |  |
| `UsMarketDay.afterMarket` | 애프터마켓 세션 | field | 단지 시계탑 |  |
| `UsDayMarketSession.startTime` | 데이마켓 시작 | field | 근무 조명·교대 |  |
| `UsDayMarketSession.endTime` | 데이마켓 종료 | field | 근무 조명·교대 |  |
| `UsPreMarketSession.startTime` | 프리마켓 시작 | field | 근무 조명·교대 |  |
| `UsPreMarketSession.endTime` | 프리마켓 종료 | field | 근무 조명·교대 |  |
| `UsRegularMarketSession.startTime` | 정규장 시작 | field | 근무 조명·교대 |  |
| `UsRegularMarketSession.endTime` | 정규장 종료 | field | 근무 조명·교대 |  |
| `UsAfterMarketSession.startTime` | 애프터마켓 시작 | field | 근무 조명·교대 |  |
| `UsAfterMarketSession.endTime` | 애프터마켓 종료 | field | 근무 조명·교대 |  |
| `RankingResponse.rankedAt` | 랭킹 집계 기준 시각 | field | 단지 게시판 |  |
| `RankingResponse.rankings` | 랭킹 종목 목록 (순위 오름차순) | field | 단지 게시판 |  |
| `RankingItem.rank` | 순위 | field | 단지 게시판 |  |
| `RankingItem.symbol` | 종목 심볼 | field | 단지 게시판 · 공장 건물 |  |
| `RankingItem.currency` | currency | field | 단지 게시판 |  |
| `RankingItem.price` | price | field | 단지 게시판 |  |
| `RankingItem.tradingVolume` | 거래량 (`duration` 누적) | field | 단지 게시판 |  |
| `RankingItem.tradingAmount` | 거래대금 (`duration` 누적) | field | 단지 게시판 |  |
| `RankingPrice.lastPrice` | 현재가 | field | 단지 게시판 |  |
| `RankingPrice.basePrice` | 기준가 | field | 단지 게시판 |  |
| `RankingPrice.changeRate` | 등락률, 소수비율 (`0.0125` = 1.25%) | field | 단지 게시판 |  |
| `InvestorTradingRankingResponse.foreigner` | 외국인 | field | 단지 게시판 |  |
| `InvestorTradingRankingResponse.institution` | 기관 | field | 단지 게시판 |  |
| `InvestorTradingRankingResponse.individual` | 개인 | field | 단지 게시판 |  |
| `InvestorNetTradingRanking.rankedAt` | 해당 투자자 랭킹의 마지막 갱신 시각입니다 | field | 단지 게시판 |  |
| `InvestorNetTradingRanking.netBuyRankings` | 순매수 상위 종목 (`netBuyAmount` 내림차순) | field | 단지 게시판 |  |
| `InvestorNetTradingRanking.netSellRankings` | 순매도 상위 종목 (`netSellAmount` 내림차순) | field | 단지 게시판 |  |
| `NetBuyRankingItem.rank` | 순위 | field | 단지 게시판 |  |
| `NetBuyRankingItem.symbol` | 종목 심볼 | field | 단지 게시판 |  |
| `NetBuyRankingItem.currency` | currency | field | 단지 게시판 |  |
| `NetBuyRankingItem.netBuyAmount` | 순매수 거래액 (매수 − 매도) | field | 단지 게시판 |  |
| `NetSellRankingItem.rank` | 순위 | field | 단지 게시판 |  |
| `NetSellRankingItem.symbol` | 종목 심볼 | field | 단지 게시판 |  |
| `NetSellRankingItem.currency` | currency | field | 단지 게시판 |  |
| `NetSellRankingItem.netSellAmount` | 순매도 거래액 (매도 − 매수) | field | 단지 게시판 |  |
| `MarketIndicatorPriceResponse.symbol` | 시장 지표 심볼 | field | 단지 하늘(날씨) |  |
| `MarketIndicatorPriceResponse.timestamp` | 데이터 시각 | field | 단지 하늘(날씨) |  |
| `MarketIndicatorPriceResponse.lastPrice` | 현재가 | field | 단지 하늘(날씨) |  |
| `MarketIndicatorCandlePageResponse.candles` | 캔들 목록 | field | 기상 기록판 |  |
| `MarketIndicatorCandlePageResponse.nextBefore` | 다음 페이지 조회 시 `before` 쿼리 파라미터에 그대로 전달 | field | 기상 기록판 |  |
| `MarketIndicatorCandle.timestamp` | 봉 시작 시각 | field | 기상 기록판 |  |
| `MarketIndicatorCandle.openPrice` | 시가 | field | 기상 기록판 |  |
| `MarketIndicatorCandle.highPrice` | 고가 | field | 기상 기록판 |  |
| `MarketIndicatorCandle.lowPrice` | 저가 | field | 기상 기록판 |  |
| `MarketIndicatorCandle.closePrice` | 종가 | field | 기상 기록판 |  |
| `MarketIndicatorCandle.volume` | 거래량 | field | 기상 기록판 |  |
| `InvestorTradingResponse.nextUntil` | 다음 페이지 조회 기준일 | field | 단지 정문 출입 통계판 |  |
| `InvestorTradingResponse.records` | 집계 기간별 매매대금 기록 목록 (최신순) | field | 단지 정문 출입 통계판 |  |
| `InvestorTradingRecord.date` | 집계 기준일 | field | 단지 정문 출입 통계판 |  |
| `InvestorTradingRecord.updatedAt` | 해당 기록의 마지막 갱신 시각 | field | 단지 정문 출입 통계판 |  |
| `InvestorTradingRecord.individual` | 개인 | field | 단지 정문 출입 통계판 |  |
| `InvestorTradingRecord.foreigner` | 외국인 합계 (등록·미등록 외국인 포함) | field | 단지 정문 출입 통계판 |  |
| `InvestorTradingRecord.institution` | 기관 합계 | field | 단지 정문 출입 통계판 |  |
| `InvestorTradingRecord.otherCorporation` | 기타법인 | field | 단지 정문 출입 통계판 |  |
| `InvestorTradingAmount.buyAmount` | 매수 거래대금 (KRW, 정수) | field | 단지 정문 출입 통계판 |  |
| `InvestorTradingAmount.sellAmount` | 매도 거래대금 (KRW, 정수) | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingAmount.buyAmount` | 기관 합계 매수 거래대금 (KRW, 정수) | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingAmount.sellAmount` | 기관 합계 매도 거래대금 (KRW, 정수) | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingAmount.breakdown` | breakdown | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingBreakdown.financialInvestment` | 금융투자 | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingBreakdown.insurance` | 보험 | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingBreakdown.trust` | 투신 | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingBreakdown.privateEquityFund` | 사모펀드 | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingBreakdown.bank` | 은행 | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingBreakdown.otherFinancialInstitution` | 기타금융 | field | 단지 정문 출입 통계판 |  |
| `InstitutionTradingBreakdown.pensionFund` | 연기금 | field | 단지 정문 출입 통계판 |  |
| `SectorsResponse.sectors` | 섹터 목록 (`depth` 오름차순, 같은 depth 안에서는 `sectorId` 오름차순) | field | 업종 구역 |  |
| `Sector.sectorId` | 섹터 식별자 | field | 업종 구역 |  |
| `Sector.name` | 섹터명 | field | 업종 구역 |  |
| `Sector.depth` | 계층 깊이 | field | 업종 구역 |  |
| `Sector.parentSectorId` | 상위 섹터의 `sectorId` | field | 업종 구역 |  |
| `SectorDetailResponse.sectorId` | 섹터 식별자 | field | 업종 명찰 |  |
| `SectorDetailResponse.name` | 섹터명 | field | 업종 명찰 |  |
| `SectorDetailResponse.depth` | 계층 깊이 | field | 업종 명찰 |  |
| `SectorDetailResponse.parentSectorId` | 상위 섹터의 `sectorId` | field | 업종 명찰 |  |
| `SectorDetailResponse.summary` | 섹터 한 줄 요약 | field | 업종 명찰 |  |
| `SectorDetailResponse.performance` | performance | field | 업종 명찰 |  |
| `SectorPerformance.changeRates` | 기간별 등락률 | field | 업종 명찰 |  |
| `SectorChangeRate.duration` | 등락률 산정 기간 | field | 업종 구역 · 업종 명찰 |  |
| `SectorChangeRate.duration=1d` | 1d | enum | 업종 명찰 | 명찰 화살표(오늘) |
| `SectorChangeRate.duration=1w` | 1w | enum | 업종 명찰 | 1w |
| `SectorChangeRate.duration=1mo` | 1mo | enum | 업종 명찰 | 1mo |
| `SectorChangeRate.duration=3mo` | 3mo | enum | 업종 명찰 | 3mo |
| `SectorChangeRate.duration=6mo` | 6mo | enum | 업종 명찰 | 6mo |
| `SectorChangeRate.duration=1y` | 1y | enum | 업종 명찰 | 1y |
| `SectorChangeRate.changeRate` | 기간 등락률, 소수비율 (`0.0179` = 1.79%) | field | 업종 구역 · 업종 명찰 |  |
| `SectorStocksResponse.stocks` | 구성 주식 목록 (시가총액 내림차순) | field | 이웃 공장 |  |
| `SectorStock.symbol` | 종목 심볼 | field | 이웃 공장 · 업종 명찰 |  |
| `SectorStock.name` | 종목명 | field | 이웃 공장 · 업종 명찰 |  |
| `SectorStock.volume` | 당일 누적 거래량 (주) | field | 이웃 공장 · 업종 명찰 |  |
| `SectorStock.tradingAmount` | 당일 누적 거래대금 | field | 이웃 공장 · 업종 명찰 |  |
| `SectorStock.marketCapitalization` | 시가총액 (매일 갱신) | field | 이웃 공장 · 업종 명찰 |  |
| `SectorStock.currency` | currency | field | 이웃 공장 · 업종 명찰 |  |
| `SectorEtfsResponse.etfs` | 관련 ETF 목록 (직전 분기 시가총액이 큰 순서, 시가총액 정보가 없는 ETF 는 뒤) | field | 업종 조합 건물 |  |
| `SectorEtf.symbol` | ETF 심볼 | field | 업종 조합 건물 |  |
| `SectorEtf.name` | ETF 명 | field | 업종 조합 건물 |  |
| `SectorRankingResponse.rankings` | 섹터 랭킹 목록 (순위 오름차순, 최대 100건) | field | 업종 구역 |  |
| `SectorRankingItem.rank` | 순위 | field | 업종 구역 |  |
| `SectorRankingItem.sectorId` | 섹터 식별자 | field | 업종 구역 |  |
| `SectorRankingItem.name` | 섹터명 | field | 업종 구역 |  |
| `SectorRankingItem.changeRate` | `duration` 기간 등락률, 소수비율 (`0.0179` = 1.79%) | field | 업종 구역 · 업종 명찰 |  |
| `SectorRankingItem.tradingAmount` | `duration` 누적 거래대금 | field | 업종 구역 |  |
| `SectorRankingItem.marketCapitalization` | 이 섹터에 속한 종목들의 시가총액 합계 | field | 업종 구역 |  |
| `SectorRankingItem.currency` | currency | field | 업종 구역 |  |
| `Account.accountNo` | 계좌번호 | field | 금고실 칸 |  |
| `Account.accountSeq` | 계좌 식별 키 | field | 금고실 칸 |  |
| `Account.accountType` | 계좌 유형 | field | 금고실 칸 |  |
| `Account.accountType=BROKERAGE` | 종합매매 | enum | 금고실 칸 | 종합매매 칸 |
| `Account.accountType=OVERSEAS_DERIVATIVES` | 해외파생 | enum | 금고실 칸 | 해외파생 칸 |
| `Account.accountType=PENSION_SAVINGS` | 연금저축 | enum | 금고실 칸 | 연금저축 칸 |
| `Account.accountType=RESHORING_INVESTMENT` | RIA 계좌 | enum | 금고실 칸 | RIA 칸 |
| `HoldingsOverview.totalPurchaseAmount` | 투자원금 | field | 사장실 현황판 |  |
| `HoldingsOverview.marketValue` | marketValue | field | 사장실 현황판 |  |
| `HoldingsOverview.profitLoss` | profitLoss | field | 사장실 현황판 |  |
| `HoldingsOverview.dailyProfitLoss` | dailyProfitLoss | field | 사장실 현황판 |  |
| `HoldingsOverview.items` | 보유 종목 목록 | field | 사장실 현황판 · 내 창고 더미 |  |
| `HoldingsItem.symbol` | 종목 심볼 | field | 내 창고 더미 |  |
| `HoldingsItem.name` | 종목명 | field | 내 창고 더미 · 공장 건물 |  |
| `HoldingsItem.marketCountry` | marketCountry | field | 내 창고 더미 |  |
| `HoldingsItem.currency` | currency | field | 내 창고 더미 |  |
| `HoldingsItem.quantity` | 보유 수량 | field | 내 창고 더미 |  |
| `HoldingsItem.lastPrice` | 현재가 | field | 내 창고 더미 · 정문 가격판 |  |
| `HoldingsItem.averagePurchasePrice` | 매수 평균가 | field | 내 창고 더미 |  |
| `HoldingsItem.marketValue` | marketValue | field | 내 창고 더미 |  |
| `HoldingsItem.profitLoss` | profitLoss | field | 내 창고 더미 · 내 손익판 |  |
| `HoldingsItem.dailyProfitLoss` | dailyProfitLoss | field | 내 창고 더미 · 내 손익판 |  |
| `HoldingsItem.cost` | cost | field | 내 창고 더미 · 통행료 영수증 |  |
| `Price.krw` | KRW로 거래되는 국내 종목의 합산 금액 | field | 사장실 현황판 |  |
| `Price.usd` | USD로 거래되는 해외 종목의 합산 금액 | field | 사장실 현황판 |  |
| `OverviewMarketValue.amount` | 시장 평가금액 | field | 사장실 현황판 |  |
| `OverviewMarketValue.amountAfterCost` | 세금/수수료 공제 후 평가금액 | field | 사장실 현황판 |  |
| `OverviewProfitLoss.amount` | 손익금액 | field | 사장실 현황판 |  |
| `OverviewProfitLoss.amountAfterCost` | 세금/수수료 공제 후 손익금액 | field | 사장실 현황판 |  |
| `OverviewProfitLoss.rate` | 손익률 (소수비율) | field | 사장실 현황판 |  |
| `OverviewProfitLoss.rateAfterCost` | 세금/수수료 공제 후 손익률 (소수비율) | field | 사장실 현황판 |  |
| `OverviewDailyProfitLoss.amount` | 일간 손익금액 | field | 사장실 현황판 |  |
| `OverviewDailyProfitLoss.rate` | 일간 손익률 (소수비율) | field | 사장실 현황판 |  |
| `MarketValue.purchaseAmount` | 매입금액 | field | 내 창고 더미 |  |
| `MarketValue.amount` | 시장 평가금액 | field | 내 창고 더미 |  |
| `MarketValue.amountAfterCost` | 세금/수수료 공제 후 평가금액 | field | 내 창고 더미 |  |
| `ProfitLoss.amount` | 손익금액 | field | 내 손익판 |  |
| `ProfitLoss.amountAfterCost` | 세금/수수료 공제 후 손익금액 | field | 내 손익판 |  |
| `ProfitLoss.rate` | 손익률 | field | 내 손익판 |  |
| `ProfitLoss.rateAfterCost` | 세금/수수료 공제 후 손익률 | field | 내 손익판 |  |
| `DailyProfitLoss.amount` | 일간 손익금액 | field | 내 손익판 |  |
| `DailyProfitLoss.rate` | 일간 손익률 | field | 내 손익판 |  |
| `Cost.commission` | 수수료 | field | 통행료 영수증 |  |
| `Cost.tax` | 세금 | field | 통행료 영수증 |  |
| `OrderModifyRequest.orderType` | 변경할 호가 유형 | field | 주문 데스크 |  |
| `OrderModifyRequest.orderType=LIMIT` | 지정가 | enum | 주문 데스크 | 정정 지시서 — 지정가로 |
| `OrderModifyRequest.orderType=MARKET` | 시장가 | enum | 주문 데스크 | 정정 지시서 — 시장가로 |
| `OrderModifyRequest.quantity` | 변경할 수량 | field | 주문 데스크 |  |
| `OrderModifyRequest.price` | 변경할 가격 | field | 주문 데스크 |  |
| `OrderModifyRequest.confirmHighValueOrder` | 착오주문 방지를 위한 주문 확인 플래그 | field | 주문 데스크 |  |
| `OrderResponse.orderId` | 서버 생성 주문 식별자 | field | 주문 데스크 |  |
| `OrderResponse.clientOrderId` | 요청 시 전달한 값 그대로 반환 | field | 주문 데스크 |  |
| `OrderOperationResponse.orderId` | 정정/취소로 새로 발급된 주문 식별자 | field | 주문 데스크 |  |
| `ConditionalOrderCreateRequest.symbol` | 종목 심볼 | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderCreateRequest.type` | 조건주문 타입 (조건의 개수와 관계) | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderCreateRequest.type=SINGLE` | 한 조건만 감시 | enum | 감시 센서 | 센서 하나 |
| `ConditionalOrderCreateRequest.type=OCO` | OCO | enum | 감시 센서 | 센서 둘을 잇는 줄 |
| `ConditionalOrderCreateRequest.type=OTO` | OTO | enum | 감시 센서 | 센서 둘을 잇는 화살표 |
| `ConditionalOrderCreateRequest.quantity` | 매매 수량 (주 단위) | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderCreateRequest.orderType` | 호가유형 (그룹 공통) | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderCreateRequest.orderType=LIMIT` | LIMIT | enum | 감시 센서 | LIMIT |
| `ConditionalOrderCreateRequest.orderType=MARKET` | MARKET | enum | 감시 센서 | MARKET |
| `ConditionalOrderCreateRequest.clientOrderId` | 멱등키 (선택) — 주문 생성 API 와 동일 | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderCreateRequest.expireDate` | 조건주문 만료일 (YYYY-MM-DD, 필수) | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderCreateRequest.first` | 첫번째 감시 조건 (필수) | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderCreateRequest.second` | 두번째 감시 조건 | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderCreateRequest.confirmHighValueOrder` | 1억원 이상 주문 동의 여부 | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderModifyRequest.type` | 변경 결과 타입 | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderModifyRequest.type=SINGLE` | SINGLE | enum | 주문 데스크 | SINGLE |
| `ConditionalOrderModifyRequest.type=OCO` | OCO | enum | 주문 데스크 | OCO |
| `ConditionalOrderModifyRequest.type=OTO` | OTO | enum | 주문 데스크 | OTO |
| `ConditionalOrderModifyRequest.quantity` | 매매 수량 (주 단위, 그룹 공통) | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderModifyRequest.orderType` | 호가유형 (그룹 공통) | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderModifyRequest.orderType=LIMIT` | LIMIT | enum | 주문 데스크 | LIMIT |
| `ConditionalOrderModifyRequest.orderType=MARKET` | MARKET | enum | 주문 데스크 | MARKET |
| `ConditionalOrderModifyRequest.expireDate` | 조건주문 만료일 (수정 시 필수) | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderModifyRequest.first` | 첫번째 감시 조건 (필수) | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderModifyRequest.second` | 두번째 감시 조건 | field | 주문 데스크 · 감시 센서 |  |
| `ConditionalOrderModifyRequest.confirmHighValueOrder` | 1억원 이상 주문 동의 여부 | field | 주문 데스크 · 감시 센서 |  |
| `ConditionRequest.orderSide` | 매매 유형 (매수/매도) | field | 감시 센서 · 주문 데스크 |  |
| `ConditionRequest.orderSide=BUY` | BUY | enum | 감시 센서 | BUY |
| `ConditionRequest.orderSide=SELL` | SELL | enum | 감시 센서 | SELL |
| `ConditionRequest.triggerPrice` | 감시 가격 | field | 감시 센서 · 주문 데스크 |  |
| `ConditionRequest.orderPrice` | [orderType=LIMIT] 주문 가격(지정가) | field | 감시 센서 · 주문 데스크 |  |
| `ConditionalOrderResponse.conditionalOrderId` | 조건주문 식별자 | field | 주문 데스크 |  |
| `PaginatedConditionalOrderResponse.conditionalOrders` | conditionalOrders | field | 쪽 넘김 |  |
| `PaginatedConditionalOrderResponse.nextCursor` | 다음 페이지 커서 | field | 쪽 넘김 |  |
| `PaginatedConditionalOrderResponse.hasNext` | 다음 페이지 존재 여부 | field | 쪽 넘김 |  |
| `ConditionalOrderDetailResponse.conditionalOrderId` | 조건주문 식별자 | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.type` | 조건주문 타입 | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.type=SINGLE` | 한 조건만 감시 | enum | 감시 센서 | 한 조건만 감시 |
| `ConditionalOrderDetailResponse.type=OCO` | OCO | enum | 감시 센서 | OCO |
| `ConditionalOrderDetailResponse.type=OTO` | OTO | enum | 감시 센서 | OTO |
| `ConditionalOrderDetailResponse.status` | 조건주문(그룹) 상태 — 살아있는 조건(leg)의 상태를 대표로 따릅니다 | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.status=WATCHING` | 조건 감시 중 | enum | 감시 센서 | 노란 불 — 감시 중 |
| `ConditionalOrderDetailResponse.status=PAUSED` | 일시중지 | enum | 감시 센서 | 회색 — 일시중지 |
| `ConditionalOrderDetailResponse.status=ORDERING` | 조건 충족 — 주문 생성 진행 중 | enum | 감시 센서 | 빨간 불 깜빡 — 조건 충족, 지시서 쓰는 중 |
| `ConditionalOrderDetailResponse.status=ORDERED` | 주문 생성됨 | enum | 감시 센서 | 불 꺼지고 내 트럭이 줄에 선다 |
| `ConditionalOrderDetailResponse.status=COMPLETED` | 완료 | enum | 감시 센서 | 초록 도장 — 끝 |
| `ConditionalOrderDetailResponse.status=EXPIRED` | 만료 | enum | 감시 센서 | 먼지 낀 센서 — 만료 |
| `ConditionalOrderDetailResponse.symbol` | 종목 심볼 | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.market` | 시장 구분 | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.market=KR` | KR | enum | 감시 센서 | KR |
| `ConditionalOrderDetailResponse.market=US` | US | enum | 감시 센서 | US |
| `ConditionalOrderDetailResponse.quantity` | 매매 수량 (주 단위, 그룹 공통) | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.orderType` | 호가유형 (그룹 공통) | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.orderType=LIMIT` | LIMIT | enum | 감시 센서 | LIMIT |
| `ConditionalOrderDetailResponse.orderType=MARKET` | MARKET | enum | 감시 센서 | MARKET |
| `ConditionalOrderDetailResponse.expireDate` | 조건주문 만료일 (조건주문 1건의 모든 감시 조건이 공유) | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.first` | 첫번째 감시 조건 (OTO 는 부모) | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.second` | 두번째 감시 조건 | field | 감시 센서 |  |
| `ConditionalOrderDetailResponse.createdAt` | 조건주문 등록 시각 (KST) | field | 감시 센서 |  |
| `ConditionalOrderCondition.type` | 감시 조건 세부 타입 (그룹 타입을 구성하는 단위) | field | 감시 센서 |  |
| `ConditionalOrderCondition.type=STOP` | 가격 트리거 | enum | 감시 센서 | 가격판 기둥 눈금 센서 |
| `ConditionalOrderCondition.type=PROFIT_RATE` | 목표 수익률(%) 트리거 | enum | 감시 센서 | 내 더미 옆 높이 센서 |
| `ConditionalOrderCondition.status` | 조건(leg) 단위 상태 | field | 감시 센서 |  |
| `ConditionalOrderCondition.status=WATCHING` | WATCHING | enum | 감시 센서 | 그 센서 노란 불 |
| `ConditionalOrderCondition.status=HOLDING` | 선행 조건(OTO first) 체결 전 대기 (leg 전용) | enum | 감시 센서 | OTO 둘째 센서 — 첫 센서가 울리길 기다림(희미한 불) |
| `ConditionalOrderCondition.status=PAUSED` | PAUSED | enum | 감시 센서 | 그 센서 회색 |
| `ConditionalOrderCondition.status=ORDERING` | ORDERING | enum | 감시 센서 | 그 센서 빨간 불 깜빡 |
| `ConditionalOrderCondition.status=ORDERED` | ORDERED | enum | 감시 센서 | 그 센서 꺼짐 → 내 트럭 |
| `ConditionalOrderCondition.status=COMPLETED` | COMPLETED | enum | 감시 센서 | 그 센서 초록 |
| `ConditionalOrderCondition.status=EXPIRED` | EXPIRED | enum | 감시 센서 | 그 센서 먼지 |
| `ConditionalOrderCondition.status=CANCELED` | 취소됨 (완료된 OCO 에서 자동취소된 반대편 조건) | enum | 감시 센서 | OCO 반대편 센서 — 짝이 울려 자동으로 꺼짐(줄이 끊김) |
| `ConditionalOrderCondition.orderSide` | 매매 유형 (매수/매도) | field | 감시 센서 |  |
| `ConditionalOrderCondition.orderSide=BUY` | BUY | enum | 감시 센서 | BUY |
| `ConditionalOrderCondition.orderSide=SELL` | SELL | enum | 감시 센서 | SELL |
| `ConditionalOrderCondition.triggerPrice` | 이 가격에 닿으면 트리거됩니다 | field | 감시 센서 · 정문 가격판 |  |
| `ConditionalOrderCondition.targetProfitRate` | [PROFIT_RATE 전용] 감시 수익률 | field | 감시 센서 · 내 창고 더미 |  |
| `ConditionalOrderCondition.orderPrice` | 주문 가격(지정가) | field | 감시 센서 |  |
| `ConditionalOrderCondition.triggeredOrderId` | 조건 충족으로 생성된 주문의 ID | field | 감시 센서 |  |
| `PaginatedOrderResponse.orders` | 주문 목록 | field | 쪽 넘김 |  |
| `PaginatedOrderResponse.nextCursor` | 다음 페이지 커서 | field | 쪽 넘김 |  |
| `PaginatedOrderResponse.hasNext` | 다음 페이지 존재 여부 | field | 쪽 넘김 |  |
| `Order.orderId` | 주문 식별자 | field | 줄 속 내 트럭 |  |
| `Order.symbol` | 종목 심볼 | field | 줄 속 내 트럭 |  |
| `Order.side` | 주문 방향 | field | 줄 속 내 트럭 |  |
| `Order.side=BUY` | BUY | enum | 줄 속 내 트럭 | 사려는 줄(왼쪽, 빨간 짐) |
| `Order.side=SELL` | SELL | enum | 줄 속 내 트럭 | 팔려는 줄(오른쪽, 파란 짐) |
| `Order.orderType` | 호가 유형 | field | 줄 속 내 트럭 |  |
| `Order.orderType=LIMIT` | 지정가 | enum | 줄 속 내 트럭 | 정한 가격 차선에 |
| `Order.orderType=MARKET` | 시장가 | enum | 줄 속 내 트럭 | 차선 없이 맨 앞으로 |
| `Order.timeInForce` | 주문 유효 조건 (Time In Force) | field | 줄 속 내 트럭 |  |
| `Order.timeInForce=DAY` | 당일 유효 (Day) | enum | 줄 속 내 트럭 | 근무가 끝나면 퇴근(줄에서 빠짐) |
| `Order.timeInForce=CLS` | 장 마감 주문 (At the Close) | enum | 줄 속 내 트럭 | 마감 차단기 앞(종가 단일가) 줄에 |
| `Order.timeInForce=OPG` | 장 개시 주문 (At the Opening, 국내 시가단일가) | enum | 줄 속 내 트럭 | 아침 차단기 앞(시가 단일가) 줄에 |
| `Order.status` | status | field | 줄 속 내 트럭 · 주문 대장 |  |
| `Order.price` | 주문 가격 (native currency) | field | 줄 속 내 트럭 |  |
| `Order.quantity` | 주문 수량 | field | 줄 속 내 트럭 |  |
| `Order.orderAmount` | 주문 금액 (USD) | field | 줄 속 내 트럭 |  |
| `Order.currency` | currency | field | 줄 속 내 트럭 |  |
| `Order.orderedAt` | 주문 시간 (ISO 8601, KST) | field | 줄 속 내 트럭 |  |
| `Order.canceledAt` | 취소 시간 (ISO 8601, KST) | field | 줄 속 내 트럭 |  |
| `Order.execution` | 체결 결과 | field | 줄 속 내 트럭 · 내 체결 |  |
| `OrderExecution.filledQuantity` | 체결 수량 | field | 내 체결 |  |
| `OrderExecution.averageFilledPrice` | 평균 체결 가격 (native currency) | field | 내 체결 |  |
| `OrderExecution.filledAmount` | 총 체결 금액 (native currency) | field | 내 체결 |  |
| `OrderExecution.commission` | 총 체결 수수료 (native currency) | field | 내 체결 |  |
| `OrderExecution.tax` | 총 체결 세금 (native currency) | field | 내 체결 |  |
| `OrderExecution.filledAt` | 최종 체결 시간 (ISO 8601, KST) | field | 내 체결 |  |
| `OrderExecution.settlementDate` | 결제 예정일 (YYYY-MM-DD, KST 기준) | field | 내 체결 · 거래 장부 |  |
| `OrderStatus=PENDING` | 체결 대기 | enum | 줄 속 내 트럭 | 그 가격 차선에 서 있다 |
| `OrderStatus=PENDING_CANCEL` | 취소 대기 | enum | 줄 속 내 트럭 | 깜빡이를 켜고 빠지는 중 |
| `OrderStatus=PENDING_REPLACE` | 정정 대기 | enum | 줄 속 내 트럭 | 깜빡이를 켜고 차선을 바꾸는 중 |
| `OrderStatus=PARTIAL_FILLED` | 부분 체결 | enum | 줄 속 내 트럭 | 짐 일부만 넘기고 줄에 남는다(넘긴 만큼 금 테 상자가 창고로) |
| `OrderStatus=FILLED` | 체결 완료 | enum | 줄 속 내 트럭 | 정문을 지나 사라진다 — 상자는 내 창고로 |
| `OrderStatus=CANCELED` | 취소 완료 | enum | 줄 속 내 트럭 | 줄에서 빠져 돌아 나간다 |
| `OrderStatus=REJECTED` | 거부됨 | enum | 줄 속 내 트럭 | 정문에서 돌려보낸다 — 빨간 반송 도장 |
| `OrderStatus=CANCEL_REJECTED` | 취소 거부 | enum | 줄 속 내 트럭 | 빠지려다 못 빠짐 — 깜빡이 끄고 제자리 |
| `OrderStatus=REPLACE_REJECTED` | 정정 거부 | enum | 줄 속 내 트럭 | 차선 변경 실패 — 원래 차선 그대로 |
| `OrderStatus=REPLACED` | 정정됨 | enum | 줄 속 내 트럭 | 새 차선에 선다(옛 트럭은 빠짐) |
| `BuyingPowerResponse.currency` | currency | field | 현금 금고 |  |
| `BuyingPowerResponse.cashBuyingPower` | 현금 기반 매수 가능 금액 (미수 미발생 기준) | field | 현금 금고 |  |
| `SellableQuantityResponse.sellableQuantity` | 판매 가능 수량 | field | 출고 가능 상자 |  |
| `Commission.marketCountry` | marketCountry | field | 통행료 영수증 |  |
| `Commission.commissionRate` | 매매 수수료율 (소수 비율) | field | 통행료 영수증 |  |
| `Commission.startDate` | 수수료 적용 시작일 (YYYY-MM-DD, KST 기준) | field | 통행료 영수증 |  |
| `Commission.endDate` | 수수료 적용 종료일 (YYYY-MM-DD, KST 기준) | field | 통행료 영수증 |  |
| `PaginatedTransactionResponse.transactions` | 거래 목록 | field | 쪽 넘김 |  |
| `PaginatedTransactionResponse.nextCursor` | 다음 페이지 커서 | field | 쪽 넘김 |  |
| `PaginatedTransactionResponse.hasNext` | 다음 페이지 존재 여부 | field | 쪽 넘김 |  |
| `Transaction.transactionType` | transactionType | field | 거래 장부 |  |
| `Transaction.marketCountry` | 거래가 속한 시장 | field | 거래 장부 |  |
| `Transaction.currency` | 이 거래의 모든 금액이 표시된 통화 | field | 거래 장부 |  |
| `Transaction.symbol` | 종목 심볼 | field | 거래 장부 · 배당 동전 · 이관 트럭 |  |
| `Transaction.assetClass` | 거래 상품을 구분하는 값입니다 | field | 거래 장부 |  |
| `Transaction.isinCode` | 국제증권식별번호 (ISO 6166) | field | 거래 장부 |  |
| `Transaction.quantity` | 수량 | field | 거래 장부 |  |
| `Transaction.filledPrice` | 매매 단가 | field | 거래 장부 |  |
| `Transaction.amount` | `currency` 통화 기준 거래금액 | field | 거래 장부 |  |
| `Transaction.commission` | 수수료 | field | 거래 장부 |  |
| `Transaction.tax` | 해당 거래에 기록된 세금 합계 | field | 거래 장부 |  |
| `Transaction.netAmount` | 수수료와 세금을 반영한 정산 금액입니다 | field | 거래 장부 |  |
| `Transaction.exchangeRate` | 해당 거래의 환율 (1 USD당 KRW) | field | 거래 장부 · 환전 다리 |  |
| `Transaction.settlementDate` | KST 기준 결제일 (YYYY-MM-DD) | field | 거래 장부 · 내 체결 |  |
| `Transaction.settled` | 결제 완료 여부 | field | 거래 장부 · 내 체결 |  |
| `Transaction.transactionTime` | 결제 완료 내역의 거래 처리일시(KST, +09:00) | field | 거래 장부 |  |
| `Transaction.isCancellation` | 국내 거래의 취소 여부 | field | 거래 장부 |  |
| `TransactionType=BUY` | 매수 | enum | 거래 장부 | 매수 — 금 테 상자 들어옴 |
| `TransactionType=SELL` | 매도 | enum | 거래 장부 | 매도 — 금 테 상자 나감 |
| `TransactionType=SECURITIES_TRANSFER_IN` | 증권 입고 (타사 이관, 주식배당 등) | enum | 이관 트럭 | 회색 이관 트럭이 상자를 싣고 옴 |
| `TransactionType=SECURITIES_TRANSFER_OUT` | 증권 출고 (타사 이관, 옵션 만기 청산 등) | enum | 이관 트럭 | 회색 이관 트럭이 상자를 가져감 |
| `TransactionType=DEPOSIT` | 현금 입금 (은행 이체, 채권 만기 원리금 등) | enum | 거래 장부 | 현금 수송차가 금고로 |
| `TransactionType=WITHDRAWAL` | 현금 출금 (은행 이체, 채권 이자 세금 등) | enum | 거래 장부 | 현금 수송차가 금고에서 나감 |
| `TransactionType=EXCHANGE_IN` | 환전으로 받은 통화의 입금 | enum | 환전 다리 | 다리를 건너 들어온 돈 수레 |
| `TransactionType=EXCHANGE_OUT` | 환전으로 낸 통화의 출금 | enum | 환전 다리 | 다리를 건너 나간 돈 수레 |
| `TransactionType=DIVIDEND` | 배당금 입금 | enum | 배당 진열장 | 금괴 배달 → 진열장(그 공장엔 동전) |
| `TransactionType=INTEREST` | 이자 입금 (예탁금이용료, 채권 이자) | enum | 거래 장부 | 이자 동전 몇 닢 |
| `TransactionType=FEE` | 수수료 출금(외화보관수수료 등) | enum | 거래 장부 | 관리비 고지서 |
| `AssetClass=STOCK` | 주식 | enum | 거래 장부 | 상자 |
| `AssetClass=BOND` | 채권 | enum | 거래 장부 | 채권 증서(공장 밖 — 장부에만) |
| `AssetClass=OPTION` | 옵션 | enum | 거래 장부 | 옵션 증서(장부에만) |
| `ConditionalOrderCreateResponse.conditionalOrderId` | 서버가 생성한 조건주문 식별자 | field | 주문 데스크 |  |
| `ConditionalOrderCreateResponse.clientOrderId` | 요청에 사용한 멱등키(`clientOrderId`)를 그대로 반환합니다 | field | 주문 데스크 |  |
