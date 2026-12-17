"""대응 설계(2-1 앞 단계, 2026-12-17) — 토스증권 Open API 개념 전부를 공장 단지의 '물건'에 잇는다.

사용자: "우리는 내 계좌를 꾸민 거지, 토스증권 UI 속 개념들을 일대일·일대다·다대다 대응으로 나타낸 게 아니거든" →
"대응 설계부터 제대로 짜자. 지금 있는 디자인은 기억 속에서 지워(다 지우지는 말고)."

지금 낱말 대응표(`factory/toss_map.py`)는 「이 낱말이 화면 어딘가에 나온다」까지라, 578개 중 194개가 라인을 누르면 뜨는
글 창 하나(`talk.line`)에 몰려 있다 — 개념이 물건이 못 되고 글로 들어갔다. 이 파일은 그 위에 **화면 → 구역 → 물건 → 모양** 을 새로 짠다:

- 출처는 토스 **Open API 명세**(`factory/toss_terms.json`, 578 낱말)와 일반 증권 개념뿐 — 토스 앱 화면의 배치·그림을 보고 옮기지 않는다(CLAUDE.md).
- 물건 하나는 **뜻 하나**를 맡고, 움직임은 그 뜻의 물리와 맞아야 한다(사람은 움직임을 물리로 읽는다 — Implied Dynamics).
- 하루 단위 숫자는 살아 움직이지 않는다(기록판·도장). 추정은 늘 「추정」.

    .venv/Scripts/python scripts/design_map.py        → docs/DESIGN-MAP.md (빠진 낱말이 있으면 실패)
"""
from __future__ import annotations

import collections
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TERMS = json.loads((ROOT / "server/marketlens/factory/toss_terms.json").read_text(encoding="utf-8"))
OUT = ROOT / "docs" / "DESIGN-MAP.md"

# ── 화면(층) ────────────────────────────────────────────────────────────
LEVELS = {
    "L0": ("단지 전경", "토스 홈·발견·시장 — 내 공장들이 선 산업 단지 전체. 날씨·시계·게시판·업종 구역·환전 다리"),
    "L1": ("공장 안", "토스 종목 화면 — 공장 한 동을 누르면 안으로 들어간다. 정문(호가)·벨트(체결)·일지판(차트)·내 창고(보유)"),
    "L2": ("사옥", "토스 계좌·자산·거래내역·주문 — 사장실·금고실·장부·주문 데스크"),
    "--": ("안쪽", "화면에 그리지 않는다 — 연결·쪽 넘김·오류 원문. 사람 말 한 줄로만 바뀐다"),
}

