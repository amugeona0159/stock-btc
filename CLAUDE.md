# market-lens

차트를 읽고 분석·예측하는 도구. Python(FastAPI + pandas) 분석 + React/TS 프론트.
구조는 `README.md`, 여기는 **고칠 때 지켜야 하는 것**만 적는다.

## 표는 한 벌만

- **지표 목록은 `indicators/catalog.py` 하나다.** 지표를 더할 때는 카테고리 파일에
  `@indicator(IndicatorSpec(...))` 로 스펙 한 벌 + 순수 함수 하나를 쓰는 게 전부다.
  프론트의 지표 패널은 `GET /api/indicators` 가 준 카탈로그로 스스로 만들어진다 —
  **화면에 지표 이름을 다시 적지 말 것.** 두 벌이 되는 순간 어긋나기 시작한다.
- 계산 함수는 입력과 **같은 길이**의 DataFrame 을 돌려주고, 열 이름은 스펙의 출력 key 와
  정확히 같아야 한다. `compute` 가 거기서 걸어 준다.
- 평활 방식(EMA·RMA 시드)은 `indicators/_math.py` 한 곳에서만 정한다. 어디선 첫 값으로,
  어디선 SMA 로 시드하면 같은 화면 안의 20EMA 두 개가 다르게 그려진다.
- 색은 스펙에 이름(`accent`/`up`/`down`/`warn`/`neutral`)으로 적는다. hex 를 파이썬에
  적지 말 것 — 실제 색이 되는 곳은 `web/src/theme.css` 의 토큰 한 벌이다.

## 리페인팅 — 제일 중요한 규칙

- **시그널 판정·백테스트·ML 라벨은 `closed_only()` 를 통과한 봉만 본다.** 미확정 봉을
  섞으면 장중에 떴다 사라지는 신호가 되고, 그 순간 백테스트 승률이 실전과 갈라진다.
  지표를 그리는 건 미확정 봉까지 해도 된다.
- 일목 선행스팬이 미래로 26봉 나가는 것은 정의상 정상이다. 후행스팬의 마지막 26봉이
  NaN 인 것도 정상이고, 그래서 시그널이 미래를 훔쳐보지 못한다. **그 NaN 을 메우지 말 것.**
- 백테스트는 **봉 i 의 판단으로 봉 i+1 의 시가에 체결한다.** 같은 봉 종가에 체결하면
  그 종가를 보고 판단한 셈이 된다.
- 스윙(`structure.find_swings`)은 오른쪽 n봉이 채워져야 확정한다. 이걸 당기면
  그 위에 그린 피보나치가 새로고침마다 자리를 옮긴다.
- 고쳤으면 `tests/test_signals.py` 의 `test_streaming_matches_batch` 와
  `test_signal_ignores_the_forming_bar` 를 반드시 돌릴 것. 여기가 깨지면
  지표가 틀린 것보다 나쁘다 — 숫자가 전부 거짓말이 된다.

## 나머지 규칙은 `.claude/rules/` 에 — 그 자리 파일을 건드릴 때 뜬다

2026-12-22 에 이 파일(1,055줄)을 나눴다. 지운 것은 없고 옮기기만 했다(사장님 지시 — 세션마다 통째로 붙어서).

