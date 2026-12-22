/** 그림 범례 — 공장의 그림 하나 = 현실의 무엇 하나(`docs/RESEARCH-PLANT.md` 4장 대응표를 그대로).
 *  문단 대신 **장면과 같은 그림 조각 + 한 줄 뜻**. 그림은 같은 스프라이트 시트를 잘라 쓴다 — 두 벌을 두지 않는다. */
import { type ReactNode, useEffect, useRef } from "react";

import { ATLAS } from "./atlas.gen";

type Sheet = keyof typeof ATLAS;
export function Sprite({ sheet, frame, scale = 3, title }: { sheet: Sheet; frame: string; scale?: number; title?: string }) {
  const a = ATLAS[sheet];
  const i = Math.max(0, (a.frames as readonly string[]).indexOf(frame));
  return (
    <span className="plant-sprite" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} style={{
      width: a.frameWidth * scale, height: a.frameHeight * scale,
      backgroundImage: `url(/sprites/${sheet}.png)`,
      backgroundSize: `${a.frames.length * a.frameWidth * scale}px ${a.frameHeight * scale}px`,
      backgroundPosition: `${-i * a.frameWidth * scale}px 0`,
    }} />
  );
}

interface Row { pic: ReactNode; real: string; plant: string }
const S = (sheet: Sheet, frame: string, scale = 3) => <Sprite sheet={sheet} frame={frame} scale={scale} />;