# ── 물건: id → (층, 이름, 토스 개념, 모양, 움직임·규칙, 지금) ───────────────────────────
# 지금: 있음 = 지금 공장에 같은 뜻의 물건이 있다 · 글 = 지금은 글 창에만 있다 · 새 = 지금 없다
O = {
    # L0 단지 전경 — 토스 홈·발견·시장
    "park.sky": ("L0", "단지 하늘(날씨)", "시장 지표 현재가 등락(코스피·코스닥·나스닥·S&P)",
                 "국내 단지·미국 단지 위 하늘이 따로 — 맑음·구름·비·폭우", "등락 폭에 따라 날씨 단계. 지표 시세가 없으면 하늘을 안 그린다(지어내지 않음)", "있음"),
    "park.weatherlog": ("L0", "기상 기록판", "시장 지표 캔들", "하늘 옆 작은 기록판 — 하루 = 막대 하나", "지수 일봉. 공장 일지판과 같은 그림 규칙", "글"),
    "park.flows": ("L0", "단지 정문 출입 통계판", "시장 지표 투자자별 매매대금(개인·외국인·기관 7분류)",
                   "단지 정문의 출입 집계판 — 손님 셋(개인 소형차·외국인 컨테이너·기관 트레일러)의 들어옴/나감 막대", "하루 단위 — 움직이지 않고 날짜를 붙인다", "글"),
    "park.clock": ("L0", "단지 시계탑", "장 운영 정보(오늘·전·다음 영업일, 세션 시각)", "시계탑 + 아래 근무표 판", "실제 시각. 휴장일은 시계탑에 「휴무」 판", "있음"),
    "park.shift": ("L0", "근무 조명·교대", "세션 단계(프리·정규·단일가·애프터·미국 데이마켓·휴장)",
                   "단지 조명색과 교대 사이렌 — 아침 교대(프리)·주간(정규)·정문 차단기(단일가)·야간(애프터)·해외 단지 밤샘(데이마켓)·셔터(휴장)",
                   "국내·미국 단지가 따로 교대한다. 단계가 바뀔 때만 사이렌", "있음"),
    "park.board": ("L0", "단지 게시판", "주식 랭킹(거래대금·거래량·등락)·투자자별 순매수/순매도 랭킹",
                   "마당의 철제 게시대 — 탭마다 쪽지(순위·종목·숫자)", "갱신 시각을 늘 적는다. 쪽지를 누르면 그 공장 자리(없으면 「이웃 공장」)", "있음"),
    "park.zone": ("L0", "업종 구역", "섹터(대·중·소 나무)·섹터 랭킹(기간별 등락·거래대금·시가총액)",
                  "단지를 업종별 구역으로 나눈 노면 표시 + 구역 간판(이름·화살표)", "내 공장은 자기 업종 구역에 선다. 간판 화살표 = 섹터 오늘 등락(한국식 색)", "새"),
    "park.neighbors": ("L0", "이웃 공장", "섹터 구성 주식(내가 안 가진 것)·전체 종목 목록",
                       "업종 구역 안의 회색 실루엣 건물 — 누르면 이름·시총, 들어가 볼 수 있다(견학)", "내 것이 아니라 더미·내 창고가 없다(없는 손익을 그리지 않음)", "새"),
    "park.coop": ("L0", "업종 조합 건물", "섹터 관련 ETF", "구역 끝의 조합 사무소 — 그 업종 ETF 이름판", "누르면 그 ETF 공장으로", "글"),
    "park.bridge": ("L0", "환전 다리", "환율(매수 환율·매매기준율·bp·등락·유효 시간)·환전 입출금",
                    "국내 단지 ↔ 미국 단지를 잇는 다리 + 톨게이트 요금판", "요금판 = 환율, 화살표 = 등락. 환전 거래가 나면 돈 수레가 다리를 건넌다", "새"),
    "park.breaker": ("L0", "단지 전원 차단(추정)", "토스 밖 — 지수 기준선 + 대표 종목 체결 끊김(31단계)",
                     "그 시장 단지 전체 조명 꺼짐 + 「매매 정지(추정)」 띠", "늘 「추정」. 기준선 하나만으로 끄지 않는다", "있음"),
    "park.map": ("L0", "단지 지도", "마켓별 전체 종목", "단지 입구 안내도 — 검색해서 새 공장 자리 찾기", "새 종목 사기 = 빈 터에 공사 시작", "있음"),

    # L1 공장 안 — 토스 종목 화면
    "plant": ("L1", "공장 건물", "종목(심볼·이름·영문명)", "건물 한 동 + 지붕 위 로고 간판", "가진 종목·관심 종목·이웃 공장 모두 같은 건물 꼴, 내 몫이 있을 때만 내 창고가 붙는다", "있음"),
    "plant.kind": ("L1", "건물 종류", "종목 유형(주식·ETF·ETN·리츠·인프라펀드·DR·신주인수권)·레버리지 배수·보통주 여부",
                   "주식 = 생산 공장 · ETF = 여러 공장 부품을 모아 담는 조립 공장 · ETN = 증서 보관 창고 · 리츠 = 임대 창고 · 인프라펀드 = 발전소 · DR = 해외 지사 · 신주인수권 = 입장권 부스 · 우선주 = 별관",
                   "레버리지 배수만큼 기계에 증폭 코일(2배 = 둘)", "새"),
    "plant.stone": ("L1", "머릿돌", "상장일·ISIN·상장 시장·영문명·발행주식수", "정문 옆 머릿돌 + 거래소 깃발(KOSPI·KOSDAQ·NYSE·NASDAQ·AMEX)", "누르면 글로 — 움직이지 않는다", "글"),
    "plant.status": ("L1", "가동 상태", "상장 상태(상장 예정·상장·상장폐지)·장외(KR_ETC·US_ETC)",
                     "상장 예정 = 공사 가림막 · 상장 = 가동 · 상장폐지 = 판자 친 폐공장 · 장외 = 뒷문 노점(시세판 꺼짐)", "장외의 현재가 0 은 「시세 없음」 — 손실로 그리지 않는다", "있음"),
    "plant.price": ("L1", "정문 가격판", "현재가·데이터 시각", "정문 위 숫자판 + 오늘 등락 깃발(빨강 오름·파랑 내림)", "체결이 날 때마다 숫자가 한 칸 넘어간다", "있음"),
    "plant.limits": ("L1", "가격판 천장·바닥", "상한가·하한가", "가격판 위아래 철판 — 닿으면 「만차」·「정체」 등", "근처(5% 안)면 철판이 깜빡", "있음"),
    "plant.gate": ("L1", "정문 대기열(호가)", "호가(매도호가·매수호가 — 가격·잔량)",
                   "정문 앞 두 줄 — 왼쪽 사려는 트럭 줄(매수호가, 빨강 짐), 오른쪽 팔려는 트럭 줄(매도호가, 파랑 짐). 차선 = 호가 한 칸, 짐 높이 = 잔량, 두 줄 사이 틈 = 호가 차이",
                   "잔량이 늘면 짐이 쌓이고 줄면 빠진다. 가격 차선 순서는 토스 순서 그대로", "있음(막대만)"),
    "plant.trade": ("L1", "정문 통과(체결)", "최근 체결(체결가·수량·시각)",
                    "두 줄의 맨 앞 트럭이 만나 상자를 넘기고, 상자가 벨트로 들어간다 — 크기 = 수량, 박자 = 실제 시각",
                    "사고판 쪽(빨강·파랑)은 틱 규칙 추정이라 범례가 밝힌다. 시장 체결은 내 창고로 안 들어간다", "있음"),
    "plant.chart": ("L1", "생산 일지판(차트)", "캔들(시가·고가·저가·종가·거래량·시각)·다음 쪽",
                    "공장 벽 큰 일지판 — 하루 = 상자 탑 하나(몸통 = 시가~종가, 크레인 줄 = 고가~저가), 아래 줄 = 그날 트럭 수(거래량)",
                    "오름 빨강·내림 파랑. 기간(1분~월)을 바꾸면 일지를 넘긴다. 지표 계산은 서버(차트 프로그램과 같은 값)", "새"),
    "plant.signs": ("L1", "안전 경고판", "매수 유의사항(단기과열·투자경고·투자위험·신주인수권)·적용 거래소·기간",
                    "정문 옆 경고판 — 과열 노랑 · 경고 주황 · 위험 빨강 테두리, 거래소(KRX·NXT)마다 따로", "기간이 끝나면 판을 뗀다", "있음"),
    "plant.barrier": ("L1", "정문 차단기", "VI(정적·동적·동시)·단일가 구간(시가·종가·애프터 시가 단일가)",
                      "차단기가 내려가면 줄만 쌓이고 아무도 못 지나간다 → 올라가면 한꺼번에 통과(단일가 체결)",
                      "VI 는 경광등도 같이. 차단기 시간은 토스 세션 시각 그대로", "새(지금은 경광등만)"),
    "plant.chain": ("L1", "정문 사슬", "KRX 거래정지·NXT 거래정지·NXT 지원 여부",
                    "정문 둘 — KRX 정문과 NXT 옆문(지원 안 하면 옆문이 벽). 정지된 문에 사슬", "한 문만 멈출 수 있다", "있음(한 문)"),
    "plant.demolish": ("L1", "철거 표지", "정리매매(상장폐지 절차)·상장폐지일", "건물에 철거 예정 현수막 + 날짜", "마지막 반출만 — 들어가는 트럭 없음", "있음"),
    "plant.visitors": ("L1", "손님 기록판", "투자자별 매매동향(개인·외국인·기관 7분류·기타법인 — 거래량·대금·순매수)",
                       "정문 옆 일일 방문 장부 — 손님 종류별 들고 온 상자·가져간 상자 막대", "하루 단위 — 날짜 도장, 움직이지 않음", "글"),
    "plant.foreign": ("L1", "외국인 보관 칸", "외국인 보유 수량·한도·비율", "창고 한쪽 외국인 전용 칸 — 한도까지 칸, 채운 만큼 상자", "하루 단위", "글"),
    "plant.robot": ("L1", "로봇팔", "프로그램매매(차익·비차익 — 매수·매도·순매수)", "벨트 위 로봇팔 둘(차익·비차익) + 그날 집은 상자 수 판", "하루 단위 — 팔은 쉬는 자세", "글"),
    "plant.short": ("L1", "빌린 상자 꼬리표", "공매도(거래량·대금·비중)", "벨트로 나간 상자 중 빌린 것 비율만큼 빨간 꼬리표 판", "하루 단위", "글"),
    "plant.credit": ("L1", "외상 장부", "신용융자·신용대주(신규·상환·잔고·잔고율·공여율)", "창고 옆 외상 장부 칠판 — 빌린 돈으로 산 상자·빌린 주식으로 판 상자", "하루 단위", "글"),
    "plant.lending": ("L1", "대여 창고", "대차거래(체결·상환·잔고 수량·금액)", "공장 뒤 대여 창고 — 남에게 빌려준 상자 더미", "하루 단위", "글"),
    "plant.cfd": ("L1", "그림자 상자", "CFD 잔고(매수·매도 수량·비율)", "반투명 상자 두 더미 — 실물 없이 값만 오가는 상자", "하루 단위", "글"),
    "plant.notice": ("L1", "공문 게시판", "토스 밖 — DART 기업 행사 공시(34단계)", "정문 옆 종이 공문 — 행사 이름·날짜, 누르면 원문", "자회사 공시는 뺀다. 일정은 지어내지 않는다", "있음"),
    "plant.sector": ("L1", "업종 명찰", "섹터 상세(이름·요약·기간별 등락)·섹터 안 이 종목 거래량·대금·시가총액", "건물 간판 아래 업종 명찰 + 구역 안 크기 순위", "섹터 등락은 화살표(한국식 색)", "있음"),

    # L1 내 몫 — 종목 화면의 '내 주식'
    "mine.pile": ("L1", "내 창고 더미", "보유 수량·평가금액·매입금액·매수 평균가", "공장 안 내 창고 — 상자 더미 높이 = 평가금액 ÷ 투자원금(원금 = 노란 선)",
                  "높이는 계좌 값으로만. 체결 수로 쌓지 않는다", "있음"),
    "mine.pnl": ("L1", "내 손익판", "손익금액·손익률(공제 전·후)·일간 손익", "창고 앞 작은 판 — 숫자 그대로(한국식 색)", "축하·보상 없음", "있음"),
    "mine.cost": ("L1", "통행료 영수증", "보유의 수수료·세금(cost)·매매 수수료율·적용 기간", "창고 문에 붙은 영수증 + 정문 통행료 요금표", "요금표 = 수수료율, 영수증 = 실제 낸 것", "글"),
    "mine.sellable": ("L1", "출고 가능 상자", "판매 가능 수량", "더미 중 묶인 상자(주문·결제 대기)에 자물쇠 꼬리표", "판매 가능 < 보유일 때만", "글"),
    "mine.orders": ("L1", "줄 속 내 트럭", "주문(방향·호가 유형·가격·수량·금액·유효 조건·상태·시각)",
                    "정문 대기열의 그 가격 차선에 금색 내 트럭 — 지정가 = 그 차선, 시장가 = 맨 앞, 장 개시·마감 주문 = 단일가 차선",
                    "상태마다 움직임이 다르다(아래 상태표). 내 주문을 남의 잔량과 섞어 세지 않는다", "있음(지시서)"),
    "mine.exec": ("L1", "내 체결", "체결 결과(체결 수량·평균가·금액·수수료·세금·시각·결제 예정일)",
                  "통과한 내 트럭의 금 테 상자가 내 창고로(매도는 창고에서 나감) + 결제 예정일 꼬리표", "결제가 끝나면 꼬리표를 뗀다", "있음"),
    "mine.sensors": ("L1", "감시 센서", "조건주문(한 조건·익절손절 OCO·산 뒤 팔기 OTO, 가격·수익률 트리거, 만료일)",
                     "가격 트리거 = 가격판 기둥의 눈금 센서 · 수익률 트리거 = 내 더미 옆 높이 센서 · OCO = 두 센서를 잇는 줄(하나 울리면 다른 하나 꺼짐) · OTO = 화살표(첫 센서가 울려야 둘째가 켜짐)",
                     "불빛 = 상태(아래 상태표)", "있음(센서 하나)"),
    "mine.coins": ("L1", "배당 동전", "이 종목 배당 입금", "기계 옆 동전 — 받은 배당만", "손익으로 늘리지 않는다", "있음"),
    "mine.transfer": ("L1", "이관 트럭", "증권 입고·출고(타사 이관·주식배당·만기 청산)", "회색 트럭이 상자를 싣고 오거나 가져감", "산 값을 모르는 몫은 「어림」", "새"),

    # L2 사옥 — 토스 계좌·자산·거래내역·주문
    "hq.accounts": ("L2", "금고실 칸", "계좌 목록(종합매매·해외파생·연금저축·RIA)", "금고실의 계좌별 칸 — 이름은 '첫째·둘째', 번호는 안 보임", "계좌번호·식별 키는 화면으로 안 낸다", "있음"),
    "hq.overview": ("L2", "사장실 현황판", "보유 전체(투자원금·평가금액·손익·일간 손익·공제 후, 원화·달러 따로)", "사장실 벽 현황판", "통화를 더하지 않는다", "있음"),
    "hq.cash": ("L2", "현금 금고", "매수 가능 금액(통화별)", "작은 금고 — 지폐 단", "원화·달러 따로", "있음"),
    "hq.ledger": ("L2", "거래 장부", "거래내역(유형·수량·단가·금액·수수료·세금·정산·환율·결제일·결제 여부·취소)",
                  "장부 + 유형별 배달(아래 상태표: 현금 수송차·금괴·이자 동전·고지서·환전 수레·이관 트럭)", "결제 완료 = 도장, 취소 = 반송 도장", "있음(일부)"),
    "hq.trophy": ("L2", "배당 진열장", "올해 받은 배당(거래내역 배당 입금의 합)", "유리 진열장 금괴(₩1,000·$1 에 하나, 통화 따로)", "받은 배당만", "있음"),
    "hq.desk": ("L2", "주문 데스크", "주문 생성·정정·취소, 조건주문 생성·수정·취소, 멱등키, 1억 원 이상 확인",
                "지시서 쓰기 — 확인표 두 걸음, 1억 원 이상은 사장 도장 한 번 더", "토스로 나가는 문은 하나(order.confirm)", "있음"),
    "hq.orderlog": ("L2", "주문 대장", "주문 목록·상세(쪽 넘김)", "데스크 옆 대장 — 지난 주문 줄", "상태 도장", "있음"),
    "hq.pass": ("--", "출입증", "OAuth 토큰·클라이언트 ID·시크릿·오류", "공장 출입증 창(키·IP 안내)", "비밀값은 화면으로 다시 안 낸다", "있음"),
    "inner.page": ("--", "쪽 넘김", "다음 쪽 커서·기준일·존재 여부", "그리지 않음", "더 읽기에만 쓴다", "있음"),
    "inner.error": ("--", "오류 원문", "API 오류(요청 ID·코드·메시지·힌트)", "그리지 않음 — 끊김 띠 하나 + 사람 말", "원문 오류를 화면에 내지 않는다", "있음"),
}

