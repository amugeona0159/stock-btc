/** 투자 공장 `#factory` — 21단계. 내 실제 토스 계좌를 앞에서 자른 공장으로 그린다(사용자가 처음 보여 준 '주식 공장' 그림의 구도).
 *
 *  자료: 계좌(`/account`: 보유·시장별 손익·배당·실현) · 바닥(`/floor`: 체결·VI·상하한가·유의·근무 단계) · 맥박(`/pulse`: 작업자·경광등)
 *  · 창밖(`/outside`: 지수 날씨). **읽기만 한다 — 주문은 내지 않는다**(사용자: "읽기부터, 주문은 나중에").
 *  탭이 안 보이면 묻지 않는다(`useVisible`). 서버 오류 글을 그대로 내지 않는다. 명령형 문장을 쓰지 않는다. 점수·보상을 만들지 않는다. */
import Phaser from "phaser";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";

import { factory, type BreakerRow } from "../api";
import type { FactoryOutside, FactoryPulse, OutsideIndex } from "../types";
import { outsideWords, shareNum, useVisible } from "../factory/words";
import { LineChart } from "./LineChart";
import { useWatch } from "./watch";
import { useView } from "./view";
import { scrollInPanel } from "../scrollInPanel";
import { ViewSettings } from "./ViewSettings";
import { type Bar, Talk, type TalkView } from "./Talk";
import { PendingOrders, type OrderTarget } from "../order/OrderPanel";
import TradeBox from "../order/TradeBox";
import { CondList } from "../order/CondPanel";
import NewBuy from "../order/NewBuy";
import { type Phase, PlantScene, type PlantState, type Tick, hatOf, pileOf } from "./PlantScene";
import { CARD, COL_W, LAND_MIN, PILE, type Plan, fitsLandscape, fitsPortrait, planOf, sectorRuns } from "./layout";
import { Legend } from "./Legend";
import { Away, useAway } from "./Away";
import { Setup } from "./Setup";
import { type RankBoard, type RankKind, RankWin } from "./RankWin";
import "./plant.css";

type Market = "kr" | "us";
export interface AccountItem {
  provider: string; symbol: string; name: string; market: Market; currency: "KRW" | "USD";
  quantity: number; last: number | null; avg: number | null; invested: number | null; value: number | null;
  pnl: number | null; pnlRate: number | null; daily: number | null; dailyRate: number | null;
  /** 견학 라인(⑥) — 내 계좌 종목이 아니라 이 브라우저 관심 목록에서 온 것. 수량·손익이 없다. */
  watch?: boolean;
  /** 세금·수수료 공제 후(토스 amountAfterCost·rateAfterCost) · 지금 팔면 낼 예상 세금·수수료(토스 cost). 26단계 7차. */
  valueAfter?: number | null; pnlAfter?: number | null; pnlRateAfter?: number | null; cost?: { commission: number | null; tax: number | null } | null;
}
interface MarketSum { currency: "KRW" | "USD"; invested: number | null; value: number | null; pnl: number | null; pnlRate: number | null; daily: number | null;
  valueAfter?: number | null; pnlAfter?: number | null; pnlRateAfter?: number | null }
export interface AccountView {
  available: boolean; reason?: string;
  /** "keys" = 키가 없다 → 처음 여는 사람에게 출입증 창(25단계)을 띄운다. */
  setup?: string;
  markets?: Partial<Record<Market, MarketSum>>;
  all?: { pnlRate: number | null; dailyRate: number | null; pnlRateAfter?: number | null };
  /** 토스 계좌 유형 낱말(종합매매·연금저축…) — 계좌번호는 안 온다. */
  accountType?: string;
  items?: AccountItem[];
  income?: { year: number; month: number; dividends: Record<string, number>; monthDividends: Record<string, number>;
    realized: Record<string, number>; partial: string[]; skipped?: string[]; truncated: boolean } | null;
  /** 토스가 준 모르는 시장(나라)의 종목 — 그리지 않고 밝힌다. */
  unknownMarkets?: string[]; unknownCount?: number;
  incomeLoading?: boolean;
  /** 종목마다 최근 30일 산·판 수량과 올해 받은 배당(`account.activity_of`). */
  activity?: Record<string, { bought: number; sold: number; lastTrade: string | null; dividends: Record<string, number> }>;
  /** 22단계(`factory/desk.py`) — 대기 주문·조건주문·주문 가능 현금·수수료율. 못 읽은 칸은 null. */
  orders?: Order[] | null;
  conditional?: Cond[] | null;
  /** 최근 7일 끝난 주문(토스 CLOSED — 체결 완료·취소 완료·거부·정정됨). */
  closed?: Order[] | null;
  cash?: Partial<Record<"KRW" | "USD", number>> | null;
  fees?: (Partial<Record<Market, number>> & { period?: Partial<Record<Market, [string | null, string | null]>> }) | null;
  /** 가상 토스(29단계, `sandbox/vtoss.py`)로 띄웠다 — 보유·현금·주문이 전부 가상 장부다. 화면이 늘 밝힌다. */
  virtual?: boolean;
}
export interface Order {
  symbol: string; name?: string | null; side: "buy" | "sell"; kind: "limit" | "market" | "loc"; price: number | null;
  quantity: number | null; filled: number; amount: number | null; currency: "KRW" | "USD"; status: string; at: string | null;
  /** 26단계 7차 — 주문 유효 조건(DAY·CLS·OPG) · 체결 결과(평균 체결가·총 체결 금액·수수료·세금·최종 체결 시간·결제 예정일). */
  /** 27단계 — 정정·취소 표지(서버만 토스 주문 번호로 되돌린다). */
  ref?: string | null;
  tif?: string | null; canceledAt?: string | null; exec?: { avg: number | null; amount: number | null; commission: number | null; tax: number | null; at: string | null; settle: string | null } | null;
}
interface CondLeg { kind: "price" | "rate"; side: "buy" | "sell"; trigger: number | null; rate: number | null; price: number | null; status: string }
export interface Cond { symbol: string; name?: string | null; market: Market | null; type: string; status: string; quantity: number | null; expire: string | null; legs: CondLeg[];
  orderType?: string | null; createdAt?: string | null; ref?: string | null }
interface Flow { date: string | null; foreigner: number | null; institution: number | null; individual?: number | null }
/** 서킷브레이커 추정(31단계) 말 — 일어난 일과 근거만, 명령형 없이. 토스가 알려 준 게 아니라는 것은 팻말 끝에 한 번. */
const NARROW: Record<string, string> = { "평가금액": "평가", "투자원금": "원금", "공제 후 평가": "공제 후", "30일 입·출금": "입·출금" };
const BREAK_NAME: Record<BreakerRow["key"], string> = { KOSPI: "코스피", KOSDAQ: "코스닥", SP500: "S&P 500(SPY 기준)" };
const BREAK_LINE: Record<BreakerRow["key"], number[]> = { KOSPI: [8, 15, 20], KOSDAQ: [8, 15, 20], SP500: [7, 13, 20] };
function breakWords(r: BreakerRow): string {
  const pct = `${(r.change ?? 0) < 0 ? "−" : "+"}${Math.abs(r.change ?? 0).toFixed(1)}%`;
  const line = `${r.level}단계 기준선 −${BREAK_LINE[r.key][r.level - 1]}%`, name = BREAK_NAME[r.key];
  const quiet = `대표 종목 체결이 ${Math.max(2, Math.floor((r.quietMs ?? 0) / 60_000))}분째 없어요`;
  if (r.state === "halt") return `매매 일시 정지 추정 — ${name} ${pct}(${line}), ${quiet}. 보통 ${r.haltMin}분 뒤 다시 열어요.`;
  if (r.state === "closed") return `오늘 장 끝 추정 — ${name} ${pct}(${line}), ${quiet}.`;
  return r.late ? `${name} ${pct} — ${line}을 넘었지만 이 시각엔 1·2단계가 걸리지 않아요.`
    : `${name} ${pct} — ${line}을 넘었어요. 체결은 계속 나고 있어요(정지가 풀렸거나 아직 안 걸렸어요).`;
}

/** 라인 명판의 로고 — 서버가 정한 13×13 도트 하나(`factory/logos.py`): 기본은 코드로 찍은 모노그램(동그라미 + 이름 첫 글자),
 *  손그림 회사 로고가 있으면 그것(35단계부터 기본 켬, `.env` `FACTORY_BRAND_LOGOS=0` 이면 끔). 토스 그림은 받지 않는다. 못 받으면 조용히 글자 배지로 내려간다.
 *  `v=2` 는 예전 7일 캐시를 한 번 비우려고 붙였다 — 이제 서버가 ETag 로 매번 확인하니 그림을 바꿔도 이 숫자를 올릴 필요 없다. */
/** 하루 기록 꼬리표 줄(⑤ 옆 판) — 누른 꼬리표의 한 줄만 보인다. 「더 보기」는 아래 접힌 표(자세히)를 연다. */
function DayTabs({ tabs }: { tabs: Array<[string, string]> }) {
  const [on, setOn] = useState(0);
  const k = Math.min(on, tabs.length - 1);
  return (
    <div className="ls-days">
      <div role="tablist" aria-label="하루 기록">
        {tabs.map(([w], i) => <button key={w} type="button" role="tab" aria-selected={i === k} data-on={i === k ? "1" : undefined} onClick={() => setOn(i)}>{w}</button>)}
        <button type="button" onClick={(e) => {
          // 판 안에서만 내린다 — scrollIntoView 는 넘침을 감춘 그림 무대까지 같이 밀어, 다가간 그림이 위로 밀려 글판과 엇갈렸다(실계좌).
          const t = e.currentTarget.closest<HTMLElement>(".talk"), d = t?.querySelector<HTMLDetailsElement>("details.talk-more");
          if (t && d) { d.open = true; scrollInPanel(d, "start"); }
        }}>더 보기</button>
      </div>
      <p>{tabs[k][1]}</p>
    </div>
  );
}
function Badge({ it, z }: { it: { provider: string; symbol: string; name: string }; z: number }) {
  const [failed, setFailed] = useState(false);
  const ch = it.name.replace(/^[^0-9A-Za-z가-힣]+/, "").slice(0, 1);
  if (failed) return <i className="pc-badge" aria-hidden="true"><span className="pc-ch">{ch}</span></i>;
  return (
    <i className="pc-badge" data-logo="auto" aria-hidden="true">
      <img className="pc-auto" src={`/api/factory/logo/${encodeURIComponent(it.symbol)}?name=${encodeURIComponent(it.name)}&v=2`} alt=""
        width={13 * z} height={13 * z} draggable={false} onError={() => setFailed(true)} />
    </i>
  );
}
/** 시장 소식(`factory/news.py`). */
interface MarketNews {
  ranks: Partial<Record<Market, Record<string, number>>>;
  sectors: Partial<Record<Market, Array<{ name: string; change: number }>>>;
  investors: Partial<Record<"KOSPI" | "KOSDAQ", (Flow & { at: string | null; otherCorporation?: number | null; breakdown?: Record<string, number> | null }) | null>>;
  fx: { pair: string; rate: number; change: "up" | "down" | "flat"; at: string | null; mid?: number | null; bp?: number | null } | null;
  /** 오늘 많이 오른·내린 종목(투자 유의 뺌, 장 전엔 비어 있다) · 외국인 순매수 위(국내). 23단계 게시판. */
  movers?: Partial<Record<Market, { up?: Mover[]; down?: Mover[]; at?: string | null }>>;
  /** 실시간 거래대금 위 10 — 전광판 시세 띠가 흘린다(23단계). */
  hot?: Partial<Record<Market, Array<{ symbol: string; name: string; change: number | null } & Sized>>>;
  foreign?: { at: string; top: Array<{ symbol: string; name: string; amount: number | null }>; sell?: Array<{ symbol: string; name: string; amount: number | null }> } | null;
}
/** 순위 한 줄(26단계 7차) — 거래량·거래대금·기준가·현재가(토스 RankingItem·RankingPrice). */
type Sized = { volume?: number | null; amount?: number | null; base?: number | null; last?: number | null };
type Mover = { symbol: string; name: string; change: number } & Sized;
/** 라인 하나(`/factory/stock`) — 팔 수 있는 수량 + 국내 종목 하루 단위 동향. */
interface StockDetail {
  sellable: number | null;
  trends: {
    flows: { day: Flow | null; today: Flow | null } | null;
    short: { date: string; rate: number } | null; program: { date: string; net: number } | null;
    credit: { date: string; rate: number } | null; lending: { date: string; balance: number } | null;
  } | null;
  card?: StockCard | null;
}
/** 토스 종목 카드(26단계 7차, `factory/stockcard.py`) — 대응표의 '아직' 이던 종목 낱말. */
type BSN = { buy: number | null; sell: number | null; net: number | null } | null;
type CreditD = { new: number | null; repaid: number | null; balance: number | null; rate: number | null; supply: number | null } | null;
interface StockCard {
  info: { english: string | null; type: string | null; common: boolean | null; listed: string | null; shares: number | null; leverage: number | null; nxt: boolean | null; nxtSuspended: boolean } | null;
  warnings: Array<{ code: string; exchange: string | null; from: string | null; to: string | null }>;
  investors: { date: string; who: Record<string, BSN>; breakdown: Record<string, BSN> | null;
    foreignHold: { qty: number | null; limit: number | null; rate: number | null } | null;
    cfd: { buy: number | null; buyRate: number | null; sell: number | null; sellRate: number | null } | null } | null;
  program: { date: string; arbitrage: BSN; nonArbitrage: BSN } | null;
  short: { date: string; volume: number | null; amount: number | null; volumeRate: number | null; amountRate: number | null } | null;
  credit: { date: string; margin: CreditD; stock: CreditD } | null;
  lending: { date: string; executed: number | null; repaid: number | null; balance: number | null; amount: number | null } | null;
  sector: { name: string | null; summary: string | null; rates: Array<{ d: string; rate: number }>; etfs: Array<{ symbol: string; name: string }>;
    me: { volume: number | null; amount: number | null; cap: number | null } | null; rank: number | null; count: number } | null;
}
const WARN_WORD: Record<string, string> = { LIQUIDATION_TRADING: "정리매매", OVERHEATED: "단기과열종목", INVESTMENT_WARNING: "투자경고종목", INVESTMENT_RISK: "투자위험종목",
  VI_STATIC_AND_DYNAMIC: "VI 정적+동적", VI_STATIC: "VI 정적", VI_DYNAMIC: "VI 동적", STOCK_WARRANTS: "신주인수권" };
const STATUS_WORD: Record<string, string> = { PENDING: "체결 대기", PENDING_CANCEL: "취소 대기", PENDING_REPLACE: "정정 대기", PARTIAL_FILLED: "부분 체결",
  FILLED: "체결 완료", CANCELED: "취소 완료", REJECTED: "거부됨", CANCEL_REJECTED: "취소 거부", REPLACE_REJECTED: "정정 거부", REPLACED: "정정됨" };
const TIF_WORD: Record<string, string> = { DAY: "당일", CLS: "장 마감 주문", OPG: "장 개시 주문" };
const COND_TYPE: Record<string, string> = { SINGLE: "한 조건", OCO: "OCO(둘 중 먼저 닿는 하나)", OTO: "OTO(앞 조건 체결 뒤 다음 조건)" };
const LEG_STATUS: Record<string, string> = { WATCHING: "감시 중", HOLDING: "앞 조건 체결 전 대기", PAUSED: "일시중지", ORDERING: "주문 생성 중", ORDERED: "주문 생성됨",
  COMPLETED: "완료", EXPIRED: "만료", CANCELED: "취소됨" };
const WHO_WORD: Record<string, string> = { individual: "개인", foreigner: "외국인", institution: "기관", otherCorporation: "기타법인" };
const INST_WORD: Record<string, string> = { financialInvestment: "금융투자", insurance: "보험", trust: "투신", privateEquityFund: "사모펀드", bank: "은행",
  otherFinancialInstitution: "기타금융", pensionFund: "연기금" };