/** 「?」 를 누르면 뜨는 창. Esc·바깥 누르기·× 로 닫는다. 열리면 닫기 단추에 초점, 닫히면 「?」 로 돌아간다(화면이 다시 그린다). */
export function Legend({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  // 초점은 열릴 때 한 번만 — onClose 는 부모가 그릴 때마다 새 함수라 deps 에 두면 5초마다 닫기 단추로 초점이 돌아가 스크롤이 맨 위로 튀었다.
  const closeFn = useRef(onClose);
  closeFn.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") closeFn.current(); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); back?.focus?.({ preventScroll: true }); };
  }, []);
  const groups: Array<{ title: string; rows: Row[] }> = [
    { title: "내 돈", rows: [
      { pic: S("p_machine", "up", 2), real: "종목을 가지고 있어요", plant: `그 종목의 생산 라인(평가금액 순, 국내 먼저). 창 크기에 맞춰 한 화면에 다 놓아요 — 2배로도 안 들어가면 공장이 옆으로 길어져 끌어서(휠·양 끝 화살도) 넘겨 봐요` },
      { pic: <span className="lg-bay" />, real: "다음에 라인이 들어설 자리", plant: "노란 테두리의 기초판(기계 앉을 앵커 볼트·벨트 받침만 박힌 자리) — 새 종목을 사면 여기에 라인이 들어서요. 빈 바닥이 넓어도 한 칸만(매수 대기 공사 현장이 있으면 그 다음 칸)" },
      { pic: <span className="lg-pile">{S("p_crate", "box")}{S("p_crate", "box")}<i className="lg-line" />{S("p_crate", "up")}</span>,
        real: "지금 가치", plant: "라인 끝 창고 선반에 쌓인 상자 높이 — 노란 원금선(6상자)까지가 투자원금, 선반 꼭대기(12상자)가 2배" },
      { pic: S("p_crate", "up"), real: "평가이익(투자원금 위)", plant: "원금선 위 빨간 띠 상자 — 한 상자 = 투자원금의 1/6" },
      { pic: S("p_crate", "ghost"), real: "평가손실(투자원금 아래)", plant: "원금선 아래 비어 있는 자리(파란 점선)" },
      { pic: <i className="plant-tag lg-inline" data-tag="in">+3주 매수</i>, real: "최근 30일에 더 사거나 판 것", plant: "명판 위 딱지(매수·매도 수량)" },
      { pic: S("p_coin", "coin", 4), real: "이 종목에서 받은 배당", plant: "기계 발치 동전, 배당 진열장의 금괴(하나 = ₩1,000 · $1, 통화 따로)" },
    ] },
    { title: "지금 시장", rows: [
      { pic: <span className="lg-pile">{S("p_gift", "up_s", 3)}{S("p_gift", "up_l", 3)}<i className="lg-arrow up">→</i></span>, real: "사는 쪽 체결 — 시장 전체, 값이 오르며 난 것(추정)", plant: "빨간 상자 — 기계에서 나와 벨트 → 선반 뒤 → 세로 벨트 → 하역장으로 가요. 내 매매가 아니라 시장 전체의 체결이라 내 더미에 안 들어가요(체결 하나엔 산 사람과 판 사람이 늘 같이 있어요). 작은 상자 = 평소 크기, 큰 상자 = 평소의 3배 넘게 큰 체결" },
      { pic: <span className="lg-pile">{S("p_gift", "down_s", 3)}{S("p_gift", "down_l", 3)}<i className="lg-arrow down">↓</i></span>, real: "파는 쪽 체결 — 시장 전체, 값이 내리며 난 것(추정)", plant: "파란 상자 — 빨간 상자와 같은 길(기계 → 하역장). 값이 그대로면 골판지 상자. 토스 체결엔 누가 먼저 붙었는지가 없어 직전 체결가와 견준 추정이에요" },
      { pic: <span className="lg-pile">{S("p_gift", "mbuy_l", 3)}{S("p_gift", "msell_l", 3)}</span>, real: "내 체결(내 토스 주문이 체결됨)", plant: "금 테 상자 — 내 매수 체결은 벨트를 타고 내 더미로 들어가고, 내 매도 체결은 내 더미에서 빠져 하역장으로 나가요(하역장에서도 금 테). 더미 높이는 계좌 값으로만 바뀌어요" },
      { pic: <span className="lg-screen up" />, real: "최근 체결가 흐름", plant: "기계 모니터의 선 — 빨강 오름, 파랑 내림(한국식)" },
      { pic: S("p_worker", "yellow_idle", 2), real: "평소보다 거래가 많아요(최근 15분)", plant: "작업자 수(1~3명)" },
      { pic: S("beacon", "b1", 4), real: "VI 발동 · 15분 사이 큰 움직임", plant: "경광등 — VI면 벨트가 멈춰요(비상 정지)" },
      { pic: <i className="plant-full lg-inline">만차</i>, real: "상한가·하한가 근처", plant: "벨트 끝 정체 — 더 들어갈(나갈) 자리가 없어요" },
      { pic: <span className="lg-tape" />, real: "투자경고·과열·정리매매", plant: "라인 아래 노란 안전 테이프" },
      { pic: S("p_machine", "up", 2), real: "큰 체결 한 번", plant: "기계가 쿵 흔들리고 먼지가 일어요 — 큰 상자가 나와요" },
      { pic: S("p_machine", "off", 2), real: "장 마감 · 장 밖에 체결이 없어요", plant: "꺼진 기계, 모두 닫히면 소등 — 시가·종가 단일가엔 켜진 채 벨트만 멈춰요" },
      { pic: <span className="lg-sign"><i /></span>, real: "시장(국내·미국)의 지금 장 단계와 대표 지수", plant: "시장 이름판 둘 — 위 벽에 「국내 주식 · 정규장」처럼 걸리고 대표 지수 등락을 같이 적어요. 불: 정규장 켜짐 · 단일가·장 전후 반만 · 쉬는 날 꺼짐" },
      { pic: <span className="lg-fx" />, real: "원화 ↔ 달러 환전(토스 환율·거래내역의 환전 받음)", plant: "국내 라인과 미국 라인 사이 환전 통로 — 입구 위 요금판이 토스 환율, 환전을 받으면 금 상자가 건널 길을 건너 받은 돈 쪽 라인으로 들어가요. 두 시장이 열로 갈리고 폭이 남을 때만 통로가 나고, 아니면 경계 벽기둥에 요금판만 걸려요" },
    ] },
    { title: "사무실", rows: [
      { pic: <span className="lg-sum">₩ $</span>, real: "시장별 총 수익률", plant: "맨 위 띠(국내 ₩ · 미국 $, 더하지 않아요 — 머리줄 ₩·$ 단추로 한 통화로 바꿔 볼 수 있어요(토스 환율)) — 수익률·손익·평가·오늘 변화·종목 수" },
      { pic: <span className="pc-under lg-inline"><span className="pc-sector"><b className="up">▲</b><em>반도체</em></span><i className="pc-rank">거래대금 3위</i></span>, real: "내 종목의 업종(토스 업종 분류)과 거래대금 순위", plant: "명판 아래 매단 철판 꼬리표 — 왼쪽 파란 칸은 업종 이름과 그 업종의 오늘 방향(▲ 빨강 오름 · ▼ 파랑 내림, 마우스를 올리면 %). 내 종목이 업종과 같이 움직이는지 견줘 봐요(ETF는 없음). 오른쪽 끝 회색 칸은 그 시장 전체 거래대금 순위(실시간 100위 안) — 사람이 많이 사고파는 라인" },
      { pic: S("p_lift", "w0", 2), real: "내 종목들에 체결이 몰림(시장에 사람이 많아요)", plant: "사무실 아래 출하 통로 — 아래 벨트로 내려온 체결 상자를 작업자가 나무 팔레트에 같은 색 종이 상자로 3열 × 2단 반듯이 쌓고, 다 차면 비닐 랩을 감아 지게차가 실어 가요. 상자가 몰리면 지게차가 둘·셋 와요. 지게차가 싣고 나갈 때만 하역 문 너머에 트럭이 와 서고(셔터가 다 올라가요), 팔레트 셋을 싣거나 내려오는 상자가 끊기면 뒷문을 닫고 떠나요 — 트럭이 자주 오가면 체결이 그만큼 몰린 것이에요. 내 잔고가 아니라 체결의 흐름이에요(잔고는 라인 더미)" },
      { pic: S("p_slip", "buy", 2), real: "내 체결 대기 주문과 조건주문(건수)", plant: "주문 데스크 왼쪽 서류함 — 위 칸에 체결 대기 주문이 건수만큼 꽂혀요(빨간 집게 = 매수, 파란 집게 = 매도 — 라인 앞 지시서와 같은 종이), 아래 칸 노란 집게는 조건주문. 칸마다 다섯 장까지 보이고 정확한 건수는 데스크 모니터에. 사무실을 누르면 정정·취소. 데스크가 없는 낮은 창에는 서류함도 없어요" },
      { pic: <span className="lg-notice"><i /><i /><i /></span>, real: "오늘 시장에서 눈에 띈 종목(토스 실시간 순위)", plant: "사무실 벽 코르크 게시판 — 쪽지 셋: 급등 1위 · 급락 1위(투자 유의 종목 뺌) · 외인 순매수 1위(국내, 미국은 거래대금 1위). 쪽지를 누르면 위 10. 내 종목과는 상관없는 시장 소식이에요" },
      { pic: <span className="lg-lamp"><i /></span>, real: "그 시장의 장이 열려 라인이 일하는 중", plant: "처마 펜던트 등(세로 벨트 위, 열마다 하나) — 그 열 시장의 라인이 일하면 켜지고, 다 쉬면 꺼져요(바닥이 푸르게 어두워지는 밤 줄기와 같은 때)" },
      { pic: <span className="lg-win"><i /></span>, real: "시장 지수의 오늘(국내 코스피 · 미국 지수)", plant: "창밖 하늘 — 위 벽 창은 그 아래 시장의 지수, 하역장 높은 창과 하역 문 너머 안마당은 지금 도는 시장의 지수. 맑음 · 흐림 · 비, 저녁 6시 ~ 아침 7시는 밤하늘. 시세가 없으면 흐린 회색(날씨를 지어내지 않아요)" },
      { pic: <span className="lg-tv"><i /></span>, real: "지금 도는 시장의 소식", plant: "가운데 전광판 — 위 줄은 지수(국내 코스피·코스닥, 미국 나스닥100·S&P 500 지수 ETF의 최근 선), 아래 줄은 흐르는 시세 띠: 다른 지수 → 거래대금 위 10 → 오늘 오른 업종 → 코스피 투자자별 순매수 → 달러 환율" },
      { pic: <span className="lg-sign"><i data-ring="" /></span>, real: "장 단계가 바뀜(개장·단일가·마감)", plant: "그 시장 이름판이 종처럼 흔들리고 위에 한 줄 알림" },
      { pic: S("p_phone", "phone", 4), real: "어느 라인이든 VI·경광등", plant: "사무실 가운데(전화 담당) 책상 전화가 따르릉 울려요(비상 연락)" },
      { pic: S("p_vault", "case", 1), real: "내 계좌 전체", plant: "아래 금고방(호두나무 판벽) — 배당 진열장·내 금고·현금 금고, 가구마다 같은 꼴 이름패(윗줄 이름·아랫줄 값). 벽 「내 계좌」 판 = 평가금액·투자원금·결제 대기·30일 입출금(원화·달러 칸 따로, 계좌번호 없음). 금고방을 누르면 수익과 입출금을 말해요" },
      { pic: S("p_coin", "coin", 4), real: "보는 사이 배당이 들어옴", plant: "동전이 배당 진열장으로 떨어져요 — 들어온 돈일 뿐, 축하는 없어요" },
      { pic: S("p_gold", "bar", 4), real: "이달 배당 · 올해 실현수익", plant: "가운데 글판 둘과 배당 진열장 — 금고방을 누르면 자세히" },
      { pic: <span className="lg-pile">{S("p_cash", "stack", 4)}{S("p_cash", "gain", 4)}{S("p_cash", "ghost", 4)}</span>, real: "계좌 전체 가치(토스 전체 수익률)", plant: "내 금고 진열장의 지폐 묶음 — 노란 선까지가 투자원금. 선 위 빨간 띠 묶음 = 평가이익, 선 아래 파란 점선 빈 묶음 = 평가손실(라인 선반 상자와 같은 말). 수익률 숫자는 진열장 위 탭" },
    ] },
    { title: "주문·현금", rows: [
      { pic: <span className="lg-book"><i /></span>, real: "호가 — 사려는 주문과 팔려는 주문이 줄 선 것(5호가 잔량)", plant: "명판 아랫단 막대 — 왼쪽 빨강 = 사려는 잔량, 오른쪽 파랑 = 팔려는 잔량 — 파는 쪽이 많으면 파랑이 길어요. 라인을 누르면 1호가 값과 잔량이 나와요" },
      { pic: <span className="lg-pile">{S("p_capsule", "krw", 3)}{S("p_capsule", "usd", 3)}</span>, real: "계좌에 돈이 드나듦(입금·출금·환전·이자·수수료·배당)", plant: "돈이 드나들 때만 현금 금고 옆에 기송관(은행과 이은 유리관)이 내려와요 — 들어온 돈은 캡슐이 내려와 금고로, 나간 돈은 금고에서 올라가요. 띠 노랑 = 원화, 초록 = 달러. 보는 사이 새로 생긴 것만 보내요" },
      { pic: S("p_envelope", "env", 3), real: "아직 결제 안 된 매매(국내 D+2)", plant: "현금 금고 문 아래 봉투 + 「결제 대기 n」 꼬리표 — 금고방을 누르면 결제일과 금액" },
      { pic: <span className="pc-halt lg-inline" data-halt="suspended">거래정지</span>, real: "거래정지·상장폐지(정리매매·장외·상장 예정은 꼬리표만)", plant: "벨트를 가로지르는 쇠사슬 + 노란 자물쇠, 작업자 없음, 명판 아래 꼬리표. 「장외」 = 정규 거래소 밖에서 거래되는 종목(상장폐지 뒤 옮겨 간 것 포함) — 토스가 시세를 안 주면 명판에 「시세 없음」, 더미는 비워요" },
      { pic: <span className="pc-halt lg-inline" data-halt="breaker">매매 정지(추정)</span>, real: "서킷브레이커(시장 전체 매매 일시 정지) — 토스가 따로 알려 주지 않아 지수·체결로 추정해요: 코스피·코스닥 −8%·−15%·−20%, 미국(S&P 500, SPY로 잼) −7%·−13%·−20%를 넘고 그 시장 대표 종목 체결이 2분 넘게 없을 때", plant: "그 시장 라인 전원이 내려가요 — 벨트 멈춤·작업자 없음·램프 꺼짐, 명판 아래 「매매 정지(추정)」, 위에 호박색 띠 간판(추정인 것을 밝혀요). 사이드카는 선물 시세가 없어 안 그려요" },
      { pic: <span className="lg-pile">{S("p_slip", "buy", 3)}{S("p_slip", "sell", 3)}</span>, real: "토스에 걸어 둔 대기 주문", plant: "지시서 — 매수는 기계 앞 빨간 집게, 매도는 선반 앞 파란 집게. 명판 위 「매수 대기·매도 대기」 딱지에 남은 수량" },
      { pic: S("p_sensor", "on", 4), real: "조건주문(감시 가격·목표 수익률)", plant: "선반 지붕 위 감시 센서 — 노란 불 감시 중, 회색 쉬는 중. 명판 위 「감시」 딱지" },
      { pic: <span className="pc-chips lg-inline" style={{ position: "static" }}><a data-chip="corp">유상증자 12/09</a></span>, real: "기업 행사 공시(증자·감자·액면분할·병합·회사분할·합병) — DART, 최근 90일, 국내 종목만",
        plant: "명판 위 공시 종이 팻말 — 행사 이름과 공시 날짜. 누르면 DART 원문(권리락·신주 상장 같은 일정은 원문에). 자회사 공시는 빼요" },
      { pic: S("p_site", "frame", 2), real: "아직 안 가진 종목에 건 매수 주문(체결 대기)", plant: "빈 자리의 라인 공사 현장 — 기계 자리에 철골 뼈대, 벨트 자리에 깔다 만 레일, 철골 더미와 주황·흰 바리케이드, 명판에 「매수 대기」. 그 종목 시장이 체결될 수 있는 단계면 작업자 셋이 망치질·용접·철골 나르기를 하고, 장이 닫혔으면 현장만 남아요(「매수 대기 · 장 닫힘」). 체결되면 그 자리에 라인이 서요. 주문을 취소하면 현장도 걷혀요" },
      { pic: S("p_strongbox", "box", 1), real: "지금 주문에 쓸 수 있는 현금", plant: "금고방 현금 금고 — 위 이름패 「주문 가능 현금」에 원화·달러를 따로 적어요(토스 매수 가능 금액, 미수 없이)" },
      { pic: S("p_bigmon", "on", 1), real: "장 단계·다음 바뀜, 대기·감시 주문", plant: "사무실 주문 데스크 큰 모니터 — 대기 주문·조건주문(감시) 건수. 장 단계·다음 바뀜은 시장 이름판에 마우스를 올리면 보여요. 장이 다 쉬면 꺼져요" },
      { pic: S("p_seated", "b", 3), real: "수수료율·환율·판매 가능 수량·수급", plant: "사무실을 누르면 수수료율·현금·환율, 라인을 누르면 판매 가능 수량과 하루 단위 동향(외국인·기관·개인, 공매도·프로그램·신용·대차 — 국내만)" },
    ] },
  ];
  return (
    <div className="plant-modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="plant-key" role="dialog" aria-modal="true" aria-labelledby="plant-key-title">
        <header>
          <h2 id="plant-key-title">그림 읽는 법</h2>
          <p>공장의 그림 하나 = 현실의 무엇 하나. 무엇이든 누르면 그 자리 사람이 실제 숫자로 말해요.</p>
          <button ref={closeRef} className="plant-key-close" onClick={onClose} aria-label="닫기"></button>
        </header>
        <div className="plant-key-groups">
          {groups.map((g) => (
            <div key={g.title} className="plant-key-group" data-group={g.title}>
              <h3>{g.title}</h3>
              <ul>
                {g.rows.map((r) => (
                  <li key={r.real}><span className="lg-pic">{r.pic}</span><span><b>{r.real}</b><span>{r.plant}</span></span></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