# ── 기능(엔드포인트) → 물건 ─────────────────────────────────────────────
EP = {
    "POST /oauth2/token": ["hq.pass"],
    "GET /api/v1/orderbook": ["plant.gate"],
    "GET /api/v1/prices": ["plant.price"],
    "GET /api/v1/trades": ["plant.trade", "plant.price"],
    "GET /api/v1/price-limits": ["plant.limits"],
    "GET /api/v1/candles": ["plant.chart", "plant.price"],
    "GET /api/v1/stocks": ["plant", "plant.kind", "plant.stone", "plant.status", "plant.chain", "plant.demolish"],
    "GET /api/v1/stocks/all": ["park.map", "park.neighbors"],
    "GET /api/v1/stocks/{symbol}/warnings": ["plant.signs", "plant.barrier", "plant.demolish"],
    "GET /api/v1/stocks/{symbol}/investor-trading": ["plant.visitors", "plant.foreign", "plant.cfd"],
    "GET /api/v1/stocks/{symbol}/program-trades": ["plant.robot"],
    "GET /api/v1/stocks/{symbol}/short-selling": ["plant.short"],
    "GET /api/v1/stocks/{symbol}/credit-trades": ["plant.credit"],
    "GET /api/v1/stocks/{symbol}/securities-lending": ["plant.lending"],
    "GET /api/v1/exchange-rate": ["park.bridge"],
    "GET /api/v1/market-calendar/KR": ["park.clock", "park.shift", "plant.barrier"],
    "GET /api/v1/market-calendar/US": ["park.clock", "park.shift"],
    "GET /api/v1/rankings": ["park.board"],
    "GET /api/v1/rankings/investor-trading": ["park.board"],
    "GET /api/v1/market-indicators/prices": ["park.sky"],
    "GET /api/v1/market-indicators/{symbol}/candles": ["park.weatherlog", "park.breaker"],
    "GET /api/v1/market-indicators/{symbol}/investor-trading": ["park.flows"],
    "GET /api/v1/sectors": ["park.zone"],
    "GET /api/v1/sectors/rankings": ["park.zone"],
    "GET /api/v1/sectors/{sectorId}": ["plant.sector", "park.zone"],
    "GET /api/v1/sectors/{sectorId}/stocks": ["park.neighbors", "plant.sector"],
    "GET /api/v1/sectors/{sectorId}/etfs": ["park.coop"],
    "GET /api/v1/accounts": ["hq.accounts"],
    "GET /api/v1/holdings": ["mine.pile", "mine.pnl", "hq.overview", "mine.cost"],
    "GET /api/v1/transactions": ["hq.ledger", "hq.trophy", "mine.coins", "mine.transfer", "park.bridge"],
    "GET /api/v1/orders": ["mine.orders", "hq.orderlog"],
    "POST /api/v1/orders": ["hq.desk", "mine.orders"],
    "GET /api/v1/orders/{orderId}": ["mine.orders", "mine.exec", "hq.orderlog"],
    "POST /api/v1/orders/{orderId}/modify": ["hq.desk", "mine.orders"],
    "POST /api/v1/orders/{orderId}/cancel": ["hq.desk", "mine.orders"],
    "POST /api/v1/conditional-orders": ["hq.desk", "mine.sensors"],
    "GET /api/v1/conditional-orders": ["mine.sensors"],
    "GET /api/v1/conditional-orders/{conditionalOrderId}": ["mine.sensors"],
    "DELETE /api/v1/conditional-orders/{conditionalOrderId}": ["hq.desk", "mine.sensors"],
    "POST /api/v1/conditional-orders/{conditionalOrderId}/modify": ["hq.desk", "mine.sensors"],
    "GET /api/v1/buying-power": ["hq.cash"],
    "GET /api/v1/sellable-quantity": ["mine.sellable"],
    "GET /api/v1/commissions": ["mine.cost"],
}