const DUR_WORD: Record<string, string> = { "1d": "1일", "1w": "1주", "1mo": "1달", "3mo": "3달", "6mo": "6달", "1y": "1년" };
const n0 = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v).toLocaleString("ko-KR")}주`);
interface FloorLine {
  provider: string; symbol: string; phase?: Phase; active?: boolean; auction?: boolean; ticks?: Tick[];
  limit?: { near: "upper" | "lower" | null; upper?: string | number | null; lower?: string | number | null } | null; warnings?: Array<{ code: string; name: string | null }>; vi?: boolean; error?: string;
}
interface FloorView { lanes: FloorLine[]; phases: Record<string, { phase: Phase; next: { phase: Phase; at: number } | null }> }

const PHASE_WORDS: Record<Phase, string> = {
  pre: "프리마켓 — 체결이 난 종목만 움직임",
  open_auction: "시가 단일가 — 주문 접수 중, 체결 없음",
  regular: "정규장",
  close_auction: "종가 단일가 — 주문 접수 중, 체결 없음",
  after: "애프터마켓 — 체결이 난 종목만 움직임",
  day: "데이마켓(토스 주간거래) — 체결이 난 종목만 움직임",
  closed: "장 닫힘",
  holiday: "휴장일",
};
const MARKET_NAME: Record<Market, string> = { kr: "국내", us: "미국" };   // 토스 말 그대로(「국장·미장」은 줄임말이라 화면에 안 쓴다)
/** 창 넓이 → 정수 배율과 그 배율에서의 장면 넓이. **가진 종목 `n` 개가 한 화면에 다 들어가는 가장 큰 배율**을 고른다
 *  (사용자: "스크롤 없애고 … 한 화면에 전부"). 2배로도 다 안 들어가면 2배에서 창고를 나눈다. 넓은 배치가 들어가면 그것, 아니면 세운 배치(폰).
 *  배율은 정수만(docs/WORLD.md) — 1배는 글자가 안 읽혀 아주 좁은 창에서만. */
/** 한 화면에 꼭 넣는 라인 수 — 이보다 많으면 생산동을 옆으로 늘린다. */
const ONE_SCREEN = 15;
function fitOf(aw: number, ah: number, n: number): { zoom: number; w: number; h: number; ww: number } {
  let best: { zoom: number; w: number; h: number; ww: number } | null = null;
  // 한 화면이 기본 — 15개까지는 늘 다 들어가는 가장 큰 배율. 15개를 넘으면 첫 화면에 15개가 들어가는 배율로 두고 나머지는 옆으로(사용자 2026-12-17:
  //   "한 창에 들어가는 게 기본이고, 15칸 초과하면 좌우로"). 그 전의 「빈 구획 1/3 넘으면 큰 배율 + 옆으로」(33단계)는 이걸로 바꿨다.
  const want = Math.max(1, Math.min(n, ONE_SCREEN));
  for (let z = 6; z >= 2; z--) {
    const w = Math.floor(aw / z), h = Math.floor(ah / z);
    if (!(fitsLandscape(w, h) || fitsPortrait(w, h))) continue;
    best = { zoom: z, w, h, ww: w };
    const cap = planOf(0, { w, h }).cap;
    if (cap >= n) return best;
    if (cap >= want) break;
  }
  // 2배 세운 배치(368px)보다 좁은 폰(360·320) — 예전엔 맞는 배율이 없어 1배 가로 배치로 떨어져 글이 뭉개지고 금고방 글판이 겹쳤다(실계좌 2026-12-21).
  //   높이만 되면 2배로 두고 아래의 「옆으로 늘리기」 길을 탄다(아이폰 12 가 라인이 많을 때와 같은 길).
  if (!best && Math.floor(ah / 2) >= LAND_MIN.h) best = { zoom: 2, w: Math.floor(aw / 2), h: Math.floor(ah / 2), ww: Math.floor(aw / 2) };
  if (!best) return { zoom: 1, w: Math.floor(aw), h: Math.floor(ah), ww: Math.floor(aw) };
  // 2배로도 한 화면에 다 안 들어가면 — 창고를 탭으로 나누지 않고 생산동을 옆으로 늘린다(26단계 5차, 사용자: "15개 다 차면 … 손가락으로 넘기면
  //   그냥 넘어갈 수 있게, 화면이 큰거지. 2개가 아니라"). 높이는 창 그대로, 넓이 `ww` 만 라인 열(COL_W)씩 늘려 다 들어가는 첫 넓이. 왼쪽 끝(첫 라인)에서 시작해 밀어 본다.
  let ww = Math.max(best.w, LAND_MIN.w);
  while (planOf(0, { w: ww, h: best.h, view: best.w }).cap < n && ww < best.w + 40 * COL_W) ww += COL_W;
  return { ...best, ww };
}
/** 장면 위 글자 크기(26단계). 갈무리는 제 크기(7=8px·9=10px·11=12px·14=15px)의 정수배에서만 도트가 칸에 맞는다 — 4.6×배율×em 으로 두면
 *  5.9px·7.2px 같은 소수 크기가 되어 글자가 번진다. 글자 한 칸 `t` 를 배율에서 정하고(2·3배 → 1px, 4·5배 → 2px), 역할마다 그 칸으로 만들 수 있는
 *  크기 중 예전 크기에 가장 가까운 것을 고른다. 작은 글(수량·꼬리표·쪽지) < 보통 글(이름·값) 순서는 지킨다. 큰 수익률만 갈무리11 굵게. */
const GALMURI: [string, number][] = [["Galmuri7", 8], ["Galmuri9", 10], ["Galmuri11", 12], ["Galmuri14", 15]];
function typeOf(z: number): Record<string, string> {
  const t = Math.max(1, Math.floor(z / 2)), base = 4.6 * z;
  const pick = (target: number, above: number) => {
    const all = GALMURI.map(([f, n]) => ({ f, px: n * t })).filter((o) => o.px > above);
    return all.reduce((a, o) => (Math.abs(o.px - target) < Math.abs(a.px - target) ? o : a), all[0] ?? { f: "Galmuri14", px: 15 * t });
  };
  const s = pick(0.75 * base, 0), m = pick(0.95 * base, s.px);
  const fam = (f: string) => `"${f}", "Galmuri9", "Galmuri11", sans-serif`;
  return { "--fs-s": `${s.px}px`, "--ff-s": fam(s.f), "--fs-m": `${m.px}px`, "--ff-m": fam(m.f), "--fs-x": `${12 * Math.max(1, Math.round((1.45 * base) / 12))}px` };
}
/** 호가 막대 칸 수 — 명판 폭에서 양옆 4칸씩 뺀 것. */
const BOOK_U = CARD.w - 8;
/** 금괴 하나 = 올해 받은 배당 ₩1,000 · $1(통화마다 18개까지). 단위가 범례에 그대로 적힌다. */
const GOLD_UNIT = { krw: 1000, usd: 1 };

/** 라인 옆 동전 — 그 종목 올해 배당, 금괴와 같은 단위(₩1,000·$1)로 4개까지. */
const coinsOf = (v: number, cur: "KRW" | "USD") => Math.min(4, Math.ceil(Math.max(0, v) / (cur === "KRW" ? GOLD_UNIT.krw : GOLD_UNIT.usd)));
/** 보기 통화(머리줄 ₩·$ 단추, 사용자 요청 2026-12-15). "own" = 각자 통화. 토스 환율로 **환산만** 하고(≈ 표시는 뺐다 — 「≈₩145」가 무슨 뜻인지 헷갈렸다, 사용자 2026-12-15)
 *  원화·달러를 더하지는 않는다(금고·칠판은 그대로 통화별 두 칸). 그리기 직전에 PlantView 가 정한다. */
type ShowCur = "own" | "KRW" | "USD";
let SHOW: { cur: ShowCur; fx: number | null } = { cur: "own", fx: null };
const conv = (v: number | null | undefined, cur: string): { v: number; cur: "KRW" | "USD" } | null => {
  if (v == null || !Number.isFinite(v) || SHOW.cur === "own" || SHOW.cur === cur || !SHOW.fx || (cur !== "KRW" && cur !== "USD")) return null;
  return { v: cur === "USD" ? v * SHOW.fx : v / SHOW.fx, cur: SHOW.cur };
};
const money = (v: number | null | undefined, cur: "KRW" | "USD", sign = false) => {
  const c = conv(v, cur);
  return c ? money0(c.v, c.cur, sign) : money0(v, cur, sign);
};
const money0 = (v: number | null | undefined, cur: "KRW" | "USD", sign = false) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const s = sign ? (v > 0 ? "+" : v < 0 ? "−" : "") : v < 0 ? "−" : "";
  const a = Math.abs(v);
  if (cur !== "KRW" && cur !== "USD") return `${s}${cur} ${a.toLocaleString("en-US", { maximumFractionDigits: 4 })}`;   // 토스: "unknown enum 허용"
  return cur === "KRW" ? `${s}₩${Math.round(a).toLocaleString("ko-KR")}`
    : `${s}$${a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: a < 1 && a > 0 ? 4 : 2 })}`;
};
/** 비율 글 — 반올림이 뜻을 바꾸지 않게 자릿수를 늘린다: −99.98% 를 「−100.0%」(다 잃음)로, +0.04% 를 「+0.0%」(변화 없음)로 적지 않는다.
 *  실계좌에서 장외 종목(현재가 $0.0001, 실제 −99.98%)이 −100.0% 로 찍혀 원금이 0 이 된 것처럼 읽혔다(2026-12-17). */
const pctOf = (r: number, d: number) => {
  const a = Math.abs(r * 100);
  let k = d;
  while (k < 4 && ((a < 100 && Number(a.toFixed(k)) >= 100) || (a > 0 && Number(a.toFixed(k)) === 0))) k++;
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${a.toFixed(k)}%`;
};
const rate = (r: number | null | undefined) => (r == null ? "—" : pctOf(r, 2));
const tone = (r: number | null | undefined) => (r == null || r === 0 ? "flat" : r > 0 ? "up" : "down");
/** 명판용 짧은 돈 — ₩ 는 만 단위(₩123.4만), $ 는 그대로. 자세한 값은 누르면 반장이 말한다. */
const short = (v: number | null | undefined, cur: "KRW" | "USD") => {
  const c = conv(v, cur);
  return c ? short0(c.v, c.cur) : short0(v, cur);
};
const short0 = (v: number | null | undefined, cur: "KRW" | "USD") => {
  if (v == null || !Number.isFinite(v)) return "—";
  // 원화를 만 단위로 줄이듯 달러도 1,000 넘으면 센트를 뗀다 — 좁은 현황판에서 $2,190.00 이 칠판 밖으로 밀렸다.
  if (cur === "USD" && Math.abs(v) >= 1000) return `${v < 0 ? "−" : ""}$${Math.round(Math.abs(v)).toLocaleString("en-US")}`;
  if (cur === "USD" || Math.abs(v) < 1e4) return money0(v, cur);
  // 1억부터는 억·조 — 만으로만 적으면 123억이 「₩1,234,568만」이 되어 못 읽었다(큰 금액 점검).
  const big = Math.abs(v) >= 1e12 ? [1e12, "조"] as const : Math.abs(v) >= 1e8 ? [1e8, "억"] as const : null;
  if (big) { const x = Math.abs(v) / big[0]; return `${v < 0 ? "−" : ""}₩${x.toLocaleString("ko-KR", { maximumFractionDigits: x >= 100 ? 0 : 1 })}${big[1]}`; }
  const m = Math.abs(v) / 1e4;
  return `${v < 0 ? "−" : ""}₩${m.toLocaleString("ko-KR", { maximumFractionDigits: m >= 1000 ? 0 : 1 })}만`;
};
const rate1 = (r: number | null | undefined) => (r == null ? "—" : pctOf(r, 1));
/** 수량 — 명판(`brief`)은 소수 넷째 자리까지(소수점 매수 0.000321주 → 0.0003주), 말에서는 그대로. */
// 수량은 올려 적지 않는다(`shareNum`) — 명판(brief)은 유효숫자 셋, 말 창은 여섯.
const qty = (q: number, brief = false) => `${shareNum(q, brief ? 3 : 6)}주`;
/** 원화 큰 금액 — 조·억 단위(투자자별 매매대금). */
const won = (v: number | null | undefined, sign = true) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const s = sign ? (v > 0 ? "+" : v < 0 ? "−" : "") : "";
  const a = Math.abs(v);
  return a >= 1e12 ? `${s}${(a / 1e12).toFixed(2)}조` : a >= 1e8 ? `${s}${Math.round(a / 1e8).toLocaleString("ko-KR")}억` : `${s}${Math.round(a).toLocaleString("ko-KR")}원`;
};
const shares = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("ko-KR")}주`);
const pct = (r: number | null | undefined, d = 2) => (r == null ? "—" : `${(r * 100).toFixed(d)}%`);
const KIND_WORD: Record<Order["kind"], string> = { limit: "지정가", market: "시장가", loc: "장마감 지정가" };
const left = (o: Order) => Math.max(0, (o.quantity ?? 0) - (o.filled ?? 0));
/** 주문 한 줄 — "매수 지정가 3주 @₩70,000 (1주 체결)". */
const HALT_WORD: Record<string, string> = { suspended: "거래정지", delisted: "상장폐지", liquidation: "정리매매", otc: "장외", scheduled: "상장 예정" };
const orderWords = (o: Order) => `${o.side === "buy" ? "매수" : "매도"} ${KIND_WORD[o.kind]} ${o.amount != null && o.quantity == null ? money(o.amount, o.currency)
  : qty(left(o))}${o.price != null ? ` @${money(o.price, o.currency)}` : ""}${o.filled ? ` (${qty(o.filled)} 체결)` : ""}${o.status === "PENDING_CANCEL" ? " · 취소 접수 중" : o.status === "PENDING_REPLACE" ? " · 정정 접수 중" : ""}`;
const legWords = (l: CondLeg, cur: "KRW" | "USD") => `${l.kind === "rate" ? `수익률 ${l.rate != null ? `${l.rate > 0 ? "+" : ""}${l.rate}%` : "—"}` : `값 ${money(l.trigger, cur)}`}에 닿으면 ${l.side === "buy" ? "매수" : "매도"}${l.price != null ? `(${money(l.price, cur)})` : "(시장가)"}`;
const stampOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 전광판에 띄우는 지수 — 국장이 돌 땐 코스피·코스닥, 미장이 돌 땐 나스닥100·S&P 500(토스의 지수 ETF). 선은 첫째 것. */
const TV_INDEXES = [["KOSPI", "KOSDAQ"], ["NASDAQ", "SP500"]];
// 짧은 이름(동 이름판·전광판 꼬리표) — 머리줄 칩(PHASE_WORDS 앞부분)과 같은 토스 낱말로. 예전엔 이름판 「장 후」, 머리줄 「애프터마켓」으로 같은 단계를 달리 적었다(실계좌 2026-12-17).
const PHASE_SHORT: Record<string, string> = { pre: "프리마켓", open_auction: "시가 단일가", regular: "정규장", close_auction: "종가 단일가", after: "애프터마켓",
  day: "데이마켓", closed: "장 닫힘", holiday: "휴장일" };
const pileOfItem = (it: AccountItem) => pileOf(it.invested ? (it.value ?? 0) / it.invested : null);

/** 칸보다 긴 글(업종 딱지 「자동차부품」)은 말줄임 대신 전광판 띠처럼 그림 1칸씩 흘린다 — 안 넘치면 그대로 서 있다. */
function Marquee({ text }: { text: string }) {
  const fit = (el: HTMLElement | null) => {
    if (!el) return;
    const run = el.firstElementChild as HTMLElement, a = run.children[0] as HTMLElement, b = run.children[1] as HTMLElement;
    const over = a.offsetWidth > el.clientWidth + 1;
    el.toggleAttribute("data-over", over);
    if (!over) return;
    const u = parseFloat(getComputedStyle(el).getPropertyValue("--u")) || 2;
    const n = Math.max(1, Math.round((b.offsetLeft - a.offsetLeft) / u));
    run.style.setProperty("--n", String(n));
    run.style.animationDuration = `${(n * 0.09).toFixed(2)}s`;
  };
  return <span className="mq" ref={fit} title={text}><span className="mq-run"><span>{text}</span><span aria-hidden="true">{text}</span></span></span>;
}

/** 주기 요청 한 벌 — 안 보이면 멈춘다. 앞 요청이 끝나고 `ms` 뒤에 다음을 묻는다(종목이 많아 한 번이 길어져도 겹쳐 쌓이지 않게). */
function usePoll<T>(fn: (() => Promise<T>) | null, ms: number, deps: unknown[]): [T | null, boolean] {
  const visible = useVisible();
  const [v, setV] = useState<T | null>(null);
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (!visible || !fn) return;
    let alive = true;
    let id = 0;
    const pull = () => fn().then((r) => { if (alive) { setV(r); setDown(false); } }).catch(() => alive && setDown(true))
      .finally(() => { if (alive) id = window.setTimeout(pull, ms); });
    pull();
    return () => { alive = false; window.clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, ...deps]);
  return [v, down];
}

export default function PlantView() {
  const [again, setAgain] = useState(0);   // 출입증 창에서 키를 바꾸면 계좌를 바로 다시 읽는다
  const [account, accDown] = usePoll<AccountView>(() => factory.account<AccountView>(), 20_000, [again]);
  const all = useMemo(() => account?.items ?? [], [account]);
  // 업종 — 창고 탭과 상관없이 가진 종목 전부로 한 번에(하루 묵힘). 30초마다 다시 물어 다 찾은 것을 받는다.
  const allPairs = all.filter((i) => i.provider === "toss_kr" || i.provider === "toss_us").map((i) => ({ provider: i.provider, symbol: i.symbol }));
  const allSig = allPairs.map((p) => `${p.provider}:${p.symbol}`).join(",");
  const [sectorView] = usePoll(allPairs.length ? () => factory.sectors(allPairs) : null, 30_000, [allSig]);
  // ⑥ 견학 공장 — 관심 목록(이 브라우저) 중 안 가진 것만 견학 라인으로 붙인다. 라인 순서는 시장끼리 먼저 모으고(③ 국내동 | 미국동),
  //   그 안은 보기 설정의 「라인 배치」(`view.ts`): 기본은 업종 구역(구역 평가금액 합이 큰 구역부터) → 구역 안 평가금액. 업종 모름은 끝, 견학 라인은 맨 끝.
  const tour = useWatch();
  const [pref] = useView();
  const orderRef = useRef<{ sig: string; keys: string[] }>({ sig: "", keys: [] });
  const [viewOpen, setViewOpen] = useState(false);
  const lineAll = useMemo(() => {
    const held = new Set(all.map((i) => `${i.provider}:${i.symbol}`));
    const extra: AccountItem[] = account?.available ? tour.list.filter((w) => !held.has(`${w.provider}:${w.symbol}`)).map((w) => ({
      provider: w.provider, symbol: w.symbol, name: w.name, market: w.provider === "toss_kr" ? "kr" : "us", currency: w.provider === "toss_kr" ? "KRW" : "USD",
      quantity: 0, last: null, avg: null, invested: null, value: null, pnl: null, pnlRate: null, daily: null, dailyRate: null, watch: true })) : [];
    const rank = (i: AccountItem) => (i.market === "us" ? 1 : 0);
    const o = pref.order, val = (i: AccountItem) => i.value ?? -Infinity;
    const secOf = (i: AccountItem) => (o.startsWith("sector") ? sectorView?.sectors?.[i.symbol]?.name ?? null : null);
    const zone = new Map<string, number>();   // 시장·업종 → 구역 평가금액 합
    for (const i of all) { const z = `${i.market}:${secOf(i)}`; zone.set(z, (zone.get(z) ?? 0) + (i.value ?? 0)); }
    const zv = (i: AccountItem) => (secOf(i) == null ? -Infinity : zone.get(`${i.market}:${secOf(i)}`) ?? 0);
    const inner = (a: AccountItem, b: AccountItem) => o === "sector-rate" ? (b.pnlRate ?? -Infinity) - (a.pnlRate ?? -Infinity)
      : o === "sector-name" ? a.name.localeCompare(b.name, "ko") : val(b) - val(a);
    const list = [...all, ...extra];
    const keyOf = (i: AccountItem) => `${i.provider}:${i.symbol}`;
    // 자리는 종목 구성·배치 설정·업종이 바뀔 때만 다시 정한다. 평가금액·수익률은 20초마다 바뀌어서 그때마다 정렬하면
    //   값이 비슷한 두 라인이 자리를 계속 맞바꾼다(라인이 춤추면 그림이 읽히지 않는다). 값은 늘 새것, 순서만 붙잡아 둔다.
    const sig = `${o}|${list.map((i) => `${keyOf(i)}/${secOf(i) ?? ""}/${i.watch ? 1 : 0}`).sort().join(",")}`;
    if (orderRef.current.sig !== sig) {
      orderRef.current = { sig, keys: list.map((it, k) => ({ it, k })).sort((a, b) => rank(a.it) - rank(b.it) || Number(!!a.it.watch) - Number(!!b.it.watch)
        || (o === "toss" || a.it.watch ? 0 : (o === "value" ? 0 : zv(b.it) - zv(a.it) || (secOf(a.it) ?? "").localeCompare(secOf(b.it) ?? "", "ko")) || inner(a.it, b.it))
        || a.k - b.k).map((x) => keyOf(x.it)) };
    }
    const by = new Map(list.map((i) => [keyOf(i), i]));
    return orderRef.current.keys.map((k) => by.get(k)!).filter(Boolean);
  }, [all, tour.list, account?.available, pref.order, sectorView]);
  // 창 넓이 → 배율·장면 넓이·한 창고 라인 수(창 크기를 바꾸면 다시 잰다)
  const room = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: window.innerWidth - 8, h: window.innerHeight - 50 });
  useEffect(() => {
    const el = room.current!;
    const measure = () => {
      const b = { w: el.clientWidth - 4, h: el.clientHeight - 4 };
      setBox((o) => (o.w === b.w && o.h === b.h ? o : b));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  // 라인 공사 현장(30단계)도 빈 구획이 있어야 선다 — 가진 종목만 세면 구획이 꽉 찬 계좌에서 공사 현장이 말없이 빠졌다(실계좌 확인 2026-12-17).
  //   그래서 배율·생산동 넓이를 고를 때 공사 현장 수까지 센다. 현장은 첫 창고에만 서므로 쪽을 나눌 때(MAX_LINES)는 그대로 가진 종목만.
  const siteCount = useMemo(() => {
    const held = new Set(all.map((i) => i.symbol));
    return new Set((account?.orders ?? []).filter((o) => o.side === "buy" && !held.has(o.symbol)).map((o) => o.symbol)).size;
  }, [account?.orders, all]);
  const fit = useMemo(() => fitOf(box.w, box.h, lineAll.length + siteCount), [box.w, box.h, lineAll.length, siteCount]);
  const MAX_LINES = Math.max(1, planOf(0, { w: fit.ww, h: fit.h, view: fit.ww > fit.w ? fit.w : undefined }).cap);
  const pages = Math.max(1, Math.ceil(lineAll.length / MAX_LINES));
  const [page, setPage] = useState(0);
  const pg = Math.min(page, pages - 1);
  const items = useMemo(() => lineAll.slice(pg * MAX_LINES, pg * MAX_LINES + MAX_LINES), [lineAll, pg]);
  const pairs = useMemo(() => items.map((i) => ({ provider: i.provider, symbol: i.symbol })), [items]);
  const sig = pairs.map((p) => `${p.provider}:${p.symbol}`).join(",");
  // 라인 공사(30단계)는 안 가진 종목의 시장 단계도 본다 — 바닥(`/floor`)은 가진 종목의 시장만 답하므로, 빠진 시장은 장 운영 정보로 채운다.
  const extra = useMemo(() => {
    const held = new Set(items.map((i) => (i.market === "kr" ? "kr" : "us")));
    const want = new Set((account?.orders ?? []).filter((o) => o.side === "buy" && !all.some((i) => i.symbol === o.symbol)).map((o) => (o.currency === "KRW" ? "kr" : "us")));
    return (["kr", "us"] as const).filter((m) => want.has(m) && !held.has(m));
  }, [items, all, account?.orders]);
  const [floor, floorDown] = usePoll<FloorView>(() => (pairs.length
    ? Promise.all([factory.floor<FloorView>(pairs, false), extra.length ? factory.phase<{ phases: FloorView["phases"] }>([...extra]) : null])
      .then(([f, p]) => (p ? { ...f, phases: { ...p.phases, ...f.phases } } : f))
    : factory.phase<{ phases: FloorView["phases"] }>(["kr", "us"]).then((p) => ({ lanes: [], phases: p.phases }))), 3_000, [sig, extra.join(",")]);
  const [pulse] = usePoll<{ pulse: FactoryPulse[] }>(pairs.length ? () => factory.pulse(pairs) : null, 30_000, [sig]);
  const [news] = usePoll<MarketNews>(() => factory.market<MarketNews>(), 60_000, []);
  // 처음 열었을 때만 한 줄(지시 20-2, 물어볼것 16) — 처음 5초엔 「도트 공장 게임」으로만 보였다. 아무 데나 누르면 사라지고 다시 안 뜬다.
  // 끄는 자리: 이 줄의 초깃값을 false 로(또는 localStorage "plant-first-seen"=1).
  const [firstHint, setFirstHint] = useState(() => localStorage.getItem("plant-first-seen") !== "1");
  useEffect(() => {
    if (!firstHint) return;
    const off = () => { localStorage.setItem("plant-first-seen", "1"); setFirstHint(false); };
    window.addEventListener("pointerdown", off, { once: true });
    return () => window.removeEventListener("pointerdown", off);
  }, [firstHint]);
  const [showCur, setShowCur] = useState<ShowCur>(() => { const v = localStorage.getItem("plant-cur"); return v === "KRW" || v === "USD" ? v : "own"; });
  SHOW = { cur: showCur, fx: news?.fx?.rate ?? null };   // 이 그리기에서 money()·short() 가 쓴다
  const nextCur = () => setShowCur((c) => { const n: ShowCur = c === "own" ? "KRW" : c === "KRW" ? "USD" : "own"; localStorage.setItem("plant-cur", n); return n; });
  // 기업 행사(34단계) — 하루 묵힌 DART 공시라 자주 물을 것 없다. 다 훑기 전(ready false)엔 업종처럼 30초 뒤 다시.
  const krPairs = allPairs.filter((p) => p.provider === "toss_kr");
  const [corpView] = usePoll(krPairs.length ? () => factory.corpEvents(krPairs) : null, 60_000, [allSig]);
  // 호가 잔량(24단계) — 공장에 선 토스 종목, 5초마다. 장이 닫혀도 마지막 호가가 남아 있다(라인이 꺼져 있으면 흐리게).
  const tossPairs = pairs.filter((p) => p.provider === "toss_kr" || p.provider === "toss_us");
  const [bookView] = usePoll(tossPairs.length ? () => factory.book(tossPairs) : null, 5_000, [sig]);
  // 돈 길(24단계) — 결제 대기·입출금·환전·이자·수수료·배당·입출고. 거래내역 첫 쪽 1분 묵힘.
  // 상장 상태(24단계) — 거래정지·정리매매·상장폐지. 10분마다(서버도 10분 묵힘).
  const [standView] = usePoll(allPairs.length ? () => factory.standing(allPairs) : null, 600_000, [allSig]);
  const haltOf = (sym: string) => standView?.standing?.[sym]?.kind ?? null;
  /** 장외 종목인데 토스가 현재가를 0 으로 준다 — 시세를 모르는 것이지 값이 0 인 게 아니다(실제 계좌에서 확인한 일). */
  /** 토스가 현재가를 0(또는 비움)으로 준다 — 장외·상장 예정·오래 멈춘 종목. 시세를 모르는 것이지 값이 0 인 게 아니다.
   *  가진 수량이 있고 산 값이 있을 때만(빈 줄을 시세 없음으로 그리지 않는다). */
  const blind = (it: AccountItem) => !it.last && (it.quantity ?? 0) > 0;
  /** 견학 라인의 지금 값 — 바닥(`/floor`)의 마지막 체결 값. 없으면 모름(지어내지 않는다). */
  const lastOf = (it: AccountItem) => { const t = [...(lineOf(it)?.ticks ?? [])].reverse().find((x) => x.price != null); return t ? Number(t.price) : null; };
  /** 상장 상태 꼬리표 낱말 — 장외 중 국내(KR_ETC)는 무엇인지 명세에 없어 '기타 시장'(코넥스일 수도 있어 '장외'라 하면 틀릴 수 있다). */
  const haltWord = (sym: string) => { const st = standView?.standing?.[sym]; return !st ? null : st.kind === "otc" && st.market === "KR_ETC" ? "기타 시장" : HALT_WORD[st.kind]; };
  // 내 체결(26단계 8차) — 토스 주문(진행 중 + 최근 끝난 것)의 체결 수량이 보는 사이 늘면 그 종목 라인에 금 테 상자 하나.
  // 주문 번호는 안 받는다 — 종목·방향·주문 시각·가격으로 같은 주문을 알아본다. 처음 읽은 것은 '이미 있던 것'.
  const fillSeen = useRef<Map<string, number> | null>(null);
  const [fills, setFills] = useState<Record<string, Array<{ id: number; side: "buy" | "sell" }>>>({});
  const fillN = useRef(0);
  useEffect(() => {
    if (!account?.orders && !account?.closed) return;
    const all = [...(account.orders ?? []), ...(account.closed ?? [])];
    const keyOf = (o: Order) => `${o.symbol}|${o.side}|${o.at ?? ""}|${o.price ?? ""}|${o.quantity ?? o.amount ?? ""}`;
    if (!fillSeen.current) { fillSeen.current = new Map(all.map((o) => [keyOf(o), o.filled])); return; }
    const fresh: Array<{ symbol: string; side: "buy" | "sell" }> = [];
    for (const o of all) {
      const k = keyOf(o), was = fillSeen.current.get(k) ?? 0;
      if (o.filled > was) fresh.push({ symbol: o.symbol, side: o.side });
      fillSeen.current.set(k, Math.max(was, o.filled));
    }
    if (fresh.length) setFills((m) => {
      const n = { ...m };
      for (const f of fresh) n[f.symbol] = [...(n[f.symbol] ?? []), { id: ++fillN.current, side: f.side }].slice(-4);
      return n;
    });
  }, [account?.orders, account?.closed]);
  const [flowView] = usePoll(() => factory.flows(), 60_000, []);
  const flows = flowView?.flows ?? null;
  // 처음 읽은 내역은 '이미 있던 것' — 그다음부터 새로 생긴 것만 기송관 캡슐로 보낸다.
  const seenFlow = useRef<Set<string> | null>(null);
  const [post, setPost] = useState<Array<{ id: number; dir: 1 | -1; cur: "krw" | "usd"; fx?: boolean }>>([]);
  useEffect(() => {
    if (!flows) return;
    const cash = flows.last.filter((e) => !e.kind.startsWith("securities"));
    if (!seenFlow.current) { seenFlow.current = new Set(flows.last.map((e) => e.id)); return; }
    const fresh = cash.filter((e) => !seenFlow.current!.has(e.id)).reverse();   // 오래된 것부터 차례로
    flows.last.forEach((e) => seenFlow.current!.add(e.id));
    if (fresh.length) setPost((p) => [...p, ...fresh.map((e, k) => ({ id: (p.at(-1)?.id ?? 0) + k + 1, dir: e.dir, cur: e.currency === "USD" ? "usd" as const : "krw" as const, fx: e.kind === "exchangeIn" }))].slice(-8));
  }, [flows]);
  const [outside] = usePoll<FactoryOutside>(() => factory.outside(pairs, ["kr", "us"], TV_INDEXES.flat()), 60_000, [sig]);
  // 서킷브레이커 추정(31단계) — 국내 라인은 그 종목이 상장된 시장의 지수, 미국 라인은 S&P 500(모든 거래소가 같이 멈춘다).
  const [breakView] = usePoll(items.length ? () => factory.breaker() : null, 30_000, [sig]);
  const breakOf = (it: AccountItem): BreakerRow | null => {
    const key = it.market === "us" ? "SP500" : outside?.items?.[`${it.provider}:${it.symbol}`]?.index;
    const r = key ? breakView?.breaker?.[key] : null;
    return r && r.state !== "none" ? r : null;
  };
  const powerOff = (it: AccountItem) => { const st = breakOf(it)?.state; return st === "halt" || st === "closed"; };

  const lineOf = (it: AccountItem) => floor?.lanes.find((x) => x.provider === it.provider && x.symbol === it.symbol && !x.error);
  const pulseOf = (it: AccountItem) => pulse?.pulse.find((x) => x.provider === it.provider && x.symbol === it.symbol && !x.error);
  const phaseOf = (m: Market) => floor?.phases?.[m];
  // 대표 지수 = 지금 장이 돌고 있는 쪽 시장 지수(둘 다 닫혔으면 국장).
  const busy = (m: Market) => { const p = phaseOf(m)?.phase; return !!p && p !== "closed" && p !== "holiday"; };
  const site: Market = busy("kr") ? "kr" : busy("us") ? "us" : "kr";
  const index: OutsideIndex | undefined = outside ? outside.indexes[outside.defaults[site]] : undefined;
  const tvRows = (TV_INDEXES[site === "kr" ? 0 : 1]).map((k) => outside?.indexes[k]).filter((r): r is OutsideIndex => !!r && !r.error);
  const tvMain = tvRows[0];
  // 장 단계가 바뀌면(개장·단일가·마감…) 동 이름판 종 + 위에 한 줄 알림. 처음 받은 값은 기준만 잡는다.
  const [bell, setBell] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const seenPhase = useRef<Record<string, string>>({});
  const phaseSig = (["kr", "us"] as const).map((m) => floor?.phases?.[m]?.phase ?? "").join("|");
  useEffect(() => {
    const changed: string[] = [];
    for (const m of ["kr", "us"] as const) {
      const p = floor?.phases?.[m]?.phase;
      if (!p) continue;
      const was = seenPhase.current[m];
      if (was && was !== p) changed.push(`${MARKET_NAME[m]} ${PHASE_SHORT[p] ?? p}`);
      seenPhase.current[m] = p;
    }
    if (!changed.length) return;
    setBell((b) => b + 1);
    setNotice(`${changed.join(" · ")}`);
    const id = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(id);
  }, [phaseSig]);
  // 밤·낮은 한국 시각으로 — 장 시각이 KST·뉴욕 기준이라, 외국에 있는 사람의 브라우저 시각으로 재면 밤 하늘만 어긋난다.
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hourCycle: "h23" }).format(new Date()));

  const ordersOf = (sym: string) => (account?.orders ?? []).filter((o) => o.symbol === sym);
  const condsOf = (sym: string) => (account?.conditional ?? []).filter((c) => c.symbol === sym);
  // 안 가진 종목에 건 매수 주문 — 빈 자리의 라인 공사 현장(종목마다 하나, 첫 창고에만, 30단계)
  const incoming = useMemo(() => {
    const held = new Set(all.map((i) => i.symbol));
    const by = new Map<string, Order[]>();
    for (const o of account?.orders ?? []) if (o.side === "buy" && !held.has(o.symbol)) by.set(o.symbol, [...(by.get(o.symbol) ?? []), o]);
    return [...by.values()];
  }, [account?.orders, all]);
  const divs = account?.income?.dividends ?? {};
  const state: PlantState = useMemo(() => {
    const lines = items.map((it) => {
      const f = lineOf(it), p = pulseOf(it);
      const ticks = f?.ticks ?? [];
      const trace = ticks.filter((t) => t.price != null).map((t) => t.price as number);
      return {
        key: `${it.provider}:${it.symbol}`, market: it.market, watch: !!it.watch, sector: sectorView?.sectors?.[it.symbol]?.name ?? null,
        open: f ? !!f.active : !!p?.open, auction: !!f?.auction,
        workers: p?.workers ?? (f?.active ? 1 : 0), alarm: !!p?.alarm, vi: !!f?.vi,
        warned: !!f?.warnings?.length, near: f?.limit?.near ?? null, ticks,
        trace: trace.length >= 2 ? trace.slice(-24) : (p?.minutes ?? []).slice(-24),
        day: blind(it) ? null : it.dailyRate, worth: blind(it) ? null : it.invested ? (it.value ?? 0) / it.invested : null,
        coins: coinsOf(account?.activity?.[it.symbol]?.dividends[it.currency] ?? 0, it.currency),
        slips: { buy: ordersOf(it.symbol).some((o) => o.side === "buy"), sell: ordersOf(it.symbol).some((o) => o.side === "sell") },
        fills: fills[it.symbol],
        halt: haltOf(it.symbol),
        breaker: powerOff(it),
        sensor: (() => { const c = condsOf(it.symbol); return !c.length ? null : c.some((x) => x.status !== "PAUSED") ? "on" as const : "off" as const; })(),
      };
    });
    return {
      lines, weather: index?.weather ?? null, weathers: { kr: (outside?.indexes[outside.defaults.kr]?.weather ?? null), us: (outside?.indexes[outside.defaults.us]?.weather ?? null) }, night: hour < 7 || hour >= 18,
      vault: { krw: Math.min(18, Math.ceil(Math.max(0, divs.KRW ?? 0) / GOLD_UNIT.krw)), usd: Math.min(18, Math.ceil(Math.max(0, divs.USD ?? 0) / GOLD_UNIT.usd)) },
      total: account?.all?.pnlRate != null ? 1 + account.all.pnlRate : null,
      tv: tvMain?.closes?.length ? { closes: tvMain.closes, change: tvMain.change, open: !!tvMain.open } : null,
      bell, incoming: pg === 0 ? incoming.map((os) => busy(os[0].currency === "KRW" ? "kr" : "us")) : [],
      pending: flows?.unsettled.length ?? 0, post,
      papers: { buy: account?.orders?.filter((o) => o.side === "buy").length ?? 0, sell: account?.orders?.filter((o) => o.side === "sell").length ?? 0, watch: account?.conditional?.length ?? 0 },
      dark: lines.length > 0 && lines.every((l) => !l.open && !l.auction),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, floor, pulse, index, hour, divs.KRW, divs.USD, account?.activity, account?.all?.pnlRate, tvMain, bell, account?.orders, account?.conditional, incoming, pg, flows?.unsettled.length, post, standView, fills, breakView, outside, sectorView]);

  // ── Phaser ──
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PlantScene | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [cam, setCam] = useState({ x: 0, y: 0, zoom: 2 });
  const [talk, setTalk] = useState<string | null>(null);
  // 라인 자리가 바뀌면(업종을 받아 구역 순으로 다시 서거나, 종목을 사고팔아 줄이 바뀔 때) 열어 둔 라인 상세가 그 종목을 따라간다 —
  //   번호만 들고 있으면 같은 자리에 선 다른 종목의 상세로 말없이 바뀐다. 그 종목이 사라졌으면 닫는다.
  const talkItems = useRef(items);
  useEffect(() => {
    const prev = talkItems.current;
    talkItems.current = items;
    if (prev === items || !talk?.startsWith("line:")) return;
    const old = prev[Number(talk.split(":")[1])];
    if (!old) return;
    const k = items.findIndex((i) => i.provider === old.provider && i.symbol === old.symbol);
    if (k < 0) setTalk(null); else if (`line:${k}` !== talk) setTalk(`line:${k}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  // 주문이 토스에 들어간 결과는 주문 칸 맨 위 한 줄(29단계) — 목록 안에 두면 취소로 목록이 비는 순간 같이 사라진다. 창을 바꾸면 지운다.
  const [deskMsg, setDeskMsg] = useState<string | null>(null);
  useEffect(() => setDeskMsg(null), [talk]);
  const ordered = (msg: string) => { setDeskMsg(msg); setAgain((n) => n + 1); };
  // 아래 목록에서 누른 정정·취소의 결과도 눈에 들어오게 — 새 글마다 다시 붙여(key) 그 줄까지 창을 옮긴다.
  const deskLine = deskMsg ? <p key={deskMsg} ref={(el) => scrollInPanel(el)} className="ord-result" data-ok="true" role="status">{deskMsg}</p> : null;
  const acctWord = account?.virtual ? "가상 토스" : "토스 실제 계좌";
  // 라인을 누르면 그때만 묻는다 — 팔 수 있는 수량 + 국내 종목 하루 단위 동향(종목마다 한 번씩이라 주기 요청에 넣지 않는다).
  const [detail, setDetail] = useState<{ key: string; v: StockDetail | null } | null>(null);
  useEffect(() => {
    if (!talk?.startsWith("line:")) return;
    const it = items[Number(talk.split(":")[1])];
    if (!it) return;
    const key = `${it.provider}:${it.symbol}`;
    let alive = true;
    setDetail({ key, v: null });
    factory.stock<StockDetail>(it.provider, it.symbol).then((v) => alive && setDetail({ key, v })).catch(() => alive && setDetail({ key, v: null }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talk]);
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const fitter = useRef<(() => void) | null>(null);
  useEffect(() => { fitter.current?.(); }, [fit]);
  useEffect(() => {
    const hostEl = host.current!;
    const el = document.createElement("div");
    hostEl.appendChild(el);
    const scene = new PlantScene();
    sceneRef.current = scene;
    (window as unknown as { __plant?: PlantScene }).__plant = scene;     // 검사(worldcheck)가 장면 상태를 읽는다
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: el, pixelArt: true, backgroundColor: "#15131b",
      width: fitRef.current.w * fitRef.current.zoom, height: fitRef.current.h * fitRef.current.zoom, scene: [scene], banner: false, scale: { mode: Phaser.Scale.NONE },
    });
    const fitNow = () => {
      const f = fitRef.current;
      scene.setSize(f.ww, f.h, f.ww > f.w ? f.w : undefined);
      const P = scene.planOf();
      const wide = f.ww > f.w;   // 넓은 공장 — 그림판은 창 크기, 카메라로 민다
      game.scale.resize((wide ? Math.min(P.W, f.w) : P.W) * f.zoom, P.H * f.zoom);
      const cm = scene.cameras?.main;
      if (cm) {
        cm.setZoom(f.zoom);
        cm.removeBounds();
        // 넓은 공장은 왼쪽 끝(첫 라인)에서, 아니면 가운데(그림이 창보다 조금 크면 가운데를 보인다)
        scene.lookAt(wide ? 0 : (P.W - cm.width / f.zoom) / 2, (P.H - cm.height / f.zoom) / 2);
        onCam();
      }
    };
    fitter.current = fitNow;
    const onCam = () => { const cm = scene.cameras.main, v = scene.view(); setCam({ x: v.x, y: v.y, zoom: cm.zoom }); };
    game.events.once("ready", () => {
      scene.events.on("camera", onCam);
      scene.events.on("built", (P: Plan) => { setPlan(P); fitNow(); });
      scene.events.on("talk", (spot: string) => setTalk(spot));
    });
    return () => { game.destroy(true); el.remove(); sceneRef.current = null; fitter.current = null; };
  }, []);
  useEffect(() => { sceneRef.current?.setPlant(state); sceneRef.current?.setCalm?.(pref.motion === "calm"); }, [state, pref.motion]);

  const mk = (m: Market) => account?.markets?.[m];
  const inc = account?.income;
  // 보이는 통화가 다 어림이면 머리줄에 한 번만 적는다(값마다 되풀이하면 숫자가 안 읽힌다).
  const allPartial = () => curs.length > 0 && curs.every((c) => inc?.partial.includes(c));
  const partial = (cur: string) => (inc?.partial.includes(cur) && !allPartial() ? " (일부 제외)" : "");
  const curs = (["KRW", "USD"] as const).filter((c) => items.some((i) => i.currency === c) || (divs[c] ?? 0) !== 0 || (inc?.realized[c] ?? 0) !== 0
    || !!inc?.partial.includes(c));
  // 판 차익을 하나도 모르는 통화(산 값 모르는 주식만 팔았다)는 0 이 아니라 「모름」 — 0 으로 적으면 없는 숫자를 지어낸다(29단계).
  const realWord = (c: "KRW" | "USD", withDiv: boolean) => {
    const r = inc?.realized[c], d = withDiv ? divs[c] ?? 0 : 0;
    if (r == null && inc?.partial.includes(c)) return d ? `${money(d, c)} + 차익 모름` : `${c === "KRW" ? "₩" : "$"} 모름`;
    return `${money(d + (r ?? 0), c, true)}${partial(c)}`;
  };

  // ── 말 거는 자리 → 대화. 일어난 일만, 명령형 없이. ──
  const talkView = ((): TalkView | null => {
    if (!talk) return null;
    type Row = [string, string, string?];
    if (talk === "office") {
      const lines: string[] = [];
      const mk1: Row[] = [], cash1: Row[] = [];
      for (const m of ["kr", "us"] as const) {
        const ph = phaseOf(m);
        if (ph) mk1.push([`${MARKET_NAME[m]} 장`, `${PHASE_WORDS[ph.phase].split(" — ")[0]}${ph.next ? ` · 다음 ${PHASE_WORDS[ph.next.phase].split(" — ")[0]} ${stampOf(ph.next.at)}` : ""}`]);
      }
      for (const m of ["kr", "us"] as const) {
        const s = mk(m);
        if (!s) continue;
        mk1.push([`${MARKET_NAME[m]} 평가금액`, money(s.value, s.currency)], [`${MARKET_NAME[m]} 손익`, `${money(s.pnl, s.currency, true)} (${rate(s.pnlRate)})`, tone(s.pnl)],
          [`${MARKET_NAME[m]} 일간 손익`, money(s.daily, s.currency, true), tone(s.daily)]);
        // 평가금액과 손익을 한 칸에 붙이면 「평가금액」 낱말까지 손익 색이 들고 폰에서 네 줄로 접혔다 — 두 줄로(토스 낱말 그대로).
        if (s.pnlAfter != null) mk1.push([`${MARKET_NAME[m]} 세금·수수료 공제 후 평가금액`, money(s.valueAfter, s.currency)],
          [`${MARKET_NAME[m]} 세금·수수료 공제 후 손익`, `${money(s.pnlAfter, s.currency, true)} (${rate(s.pnlRateAfter)})`, tone(s.pnlAfter)]);
      }
      if (index) mk1.push(["대표 지수", outsideWords(index)]);
      const cash = account?.cash;
      if (account?.all?.pnlRateAfter != null) mk1.push(["전체 손익률(세금·수수료 공제 후)", rate(account.all.pnlRateAfter), tone(account.all.pnlRateAfter)]);
      if (cash) for (const c of ["KRW", "USD"] as const) if (cash[c] != null) cash1.push([`매수 가능 금액 ${c === "KRW" ? "원화" : "달러"}`, money(cash[c], c)]);
      const ords = account?.orders;
      if (ords) cash1.push(["체결 대기 주문", ords.length ? `${ords.length}건 (매수 ${ords.filter((o) => o.side === "buy").length} · 매도 ${ords.filter((o) => o.side === "sell").length})` : "없음"]);
      const conds = account?.conditional;
      if (conds?.length) cash1.push(["조건주문", `${conds.length}건 감시 중`]);
      const fees = account?.fees;
      // 끝 날짜만 — 토스는 기한 없는 요율에 9999-12-31 을 준다(그대로 내면 「~99.12.31」). 시작 날짜는 지난 일이라 뺀다.
      const per = (m: Market) => { const e = fees?.period?.[m]?.[1]; return e && e < "2090" ? ` (${e.slice(2).replace(/-/g, ".")}까지)` : ""; };
      if (fees?.kr != null) cash1.push(["매매 수수료율 국내", `${pct(fees.kr, 3)}${per("kr")}`]);
      if (fees?.us != null) cash1.push(["매매 수수료율 해외", `${pct(fees.us, 2)}${per("us")}`]);
      if (news?.fx) cash1.push(["매수 환율(달러)", `${news.fx.rate.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원 ${news.fx.change === "up" ? "▲" : news.fx.change === "down" ? "▼" : "·"}${news.fx.mid != null ? ` (매매기준율 ${news.fx.rate - news.fx.mid >= 0 ? "+" : "−"}${Math.abs(news.fx.rate - news.fx.mid).toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원)` : ""}`, news.fx.change === "flat" ? undefined : news.fx.change]);
      if (news?.fx?.mid != null) cash1.push(["매매기준율", `${news.fx.mid.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원`]);
      // 시장별 수익률은 막대로 — 비율이라 원화·달러를 더하지 않고도 한 자로 견줄 수 있다
      const mkBars: Bar[] = (["kr", "us"] as const).flatMap((m) => { const x = mk(m); return x?.pnlRate != null ? [{ k: `${MARKET_NAME[m]} 수익률`, v: x.pnlRate, text: rate(x.pnlRate) }] : []; });
      // 주문(27단계) — 안 가진 종목 새로 사기 + 체결 대기 전부(입고 대기처럼 라인이 없는 종목도 여기서 정정·취소)
      const heldMap = Object.fromEntries(items.map((it) => [`${it.provider}:${it.symbol}`, it.quantity]));
      const names = new Map(items.map((it) => [it.symbol, it.name]));
      const refs = (ords ?? []).filter((o) => o.ref).map((o) => ({ ...o, name: o.name ?? names.get(o.symbol) ?? null }));
      const condSyms = [...new Set((conds ?? []).filter((c) => c.ref).map((c) => c.symbol))];
      const extra = account?.available ? (
        <div className="plant-order" data-skin="plant">
          <h4>새 종목 사기 <small>{acctWord} · 확인표를 거쳐야 나가요</small></h4>
          {deskLine}
          <NewBuy skin="plant" cash={account.cash} held={heldMap} onDone={ordered}
            watch={{ has: (pv, sy) => tour.list.some((w) => w.provider === pv && w.symbol === sy), add: tour.add }} />
          {refs.length > 0 && <>
            <h4>체결 대기 정정·취소 <small>{refs.length}건</small></h4>
            <PendingOrders orders={refs} skin="plant" onDone={ordered} />
          </>}
          {condSyms.length > 0 && <>
            <h4>걸어 둔 조건주문 <small>{(conds ?? []).filter((c) => c.ref).length}건</small></h4>
            {condSyms.map((sym) => {
              const it = items.find((x) => x.symbol === sym);
              const kr = /^[0-9A-Z]{6}$/.test(sym) && /\d/.test(sym);
              const tt: OrderTarget = it
                ? { provider: it.provider as "toss_kr" | "toss_us", symbol: sym, name: it.name, currency: it.currency as "KRW" | "USD", last: blind(it) ? null : it.last, held: it.quantity }
                : { provider: kr ? "toss_kr" : "toss_us", symbol: sym, name: (conds ?? []).find((c) => c.symbol === sym)?.name ?? sym, currency: kr ? "KRW" : "USD", last: null, held: null };
              return <div key={sym}><p className="ord-hint"><b>{tt.name}</b></p><CondList conds={(conds ?? []).filter((c) => c.symbol === sym)} t={tt} skin="plant" onDone={ordered} /></div>;
            })}
          </>}
        </div>
      ) : undefined;
      return { who: "주문 · 계좌", face: { sheet: "p_seated", frame: "b" }, lines, extra, sheet: [{ head: "계좌", rows: mk1, bars: mkBars }, { head: "현금·주문", rows: cash1 }] };
    }
    if (talk === "vault") {
      const lines: string[] = [];
      if (!inc) {
        lines.push(account?.incomeLoading ? "토스 거래내역 받는 중…" : "토스 거래내역을 받지 못했어요 — 잠시 뒤 다시 열어 주세요.");
        return { who: "수익 · 입출금", face: { sheet: "p_seated", frame: "c" }, lines };
      }
      const earn: Row[] = [], money1: Row[] = [];
      for (const c of curs) earn.push([`${inc.year}년 배당 ${c === "KRW" ? "원화" : "달러"}`, `${money(divs[c] ?? 0, c)} (세후)`]);
      for (const c of curs) earn.push([`${inc.month}월 배당 ${c === "KRW" ? "원화" : "달러"}`, money(inc.monthDividends[c] ?? 0, c)]);
      for (const c of curs) earn.push([`${inc.year}년 실현손익 ${c === "KRW" ? "원화" : "달러"}`, realWord(c, false), tone(inc.realized[c] ?? 0)]);
      if (inc.partial.length) lines.push("매수가를 알 수 없는 주식(타사 입고·조회 기간 이전 매수)은 매매차익에서 제외했어요.");
      if (inc.skipped?.length) lines.push(`${inc.skipped.map((k) => (k === "option" ? "옵션" : k === "bond" ? "채권" : k)).join("·")} 매매는 계산 단위가 달라 실현손익에서 제외했어요.`);
      if (inc.truncated) lines.push("거래내역이 길어 오래된 거래 일부는 계산에서 제외했어요.");
      if (account?.cash) for (const c of ["KRW", "USD"] as const) if (account.cash[c] != null) money1.push([`매수 가능 금액 ${c === "KRW" ? "원화" : "달러"}`, money(account.cash[c], c)]);
      if (flows) {
        const names: Record<string, string> = { deposit: "입금", withdrawal: "출금", exchange_in: "환전 입금", exchange_out: "환전 출금", interest: "이자",
          fee: "수수료", dividend: "배당", securities_transfer_in: "주식 입고", securities_transfer_out: "주식 출고" };
        for (const u of flows.unsettled.slice(0, 3)) {
          const nm = all.find((i) => i.symbol === u.symbol)?.name ?? u.symbol ?? "종목";
          money1.push([`결제 대기 ${u.date ? u.date.slice(5).replace("-", "/") : ""}`, `${nm} ${u.side === "buy" ? "매수" : "매도"} 대금 ${money(u.amount, u.currency as "KRW" | "USD")}`]);
        }
        for (const [c, r] of Object.entries(flows.recent)) {
          const cur = c as "KRW" | "USD";
          for (const [k, w] of [["deposit", "입금"], ["withdrawal", "출금"], ["exchangeIn", "환전 입금"], ["exchangeOut", "환전 출금"], ["interest", "이자"], ["fee", "기타 수수료"], ["commission", "매매 수수료"], ["tax", "세금"]])
            if (r[k]) money1.push([`30일 ${w}`, money(r[k], cur)]);
        }
        if (!Object.values(flows.recent).some((r) => Object.values(r).some(Boolean))) money1.push(["최근 30일", "입금·출금·환전 없음"]);
        const e = flows.last[0];
        if (e) money1.push([`최근 입출금 ${e.at.slice(5, 10).replace("-", "/")}`, `${names[e.kind] ?? e.kind} ${e.kind.startsWith("securities") ? qty(e.quantity ?? 0, true) : money(e.amount, e.currency as "KRW" | "USD")}${e.fx ? ` (거래 환율 ${e.fx.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원)` : ""}`]);
      }
      return { who: "수익 · 입출금", face: { sheet: "p_seated", frame: "c" }, lines, sheet: [{ head: "수익", rows: earn }, { head: "현금·입출금", rows: money1 }] };
    }
    const it = items[Number(talk.split(":")[1])];
    if (!it) return null;
    const f = lineOf(it), p = pulseOf(it);
    const ph = phaseOf(it.market);
    if (it.watch) {
      // ⑥ 견학 라인 — 내 몫이 없으니 표는 「오늘」만. 사기는 사무실 「새 종목 사기」와 같은 주문판, 견학 끝내기는 목록에서만 뺀다.
      const v = lastOf(it), ticks = f?.ticks ?? [];
      const lines = [`관심 종목 — 이 브라우저 관심 목록에 넣은 종목이에요. 보유하지 않아 손익이 없어요.`];
      if (ph) lines.push(`${MARKET_NAME[it.market]} ${PHASE_WORDS[ph.phase].split(" — ")[0]}.`);
      const today: Row[] = [["현재가", v != null ? money(v, it.currency) : "아직 모름"], ["방금 체결", ticks.length ? `${ticks.length}건` : "없음"]];
      return { who: `${it.name} · 관심 종목`, face: { sheet: "p_worker", frame: `${hatOf(items.indexOf(it))}_idle` }, lines,
        chart: <LineChart provider={it.provider} symbol={it.symbol} avg={null} last={v} currency={it.currency} />,
        sheet: [{ head: "오늘", rows: today }],
        extra: <div className="talk-tour">
          <TradeBox t={{ provider: it.provider as "toss_kr" | "toss_us", symbol: it.symbol, name: it.name, currency: it.currency, last: v, held: null, cash: account?.cash?.[it.currency] ?? null }} skin="plant" onDone={ordered} />
          <button type="button" className="tour-end" onClick={() => { tour.drop(it.provider, it.symbol); setTalk(null); }}>관심 종목에서 빼기</button></div> };
    }
    const day = (d?: string | null) => (d ? d.slice(5, 10).replace("-", "/") : "");
    // 글 한두 줄 = 지금 이 종목의 상태. 나머지는 표(보유 · 오늘 · 주문) — 그림 뜻풀이는 「?」 범례에만 둔다.
    const lines: string[] = [];
    const hl = haltOf(it.symbol), hd = standView?.standing?.[it.symbol]?.delistDate;
    if (hl) lines.push(`${haltWord(it.symbol)}${hd ? `(${day(hd)})` : ""} — ${hl === "suspended" ? "거래소가 이 종목을 거래정지했어요." : hl === "delisted" ? "상장이 끝났어요."
      : hl === "liquidation" ? "상장폐지 전 마지막 매매(정리매매) 기간이에요."
      : hl === "otc" ? `정규 거래소(${it.market === "us" ? "나스닥·뉴욕·아멕스" : "코스피·코스닥"}) 밖 장외 종목이에요. 토스에선 보통 팔기만 되고, 주문 시간·방식은 토스 공지를 따라요.`
      : "아직 상장 전이에요."}`);
    if (blind(it)) lines.push("토스가 이 종목 현재가를 0으로 줘요 — 시세를 모르는 것이지 0원이 아니에요.");
    if (f?.vi) lines.push("VI 발동 — 2분 동안 단일가로 주문을 모아요.");
    else if (f?.auction) lines.push("단일가 시간 — 주문을 모아 한 값에 체결해요.");
    if (f?.limit?.near === "upper") lines.push("상한가 근처예요.");
    if (f?.limit?.near === "lower") lines.push("하한가 근처예요.");
    const warn = (f?.warnings ?? []).map((w) => w.name ?? w.code);
    if (warn.length) lines.push(`유의사항: ${warn.join("·")}.`);
    if (p?.alarm) lines.push("최근 15분 움직임이 평소보다 커요.");
    if (ph) lines.push(`${MARKET_NAME[it.market]} ${PHASE_WORDS[ph.phase].split(" — ")[0]}${ph.next ? ` · 다음 ${PHASE_WORDS[ph.next.phase].split(" — ")[0]} ${stampOf(ph.next.at)}` : ""}.`);

    const mine: Row[] = [["보유 수량", qty(it.quantity)], ["매수 평균가", money(it.avg, it.currency)]];
    // 산 값 ↔ 지금 값은 막대 둘로(길이로 바로 견준다)
    const mineBars: Bar[] = it.invested ? [{ k: "매입금액", v: it.invested, text: money(it.invested, it.currency), tone: "flat" }] : [];
    if (!blind(it)) {
      if (it.value != null) mineBars.push({ k: "평가금액", v: it.value, text: money(it.value, it.currency), tone: tone(it.pnl) });
      mine.push(["손익", `${money(it.pnl, it.currency, true)} (${rate(it.pnlRate)})`, tone(it.pnlRate)]);
      if (it.pnlAfter != null) mine.push(["세금·수수료 공제 후 평가금액", money(it.valueAfter, it.currency)],
        ["세금·수수료 공제 후 손익", `${money(it.pnlAfter, it.currency, true)} (${rate(it.pnlRateAfter)})`, tone(it.pnlAfter)]);
      if (it.cost && (it.cost.commission || it.cost.tax)) mine.push(["지금 팔면 예상 비용", `수수료 ${money(it.cost.commission, it.currency)} · 세금 ${money(it.cost.tax, it.currency)}`]);
    }
    const act = account?.activity?.[it.symbol];
    const dv = act?.dividends[it.currency];
    if (dv) mine.push(["올해 배당", money(dv, it.currency)]);
    if (act && (act.bought || act.sold)) mine.push(["최근 30일", `${[act.bought ? `매수 ${qty(act.bought)}` : "", act.sold ? `매도 ${qty(act.sold)}` : ""].filter(Boolean).join(" · ")}${act.lastTrade ? ` (최근 ${day(act.lastTrade)})` : ""}`]);

    const today: Row[] = [];
    if (!blind(it)) today.push(["현재가", `${money(it.last, it.currency)} (${rate(it.dailyRate)})`, tone(it.dailyRate)]);
    const rk = news?.ranks?.[it.market]?.[it.symbol];
    if (rk) today.push(["거래대금", `${MARKET_NAME[it.market]} ${rk}위`]);
    if (p?.rvol != null) today.push(["최근 15분 거래량", `평소의 ${p.rvol.toFixed(1)}배`]);
    const ticks = f?.ticks ?? [];
    if (ticks.length) today.push(["방금 체결", `${ticks.length}건 (직전보다 높은 값 ${ticks.filter((t) => t.side === "up").length} · 낮은 값 ${ticks.filter((t) => t.side === "down").length})`]);
    const bk = bookView?.books?.[it.symbol];
    const bookBars: Bar[] = [], flowBars: Bar[] = [];
    if (bk && (bk.bidTop || bk.askTop)) {
      const at1 = (t: { price: number; volume: number } | null) => (t ? `${money(t.price, it.currency)} (${qty(t.volume, true)})` : "없음");
      today.push(["매수 1호가", at1(bk.bidTop), "up"], ["매도 1호가", at1(bk.askTop), "down"]);
      bookBars.push({ k: "매수 잔량", v: bk.bid, text: qty(bk.bid, true), tone: "up" }, { k: "매도 잔량", v: bk.ask, text: qty(bk.ask, true), tone: "down" });
    }
    const dt = detail && detail.key === `${it.provider}:${it.symbol}` ? detail.v : null;
    const tr = dt?.trends;
    let flowHead = "순매수";
    if (tr) {
      const fl = tr.flows?.today ?? tr.flows?.day;
      if (fl) for (const [k, v] of [["외국인", fl.foreigner], ["기관", fl.institution], ["개인", fl.individual]] as const) if (v != null) flowBars.push({ k, v, text: shares(v) });
      if (fl) flowHead = `순매수 ${day(fl.date)}${tr.flows?.today ? " 잠정" : ""}`;
      if (tr.short) today.push(["공매도 비중", pct(tr.short.rate)]);
      if (tr.program) today.push(["프로그램", shares(tr.program.net)]);
      if (tr.credit) today.push([`신용 잔고율 ${day(tr.credit.date)}`, pct(tr.credit.rate)]);
      if (tr.lending) today.push(["대차 잔고", `${Math.round(tr.lending.balance).toLocaleString("ko-KR")}주`]);
    }

    // ── 토스 종목 카드: 종목 · 동향 · 업종 ──
    const cd = dt?.card;
    const stock1: Row[] = [], trend1: Row[] = [], sector1: Row[] = [];
    if (cd?.info) {
      const nf = cd.info;
      if (nf.english) stock1.push(["영문 종목명", nf.english]);
      if (nf.type) stock1.push(["종목 유형", `${nf.type}${nf.common === false ? " · 우선주" : nf.common ? " · 보통주" : ""}`]);
      if (nf.leverage != null && nf.leverage !== 1) stock1.push(["레버리지 배수", `${nf.leverage}배`]);
      if (nf.listed) stock1.push(["상장일", nf.listed.replace(/-/g, "/")]);
      if (nf.shares != null) stock1.push(["발행주식수", n0(nf.shares)]);
      if (nf.nxt != null) stock1.push(["NXT 대체거래소", nf.nxt ? (nf.nxtSuspended ? "거래정지" : "거래 가능") : "거래 안 됨"]);
    }
    for (const w of cd?.warnings ?? []) stock1.push([`유의 ${WARN_WORD[w.code] ?? w.code}`, `${w.exchange ? `${w.exchange} ` : ""}${day(w.from)}~${day(w.to)}`]);
    if (cd?.investors) {
      const iv = cd.investors;
      for (const [k, v] of Object.entries(iv.who)) if (v) trend1.push([`${WHO_WORD[k] ?? k} ${day(iv.date)}`, `매수 ${n0(v.buy)} · 매도 ${n0(v.sell)} · 순매수 ${shares(v.net)}`]);
      if (iv.breakdown) trend1.push(["기관 세부 순매수", Object.entries(iv.breakdown).filter(([, v]) => v?.net).map(([k, v]) => `${INST_WORD[k] ?? k} ${shares(v!.net)}`).join(" · ")]);
      if (iv.foreignHold?.rate != null) trend1.push(["외국인 보유", `${pct(iv.foreignHold.rate)} (${n0(iv.foreignHold.qty)} / 한도 ${n0(iv.foreignHold.limit)})`]);
      if (iv.cfd) trend1.push(["CFD 잔고", `매수 ${n0(iv.cfd.buy)} (${pct(iv.cfd.buyRate)}) · 매도 ${n0(iv.cfd.sell)} (${pct(iv.cfd.sellRate)})`]);
    }
    if (cd?.program) for (const [k, w] of [["arbitrage", "차익거래"], ["nonArbitrage", "비차익거래"]] as const) {
      const v = cd.program[k];
      if (v) trend1.push([`프로그램 ${w}`, `매수 ${n0(v.buy)} · 매도 ${n0(v.sell)} · 순매수 ${shares(v.net)}`]);
    }
    if (cd?.short) trend1.push([`공매도 ${day(cd.short.date)}`, `${n0(cd.short.volume)} (비중 ${pct(cd.short.volumeRate)}) · 거래대금 ${won(cd.short.amount, false)} (비중 ${pct(cd.short.amountRate)})`]);
    if (cd?.credit) for (const [k, w] of [["margin", "신용융자"], ["stock", "신용대주"]] as const) {
      const v = cd.credit[k];
      if (v) trend1.push([`${w} ${day(cd.credit.date)}`, `신규 ${n0(v.new)} · 상환 ${n0(v.repaid)} · 잔고 ${n0(v.balance)} (잔고율 ${pct(v.rate)} · 공여율 ${pct(v.supply)})`]);
    }
    if (cd?.lending) trend1.push([`대차거래 ${day(cd.lending.date)}`, `체결 ${n0(cd.lending.executed)} · 상환 ${n0(cd.lending.repaid)} · 잔고 ${n0(cd.lending.balance)} (${won(cd.lending.amount, false)})`]);
    if (cd?.sector) {
      const sc = cd.sector;
      if (sc.summary) sector1.push([sc.name ?? "업종", sc.summary]);
      if (sc.rates.length) sector1.push(["기간별 등락률", sc.rates.map((r) => `${DUR_WORD[r.d] ?? r.d} ${rate(r.rate)}`).join(" · ")]);
      if (sc.me?.cap != null) sector1.push(["시가총액", `${it.currency === "KRW" ? won(sc.me.cap, false) : money(sc.me.cap, "USD")}${sc.rank ? ` (업종 ${sc.count}종목 중 ${sc.rank}위)` : ""}`]);
      if (sc.me?.amount != null) sector1.push(["당일 거래대금", it.currency === "KRW" ? won(sc.me.amount, false) : money(sc.me.amount, "USD")]);
      if (sc.me?.volume != null) sector1.push(["당일 거래량", n0(sc.me.volume)]);
      const sz = sectorView?.sectors?.[it.symbol];
      if (sz && (sz.amount != null || sz.cap != null)) sector1.push(["업종 거래대금·시가총액", `${sz.currency === "USD" ? money(sz.amount, "USD") : won(sz.amount ?? null, false)} · ${sz.currency === "USD" ? money(sz.cap, "USD") : won(sz.cap ?? null, false)}`]);
      if (sc.etfs.length) sector1.push(["관련 ETF", sc.etfs.map((e) => e.name).join(" · ")]);
    }

    // 기업 행사(34단계) — 명판 팻말은 가장 최근 하나, 여기엔 최근 90일 공시 전부(DART). 날짜와 공시 이름만 — 일정은 원문에.
    const corp1: Row[] = (corpView?.events?.[it.symbol] ?? []).map((e) => [`${e.kind}${e.withdrawn ? " 철회" : ""} ${day(e.date)}`, `${e.title}${e.fix ? " (정정 공시)" : ""} — 일정·조건은 DART 원문`]);

    const orders: Row[] = [];
    for (const o of ordersOf(it.symbol)) {
      orders.push([`체결 대기${o.at ? ` ${stampOf(Date.parse(o.at))}` : ""}${o.tif && o.tif !== "DAY" ? ` · ${TIF_WORD[o.tif] ?? o.tif}` : ""}`, orderWords(o), o.side === "buy" ? "up" : "down"]);
      if (o.exec) orders.push(["체결 결과", `평균 체결 가격 ${money(o.exec.avg, o.currency)} · 총 체결 금액 ${money(o.exec.amount, o.currency)} · 수수료 ${money(o.exec.commission, o.currency)} · 세금 ${money(o.exec.tax, o.currency)}${o.exec.at ? ` · 최종 체결 ${stampOf(Date.parse(o.exec.at))}` : ""}${o.exec.settle ? ` · 결제 예정일 ${day(o.exec.settle)}` : ""}`]);
    }
    for (const c of condsOf(it.symbol)) {
      orders.push([`조건주문 ${COND_TYPE[c.type] ?? c.type}${c.status === "PAUSED" ? " (일시중지)" : ""}${c.expire ? ` ~${day(c.expire)}` : ""}`,
        `${c.quantity != null ? `${qty(c.quantity)} ` : ""}${c.orderType === "MARKET" ? "시장가" : c.orderType === "LIMIT" ? "지정가" : ""} · ${c.legs.map((l) => `${legWords(l, it.currency)}${LEG_STATUS[l.status] ? ` [${LEG_STATUS[l.status]}]` : ""}`).join(" / ")}${c.createdAt ? ` · 등록 ${stampOf(Date.parse(c.createdAt))}` : ""}`]);
    }
    for (const o of (account?.closed ?? []).filter((x) => x.symbol === it.symbol).slice(-4).reverse()) {
      const when = o.status === "FILLED" ? o.exec?.at : o.canceledAt ?? o.exec?.at ?? o.at;
      orders.push([`${STATUS_WORD[o.status] ?? o.status}${when ? ` ${stampOf(Date.parse(when))}` : ""}`, `${o.side === "buy" ? "매수" : "매도"} ${KIND_WORD[o.kind]} ${o.quantity != null ? qty(o.quantity) : money(o.amount, o.currency)}${o.price != null ? ` @${money(o.price, o.currency)}` : ""}${o.filled ? ` · 체결 ${qty(o.filled)}` : ""}${o.exec?.avg != null ? ` · 평균 체결 가격 ${money(o.exec.avg, o.currency)}` : ""}`]);
    }
    if (dt?.sellable != null && dt.sellable < it.quantity) orders.push(["판매 가능 수량", `${qty(dt.sellable)} (나머지는 주문·결제·대여 등에 묶여 있어요)`]);

    // 27단계 — 실제 주문(확인표 → 확인). 토스 종목만, 시세가 없는 장외 종목은 값을 모르니 지정가만 쓰이게 지금 값을 비운다.
    const tradable = it.provider === "toss_kr" || it.provider === "toss_us";
    const lineTarget: OrderTarget = { provider: it.provider as "toss_kr" | "toss_us", symbol: it.symbol, name: it.name, currency: it.currency as "KRW" | "USD",
      last: blind(it) ? null : it.last, held: it.quantity, avg: it.avg, cash: account?.cash?.[it.currency as "KRW" | "USD"] ?? null, sellable: dt?.sellable ?? null };
    const extra = tradable && account?.available ? (
      <div className="plant-order" data-skin="plant" key={`${it.provider}:${it.symbol}`}>
        <h4>주문 <small>{acctWord} · 확인표를 거쳐야 나가요</small></h4>
          {deskLine}
        <TradeBox skin="plant" onDone={ordered} t={lineTarget} />
        {ordersOf(it.symbol).some((o) => o.ref) && <>
          <h4>체결 대기 정정·취소</h4>
          <PendingOrders orders={ordersOf(it.symbol).map((o) => ({ ...o, name: o.name ?? it.name }))} skin="plant" onDone={ordered} />
        </>}
        {condsOf(it.symbol).some((c) => c.ref) && <>
          <h4>걸어 둔 조건주문 정정·취소</h4>
          <CondList conds={condsOf(it.symbol)} t={lineTarget} skin="plant" onDone={ordered} />
        </>}
      </div>
    ) : undefined;
    // ⑤ 라인 상세(목업 4판) — 옆 판 맨 위에 그 종목 일봉 「생산 일지」. 시세를 안 주는 종목(장외 등)은 그리지 않는다.
    const chart = blind(it) ? undefined : <LineChart provider={it.provider} symbol={it.symbol} avg={it.avg} last={it.last} currency={it.currency} />;
    // 옆 판 머리(목업 4판): 로고·이름·시장·업종·장 단계 | 현재가·오늘. 그 아래 숫자 넷(토스 낱말 그대로).
    const secName = sectorView?.sectors?.[it.symbol]?.name;
    const lead = (
      <div className="ls-head">
        <div className="ls-id"><Badge it={it} z={2} /><div><b>{it.name}</b>
          {/* 장 단계는 머리에 안 쓴다 — 같은 창 아래 「국내 정규장 · 다음 …」 줄에 있고, 폰에서 셋째 덩이가 「· 정규장」으로 줄 첫머리에 왔다 */}
          <small>{[MARKET_NAME[it.market], secName].filter(Boolean).join(" · ")}</small></div></div>
        <div className="ls-px">{blind(it) ? <><b>시세 없음</b><small>{haltWord(it.symbol) ?? "값 모름"}</small></>
          : <><b className={tone(it.dailyRate)}>{money(it.last, it.currency)}</b><small className={tone(it.dailyRate)}>{rate(it.dailyRate)} 오늘</small></>}</div>
        <dl className="ls-four">
          <div><dt>평가금액</dt><dd>{blind(it) ? "—" : short(it.value, it.currency)}</dd></div>
          <div><dt>손익</dt><dd className={tone(it.pnlRate)}>{blind(it) ? "—" : `${rate1(it.pnlRate)} · ${short(it.pnl, it.currency)}`}</dd></div>
          <div><dt>수량</dt><dd>{qty(it.quantity)}</dd></div>
          <div><dt>매수 평균가</dt><dd>{money(it.avg, it.currency)}</dd></div>
        </dl>
      </div>
    );
    // 호가 상자 탑(목업 4판) — 가격 층마다 잔량만큼 상자를 쌓는다(왼쪽 사려는 쪽 빨강·오른쪽 팔려는 쪽 파랑, 그 시장 5호가). 내 대기 주문 값의 층은 맨 위 상자가 금색.
    const tower = (() => {
      if (!bk || !bk.bidPx?.length && !bk.askPx?.length) return null;
      const lv = [...(bk.bidPx ?? []).map((px, k) => ({ px, v: bk.bids[k] ?? 0, side: "bid" as const })).reverse(),
        ...(bk.askPx ?? []).map((px, k) => ({ px, v: bk.asks[k] ?? 0, side: "ask" as const }))];
      const max = Math.max(...lv.map((l) => l.v), 1), mine = new Set(ordersOf(it.symbol).map((o) => Number(o.price)));
      const pxWord = (v: number) => it.currency === "USD" ? v.toFixed(2) : v.toLocaleString("ko-KR");
      return (
        <section className="ls-book" aria-label="호가 — 가격 층마다 잔량">
          <h4>호가 <small>높이 = 잔량 · 금색 = 내 주문</small></h4>
          <div className="ls-tower">
            {lv.map((l, k) => (
              <div key={k} data-side={l.side} data-mine={mine.has(l.px) ? "1" : undefined} title={`${l.side === "bid" ? "매수 호가" : "매도 호가"} ${money(l.px, it.currency)} · ${qty(l.v, true)}`}>
                <i style={{ height: `${Math.max(1, Math.round((l.v / max) * 12)) * 5}px` }} /><span>{pxWord(l.px)}</span></div>
            ))}
          </div>
        </section>
      );
    })();
    // 표지 칩 — 경고만 노랑(유의·VI·상하한 근처), 나머지는 담담하게. 공시는 가장 최근 하나.
    const ev0 = corpView?.events?.[it.symbol]?.[0];
    const chips: Array<[string, string?]> = [];
    for (const w of f?.warnings ?? []) chips.push([w.name ?? w.code, "warn"]);
    chips.push([f?.vi ? "VI 발동" : "VI 없음", f?.vi ? "warn" : undefined]);
    if (ev0) chips.push([`공시 · ${ev0.kind}${ev0.withdrawn ? " 철회" : ""} ${day(ev0.date)}`]);
    if (f?.limit?.upper || f?.limit?.lower) chips.push([`상한 ${f.limit.upper ? money(Number(f.limit.upper), it.currency) : "—"} · 하한 ${f.limit.lower ? money(Number(f.limit.lower), it.currency) : "—"}`, f.limit.near ? "warn" : undefined]);
    // 하루 기록 꼬리표 줄(목업 4판) — 하루 단위 숫자를 한 줄씩. 날짜와 같이 말로만(그림 없음). 자료가 있는 칸만, 「더 보기」는 접힌 표를 연다.
    const rowOf = (rows: Row[], head: string) => rows.find(([k]) => k.startsWith(head));
    const dayTabs: Array<[string, string]> = [];
    if (flowBars.length) dayTabs.push(["투자자별", `${flowHead} · ${flowBars.map((b) => `${b.k} ${b.text}`).join(" · ")}`]);
    const fh = rowOf(trend1, "외국인 보유"); if (fh) dayTabs.push(["외국인 보유", fh[1]]);
    const ld = rowOf(trend1, "대차거래") ?? rowOf(today, "대차 잔고"); if (ld) dayTabs.push(["대차", `${ld[0]} · ${ld[1]}`]);
    const cr = rowOf(trend1, "신용융자") ?? rowOf(today, "신용 잔고율"); if (cr) dayTabs.push(["신용", `${cr[0]} · ${cr[1]}`]);
    const pg = rowOf(trend1, "프로그램") ?? rowOf(today, "프로그램"); if (pg) dayTabs.push(["프로그램", `${pg[0]} · ${pg[1]}`]);
    const sh = rowOf(trend1, "공매도") ?? rowOf(today, "공매도 비중"); if (sh) dayTabs.push(["공매도", `${sh[0]} · ${sh[1]}`]);
    // 켜 둔 꼬리표만, 보기 설정의 순서대로(`view.ts` — 기본은 투자자별·외국인 보유 둘).
    dayTabs.splice(0, dayTabs.length, ...pref.days.flatMap((d) => dayTabs.filter(([w]) => w === d)));
    const mid = <>{tower}{chips.length > 0 && <p className="ls-chips">{chips.map(([t, k], i) => <i key={i} data-k={k}>{t}</i>)}</p>}
      {dayTabs.length > 0 && <DayTabs key={`${it.provider}:${it.symbol}`} tabs={dayTabs} />}</>;
    return { who: it.name, face: { sheet: "p_worker", frame: `${hatOf(items.indexOf(it))}_idle` }, lines, extra, chart, lead, mid,
      sheet: [{ head: "보유", rows: mine, bars: mineBars }, { head: "오늘", rows: today, bars: bookBars }, { head: "주문", rows: orders }, { head: flowHead, rows: [], bars: flowBars },
        { head: "종목", rows: stock1 }, { head: "기업 행사", rows: corp1 }, { head: "동향", rows: trend1 }, { head: "업종", rows: sector1 }] };
  })();

  const [away, dismissAway] = useAway(account, all, pileOfItem);
  const statusText = [(["kr", "us"] as const).map((m) => { const ph = phaseOf(m); return ph ? `${MARKET_NAME[m]} ${PHASE_WORDS[ph.phase].split(" — ")[0]}` : null; })
    .filter(Boolean).join(" · ") || (floorDown ? "장 운영 정보를 못 받았어요" : "장 운영 시간을 받는 중…"), index ? `대표 지수: ${outsideWords(index)}` : ""].filter(Boolean).join(" · ");
  const [help, setHelp] = useState(false);
  // 게시판 쪽지를 누르면 뜨는 순위 창(위 10) — 무슨 순위·어느 시장
  const [rank, setRank] = useState<{ kind: RankKind; m: Market } | null>(null);
  const [rot, setRot] = useState(0);   // 게시판 쪽지 넘김 — 5초에 한 칸(탭이 안 보이면 멈춘다)
  const seen = useVisible();
  useEffect(() => { if (!seen) return; const id = window.setInterval(() => setRot((n) => n + 1), 5000); return () => window.clearInterval(id); }, [seen]);
  const dayOf = (t?: string | null) => {   // '오늘' 은 순위 시각이 오늘(한국 날짜)일 때만 — 아니면 그 날짜(12/14)
    if (!t) return "오늘";
    const d = new Date(t).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
    return d === new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }) ? "오늘" : `${+d.slice(5, 7)}/${+d.slice(8)}`;
  };
  const mineSet = new Set(all.map((i) => i.symbol));
  const boardsOf = (m: Market): RankBoard[] => {
    const mv = news?.movers?.[m], hot = news?.hot?.[m], fb = m === "kr" ? news?.foreign : null;
    const out: RankBoard[] = [];
    const cur = m === "kr" ? "KRW" : "USD";
    // 둘째 줄 = 토스 순위의 현재가(기준가 대비)·거래대금·거래량 — 토스 앱 순위 화면과 같은 낱말
    const sub = (x: Sized) => [x.last != null ? `현재가 ${money(x.last, cur)}${x.base != null ? ` (기준가 ${money(x.base, cur)})` : ""}` : "",
      x.amount != null ? `거래대금 ${m === "kr" ? won(x.amount, false) : money(x.amount, "USD")}` : "", x.volume != null ? `거래량 ${n0(x.volume)}` : ""].filter(Boolean).join(" · ") || undefined;
    if (mv?.up?.length) out.push({ kind: "up", label: "급등", rows: mv.up.map((x) => ({ name: x.name, value: rate1(x.change), tone: "up", mine: mineSet.has(x.symbol), sub: sub(x) })) });
    if (mv?.down?.length) out.push({ kind: "down", label: "급락", rows: mv.down.map((x) => ({ name: x.name, value: rate1(x.change), tone: "down", mine: mineSet.has(x.symbol), sub: sub(x) })) });
    if (hot?.length) out.push({ kind: "hot", label: "거래대금", rows: hot.map((x) => ({ name: x.name, value: rate1(x.change), tone: tone(x.change), mine: mineSet.has(x.symbol), sub: sub(x) })) });
    if (fb?.top.length) out.push({ kind: "foreign", label: "외국인 순매수", rows: fb.top.map((x) => ({ name: x.name, value: won(x.amount, false), mine: mineSet.has(x.symbol) })) });
    if (fb?.sell?.length) out.push({ kind: "foreignSell", label: "외국인 순매도", rows: fb.sell.map((x) => ({ name: x.name, value: won(x.amount, false), mine: mineSet.has(x.symbol) })) });
    return out;
  };
  // 출입증(25단계): 키가 없으면 처음 한 번 저절로 연다. 닫으면 다시 안 띄운다 — 머리줄 단추로 언제든 연다.
  const stageRef = useRef<HTMLDivElement>(null);
  const [pass, setPass] = useState<null | "first" | "open">(null);
  const asked = useRef(false);
  useEffect(() => {
    if (account?.setup === "keys" && !asked.current) { asked.current = true; setPass("first"); }
  }, [account?.setup]);
  const z = cam.zoom;
  const at = (x: number, y: number, w?: number, h?: number) => ({ left: x * z, top: y * z, width: w != null ? w * z : undefined, height: h != null ? h * z : undefined });
  const placeOf = (spot: string) => {
    const P = sceneRef.current?.planOf();
    if (!P) return "bottom" as const;
    if (spot.startsWith("line:") && (stageRef.current?.clientWidth ?? 0) >= 900) return "side" as const;
    const y = spot.startsWith("line:") ? P.lines[Number(spot.split(":")[1])]?.hit.y ?? 0 : spot === "vault" ? P.vault.y : P.office.y;
    return y > P.H * 0.5 ? "top" as const : "bottom" as const;
  };

  // ⑤ 라인 상세 = 카메라가 그 라인으로 다가간다(목업 4판): 그림판·글판을 통째로 정수 2배로 키워 그 라인을 왼쪽 빈 곳 가운데에,
  //   오른쪽엔 상세 판. 장면 좌표는 그대로라 그림과 글판이 갈라지지 않는다. 다가간 동안 그림은 못 누르고, 밖을 누르면 물러난다.
  // 업종 구역 머리(⑦) — 업종 딱지는 구역의 첫 라인 명판에만(장면의 점선 칸과 같은 묶음, `layout.sectorRuns`).
  const secHeads = new Set(plan ? sectorRuns(plan.lines.slice(0, items.length), state.lines.map((l) => l.sector)).map((r) => r.i) : []);
  const zoomed = !!talk && !!plan && placeOf(talk) === "side" ? (() => {
    const L = plan!.lines[Number(talk!.split(":")[1])], st = stageRef.current;
    if (!L || !st) return null;
    const sw = st.clientWidth, sh = st.clientHeight, panel = Math.min(440, sw * 0.44) + 20;
    const cx = (L.hit.x + L.hit.w / 2 - cam.x) * z, cy = (L.hit.y + L.hit.h / 2 - cam.y) * z;
    // 이미 3배 이상으로 그린 큰 창(1920 등)에서 2배 더 당기면 6배 — 도트가 너무 커져 무엇을 보는지 안 읽힌다(실계좌 1920 으로 봄).
    //   그때는 당기지 않고 금색 귀만 — 단 그 라인이 상세 판 밑에 깔리면 보이게 2배로 당긴다.
    const k = z >= 3 && (L.hit.x + L.hit.w - cam.x) * z < sw - panel ? 1 : 2;
    // 무대 밖(빈 검은 띠)이 안 보이게 가둔다 — 그림 오른쪽은 상세 판 밑으로 들어가도 된다.
    const tx = Math.min(0, Math.max(-sw * (k - 1), Math.round((sw - panel) / 2 - k * cx))), ty = Math.min(0, Math.max(-sh * (k - 1), Math.round(sh / 2 - k * cy)));
    return { box: L.hit, style: k === 1 ? {} : { transform: `translate(${tx}px, ${ty}px) scale(2)`, transformOrigin: "0 0" } };
  })() : null;
  // 다가가기를 켜고 끌 때 Phaser 가 캔버스 자리(누른 점 → 장면 좌표)를 바로 다시 재게 한다 — 안 그러면 물러난 직후의 첫 누름이 2배 자리로 계산된다.
  const zoomOn = !!zoomed;
  useEffect(() => {
    sceneRef.current?.scale?.refresh();
    const id = requestAnimationFrame(() => sceneRef.current?.scale?.refresh());
    return () => cancelAnimationFrame(id);
  }, [zoomOn]);

  return (
    <div className="plant">
      <header className="plant-top">
        <h1 title="내 주식 공장 — 토스 계좌를 공장 그림으로 보여 줘요. 라인 하나가 가진 종목 하나예요."><i aria-hidden="true" /><span className="pt-long">내 주식 </span>공장</h1>
        <p className="plant-status" title={statusText}>
          {(["kr", "us"] as const).map((m) => {
            const ph = phaseOf(m);
            if (!ph) return null;
            const lamp = ph.phase === "regular" ? "on" : ph.phase === "closed" || ph.phase === "holiday" ? "off" : "half";
            return <span key={m} className="ps-chip" data-lamp={lamp} title={`${MARKET_NAME[m]} ${PHASE_WORDS[ph.phase]}`}><i aria-hidden="true" />{MARKET_NAME[m]} <b>{PHASE_SHORT[ph.phase] ?? PHASE_WORDS[ph.phase].split(" — ")[0]}</b></span>;
          })}
          {!phaseOf("kr") && !phaseOf("us") && <span className="ps-chip" data-lamp="off"><i aria-hidden="true" />{floorDown ? "장 정보 못 받음" : "장 운영 시간 받는 중…"}</span>}
        </p>
        {/* 맨 위 띠(2026-12-17 ④ — 칠판 둘을 올림): 시장별 평가·총 수익률·오늘, 매수 가능 금액. 통화는 더하지 않는다. */}
        <p className="plant-sum" aria-label="시장별 총 수익률">
          {(["kr", "us"] as const).map((m) => {
            const s = mk(m), n = all.filter((i) => i.market === m).length, otc = all.filter((i) => i.market === m && blind(i)).length;
            if (!s && !n) return null;
            return (
              <span key={m} className="psum" data-market={m} title={s ? `${MARKET_NAME[m]} 총 수익률 — ${n}종목 · 손익 ${money(s.pnl, s.currency, true)} · 평가 ${money(s.value, s.currency)} · 오늘 ${money(s.daily, s.currency, true)}` : undefined}>
                <small>{MARKET_NAME[m]}</small>
                {s ? <><b>{money(s.value, s.currency)}</b><em className={tone(s.pnlRate)}><span className="pr-2">{rate(s.pnlRate)}</span>{/* 폰 머리줄은 좁아 소수 한 자리(아주 좁으면 % 도 뺀다 — plant.css) */}<span className="pr-1" aria-hidden="true">{rate1(s.pnlRate).replace("%", "")}<s>%</s></span></em><i className={tone(s.daily)}>오늘 {money(s.daily, s.currency, true)}</i></> : <i>보유 종목 없음</i>}
                {otc ? <i className="pb-otc" title={`시세 없는 ${otc}종목(장외 등)은 토스 합계에 0원으로 들어가 있어요(토스가 현재가를 0으로 줘요)`}>시세 없음 {otc}종목</i> : null}
              </span>
            );
          })}
          {account?.cash && (["KRW", "USD"] as const).some((c) => account.cash?.[c] != null) && (
            <span className="psum" data-k="cash" title="미수 없이 지금 주문에 쓸 수 있는 현금(토스 매수 가능 금액)"><small>매수 가능</small>
              <b>{(["KRW", "USD"] as const).filter((c) => account.cash?.[c] != null).map((c) => short(account.cash?.[c], c)).join(" · ")}</b></span>)}
        </p>
        {pages > 1 && (
          <div className="plant-pages" role="tablist" aria-label="쪽">
            {Array.from({ length: pages }, (_, k) => (
              <button key={k} role="tab" aria-selected={k === pg} data-on={k === pg} onClick={() => { setPage(k); setTalk(null); }}>
                <span className="pp-n">{k + 1}</span><span className="pp-w">쪽</span> <small>{Math.min(MAX_LINES, lineAll.length - k * MAX_LINES)}</small></button>
            ))}
          </div>
        )}
        {account?.virtual ? (
          <span className="plant-pass" data-on="virtual" role="status"
            title="가상 토스 — 이 PC 안의 연습용 가상 계좌. 보유 종목·현금·주문은 모두 연습용이고, 주문도 실제로 나가지 않아요.">
            {/* 「가상 토스」만으로는 지금 상태인지 누르면 바뀌는 단추인지, 진짜 돈인지 몰랐다(지시 17-4, 처음 보는 사람 셋) — 차트 머리줄과 같은 말 */}
            <i aria-hidden="true" /><span>연습용 가상 계좌 · 실제 돈 아님</span></span>
        ) : (
        <button className="plant-pass" data-on={account?.available ?? false} onClick={() => setPass("open")} aria-haspopup="dialog"
          title={account?.available ? "토스 연결됨 — 키 바꾸기·연결 끊기" : "토스 연결 — 토스 API 키로 내 계좌 연결"}>
          <i aria-hidden="true" /><span>{account?.available ? "토스 연결됨 · 실제 계좌" : "토스 연결"}</span></button>
        )}
        <button className="plant-cur" data-cur={showCur} onClick={nextCur} disabled={!news?.fx}
          title={!news?.fx ? "환율을 아직 못 받아 국내는 원화, 미국은 달러로만 적어요"
            : `표시 통화: ${showCur === "own" ? "국내 ₩ · 미국 $" : showCur === "KRW" ? "모두 원화" : "모두 달러"} — 누르면 바뀌어요. 다른 통화 값은 토스 환율 ${news.fx.rate.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원으로 바꿔 적은 것이에요.`}
          aria-label={`표시 통화 바꾸기 — 지금 ${showCur === "own" ? "국내 ₩ · 미국 $" : showCur === "KRW" ? "원화" : "달러"}`}>
          <b data-on={showCur !== "USD"}>₩</b><b data-on={showCur !== "KRW"}>$</b></button>
        <button className="plant-help" onClick={() => setHelp(true)} aria-haspopup="dialog" title="그림 읽는 법" aria-label="그림 읽는 법">
          <i aria-hidden="true">?</i><span>그림 읽는 법</span></button>
        <button className="plant-help plant-viewset" onClick={() => setViewOpen(true)} aria-haspopup="dialog" title="보기 설정 — 차트 봉·종목 배치·하루 기록·움직임" aria-label="보기 설정">
          <i aria-hidden="true">≡</i><span>보기 설정</span></button>
      </header>
      <div className="plant-room" ref={room}>
      <div className="plant-float">
        {firstHint && <p className="plant-first" role="note">내 토스 계좌를 공장 그림으로 보여 줘요 · 라인 하나가 가진 종목 하나예요</p>}
        {away && <Away view={away} onClose={dismissAway} />}
        {/* 상태만 말하지 않고 할 일까지(2026-12-22 상태 점검) — 서버가 꺼진 채면 다시 연결만 기다려선 안 풀린다. */}
        {accDown && <p className="offline plant-offline" role="status">서버와 연결이 끊겼어요. 다시 연결하는 중이고, 화면은 마지막으로 받은 값이에요. 오래 이러면 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요.</p>}
        {account && !account.available && <p className="plant-empty" role="status">{account.reason ?? "계좌를 읽지 못했어요."}
          {" "}<button className="pe-pass" onClick={() => setPass("open")}>{account.setup === "keys" ? "토스 연결" : "연결 확인"}</button></p>}
        {account?.unknownCount ? <p className="plant-notice" role="status">토스가 지원하지 않는 시장({account.unknownMarkets?.join("·")})의 종목 {account.unknownCount}개 — 아직 표시하지 못해요.</p> : null}
        {/* 빈 계좌: 낮은 창·폰엔 주문 책상이 없어 살 길이 안 보였다 — 사무실 주문 칸을 바로 여는 단추를 단다. */}
        {account?.available && items.length === 0 && <p className="plant-empty">보유 종목이 없어요. 주식을 사면 여기에 종목별로 표시돼요.
          {" "}<button className="pe-pass" onClick={() => setTalk("office")}>새 종목 사기</button></p>}
        {/* 체결·장 운영(/floor)만 끊기면 아무 말이 없어 「근무표 받는 중」에 머물렀다(2026-12-22 상태 점검). 계좌가 끊긴 때는 위 띠 하나로. */}
        {floorDown && !accDown && <p className="plant-notice" role="status">체결·장 운영 정보를 받지 못하고 있어요. 그림의 움직임은 멈춰 있을 수 있지만 계좌 값은 맞아요. 다시 받는 중이에요.</p>}
        {notice && <p className="plant-notice" role="status">{notice}</p>}
        {(() => {
          const mine = new Set(items.map((it) => breakOf(it)?.key).filter(Boolean));
          const rows = Object.values(breakView?.breaker ?? {}).filter((r) => r.state !== "none" && mine.has(r.key));
          return rows.length ? <p className="plant-notice plant-breaker" role="status">{rows.map((r) => <span key={r.key}>{breakWords(r)} </span>)}
            <small>토스가 알려 준 것이 아니에요 — 지수 하락폭과 체결이 끊긴 시간으로 추정했어요.</small></p> : null;
        })()}
      </div>
      <div className="plant-stage" ref={stageRef} data-zoom={zoomed ? "1" : undefined}
        onPointerDown={zoomed ? (e) => { if (!(e.target as HTMLElement).closest(".talk")) setTalk(null); } : undefined}>
        <div className="plant-zoom" style={zoomed?.style}>
        <div ref={host} className="plant-canvas" aria-label="내 주식 공장 — 종목·주문·계좌 자리를 누르면 자세히. 끌면 화면이 옮겨져요." />
        {plan && fit.ww > fit.w && (() => {
          // 넓은 공장 — 양 끝에 더 있음을 알리는 화살 단추(누르면 한 화면씩). 손가락·마우스로 끌어도, 휠로도 옮겨진다.
          const view = fit.w, left = cam.x > 0.5, right = cam.x + view < plan.W - 0.5;
          const go = (d: number) => sceneRef.current?.panTo(cam.x + d * (view - 40));
          return <>
            {left && <button className="plant-more" data-side="left" onClick={() => go(-1)} aria-label="공장 왼쪽 보기"><i aria-hidden="true">◀</i></button>}
            {right && <button className="plant-more" data-side="right" onClick={() => go(1)} aria-label="공장 오른쪽 보기(종목 더·주문)"><i aria-hidden="true">▶</i></button>}
          </>;
        })()}
        {plan && (
          <div className="plant-labels" style={{ transform: `translate(${-cam.x * z}px, ${-cam.y * z}px)`, fontSize: 4.6 * z, ["--u" as string]: `${z}px`, ...typeOf(z) } as React.CSSProperties}>
            {(() => {
              // 전광판 — 윗줄은 지금 시장 대표 지수(선을 그린 것) + 장 단계, 아랫줄은 쉬지 않고 흐르는 시세 띠(23단계 "시장처럼 바쁘게"):
              //   다른 지수 → 실시간 거래대금 위 10(▲▼ 한국식 색) → 오늘 오른 업종 → (국장) 코스피 투자자별 순매수 → 달러 환율. 자료가 없는 칸은 건너뛴다.
              const sec = news?.sectors?.[site] ?? [];
              const inv = site === "kr" ? news?.investors?.KOSPI : null;
              const hot = news?.hot?.[site] ?? [];
              const tag = <small>{MARKET_NAME[site]} {PHASE_SHORT[phaseOf(site)?.phase ?? ""] ?? ""}</small>;
              const pct = (r: number | null | undefined) => (r == null ? "—" : `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}%`);
              const items: Array<{ k: string; head?: string; body: JSX.Element }> = [];
              tvRows.slice(1).forEach((r) => items.push({ k: `ix-${r.key}`, body: <>{r.name} <b>{r.last != null ? r.last.toLocaleString("ko-KR", { maximumFractionDigits: 2 }) : "—"}</b> <i className={tone(r.change)}>{pct(r.change)}</i></> }));
              hot.forEach((h, k) => items.push({ k: `hot-${h.symbol}`, head: k === 0 ? "거래대금 위" : undefined,
                body: <>{k + 1}. {h.name} <i className={tone(h.change)}>{h.change == null ? "" : rate1(h.change)}</i></> }));
              sec.slice(0, 3).forEach((x, k) => items.push({ k: `sec-${x.name}`, head: k === 0 ? "오른 업종" : undefined, body: <>{x.name} <i className={tone(x.change)}>{rate1(x.change)}</i></> }));
              if (inv) items.push({ k: "inv", head: `코스피 ${inv.at && inv.date === new Date().toLocaleDateString("sv-SE") ? "오늘(잠정)" : inv.date?.slice(5).replace("-", "/")} 순매수`,
                body: <>외국인 <i className={tone(inv.foreigner)}>{won(inv.foreigner)}</i> · 기관 <i className={tone(inv.institution)}>{won(inv.institution)}</i> · 개인 <i className={tone(inv.individual)}>{won(inv.individual)}</i>
                  {inv.otherCorporation != null && <> · 기타법인 <i className={tone(inv.otherCorporation)}>{won(inv.otherCorporation)}</i></>}</> });
              if (inv?.breakdown) items.push({ k: "inv-br", head: "기관 세부",
                body: <>{Object.entries(inv.breakdown).filter(([, v]) => v).map(([k, v], i) => <span key={k}>{i ? " · " : ""}{INST_WORD[k] ?? k} <i className={tone(v)}>{won(v)}</i></span>)}</> });
              if (news?.fx) items.push({ k: "fx", head: "달러 환율", body: <><b>{news.fx.rate.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원</b> <i className={news.fx.change}>{news.fx.change === "up" ? "▲" : news.fx.change === "down" ? "▼" : "·"}</i>
                {news.fx.mid != null && <> · 매매기준율 {news.fx.mid.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원</>}</> });
              const run = items.map((x) => <span key={x.k} className="pb-item">{x.head && <em>{x.head}</em>}{x.body}</span>);
              const len = items.reduce((n, x) => n + (x.head?.length ?? 0) + 14, 0);
              return (
                <div className="plant-banner" data-market={site} title={tvMain?.proxy ? `미국 지수는 토스에 없어 지수 ETF(${tvRows.map((r) => r.proxy).join("·")})로 봐요` : undefined}
                  style={{ ...at(plan.tv.x - 3, plan.tv.y + plan.tv.h + 1, plan.tv.w + 6, 13), alignContent: "start", paddingTop: Math.floor((13 * z - 2 * Math.ceil(1.15 * parseInt(typeOf(z)["--fs-m"]))) / 2) }}>
                  {tvMain?.closes?.length ? <span className="pb-tf" title="선 = 하루에 한 점(그날 종가) — 일봉 고정">일봉 {tvMain.closes.length}일</span> : null}
                  <span data-main="true">{tvMain ? <>{tvMain.name} <b>{tvMain.last != null ? tvMain.last.toLocaleString("ko-KR", { maximumFractionDigits: 2 }) : "—"}</b> <i className={tone(tvMain.change)}>{pct(tvMain.change)}</i></> : "지수 받는 중…"}</span>
                  {tag}
                  <span className="pb-tape" aria-label="시세 띠">{items.length > 0 && <span className="pb-run" ref={(el) => { const c = el?.children[items.length] as HTMLElement | undefined; if (el && c) el.style.setProperty("--n", String(Math.max(1, Math.round((c.offsetLeft - el.offsetLeft) / z)))); }} style={{ animationDuration: `${Math.max(12, len * 0.45)}s` }}>{run}{run.map((x) => <span key={`2-${x.key}`} className="pb-item" aria-hidden="true">{x.props.children}</span>)}</span>}</span>
                </div>
              );
            })()}
            {plan.notice && (() => {
              // 오늘 시장 게시판 — 토스 앱 '실시간 순위' 의 맨 위 하나씩. 쪽지 = 이름 + 숫자뿐(사라·팔라 없음). 마우스를 올리면 위 셋.
              // 지금 시장 순위가 비었으면(장 전·직후) 다른 시장 것을 그 시장 이름으로.
              const has = (m: Market) => !!(news?.movers?.[m]?.up?.length || news?.movers?.[m]?.down?.length || (m === "kr" && news?.foreign?.top.length));
              const nm: Market = has(site) ? site : has(site === "kr" ? "us" : "kr") ? (site === "kr" ? "us" : "kr") : site;
              const mv = news?.movers?.[nm];
              const fb = nm === "kr" ? news?.foreign : null;
              // 쪽지 제목은 셋 다 같은 꼴 — 오늘이면 날짜를 안 붙이고, 지난 날 순위면 셋 다 날짜를 앞에(12/14 급등).
              const pre = (t?: string | null) => (dayOf(t) === "오늘" ? "" : `${dayOf(t)} `);
              const hot = news?.hot?.[nm];
              // 쪽지마다 위 10 을 5초에 한 칸씩 넘긴다(1위 → 2위 → …) — 누르면 순위 창에서 한눈에.
              const notes = [
                mv?.up?.length ? { k: "up" as const, head: `${pre(mv.at)}급등`, rows: mv.up.map((x) => ({ name: x.name, val: rate1(x.change) })) } : null,
                mv?.down?.length ? { k: "down" as const, head: `${pre(mv.at)}급락`, rows: mv.down.map((x) => ({ name: x.name, val: rate1(x.change) })) } : null,
                // 셋째 쪽지 — 국내는 외인 순매수, 그게 없는 미국(토스가 국내만 준다)은 같은 순위판의 거래대금
                fb?.top.length ? { k: "foreign" as const, head: `${pre(fb.at)}외국인 순매수`, rows: fb.top.map((x) => ({ name: x.name, val: won(x.amount, false) })) }
                  : hot?.length ? { k: "hot" as const, head: `${pre(mv?.at)}거래대금`, rows: hot.map((x) => ({ name: x.name, val: rate1(x.change) })) } : null,
              ].filter((x): x is NonNullable<typeof x> => !!x);
              const n = plan.notice;
              return (
                <div className="plant-notice-board" data-market={nm} style={at(n.x + 5, n.y + 5, n.w - 10, n.h - 10)}
                  title={notes.length ? notes.map((x) => `${MARKET_NAME[nm]} ${x.head} — ${x.rows.map((r) => `${r.name} ${r.val}`).join(", ")}`).join("\n") : undefined}>
                  {notes.length ? notes.map((x) => { const k = rot % x.rows.length, r = x.rows[k]; return (
                    <div key={x.k} className="pn-note" data-kind={x.k} role="button" tabIndex={0} aria-label={`${MARKET_NAME[nm]} ${x.head} 위 10 보기`}
                      onClick={() => setRank({ kind: x.k, m: nm })} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setRank({ kind: x.k, m: nm }); } }}>
                      <i aria-hidden="true" />
                      <small>{nm !== site ? `${MARKET_NAME[nm]} ` : ""}{x.head} {k + 1}위</small>
                      <b key={k}><Marquee text={r.name} /></b>
                      <em>{r.val}</em>
                    </div>
                  ); }) : <span className="pn-none">오늘 순위는 아직 없어요 — 장이 열리면 보여요</span>}
                </div>
              );
            })()}
            {plan.lines.slice(0, items.length).map((l) => {
              const it = items[l.i];
              const f = lineOf(it);
              return (
                <div key={l.i} className="plant-card" data-line={l.i} data-watch={it.watch ? "1" : undefined} data-open={state.lines[l.i]?.open ?? false} data-hat={hatOf(l.i)}
                  // 마우스는 그림(캔버스)을 눌러 라인 창을 연다 — 키보드는 이 이름판에 Tab 으로 닿아 Enter 로 같은 창을 연다(지시 10-2).
                  role="button" tabIndex={0} aria-label={`${it.name} 라인 창 열기 — 시세·주문`}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setTalk(`line:${l.i}`); } }}
                  title={`${it.name} · ${money(it.value, it.currency)} · ${qty(it.quantity)} · 수익률 ${rate(it.pnlRate)} · 오늘 ${rate(it.dailyRate)}`}
                  style={at(l.card.x, l.card.y, l.card.w, CARD.h)}>
                  <Badge it={it} z={z} />
                  {it.watch ? <>
                    <div className="pc-l"><b>{it.name}</b><span className="pc-tour">관심</span></div>
                    <div className="pc-r" title="관심 종목 — 이 브라우저 관심 목록이에요. 보유하지 않아 손익이 없어요"><strong>{(() => { const v = lastOf(it); return v != null ? money(v, it.currency) : "—"; })()}</strong><em className="flat">관심 목록</em></div>
                  </> : <><div className="pc-l"><b>{it.name}</b><span>{qty(it.quantity, true)}</span></div>
                  {blind(it)
                    ? <div className="pc-r" title="토스가 이 종목 현재가를 0으로 줘요 — 시세를 모르는 것이지 값이 0 이라는 뜻이 아니에요(장외·상장 전·오래 멈춘 종목)."><strong>시세 없음</strong><em className="flat">{haltWord(it.symbol) ?? "값 모름"}</em></div>
                    : <div className="pc-r"><strong>{short(it.value, it.currency)}</strong><em className={tone(it.pnlRate)}>{rate1(it.pnlRate)}</em></div>}</>}
                  {(f?.vi || f?.limit?.near || f?.warnings?.length) ? <i className="plant-flag" aria-label="알림">!</i> : null}
                  {powerOff(it) ? <i className="pc-halt" data-halt="breaker">매매 정지(추정)</i>
                    : haltOf(it.symbol) && !blind(it) && <i className="pc-halt" data-halt={haltOf(it.symbol)}>{haltWord(it.symbol)}</i>}
                  {(() => {
                    // 호가 잔량 막대(24단계) — 토스 호가창 아래 '구매 대기 | 판매 대기' 막대 그대로: 왼쪽 빨강 = 사려는 잔량, 오른쪽 파랑 = 팔려는 잔량.
                    const bk = bookView?.books?.[it.symbol];
                    if (!bk || bk.bid + bk.ask <= 0) return null;
                    // 26단계 4차: 가운데 눈금을 뺐다 — 눈금이 막대를 '사려는 칸 | 팔려는 칸' 두 칸으로 보이게 해, 사려는 쪽이 반을 넘으면 두 칸이 다 빨갛게 읽혔다.
                    // 빨강·파랑이 갈리는 자리 하나만 남기고, 그 자리는 그림 칸(명판 폭 − 양옆 4칸 = BOOK_U 칸) 단위로 끊는다.
                    const share = bk.bid / (bk.bid + bk.ask);
                    const red = Math.min(BOOK_U - 1, Math.max(1, Math.round(share * BOOK_U)));
                    return <i className="pc-book" style={{ ["--bidu" as string]: red }}
                      title={`호가 잔량(5호가) — 매수 잔량 ${qty(bk.bid, true)} · 매도 잔량 ${qty(bk.ask, true)}`} aria-hidden="true" />;
                  })()}
                  {(() => {
                    const os = ordersOf(it.symbol), cs = condsOf(it.symbol), ev = corpView?.events?.[it.symbol]?.[0];
                    const buy = os.filter((o) => o.side === "buy").reduce((n, o) => n + left(o), 0), sell = os.filter((o) => o.side === "sell").reduce((n, o) => n + left(o), 0);
                    if (!os.length && !cs.length && !ev) return null;
                    return <span className="pc-chips">
                      {ev && <a data-chip="corp" href={ev.url} target="_blank" rel="noreferrer"
                        title={`DART 공시 ${ev.date.slice(5).replace("-", "/")} — ${ev.title}${ev.withdrawn ? " · 철회한 공시" : ""}. 최근 90일 공시 ${corpView?.events?.[it.symbol]?.length ?? 1}건. 누르면 DART 원문(일정·조건은 원문에)`}>
                        {ev.kind}{ev.withdrawn ? " 철회" : ""} {ev.date.slice(5).replace("-", "/")}</a>}
                      {os.some((o) => o.side === "buy") && <i data-chip="buy" title="매수 대기 주문 — 기계 앞 빨간 지시서">매수 대기 {buy ? qty(buy, true) : ""}</i>}
                      {os.some((o) => o.side === "sell") && <i data-chip="sell" title="매도 대기 주문 — 선반 앞 파란 지시서">매도 대기 {sell ? qty(sell, true) : ""}</i>}
                      {cs.length > 0 && <i data-chip="watch" title="조건주문 — 선반 위 감시 센서">감시 {cs.length}</i>}
                    </span>;
                  })()}
                  {(() => {
                    // 명판 꼬리표(25단계) — 업종과 거래대금 순위를 명판 아래 한 장에. 예전엔 순위는 위 딱지 줄, 업종은 아래 꼬리표로 갈라져
                    // 라인마다 위아래로 글이 붙어 어수선했다. 위 딱지 줄은 이제 주문·감시(드문 것)만. 업종 등락은 화살표(한국식 색), % 는 마우스.
                    // 같은 구역의 둘째 라인부터는 업종 딱지를 안 붙인다 — 구역 칸이 이미 묶어 보이고, 이름은 머리에 한 번.
                    const sec = secHeads.has(l.i) ? sectorView?.sectors?.[it.symbol] : undefined, rk = news?.ranks?.[it.market]?.[it.symbol];
                    if (!sec && !rk) return null;
                    return (
                      <span className="pc-under">
                        {sec && <span className="pc-sector" title={`토스 업종 '${sec.name}' — 오늘 업종 전체 등락${sec.change == null ? "은 아직 없어요" : ` ${rate1(sec.change)}`}. 이 종목이 업종과 같이 움직이는지 견줘 봐요`}>
                          {sec.change != null && <b className={tone(sec.change)}>{sec.change > 0 ? "▲" : sec.change < 0 ? "▼" : "·"}</b>}<Marquee text={sec.name} /></span>}
                        {rk && <i className="pc-rank" title={`${MARKET_NAME[it.market]} 전체 거래대금 ${rk}위(실시간) `}>거래대금 {rk}위</i>}
                      </span>);
                  })()}
                  {(() => {
                    const a = account?.activity?.[it.symbol];
                    if (!a || !(a.bought || a.sold)) return null;
                    return <i className="plant-tag" data-tag={a.bought >= a.sold ? "in" : "out"}>
                      {a.bought ? `+${qty(a.bought)} 매수` : ""}{a.bought && a.sold ? " · " : ""}{a.sold ? `−${qty(a.sold)} 매도` : ""}</i>;
                  })()}
                </div>
              );
            })}
            {plan.lines.slice(0, items.length).map((l) => (lineOf(items[l.i])?.limit?.near
              ? <div key={`full${l.i}`} className="plant-full" style={at(l.pile.x - 2, l.pile.y - 2.5 * PILE.h, PILE.cols * PILE.w + 4)}>
                  {lineOf(items[l.i])?.limit?.near === "upper" ? "만차" : "정체"}</div> : null))}
            {/* 동 이름판(2026-12-17 ②) — 위 벽돌 벽. 장 단계 등(초록 정규장 · 주황 장 밖 · 꺼짐 닫힘) + 대표 지수. 장 단계가 바뀌면 3초 흔들린다(종). */}
            {plan.signs.map((sg) => {
              const ph = phaseOf(sg.m), ix = outside ? outside.indexes[outside.defaults[sg.m]] : undefined;
              const lamp = !ph ? "off" : ph.phase === "regular" ? "on" : ph.phase === "closed" || ph.phase === "holiday" ? "off" : "half";
              const hm = (ms: number) => stampOf(ms).split(" ")[1];
              const pct = (r: number | null | undefined) => (r == null ? "" : `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}%`);
              const word = ph ? PHASE_SHORT[ph.phase] ?? "—" : floorDown ? "장 정보 없음" : "받는 중";
              return (
                <div key={`sign-${sg.m}-${bell}`} className="plant-sign" data-m={sg.m} data-one={sg.h < 20 ? "1" : undefined} data-ring={bell > 0 ? "1" : undefined}
                  style={at(sg.x, sg.y, sg.w, sg.h)} title={`${MARKET_NAME[sg.m]} 주식 — ${ph ? PHASE_WORDS[ph.phase] : "장 운영 시간을 받는 중"}${ph?.next ? ` · 다음 ${PHASE_SHORT[ph.next.phase] ?? ""} ${hm(ph.next.at)}` : ""}${ix && !ix.error ? ` · ${ix.name} ${pct(ix.change)}` : ""}`}>
                  <i data-lamp={lamp} aria-hidden="true" />
                  <b>{MARKET_NAME[sg.m]} <s>주식 · </s>{word}</b>
                  {ix && !ix.error && <span>{ix.name} <em className={tone(ix.change)}>{pct(ix.change)}</em></span>}
                </div>
              );
            })}
            {/* 한 열 안에서 시장이 바뀌는 곳(두 동을 열로 못 가를 때 — 폰) — 바뀐 라인 명판 옆 빈 바닥(선반 열)에 그 동 이름 팻말(명판 위에 두면 윗줄 벨트 다리를 덮었다 — 실계좌 폰 2026-12-21). 위 벽 이름판은 열 맨 위 라인의 동을 따른다. */}
            {plan.lines.slice(0, items.length).map((l, k, ls) => {
              const p = k > 0 ? ls[k - 1] : null, it = items[l.i];
              if (!p || p.col !== l.col || !it || items[p.i]?.market === it.market) return null;
              return <div key={`bldg${l.i}`} className="plant-bldg" data-m={it.market} style={at(l.pile.x, l.card.y - 5, 26, 8)}>{MARKET_NAME[it.market]}</div>;
            })}
            {/* ③ 동 경계 기둥의 환전 판 — 국내·미국 열이 갈렸을 때만. 토스 매수 환율 그대로(통화를 더하지는 않는다). */}
            {plan.split != null && news?.fx && (
              <div className="plant-fx" style={at((plan.corridor ? plan.corridor.x + plan.corridor.w / 2 : plan.split) - 20, plan.hall.y - 12, 41, 11)}
                title={`환전 — 토스 매수 환율 1달러 ${news.fx.rate.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원${news.fx.at ? ` (${news.fx.at})` : ""}. 국내 주식은 원화, 미국 주식은 달러로 따로 계산`}>
                $ <b>{Math.round(news.fx.rate).toLocaleString("ko-KR")}</b>원</div>)}
            <div className="plant-slate" style={at(plan.slate.x, plan.slate.y, plan.slate.w, plan.slate.h)}>
              <div><span><i data-dot="gold" />{inc ? `${inc.month}월 배당` : "이달 배당"}</span>
                <b data-wait={inc ? undefined : ""}>{inc ? curs.map((c) => money(inc.monthDividends[c] ?? 0, c)).join(" · ") : account?.incomeLoading ? "거래내역 받는 중…" : "—"}</b></div>
              <div data-wide title={inc ? curs.map((c) => realWord(c, true)).join(" · ") : undefined}>
                <span><i data-dot="red" />{inc?.year ?? ""} 실현수익 (배당+매매차익{allPartial() ? ", 일부 제외" : ""})</span>
                <b data-wait={inc ? undefined : ""}>{inc ? curs.map((c) => realWord(c, true)).join(" · ")
                  : account?.incomeLoading ? "거래내역 받는 중…" : account?.available ? "거래내역 못 받음" : "—"}</b></div>
            </div>
            {/* 라인 공사 — 안 가진 종목에 건 매수 주문(빈 자리 앞에서부터, 첫 창고에만). 장이 닫혔으면 공사 쉼 */}
            {pg === 0 && incoming.slice(0, plan.bays.length).map((os, k) => {
              const b = plan.bays[k], o = os[0];
              const n = os.reduce((m, x) => m + left(x), 0);
              return (
                <div key={o.symbol} className="plant-card plant-incoming" style={at(b.x + 2, b.y - 12, CARD.w, CARD.h)}
                  title={os.map(orderWords).join(" · ")}>
                  <i className="pc-badge" aria-hidden="true"><span className="pc-ch">+</span></i>
                  <div className="pc-l"><b>{o.name ?? o.symbol}</b><span>{busy(o.currency === "KRW" ? "kr" : "us") ? "매수 대기" : "매수 대기 · 장 닫힘"}</span></div>
                  <div className="pc-r"><strong>{n ? qty(n, true) : money(o.amount, o.currency)}</strong><em>{o.price != null ? money(o.price, o.currency) : KIND_WORD[o.kind]}</em></div>
                </div>
              );
            })}
            {/* 사무실 데스크 모니터 — 누르기 전에 읽혀야 할 것만: 국내 장 단계·다음 바뀜 / 대기·감시 주문 / 미국 장 단계·다음 바뀜 */}
            {plan.desks.map((d, k) => {
              const m = d.who === "a" ? "kr" : d.who === "c" ? "us" : null;
              const ph = m ? phaseOf(m) : null;
              const hm = (ms: number) => stampOf(ms).split(" ")[1];
              const lines: [string, string?][] = m
                ? (ph ? [[PHASE_SHORT[ph.phase] ?? "—", ph.phase === "regular" ? "on" : undefined], [ph.next ? `${PHASE_SHORT[ph.next.phase] ?? ""} ${hm(ph.next.at)}` : ""]] : floorDown ? [["장 정보", "dim"], ["못 받음", "dim"]] : [["장 운영", "dim"], ["받는 중", "dim"]])
                : [[account?.orders ? (account.orders.length ? `체결 대기 ${account.orders.length}` : "체결 대기 0") : "—", account?.orders?.length ? "on" : undefined],
                   [`조건주문 ${account?.conditional?.length ?? 0}`, "dim"]];
              return (
                <Fragment key={`desk${k}`}>
                  <div className="plant-screen" style={at(d.x + 3, d.y - 16, 24, 11)} data-dark={state.dark ? "1" : undefined}>
                    {lines.map(([t, c], i) => <span key={i} data-c={c}>{t}</span>)}
                  </div>
                  <div className="plant-deskplate" style={at(d.x + 14, d.y + 5, 18)}>{m ? MARKET_NAME[m] : "주문"}</div>
                </Fragment>
              );
            })}
            {/* 좁은 현황판에 원화·달러 두 칸이면 토스 낱말 그대로는 칠판 밖으로 밀린다 — 그때만 줄인 이름(한 줄 모드의 「평가」와 같은 말), 원래 이름은 title 에. */}
            {/* 「내 계좌」 현황판 — 금고방 판벽. 계좌번호는 안 쓴다. 통화는 칸을 나눠 더하지 않는다. */}
            {plan.ledger ? (() => {
              const L = plan.ledger, rowsFit = Math.max(1, Math.floor((L.h - 18) / 5));
              const cs = (["KRW", "USD"] as const).filter((c) => c === "KRW" || items.some((i) => i.currency === "USD") || account?.cash?.USD != null);
              const ms = (c: "KRW" | "USD") => (["kr", "us"] as const).map((m) => mk(m)).filter((x) => x?.currency === c);
              const sum = (c: "KRW" | "USD", f: (x: MarketSum) => number | null) => { const xs = ms(c); return xs.length ? xs.reduce((a, x) => a + (f(x!) ?? 0), 0) : null; };
              const unset = (c: string) => flows ? flows.unsettled.filter((u) => u.currency === c).reduce((a, u) => a + u.amount, 0) : null;
              const rec = (c: string, k: string) => flows ? (flows.recent[c]?.[k] ?? 0) : null;
              const rows: [string, (c: "KRW" | "USD") => string][] = [
                ["평가금액", (c) => short(sum(c, (x) => x.value), c)],
                ["투자원금", (c) => short(sum(c, (x) => x.invested), c)],
                ["공제 후 평가", (c) => short(sum(c, (x) => x.valueAfter ?? null), c)],
                ["결제 대기", (c) => { const v = unset(c); return v == null ? "—" : v ? short(v, c) : "없음"; }],
                ["30일 입·출금", (c) => { const i = rec(c, "deposit"), o = rec(c, "withdrawal"); return i == null || o == null ? "—" : !i && !o ? "없음"
                  : [i ? `+${short(i, c)}` : "", o ? `−${short(o, c)}` : ""].filter(Boolean).join(" ") }],
              ];
              return (
                <div className="plant-ledger" style={at(L.x + 4, L.y + 4, L.w - 8, L.h - 8)}
                  title="토스 계좌에서 읽은 값 — 계좌번호는 적지 않아요. 원화·달러는 더하지 않고 칸을 나눠요. 누르면 자세히">
                  {L.h < 23 ? <div className="pl-head" data-one="1"><b>내 계좌</b><span>평가 {cs.map((c) => (account ? short(sum(c, (x) => x.value), c) : "—")).join(" · ")}</span></div> : <><div className="pl-head">{L.w >= 110 ? <><b>내 계좌{account?.accountType ? ` (${account.accountType})` : ""}</b><span>{items.length}종목 · 체결 대기 {account?.orders?.length ?? 0}</span></> : <b>내 계좌 · {items.length}종목</b>}</div>
                  <table><tbody>{rows.slice(0, rowsFit).map(([k, f]) => <tr key={k}><th title={k}>{L.w < 110 && cs.length > 1 ? (NARROW[k] ?? k) : k}</th>{cs.map((c) => <td key={c}>{account ? f(c) : "—"}</td>)}</tr>)}</tbody></table></>}
                </div>
              );
            })() : null}
            {/* 금고방 가구 이름패(26단계 6차, 사용자: "일목요연하게 할말이 정확하게") — 셋 다 같은 꼴·같은 높이: 윗줄 정확한 이름, 아랫줄 값 하나.
                숫자는 이름패에만 둔다(유리 딱지·금고 창 글씨를 겹쳐 두지 않는다). */}
            {(() => {
              const c0 = plan.cases[0], c1 = plan.cases[1], sf = plan.safe;
              const top = Math.max(plan.vault.y + 1, c0.y - 13);
              const plaque = (k: string, x: number, w: number, name: string, value: React.ReactNode, title: string, vc?: string) => (
                <div key={k} className="plant-plaque" style={at(x + Math.floor(w / 2) - Math.ceil(Math.max(w + 4, 46) / 2), top, Math.max(w + 4, 46), 12)} title={title}>
                  <span>{name}</span><b className={vc}>{value}</b></div>);
              return [
                plaque("div", c0.x, c0.w, `${inc?.year ?? ""} 배당(세후)`, inc ? curs.map((c) => short(divs[c] ?? 0, c)).join(" · ") : account?.incomeLoading ? "거래내역 받는 중" : "—",
                  "올해 받은 배당(세후) — 금괴 하나 = ₩1,000 · $1"),
                plaque("all", c1.x, c1.w, "전체 손익률", rate(account?.all?.pnlRate),
                  `토스가 원화로 환산해 낸 전체 수익률 — 노란 선까지가 산 값, 위 빨간 띠 묶음 = 번 몫, 아래 파란 점선 빈 묶음 = 잃은 몫 · 오늘 ${rate1(account?.all?.dailyRate)}`, tone(account?.all?.pnlRate)),
                plaque("cash", sf.x, sf.w, "매수 가능 금액",
                  <span className="plant-cash">{account?.cash ? (["KRW", "USD"] as const).filter((c) => account.cash?.[c] != null).map((c) => short(account.cash?.[c], c)).join(" · ") : account?.available ? "—" : ""}</span>,
                  "미수 없이 지금 주문에 쓸 수 있는 현금(토스 매수 가능 금액)"),
              ];
            })()}
            {zoomed && <div className="plant-focus" style={at(zoomed.box.x - 2, zoomed.box.y - 2, zoomed.box.w + 4, zoomed.box.h + 4)} aria-hidden="true"><i /><i /><i /><i /></div>}
            {(flows?.unsettled.length ?? 0) > 0 && <div className="pc-settle" style={at(plan.safe.x + 1, plan.safe.y + plan.safe.h - 1)}
              title="매수·매도 대금이 아직 결제되지 않았어요(국내 D+2) — 누르면 날짜와 금액">결제 대기 {flows!.unsettled.length}</div>}

          </div>
        )}
        </div>
        {talk && talkView && <Talk view={talkView} talkKey={talk} place={placeOf(talk)} onClose={() => setTalk(null)} />}
      </div>
      </div>
      {help && <Legend onClose={() => setHelp(false)} />}
      {viewOpen && <ViewSettings onClose={() => setViewOpen(false)} />}
      {rank && (() => {
        const markets = (["kr", "us"] as const).filter((m) => boardsOf(m).length).map((m) => ({ m, name: MARKET_NAME[m] }));
        const mv = news?.movers?.[rank.m];
        const t = rank.kind === "foreign" ? news?.foreign?.at : mv?.at;
        const hm = t ? new Date(t).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }) : null;
        return <RankWin market={rank.m} markets={markets} boards={boardsOf(rank.m)} kind={rank.kind} at={`${MARKET_NAME[rank.m]} · ${dayOf(t)}${hm ? ` ${hm}` : ""} 기준`}
          onKind={(k) => setRank({ ...rank, kind: k })} onMarket={(m) => setRank({ kind: boardsOf(m).some((b) => b.kind === rank.kind) ? rank.kind : "up", m })} onClose={() => setRank(null)} />;
      })()}
      {pass && <Setup first={pass === "first"} onClose={() => setPass(null)} onConnected={() => setAgain((n) => n + 1)} />}
    </div>
  );
}