- `.claude/rules/screen.md` — 화면 — 차트 프로그램 화면에서 지킬 것 (`web/**`)
- `.claude/rules/factory.md` — 투자 공장(#factory)·앱(#app)·토스 실계좌 주문 (`web/**`, `server/marketlens/factory/**`, `server/marketlens/api/factory.py`, `server/marketlens/api/setup.py`, `server/marketlens/sandbox/**`, `server/marketlens/providers/toss.py`, `docs/TOSS-*.md`, `docs/FACTORY.md`)
- `.claude/rules/phone-alerts.md` — 폰 앱·알림·보유 (`web/**`, `server/marketlens/alerts/**`, `server/marketlens/positions/**`, `server/marketlens/api/**`)
- `.claude/rules/data.md` — 데이터 — 캔들·장 마감·프로바이더·사건·종목 이름·배포 (`server/**`, `scripts/**`)
- `.claude/rules/learning.md` — 예측·학습·추천·검정 (`server/**`, `scripts/**`, `learning/**`)

## 일하는 방식 (Karpathy 4규칙, `docs/RESEARCH-TOOLS.md`)
- **가정을 밝힌다.** 해석이 둘이면 하나를 골라 계속하고, 둘 다 `docs/물어볼것.md` 에 적는다(아래).
- **작업 중에 묻고 기다리지 않는다**(2026-12-22 사용자). 물어볼 게 생기면 `docs/물어볼것.md` 에
  질문 · 고른 답 · 까닭 · 되돌리는 법을 적고 고른 답대로 계속한다.
- 보고 끝에는 **「물어볼것 N건」 한 줄만** 알린다. 사용자가 그 파일에 답을 달면 다음 작업 때 읽고 반영한다.
- **멈추고 묻는 것은 둘뿐이다** — 실제 돈이 움직이는 주문(주문 하나마다), 파일이나 데이터 삭제. push 는 묻지 않는다(아래 「git 규칙」).
- **「진행해」를 받으면 `docs/지시.md`(지시함, git 무시) 새 항목과 `docs/물어볼것.md` 의 답부터 읽고 한다.** 끝낸 항목 밑에 `반영함: 날짜 · 커밋`.
- **「오늘 그만」(지시함 항목)을 보면** 안전한 데서 끊기 → `docs/HANDOFF-COMPUTER3.md` 맨 위에 인계 글(오늘 한 일 3줄·하던 일과 어디까지·내일 맨 먼저 할 일·답 기다리는 질문 번호·남은 지시 항목) → 커밋·push(claude-config 도) → 반복 끄고 「오늘 마감」 한 줄. **다음 날 「진행해」** 면 pull → 인계 글 → 지시함의 반영함 없는 항목 → 물어볼것 새 답 순서로 이어 하고 5분 반복(`/loop 5m docs/지시.md 에 「반영함」이 안 달린 항목이 있으면 진행해. 없으면 docs/상태.md 맨 위 줄만 고치고 한 줄로 답해.`)을 다시 건다(자세히는 지시함 「늘 지킬 것」, 2026-12-23).
- **상태판 `docs/상태.md`(git 무시)**: 맨 위 한 줄 `시각 · 하는중|끝남|막힘|쉼 · 지금 하는 일 · 사장님 답 필요 N건` 을 시작·끝·막힘·긴 일 10분마다 바꿔 쓴다. 아래는 오늘 끝낸 일(시각 · 한 일 · 커밋) 최근 것 위로, 20줄 넘으면 오래된 것 지움. 보유 종목·금액·비밀값은 적지 않는다.
- **문제를 푸는 최소 코드만.** 요청 안 한 설정·추상화·일어날 수 없는 오류 처리를 만들지 않는다.
- **고칠 곳만 고친다.** 옆 코드·주석·서식을 손대지 않는다. 내가 만든 쓰레기(안 쓰는 import)만 치운다.
- **성공 기준을 먼저 정하고 검증될 때까지 돈다.** 이 저장소에서는 그게 `*check` 항목과 pytest 다.

## 컴퓨터를 느리게 하지 않는다 (2026-12-25 사장님: 「자꾸 컴퓨터 렉 먹거든?」)

사장님이 쓰는 컴퓨터에서 창 넷이 같이 돈다. **일의 빠르기보다 컴퓨터가 안 느려지는 것이 먼저다.**

- **무거운 것은 한 번에 하나.** 전체 시험·빌드·화면 검사·화면 찍기를 겹쳐 돌리지 않는다(`npm run allcheck` 는 차례로 돈다). 워커를 나누는 옵션은 2 까지.
- **서버 셋(8100·8000·5173)과 검사용 브라우저는 쓸 때만 켜고, 다 쓰면 그 자리에서 끈다.** 다음 일로 넘어갈 때도, 마감 때도 켜 두지 않는다. 「진행해」를 받으면 지난번 것이 남아 있는지부터 본다.
- **끄는 것은 내가 띄운 것만.** 명령줄의 폴더나 내가 연 포트로 확인한다. 다른 창의 것과 누구 것인지 모르는 것은 적기만 한다.
- **긴 일은 낮은 우선순위로** — 실행 뒤 `(Get-Process -Id …).PriorityClass='BelowNormal'`.
- 하룻밤 켜 두기 같은 오래 도는 점검은 사장님이 자리에 없을 때만.
- 만드는 중인 그림·영상·큰 임시 파일은 OneDrive 폴더(바탕 화면 포함)에 쓰지 않는다. git 이 무시하는 프로젝트 안 폴더에서 만들고 끝낸 것만 옮긴다.

## 검증

**문서에 `&&` 를 적지 말 것.** 이 프로젝트는 Windows PowerShell 5.1 에서 돌고,
거기서는 `&&` 가 문 구분 기호가 아니라 `올바른 문 구분 기호가 아닙니다` 로 죽는다.
이어 쓸 때는 `;` 를 쓴다. 실제로 README 의 `cd web && npm install` 이 그대로 붙여넣기
안 되는 명령이었다.

```bash
.venv/Scripts/python -m pytest server/tests -q      # 729개 — test_public_repo(공개 전 점검: .env 값·alerts/·토스 캡처·주인 보유 종목)·test_hostguard(쓰기 길 주소·출처) 포함
.venv/Scripts/python scripts/owner_private.py       # 주인 보유 목록을 alerts/owner-private.txt(git 무시)에 — 서버(8000) 떠 있을 때, 종목이 바뀌면 다시
.venv/Scripts/python scripts/daily.py --budget 2 --dry-run   # 승격 없이 한 바퀴
.venv/Scripts/python scripts/backfill.py --summary            # 되돌려 본 추천 성적
.venv/Scripts/python scripts/backfill.py --test               # 그 차이가 잡음과 갈리는지
.venv/Scripts/python scripts/screen.py --dry-run             # 추천 팩터 측정
cd web; npx tsc -b
cd web; npm run shot     # 가상 토스(8100) + TOSS_VIRTUAL 서버(8000) + vite(5173) — 가상이 아니면 멈춘다(그림이 커밋되므로)
cd web; npm run phone    # 360(탭 아홉 다)·네 폭 + 가로 모드에서 가로 넘침이 0 인지, 「보기: 차트 ▾」 메뉴가 화면 안·눌리는지
cd web; npm run viewcheck  # 차트 옆 공장 V1~V14 (V9 는 옛 공장과 함께 은퇴, V14 = 켜 둔 채 날짜가 넘어가면 추천 다시 읽기)
cd web; npm run appcheck   # 앱 화면 #app A1~A10 (아이폰 12 — A9 장 밖 체결이면 휴무라 안 쓴다, A10 프리마켓이면 「장이 닫혀 있다」라 안 쓴다)
cd web; npm run virtualcheck # 가상 토스(8100) + TOSS_VIRTUAL 서버로 주문 길 끝까지 V0~V14(매도·잔고 부족·판매 초과·수량 0·장 닫힘·두 번 누르기·기록·가상 빈 차트 안내 포함) — 가상이 아니면 첫 줄에서 멈춘다
cd web; npm run daycheck  # 하루 시계(지시 21-3) — 가상 토스 시계를 07:00·08:30·10:00·15:25·16:30·22:00·00:30·06:30(`at:HH:MM`)으로 옮기며 차트 탭 아홉·앱·공장을 열어 오류 0·빈 화면 0, 고장 둘(열쇠 틀림·서버 꺼짐)에서 「못 받」 말마다 까닭·할 일 — 가상이 아니면 멈춘다
cd web; npm run saycheck  # 화면 글 S1~S9 (say.ts — 흔들림·추천 첫 줄·조사·명령형 없음·봉 이름·기울기 말 낮춤·추천 날짜 시계, S9 = 낱말표 docs/WORDS.md 의 버린 말이 web/src 에 없음) — 서버 없이 바로
cd web; npm run plantcheck # 내 주식 공장 #factory P1~P63(P32 는 창 크기 일곱 — 360·320 폰 포함) (국내동·미국동 나누기·라인 상세 다가가기·견학 공장 포함, 호가 막대·결제 봉투·기송관·거래정지 사슬·장외 종목·공장 출입증 포함, 응답을 끼운다 — 라인=보유·맨 위 띠 합계·배당·금고·근무 단계·VI(전화)·상하한가·유의·끊김·숨김·폰·더미·체결 들고남·한국식 색·딱지·「?」 범례·지난번 본 뒤로·전광판 지수·넓은 공장 끌어 넘기기·장 단계 종(동 이름판)·대기 주문·조건주문·현금 금고·전광판 넘김·라인 상세·라인 창 주문(확인표 두 걸음)·사무실 새 종목 사기·조건주문(익절·손절)·창 크기별 스크롤 0·서킷브레이커 추정·꽉 찬 계좌의 공사 현장·넓은 화면 3배 + 옆으로·기업 행사 팻말·보기 설정·라인 자리 붙잡기·아래 줄 배치·환전 통로·창밖 날씨·하역장 트럭·사무실 서류함). 다른 엔진: BROWSER=firefox|webkit
```

`npm run shot` 은 실제로 질문을 던져 답이 뜰 때까지 기다린다. `chart-predict.png` 에서
예측 경로가 마지막 봉 **다음**부터 그려지는지, `chart-ichimoku.png` 에서 구름이 26봉
앞까지 뻗는지는 그림으로만 확인된다.

지표의 정답지를 다른 라이브러리에서 빌려오지 않는다 — 버전마다 값이 달라 무엇이 옳은지
모르게 된다. 손계산 고정값과, 정의상 참이어야 하는 성질(RSI∈[0,100], 볼린저 상단≥중단≥하단,
선행스팬 = 26봉 시프트)로 잡는다.

## git 규칙

- 한 단계 작업이 끝나면 main 에 병합한다. 브랜치에 오래 쌓아두지 않는다.
- **단계마다 커밋하고 바로 다음 단계로.** push 하려고 멈추지 않는다(2026-12-22 사장님: "내가 push하라고 안해주면 다음 진행사항 안하고 기다리는거잖아").
- **push 는 맡은 일을 쭉 끝낸 뒤 마지막에 한 번.** 그 전에 공개 전 점검 시험(`pytest server/tests/test_public_repo.py`)을 돌려 통과할 때만 올린다 —
  떨어지면 push 하지 않고 무엇이 걸렸는지 보고한다. 보유 목록(`alerts/owner-private.txt`)이 없으면 그 칸이 건너뛰어지므로 `scripts/owner_private.py` 로 먼저 만든다.
- force push 와 rebase 는 하지 않는다.