# ── 필드 묶음(스키마) → 물건(그 묶음의 필드 전부) ─────────────────────────────
SCHEMA = {
    "ApiResponse": ["inner.error"], "ErrorResponse": ["inner.error"], "ApiError": ["inner.error"],
    "OAuth2TokenRequest": ["hq.pass"], "OAuth2TokenResponse": ["hq.pass"], "OAuth2ErrorResponse": ["hq.pass"],
    "Account": ["hq.accounts"],
    "AfterMarketSession": ["park.shift", "plant.barrier"], "PreMarketSession": ["park.shift", "plant.barrier"],
    "RegularMarketSession": ["park.shift", "plant.barrier"], "IntegratedHour": ["park.shift"],
    "UsAfterMarketSession": ["park.shift"], "UsDayMarketSession": ["park.shift"], "UsPreMarketSession": ["park.shift"],
    "UsRegularMarketSession": ["park.shift"],
    "KrMarketCalendarResponse": ["park.clock"], "UsMarketCalendarResponse": ["park.clock"], "KrMarketDay": ["park.clock"], "UsMarketDay": ["park.clock"],
    "BuyingPowerResponse": ["hq.cash"],
    "Candle": ["plant.chart"], "CandlePageResponse": ["plant.chart"],
    "MarketIndicatorCandle": ["park.weatherlog"], "MarketIndicatorCandlePageResponse": ["park.weatherlog"],
    "MarketIndicatorPriceResponse": ["park.sky"],
    "CfdBalance": ["plant.cfd"],
    "Commission": ["mine.cost"], "Cost": ["mine.cost"],
    "ConditionRequest": ["mine.sensors", "hq.desk"], "ConditionalOrderCondition": ["mine.sensors"],
    "ConditionalOrderCreateRequest": ["hq.desk", "mine.sensors"], "ConditionalOrderCreateResponse": ["hq.desk"],
    "ConditionalOrderDetailResponse": ["mine.sensors"], "ConditionalOrderModifyRequest": ["hq.desk", "mine.sensors"],
    "ConditionalOrderResponse": ["hq.desk"], "PaginatedConditionalOrderResponse": ["inner.page"],
    "CreditTradeDetail": ["plant.credit"], "CreditTradeRecord": ["plant.credit"], "CreditTradesResponse": ["plant.credit"],
    "DailyProfitLoss": ["mine.pnl"], "ProfitLoss": ["mine.pnl"], "MarketValue": ["mine.pile"],
    "ExchangeRateResponse": ["park.bridge"],
    "ForeignerHolding": ["plant.foreign"],
    "HoldingsItem": ["mine.pile"], "HoldingsOverview": ["hq.overview"],
    "OverviewDailyProfitLoss": ["hq.overview"], "OverviewMarketValue": ["hq.overview"], "OverviewProfitLoss": ["hq.overview"], "Price": ["hq.overview"],
    "InstitutionTradingAmount": ["park.flows"], "InstitutionTradingBreakdown": ["park.flows"], "InvestorTradingAmount": ["park.flows"],
    "InvestorTradingRecord": ["park.flows"], "InvestorTradingResponse": ["park.flows"],
    "InvestorNetTradingRanking": ["park.board"], "InvestorTradingRankingResponse": ["park.board"],
    "NetBuyRankingItem": ["park.board"], "NetSellRankingItem": ["park.board"],
    "RankingItem": ["park.board"], "RankingPrice": ["park.board"], "RankingResponse": ["park.board"],
    "InvestorTradingVolume": ["plant.visitors"], "StockInstitutionTradingBreakdown": ["plant.visitors"],
    "StockInstitutionTradingVolume": ["plant.visitors"], "StockInvestorTradingRecord": ["plant.visitors"], "StockInvestorTradingResponse": ["plant.visitors"],
    "KrMarketDetail": ["plant.chain"],
    "ListedStock": ["park.map"],
    "Order": ["mine.orders"], "OrderExecution": ["mine.exec"], "OrderModifyRequest": ["hq.desk"],
    "OrderOperationResponse": ["hq.desk"], "OrderResponse": ["hq.desk"],
    "PaginatedOrderResponse": ["inner.page"], "PaginatedTransactionResponse": ["inner.page"],
    "OrderbookEntry": ["plant.gate"], "OrderbookResponse": ["plant.gate"],
    "PriceLimitResponse": ["plant.limits"], "PriceResponse": ["plant.price"],
    "ProgramTradeRecord": ["plant.robot"], "ProgramTradesResponse": ["plant.robot"], "ProgramTradingVolume": ["plant.robot"],
    "Sector": ["park.zone"], "SectorChangeRate": ["park.zone", "plant.sector"], "SectorDetailResponse": ["plant.sector"],
    "SectorEtf": ["park.coop"], "SectorEtfsResponse": ["park.coop"], "SectorPerformance": ["plant.sector"],
    "SectorRankingItem": ["park.zone"], "SectorRankingResponse": ["park.zone"], "SectorStock": ["park.neighbors", "plant.sector"],
    "SectorStocksResponse": ["park.neighbors"], "SectorsResponse": ["park.zone"],
    "SecuritiesLendingRecord": ["plant.lending"], "SecuritiesLendingResponse": ["plant.lending"],
    "SellableQuantityResponse": ["mine.sellable"],
    "ShortSellingRecord": ["plant.short"], "ShortSellingResponse": ["plant.short"],
    "StockInfo": ["plant.stone"], "StockWarning": ["plant.signs"],
    "Trade": ["plant.trade"], "Transaction": ["hq.ledger"],
}
# 필드 하나가 다른 물건에도 실리는 것(1:다) — 묶음 기본값 위에 덧붙인다
FIELD = {
    "StockInfo.symbol": ["plant"], "StockInfo.name": ["plant"], "StockInfo.englishName": ["plant.stone"],
    "StockInfo.securityType": ["plant.kind"], "StockInfo.isCommonShare": ["plant.kind"], "StockInfo.leverageFactor": ["plant.kind"],
    "StockInfo.status": ["plant.status"], "StockInfo.market": ["plant.stone", "plant.status"],
    "StockInfo.delistDate": ["plant.demolish"], "StockInfo.koreanMarketDetail": ["plant.chain", "plant.demolish"],
    "StockInfo.currency": ["plant.price"],
    "KrMarketDetail.liquidationTrading": ["plant.demolish"],
    "Candle.closePrice": ["plant.chart", "plant.price"], "Candle.volume": ["plant.chart"],
    "Trade.price": ["plant.trade", "plant.price"], "Trade.timestamp": ["plant.trade", "plant.price"],
    "HoldingsItem.name": ["mine.pile", "plant"], "HoldingsItem.profitLoss": ["mine.pnl"], "HoldingsItem.dailyProfitLoss": ["mine.pnl"],
    "HoldingsItem.cost": ["mine.cost"], "HoldingsItem.lastPrice": ["mine.pile", "plant.price"],
    "HoldingsOverview.items": ["mine.pile"],
    "Transaction.symbol": ["hq.ledger", "mine.coins", "mine.transfer"], "Transaction.exchangeRate": ["hq.ledger", "park.bridge"],
    "Transaction.settled": ["hq.ledger", "mine.exec"], "Transaction.settlementDate": ["hq.ledger", "mine.exec"],
    "Order.status": ["mine.orders", "hq.orderlog"], "Order.execution": ["mine.exec"],
    "OrderExecution.settlementDate": ["mine.exec", "hq.ledger"],
    "ConditionalOrderCondition.triggerPrice": ["mine.sensors", "plant.price"],
    "ConditionalOrderCondition.targetProfitRate": ["mine.sensors", "mine.pile"],
    "SectorRankingItem.changeRate": ["park.zone", "plant.sector"],
    "StockWarning.warningType": ["plant.signs", "plant.barrier", "plant.demolish"],
    "StockInvestorTradingRecord.foreignerHolding": ["plant.foreign"], "StockInvestorTradingRecord.cfd": ["plant.cfd"],
    "RankingItem.symbol": ["park.board", "plant"],
    "OrderbookResponse.timestamp": ["plant.gate", "plant.price"],
    "ConditionalOrderCreateRequest.confirmHighValueOrder": ["hq.desk"], "OrderModifyRequest.confirmHighValueOrder": ["hq.desk"],
}

# ── 상태값 → 물건의 '상태'(모양이 어떻게 바뀌나) ─────────────────────────────────
ENUM = {
    # 주문 상태 — 줄 속 내 트럭
    "OrderStatus=PENDING": ("mine.orders", "그 가격 차선에 서 있다"),
    "OrderStatus=PARTIAL_FILLED": ("mine.orders", "짐 일부만 넘기고 줄에 남는다(넘긴 만큼 금 테 상자가 창고로)"),
    "OrderStatus=FILLED": ("mine.orders", "정문을 지나 사라진다 — 상자는 내 창고로"),
    "OrderStatus=CANCELED": ("mine.orders", "줄에서 빠져 돌아 나간다"),
    "OrderStatus=PENDING_CANCEL": ("mine.orders", "깜빡이를 켜고 빠지는 중"),
    "OrderStatus=PENDING_REPLACE": ("mine.orders", "깜빡이를 켜고 차선을 바꾸는 중"),
    "OrderStatus=REPLACED": ("mine.orders", "새 차선에 선다(옛 트럭은 빠짐)"),
    "OrderStatus=REJECTED": ("mine.orders", "정문에서 돌려보낸다 — 빨간 반송 도장"),
    "OrderStatus=CANCEL_REJECTED": ("mine.orders", "빠지려다 못 빠짐 — 깜빡이 끄고 제자리"),
    "OrderStatus=REPLACE_REJECTED": ("mine.orders", "차선 변경 실패 — 원래 차선 그대로"),
    "Order.side=BUY": ("mine.orders", "사려는 줄(왼쪽, 빨간 짐)"), "Order.side=SELL": ("mine.orders", "팔려는 줄(오른쪽, 파란 짐)"),
    "Order.orderType=LIMIT": ("mine.orders", "정한 가격 차선에"), "Order.orderType=MARKET": ("mine.orders", "차선 없이 맨 앞으로"),
    "Order.timeInForce=DAY": ("mine.orders", "근무가 끝나면 퇴근(줄에서 빠짐)"),
    "Order.timeInForce=OPG": ("mine.orders", "아침 차단기 앞(시가 단일가) 줄에"),
    "Order.timeInForce=CLS": ("mine.orders", "마감 차단기 앞(종가 단일가) 줄에"),
    "OrderModifyRequest.orderType=LIMIT": ("hq.desk", "정정 지시서 — 지정가로"), "OrderModifyRequest.orderType=MARKET": ("hq.desk", "정정 지시서 — 시장가로"),
    # 조건주문 — 감시 센서 불빛
    "ConditionalOrderDetailResponse.status=WATCHING": ("mine.sensors", "노란 불 — 감시 중"),
    "ConditionalOrderDetailResponse.status=PAUSED": ("mine.sensors", "회색 — 일시중지"),
    "ConditionalOrderDetailResponse.status=ORDERING": ("mine.sensors", "빨간 불 깜빡 — 조건 충족, 지시서 쓰는 중"),
    "ConditionalOrderDetailResponse.status=ORDERED": ("mine.sensors", "불 꺼지고 내 트럭이 줄에 선다"),
    "ConditionalOrderDetailResponse.status=COMPLETED": ("mine.sensors", "초록 도장 — 끝"),
    "ConditionalOrderDetailResponse.status=EXPIRED": ("mine.sensors", "먼지 낀 센서 — 만료"),
    "ConditionalOrderCondition.status=WATCHING": ("mine.sensors", "그 센서 노란 불"),
    "ConditionalOrderCondition.status=HOLDING": ("mine.sensors", "OTO 둘째 센서 — 첫 센서가 울리길 기다림(희미한 불)"),
    "ConditionalOrderCondition.status=PAUSED": ("mine.sensors", "그 센서 회색"),
    "ConditionalOrderCondition.status=ORDERING": ("mine.sensors", "그 센서 빨간 불 깜빡"),
    "ConditionalOrderCondition.status=ORDERED": ("mine.sensors", "그 센서 꺼짐 → 내 트럭"),
    "ConditionalOrderCondition.status=COMPLETED": ("mine.sensors", "그 센서 초록"),
    "ConditionalOrderCondition.status=EXPIRED": ("mine.sensors", "그 센서 먼지"),
    "ConditionalOrderCondition.status=CANCELED": ("mine.sensors", "OCO 반대편 센서 — 짝이 울려 자동으로 꺼짐(줄이 끊김)"),
    "ConditionalOrderCondition.type=STOP": ("mine.sensors", "가격판 기둥 눈금 센서"),
    "ConditionalOrderCondition.type=PROFIT_RATE": ("mine.sensors", "내 더미 옆 높이 센서"),
    "ConditionalOrderCreateRequest.type=SINGLE": ("mine.sensors", "센서 하나"),
    "ConditionalOrderCreateRequest.type=OCO": ("mine.sensors", "센서 둘을 잇는 줄"),
    "ConditionalOrderCreateRequest.type=OTO": ("mine.sensors", "센서 둘을 잇는 화살표"),
    # 유의사항 — 경고판·차단기·철거
    "StockWarning.warningType=OVERHEATED": ("plant.signs", "노란 경고판 — 단기과열"),
    "StockWarning.warningType=INVESTMENT_WARNING": ("plant.signs", "주황 경고판 — 투자경고"),
    "StockWarning.warningType=INVESTMENT_RISK": ("plant.signs", "빨간 테 경고판 — 투자위험"),
    "StockWarning.warningType=STOCK_WARRANTS": ("plant.signs", "입장권 부스 표지 — 신주인수권"),
    "StockWarning.warningType=VI_STATIC": ("plant.barrier", "차단기 내려감 + 경광등(정적 VI)"),
    "StockWarning.warningType=VI_DYNAMIC": ("plant.barrier", "차단기 내려감 + 경광등(동적 VI)"),
    "StockWarning.warningType=VI_STATIC_AND_DYNAMIC": ("plant.barrier", "차단기 내려감 + 경광등 둘"),
    "StockWarning.warningType=LIQUIDATION_TRADING": ("plant.demolish", "철거 예정 현수막"),
    # 종목 — 건물 종류·상태·시장
    "StockInfo.securityType=STOCK": ("plant.kind", "생산 공장"), "StockInfo.securityType=FOREIGN_STOCK": ("plant.kind", "해외 단지의 생산 공장"),
    "StockInfo.securityType=DEPOSITARY_RECEIPT": ("plant.kind", "해외 지사(본사는 바다 건너)"), "StockInfo.securityType=INFRASTRUCTURE_FUND": ("plant.kind", "발전소"),
    "StockInfo.securityType=REIT": ("plant.kind", "임대 창고"), "StockInfo.securityType=ETF": ("plant.kind", "조립 공장(여러 공장 부품을 담음)"),
    "StockInfo.securityType=FOREIGN_ETF": ("plant.kind", "해외 단지의 조립 공장"), "StockInfo.securityType=ETN": ("plant.kind", "증서 보관 창고"),
    "StockInfo.securityType=STOCK_WARRANTS": ("plant.kind", "입장권 부스"),
    "StockInfo.status=SCHEDULED": ("plant.status", "공사 가림막(상장 예정)"), "StockInfo.status=ACTIVE": ("plant.status", "가동"),
    "StockInfo.status=DELISTED": ("plant.status", "판자 친 폐공장"),
    "StockInfo.market=KOSPI": ("plant.stone", "코스피 깃발"), "StockInfo.market=KOSDAQ": ("plant.stone", "코스닥 깃발"),
    "StockInfo.market=NYSE": ("plant.stone", "NYSE 깃발"), "StockInfo.market=NASDAQ": ("plant.stone", "나스닥 깃발"), "StockInfo.market=AMEX": ("plant.stone", "AMEX 깃발"),
    "StockInfo.market=KR_ETC": ("plant.status", "국내 장외 — 뒷문 노점"), "StockInfo.market=US_ETC": ("plant.status", "미국 장외 — 뒷문 노점(시세판 꺼짐)"),
    # 거래내역 유형 — 장부 + 배달
    "TransactionType=BUY": ("hq.ledger", "매수 — 금 테 상자 들어옴"), "TransactionType=SELL": ("hq.ledger", "매도 — 금 테 상자 나감"),
    "TransactionType=DEPOSIT": ("hq.ledger", "현금 수송차가 금고로"), "TransactionType=WITHDRAWAL": ("hq.ledger", "현금 수송차가 금고에서 나감"),
    "TransactionType=DIVIDEND": ("hq.trophy", "금괴 배달 → 진열장(그 공장엔 동전)"), "TransactionType=INTEREST": ("hq.ledger", "이자 동전 몇 닢"),
    "TransactionType=FEE": ("hq.ledger", "관리비 고지서"), "TransactionType=EXCHANGE_IN": ("park.bridge", "다리를 건너 들어온 돈 수레"),
    "TransactionType=EXCHANGE_OUT": ("park.bridge", "다리를 건너 나간 돈 수레"),
    "TransactionType=SECURITIES_TRANSFER_IN": ("mine.transfer", "회색 이관 트럭이 상자를 싣고 옴"),
    "TransactionType=SECURITIES_TRANSFER_OUT": ("mine.transfer", "회색 이관 트럭이 상자를 가져감"),
    "AssetClass=STOCK": ("hq.ledger", "상자"), "AssetClass=BOND": ("hq.ledger", "채권 증서(공장 밖 — 장부에만)"), "AssetClass=OPTION": ("hq.ledger", "옵션 증서(장부에만)"),
    # 계좌 유형 — 금고실 칸
    "Account.accountType=BROKERAGE": ("hq.accounts", "종합매매 칸"), "Account.accountType=OVERSEAS_DERIVATIVES": ("hq.accounts", "해외파생 칸"),
    "Account.accountType=PENSION_SAVINGS": ("hq.accounts", "연금저축 칸"), "Account.accountType=RESHORING_INVESTMENT": ("hq.accounts", "RIA 칸"),
    # 통화·시장
    "Currency=KRW": ("park.bridge", "다리 이쪽 — 국내 단지 돈"), "Currency=USD": ("park.bridge", "다리 저쪽 — 미국 단지 돈"),
    "MarketCountry=KR": ("park.zone", "국내 단지"), "MarketCountry=US": ("park.zone", "미국 단지"),
    "ExchangeRateResponse.rateChangeType=UP": ("park.bridge", "요금판 빨간 화살표"), "ExchangeRateResponse.rateChangeType=DOWN": ("park.bridge", "요금판 파란 화살표"),
    "ExchangeRateResponse.rateChangeType=EQUAL": ("park.bridge", "요금판 화살표 없음"),
    "SectorChangeRate.duration=1d": ("plant.sector", "명찰 화살표(오늘)"),
}
# 나머지 상태값(같은 뜻의 되풀이·안쪽)은 묶음 규칙으로 — 상태 글은 토스 낱말 그대로
ENUM_GROUP = {
    "ConditionRequest": "mine.sensors", "ConditionalOrderCondition": "mine.sensors", "ConditionalOrderCreateRequest": "mine.sensors",
    "ConditionalOrderDetailResponse": "mine.sensors", "ConditionalOrderModifyRequest": "hq.desk", "ListedStock": "park.map",
    "OAuth2ErrorResponse": "hq.pass", "OAuth2TokenRequest": "hq.pass", "OAuth2TokenResponse": "hq.pass", "SectorChangeRate": "plant.sector",
}

# ── 토스 앱엔 있다고 알려졌지만 Open API 에는 없는 것(일반 증권 앱 개념 — 토스 앱 화면을 보고 적은 것이 아니다) ──
NOT_IN_API = [
    ("관심종목", "API 에 없음", "우리 쪽 목록으로 만들 수 있다 — 단지의 「견학 공장」(이웃 공장과 같은 꼴, 내 창고 없음). **사용자 결정 필요**"),
    ("뉴스·종목 토론", "API 에 없음", "안 한다. 공시는 DART(34단계)로 대신"),
    ("실시간 밀어주기(스트림)", "API 는 조회만", "지금처럼 짧은 주기로 묻는다(탭이 안 보이면 안 묻는다)"),
    ("차트 보조지표(이동평균 등)", "API 는 캔들만", "차트 프로그램 서버가 이미 계산한다 — 일지판에 얹을 수 있다(같은 값 한 벌)"),
    ("증권사 리포트·목표가", "API 에 없음", "안 한다(예측을 지어내지 않는다)"),
    ("자산 분석·수익 달력", "API 는 거래내역까지", "거래내역에서 계산 가능 — 사옥 장부 쪽"),
]

# ── 보기 설정 한 벌 — 사람마다·상황마다 다른 것(사용자 2026-12-17). 기본값만 설계가 정한다 ──
SETTINGS = [
    ("일지판 봉", "일", "1분 · 일(토스 캔들이 주는 둘) · 주(서버가 일봉을 묶음, 차트 프로그램과 같은 `resample`)", "생산 일지판"),
    ("일지판 길이", "30개", "20 · 30 · 60 · 120개(토스 한 번에 200개까지)", "생산 일지판"),
    ("일지판 보조선", "없음", "차트 프로그램 지표 목록(`GET /api/indicators`)에서 고름 — 계산은 서버", "생산 일지판"),
    ("단지 배치", "업종 구역 → 평가금액 순", "업종 구역 → 평가금액 · 수익률 · 이름 / 구역 없이 평가금액 순", "업종 구역 · 공장"),
    ("이웃 공장", "구역마다 시총 큰 셋", "끔 · 셋 · 다섯", "이웃 공장"),
    ("하루 기록판", "손님·외국인", "손님·외국인·로봇팔·빌린 상자·외상·대여·그림자 상자 중 골라 켜기", "공장 안 기록판들"),
    ("단지 게시판 탭", "시장 거래대금", "시장·토스 거래대금 · 시장·토스 거래량 · 오름 · 내림 · 투자자별 순매수/순매도", "단지 게시판"),
    ("하늘 지표", "코스피·나스닥", "토스 시장 지표 중 골라 단지마다 하나", "단지 하늘"),
    ("움직임", "보통", "보통 · 줄임(체결 박자만, 작업자 쉼)", "정문 통과 · 작업자"),
]

ZONES_ORDER = ["L0", "L1", "L2", "--"]


def key_parts(k: str) -> tuple[str, str]:
    a, _, b = k.partition(".")
    return a, b


def targets() -> dict[str, list[tuple[str, str]]]:
    """낱말 key → [(물건, 상태 글 또는 '')]. 빠지면 빈 목록."""
    out: dict[str, list[tuple[str, str]]] = {}
    for t in TERMS:
        k = t["key"]
        if t["kind"] == "endpoint":
            out[k] = [(o, "") for o in EP.get(k, [])]
        elif t["kind"] == "field":
            schema, _ = key_parts(k)
            objs = list(dict.fromkeys(SCHEMA.get(schema, []) + FIELD.get(k, [])))
            out[k] = [(o, "") for o in objs]
        else:
            if k in ENUM:
                out[k] = [ENUM[k]]
            else:
                base = k.split("=")[0].split(".")[0]
                o = ENUM_GROUP.get(base)
                out[k] = [(o, t["word"])] if o else []
    return out


def main() -> int:
    tg = targets()
    missing = [k for k, v in tg.items() if not v]
    unknown = sorted({o for v in tg.values() for o, _ in v} - set(O))
    unused = sorted(set(O) - {o for v in tg.values() for o, _ in v} - {"park.breaker", "plant.notice"})
    if missing or unknown or unused:
        print("빠진 낱말:", missing[:40], "\n모르는 물건:", unknown, "\n안 쓰인 물건:", unused)
        return 1
    by_obj: dict[str, list[str]] = collections.defaultdict(list)
    for k, v in tg.items():
        for o, _ in v:
            by_obj[o].append(k)
    # 관계는 개념(토스 기능 43개) 단위: 기능 하나가 물건 몇 개(1/다) × 그 물건이 기능 몇 개에서 오나(1/다)
    ep_of_obj: dict[str, set[str]] = collections.defaultdict(set)
    for e, objs in EP.items():
        for o in objs:
            ep_of_obj[o].add(e)
    rel = collections.Counter()
    rel_ex: dict[str, list[str]] = collections.defaultdict(list)
    for e, objs in EP.items():
        many_obj = len(objs) > 1
        many_ep = any(len(ep_of_obj[o]) > 1 for o in objs)
        r = {(False, False): "1:1", (True, False): "1:다", (False, True): "다:1", (True, True): "다:다"}[(many_obj, many_ep)]
        rel[r] += 1
        rel_ex[r].append(e)
    word = {t["key"]: t["word"] for t in TERMS}
    kind = {t["key"]: t["kind"] for t in TERMS}

    L = []
    w = L.append
    w("# 대응 설계 — 토스증권 Open API 개념 ↔ 공장 단지 물건\n")
    w("**원본은 `scripts/design_map.py`** — 이 문서는 그 스크립트가 만든다(손으로 고치지 말 것). 토스 명세 낱말 하나라도 물건에 안 이어지면 스크립트가 실패한다.\n")
    w("사용자(2026-12-17): \"우리는 내 계좌를 꾸민 거지, 토스증권 UI 속 개념들을 일대일·일대다·다대다 대응으로 나타낸 게 아니거든.\" → 대응 설계부터 다시. "
      "지금 공장 그림은 전제로 두지 않았다(코드는 그대로 — 같은 결이면 다시 쓴다).\n")
    w("## 0. 왜 다시 짰나\n")
    w("- 지금 낱말 대응표(`factory/toss_map.py`)는 **「이 낱말이 화면 어딘가에 나온다」** 까지다. 578 낱말 중 **194개가 라인을 누르면 뜨는 글 창 하나**(`talk.line`)에 몰려 있다 — 개념이 물건이 못 되고 글로 들어갔다.")
    w("- 지금 공장은 **계좌 한 화면(보유)** 을 키운 그림이다. 토스에서 사람이 오래 보는 **종목 화면(차트·호가·체결)** 과 **시장(순위·업종·지표)** 은 조각만 있다.")
    w("- 그래서 **화면 → 구역 → 물건 → 모양** 넷으로 짠다. 낱말이 아니라 **개념 하나 = 물건 하나**, 그 필드는 물건의 **모양 한 군데**.\n")
    w("## 1. 지킬 것\n")
    w("1. **출처는 토스 Open API 명세와 일반 증권 개념뿐.** 토스 앱 화면의 배치·그림을 보고 옮기지 않는다(CLAUDE.md — 우리 디자인).")
    w("2. **물건 하나 = 뜻 하나.** 한 물건에 뜻이 둘이면 사람이 하나로 읽는다. 움직임은 그 뜻의 물리와 맞아야 한다(줄이 쌓이면 = 기다리는 사람이 많다).")
    w("3. **하루 단위 숫자는 움직이지 않는다** — 기록판·장부에 날짜 도장. 살아 움직이는 건 실시간(체결·호가·주문 상태)뿐.")
    w("4. **추정은 늘 「추정」**(사고판 쪽 색·서킷브레이커), **없는 값은 그리지 않는다**(장외 현재가 0 = 시세 없음).")
    w("5. **보상·재촉·명령형 없음**, 색은 한국식(오름 빨강·내림 파랑), 통화는 더하지 않는다.")
    w("6. **주인 보유·계좌번호를 화면·문서·저장소에 내지 않는다.**\n")
    w("## 2. 화면 셋 — 토스의 큰 화면 하나 = 공장의 층 하나\n")
    w("| 층 | 이름 | 토스 쪽 | 물건 수 |\n|---|---|---|---|")
    for z in ZONES_ORDER:
        w(f"| {z} | {LEVELS[z][0]} | {LEVELS[z][1]} | {sum(1 for o in O.values() if o[0] == z)} |")
    w("\n**들어가는 길**: 단지 전경(L0)에서 공장을 누르면 그 공장 안(L1), 사옥을 누르면 사옥(L2). 공장 안에서 「내 몫」 부분은 가진 종목에만 붙는다.\n")
    w("## 3. 물건 — 구역별\n")
    w("지금: **있음** = 같은 뜻의 물건이 지금 공장에 있다 · **글** = 지금은 글 창에만 있다(물건으로 새로 만들 것) · **새** = 지금 없다\n")
    for z in ZONES_ORDER:
        w(f"### {z} {LEVELS[z][0]}\n")
        w("| 물건 | 토스 개념 | 모양 | 움직임·규칙 | 지금 | 이어진 낱말 |\n|---|---|---|---|---|---|")
        for oid, (zz, name, toss, shape, rule, now) in O.items():
            if zz == z:
                w(f"| **{name}** `{oid}` | {toss} | {shape} | {rule} | {now} | {len(by_obj[oid])} |")
        w("")
    w("## 4. 상태가 모양을 바꾸는 곳(상태값 → 모양)\n")
    w("| 토스 상태값 | 뜻(토스 말) | 물건 | 모양 |\n|---|---|---|---|")
    for k, v in tg.items():
        if kind[k] == "enum" and k in ENUM:
            o, how = v[0]
            w(f"| `{k}` | {word[k]} | {O[o][1]} | {how} |")
    w("\n## 5. 관계 — 1:1 · 1:다 · 다:1 · 다:다\n")
    w("개념 = 토스 기능 하나. 기능 하나가 물건 몇 개가 되나(1 / 다) × 그 물건이 기능 몇 개에서 오나(1 / 다). "
      "(낱말 단위로 세면 필드 여럿이 물건 하나의 모양 여러 군데로 가므로 거의 다 「다:1」이다 — 그게 맞다: 필드 = 모양 한 군데.)\n")
    w("| 관계 | 기능 수 | 기능 |\n|---|---|---|")
    for r in ("1:1", "1:다", "다:1", "다:다"):
        names = " · ".join(f"{word[e]}" for e in rel_ex[r])
        w(f"| {r} | {rel[r]} | {names} |")
    w("\n뜻: **1:1** 은 그 기능만의 물건(호가 = 정문 대기열). **1:다** 는 한 기능이 여러 물건으로 갈라짐(투자자별 매매동향 = 손님 기록판·외국인 칸·그림자 상자). "
      "**다:1** 은 여러 기능이 한 물건에 모임(랭킹 둘 = 게시판 하나). **다:다** 는 갈라지면서 모이기도 하는 것 — 종목 기본 정보 = 건물·종류·머릿돌·상태·사슬·철거, 그중 철거 표지는 유의사항에서도 온다. 주문·거래내역도 이 꼴.\n")
    w("\n**한 물건에 몰리는 곳**(낱말 많은 순 — 많을수록 그 물건 안을 더 나눠 그려야 한다):\n")
    for oid, ks in sorted(by_obj.items(), key=lambda kv: -len(kv[1]))[:10]:
        w(f"- {O[oid][1]} `{oid}` — {len(ks)}")
    w("\n## 6. 토스 기능 43개 → 물건\n")
    w("| 기능 | 토스 말 | 물건 |\n|---|---|---|")
    for t in TERMS:
        if t["kind"] == "endpoint":
            w(f"| `{t['key']}` | {t['word']} | {' · '.join(O[o][1] for o, _ in tg[t['key']])} |")
    w("\n## 7. 토스 앱엔 있지만 Open API 에 없는 것\n")
    w("| 개념 | API | 어떻게 |\n|---|---|---|")
    for a, b, c in NOT_IN_API:
        w(f"| {a} | {b} | {c} |")
    w("\n## 8. 토스 밖에서 더한 것\n")
    w("- 공문 게시판 `plant.notice` — DART 기업 행사 공시(34단계). 단지 전원 차단 `park.breaker` — 서킷브레이커 추정(31단계).\n")
    w("## 9. 지금 공장과 다른 점(요약)\n")
    now = collections.Counter(o[5].split("(")[0] for o in O.values())
    w(f"- 물건 {len(O)}개 중 지금 있음 {now['있음']} · 글로만 {now['글']} · 새로 {now['새']}.")
    w("- **새로 생기는 큰 셋**: ① 공장 **안**(L1) — 정문 대기열(호가 줄)·차단기(단일가·VI)·생산 일지판(차트)이 한 화면에. "
      "② 단지의 **업종 구역 + 이웃 공장** — 내 공장이 업종별로 서고, 안 가진 종목도 회색 실루엣으로 자리가 있다. ③ **환전 다리**(국내 ↔ 미국 단지).")
    w("- **글에서 물건으로**: 투자자별 동향·외국인 보유·프로그램·공매도·신용·대차·CFD 가 공장 안 기록판·창고·로봇팔이 된다(하루 단위라 움직이지 않음).\n")
    w("## 10. 정한 것과 남은 것(사용자, 2026-12-17)\n")
    w("1. **관심종목** — 사용자: \"내가 로그인한 토스증권 API 잖아, 관심종목 뜨잖아\". 공개 명세 최신판(1.2.32, 기능 43)을 다시 받아 봤지만 **관심종목 기능이 없다**"
      "(`watch` 는 조건주문 상태 WATCHING, `interest` 는 이자 거래뿐). 웹 로그인 화면의 관심종목은 토스 앱 안쪽 주소라 Open API 가 아니고, "
      "그걸 쓰는 건 앱을 뜯어 쓰는 일이라 하지 않는다(CLAUDE.md — 토스 앱 코드·그림 베끼지 않기). **정함**(사용자 \"그렇게 하는 게 좋을 것 같아\"): 우리 쪽 관심 목록(로컬) → 「견학 공장」 — 제 색 건물 + 견학 깃발, 내 마당(더미)·창고는 없다(없는 손익을 그리지 않는다).")
    w("2. **단지 배치** — 사용자: \"업종 구역별로 묶고 그 안에서 평가금액 순\" → 그대로. 구역 순서도 구역 안 평가금액 합이 큰 순, 국내·미국 단지는 따로(통화를 더하지 않으므로 합도 시장 안에서만).")
    w("3. **차트 기간** — 사용자: \"사람마다 보는 게 다르고 상황마다 바뀌니까 사용자가 설정할 수 있게, 이런 게 한두 가지가 아니라서\" → 아래 **보기 설정 한 벌**로 모은다. 기본값만 설계가 정한다.")
    w("4. **공장 크기** — 사용자: \"UI 가 어떻게 나오는지 보고 다듬을 부분\" → 목업은 모두 같은 크기로 그리고, 화면을 보며 정한다.\n")
    w("### 보기 설정 한 벌(사람마다·상황마다 다른 것)\n")
    w("설정은 **표 한 곳**에만 둔다(화면마다 따로 두면 같은 공장이 화면마다 다르게 보인다). 바꾸는 곳은 단지 입구 「보기 설정」 판 하나.\n")
    w("| 설정 | 기본값 | 고를 수 있는 것 | 이어진 물건 |\n|---|---|---|---|")
    for row in SETTINGS:
        w("| " + " | ".join(row) + " |")
    w("")
    w("## 부록 — 낱말 578개 전부\n")
    w("| 토스 낱말 | 뜻 | 갈래 | 물건 | 상태 모양 |\n|---|---|---|---|---|")
    for t in TERMS:
        k = t["key"]
        w(f"| `{k}` | {t['word'].replace('|', '/')} | {kind[k]} | {' · '.join(O[o][1] for o, _ in tg[k])} | {' / '.join(h for _, h in tg[k] if h).replace('|', '/')} |")
    OUT.write_text("\n".join(L) + "\n", encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)} — 낱말 {len(tg)} 전부 이어짐 · 물건 {len(O)} · 관계 {dict(rel)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
