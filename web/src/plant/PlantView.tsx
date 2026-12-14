/** 투자 공장 `#factory` — 21단계. 내 실제 토스 계좌를 앞에서 자른 공장으로 그린다(사용자가 처음 보여 준 '주식 공장' 그림의 구도).
 *
 *  자료: 계좌(`/account`: 보유·시장별 손익·배당·실현) · 바닥(`/floor`: 체결·VI·상하한가·유의·근무 단계) · 맥박(`/pulse`: 작업자·경광등)
 *  · 창밖(`/outside`: 지수 날씨). **읽기만 한다 — 주문은 내지 않는다**(사용자: "읽기부터, 주문은 나중에").
 *  탭이 안 보이면 묻지 않는다(`useVisible`). 서버 오류 글을 그대로 내지 않는다. 명령형 문장을 쓰지 않는다. 점수·보상을 만들지 않는다. */
import Phaser from "phaser";
import { useEffect, useMemo, useRef, useState } from "react";

import { factory } from "../api";
import type { FactoryOutside, FactoryPulse, OutsideIndex } from "../types";
import { outsideWords, useVisible } from "../factory/words";
import { Talk, type TalkView } from "./Talk";
import { type Phase, PlantScene, type PlantState, type Tick, hatOf, pileOf } from "./PlantScene";
import { CARD, PILE, type Plan } from "./layout";
import { Legend } from "./Legend";
import { Away, useAway } from "./Away";
import "./plant.css";

type Market = "kr" | "us";
export interface AccountItem {
  provider: string; symbol: string; name: string; market: Market; currency: "KRW" | "USD";
  quantity: number; last: number | null; avg: number | null; invested: number | null; value: number | null;
  pnl: number | null; pnlRate: number | null; daily: number | null; dailyRate: number | null;
}
interface MarketSum { currency: "KRW" | "USD"; invested: number | null; value: number | null; pnl: number | null; pnlRate: number | null; daily: number | null }
export interface AccountView {
  available: boolean; reason?: string;
  markets?: Partial<Record<Market, MarketSum>>;
  all?: { pnlRate: number | null; dailyRate: number | null };
  items?: AccountItem[];
  income?: { year: number; month: number; dividends: Record<string, number>; monthDividends: Record<string, number>;
    realized: Record<string, number>; partial: string[]; truncated: boolean } | null;
  incomeLoading?: boolean;
  /** 종목마다 최근 30일 산·판 수량과 올해 받은 배당(`account.activity_of`). */
  activity?: Record<string, { bought: number; sold: number; lastTrade: string | null; dividends: Record<string, number> }>;
}
interface FloorLine {
  provider: string; symbol: string; phase?: Phase; active?: boolean; auction?: boolean; ticks?: Tick[];
  limit?: { near: "upper" | "lower" | null } | null; warnings?: Array<{ code: string; name: string | null }>; vi?: boolean; error?: string;
}
interface FloorView { lanes: FloorLine[]; phases: Record<string, { phase: Phase; next: { phase: Phase; at: number } | null }> }

export const PHASE_WORDS: Record<Phase, string> = {
  pre: "프리마켓 — 거래가 난 라인만 돈다",
  open_auction: "시가 단일가 — 주문만 모이고 벨트는 멈췄다",
  regular: "정규장 — 전 라인 가동",
  close_auction: "종가 단일가 — 벨트가 멈췄다",
  after: "애프터마켓 — 거래가 난 라인만 돈다",
  day: "데이마켓(토스 주간거래) — 거래가 난 라인만 돈다",
  closed: "장이 닫혔다 — 소등",
  holiday: "휴장일",
};
const MARKET_NAME: Record<Market, string> = { kr: "국장", us: "미장" };
/** 창고 하나에 라인 8개 — 넘으면 공장을 늘리지 않고 1창고·2창고로 나눠 본다(평가액 순으로 8개씩). */
const MAX_LINES = 8;
/** 금괴 하나 = 올해 받은 배당 ₩1,000 · $1(통화마다 18개까지). 단위가 범례에 그대로 적힌다. */
const GOLD_UNIT = { krw: 1000, usd: 1 };

/** 라인 옆 동전 — 그 종목 올해 배당, 금괴와 같은 단위(₩1,000·$1)로 4개까지. */
const coinsOf = (v: number, cur: "KRW" | "USD") => Math.min(4, Math.ceil(Math.max(0, v) / (cur === "KRW" ? GOLD_UNIT.krw : GOLD_UNIT.usd)));
const money = (v: number | null | undefined, cur: "KRW" | "USD", sign = false) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const s = sign ? (v > 0 ? "+" : v < 0 ? "−" : "") : v < 0 ? "−" : "";
  const a = Math.abs(v);
  return cur === "KRW" ? `${s}₩${Math.round(a).toLocaleString("ko-KR")}`
    : `${s}$${a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: a < 1 && a > 0 ? 4 : 2 })}`;
};
const rate = (r: number | null | undefined) => (r == null ? "—" : `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r * 100).toFixed(2)}%`);
const tone = (r: number | null | undefined) => (r == null || r === 0 ? "flat" : r > 0 ? "up" : "down");
/** 명판용 짧은 돈 — ₩ 는 만 단위(₩123.4만), $ 는 그대로. 자세한 값은 누르면 반장이 말한다. */
const short = (v: number | null | undefined, cur: "KRW" | "USD") => {
  if (v == null || !Number.isFinite(v)) return "—";
  if (cur === "USD" || Math.abs(v) < 1e4) return money(v, cur);
  const m = Math.abs(v) / 1e4;
  return `${v < 0 ? "−" : ""}₩${m.toLocaleString("ko-KR", { maximumFractionDigits: m >= 1000 ? 0 : 1 })}만`;
};
const rate1 = (r: number | null | undefined) => (r == null ? "—" : `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r * 100).toFixed(1)}%`);
/** 수량 — 명판(`brief`)은 소수 넷째 자리까지(소수점 매수 0.000321주 → 0.0003주), 말에서는 그대로. */
const qty = (q: number, brief = false) => `${q.toLocaleString("ko-KR", { maximumFractionDigits: brief ? 4 : q < 1 ? 6 : 4 })}주`;
const stampOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 전광판에 띄우는 지수 — 국장이 돌 땐 코스피·코스닥, 미장이 돌 땐 나스닥100·S&P 500(토스의 지수 ETF). 선은 첫째 것. */
const TV_INDEXES = [["KOSPI", "KOSDAQ"], ["NASDAQ", "SP500"]];
const PHASE_SHORT: Record<string, string> = { pre: "장 전", open_auction: "시가 단일가", regular: "장중", close_auction: "종가 단일가", after: "장 후",
  day: "데이마켓", closed: "마감", holiday: "휴장" };
const pileOfItem = (it: AccountItem) => pileOf(it.invested ? (it.value ?? 0) / it.invested : null);

/** 더미 말 — "상자 7개, 노란 원금선(6개)보다 1개 위". 한 상자 = 원금의 1/6. */
function pileWords(it: AccountItem): string {
  if (!it.invested) return "산 값을 몰라 창고 더미는 원금선까지만 쌓았다.";
  const n = pileOf((it.value ?? 0) / it.invested), d = n - PILE.principal;
  const unit = money(it.invested / PILE.principal, it.currency);
  const where = d > 0 ? `노란 원금선보다 ${d}개 위(빨간 띠 = 번 몫)` : d < 0 ? `노란 원금선보다 ${-d}개 모자람(파란 점선 = 잃은 몫)` : "딱 원금선";
  return `창고 더미 상자 ${n}개 — ${where}. 한 상자 = 산 값의 1/6(${unit})${n >= 12 ? ", 12개(두 배)가 끝" : ""}.`;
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
  const [account, accDown] = usePoll<AccountView>(() => factory.account<AccountView>(), 20_000, []);
  const all = useMemo(() => account?.items ?? [], [account]);
  const pages = Math.max(1, Math.ceil(all.length / MAX_LINES));
  const [page, setPage] = useState(0);
  const pg = Math.min(page, pages - 1);
  const items = useMemo(() => all.slice(pg * MAX_LINES, pg * MAX_LINES + MAX_LINES), [all, pg]);
  const pairs = useMemo(() => items.map((i) => ({ provider: i.provider, symbol: i.symbol })), [items]);
  const sig = pairs.map((p) => `${p.provider}:${p.symbol}`).join(",");
  const [floor] = usePoll<FloorView>(() => (pairs.length ? factory.floor<FloorView>(pairs, false)
    : factory.phase<{ phases: FloorView["phases"] }>(["kr", "us"]).then((p) => ({ lanes: [], phases: p.phases }))), 3_000, [sig]);
  const [pulse] = usePoll<{ pulse: FactoryPulse[] }>(pairs.length ? () => factory.pulse(pairs) : null, 30_000, [sig]);
  const [outside] = usePoll<FactoryOutside>(() => factory.outside(pairs, ["kr", "us"], TV_INDEXES.flat()), 60_000, [sig]);

  const lineOf = (it: AccountItem) => floor?.lanes.find((x) => x.provider === it.provider && x.symbol === it.symbol && !x.error);
  const pulseOf = (it: AccountItem) => pulse?.pulse.find((x) => x.provider === it.provider && x.symbol === it.symbol && !x.error);
  const phaseOf = (m: Market) => floor?.phases?.[m];
  // 창밖 날씨 = 지금 장이 돌고 있는 쪽 시장 지수(둘 다 닫혔으면 국장).
  const busy = (m: Market) => { const p = phaseOf(m)?.phase; return !!p && p !== "closed" && p !== "holiday"; };
  const site: Market = busy("kr") ? "kr" : busy("us") ? "us" : "kr";
  const index: OutsideIndex | undefined = outside ? outside.indexes[outside.defaults[site]] : undefined;
  const tvRows = (TV_INDEXES[site === "kr" ? 0 : 1]).map((k) => outside?.indexes[k]).filter((r): r is OutsideIndex => !!r && !r.error);
  const tvMain = tvRows[0];
  // 장 단계가 바뀌면(개장·단일가·마감…) 시계 종 + 위에 한 줄 알림. 처음 받은 값은 기준만 잡는다.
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
    setNotice(`${changed.join(" · ")} — 시계 종이 울렸다`);
    const id = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(id);
  }, [phaseSig]);
  const hour = new Date().getHours();

  const divs = account?.income?.dividends ?? {};
  const state: PlantState = useMemo(() => {
    const lines = items.map((it) => {
      const f = lineOf(it), p = pulseOf(it);
      const ticks = f?.ticks ?? [];
      const trace = ticks.filter((t) => t.price != null).map((t) => t.price as number);
      return {
        key: `${it.provider}:${it.symbol}`,
        open: f ? !!f.active : !!p?.open, auction: !!f?.auction,
        workers: p?.workers ?? (f?.active ? 1 : 0), alarm: !!p?.alarm, vi: !!f?.vi,
        warned: !!f?.warnings?.length, near: f?.limit?.near ?? null, ticks,
        trace: trace.length >= 2 ? trace.slice(-24) : (p?.minutes ?? []).slice(-24),
        day: it.dailyRate, worth: it.invested ? (it.value ?? 0) / it.invested : null,
        coins: coinsOf(account?.activity?.[it.symbol]?.dividends[it.currency] ?? 0, it.currency),
      };
    });
    return {
      lines, weather: index?.weather ?? null, night: hour < 7 || hour >= 18,
      vault: { krw: Math.min(18, Math.ceil(Math.max(0, divs.KRW ?? 0) / GOLD_UNIT.krw)), usd: Math.min(18, Math.ceil(Math.max(0, divs.USD ?? 0) / GOLD_UNIT.usd)) },
      total: account?.all?.pnlRate != null ? 1 + account.all.pnlRate : null,
      tv: tvMain?.closes?.length ? { closes: tvMain.closes, change: tvMain.change, open: !!tvMain.open } : null,
      bell,
      dark: lines.length > 0 && lines.every((l) => !l.open && !l.auction),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, floor, pulse, index, hour, divs.KRW, divs.USD, account?.activity, account?.all?.pnlRate, tvMain, bell]);

  // ── Phaser ──
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PlantScene | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [cam, setCam] = useState({ x: 0, y: 0, zoom: 2 });
  const [talk, setTalk] = useState<string | null>(null);
  useEffect(() => {
    const hostEl = host.current!;
    const el = document.createElement("div");
    hostEl.appendChild(el);
    const scene = new PlantScene();
    sceneRef.current = scene;
    (window as unknown as { __plant?: PlantScene }).__plant = scene;     // 검사(worldcheck)가 장면 상태를 읽는다
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: el, pixelArt: true, backgroundColor: "#15131b",
      width: hostEl.clientWidth || 360, height: 400, scene: [scene], banner: false, scale: { mode: Phaser.Scale.NONE },
    });
    const fit = () => {
      const P = scene.planOf();
      const w = hostEl.parentElement?.parentElement?.clientWidth || 360;
      // 정수 배율만(docs/WORLD.md). 넓은 화면은 폭에 맞는 가장 큰 배율(세로는 페이지가 스크롤 — 작게 줄이면 더미가 안 읽힌다),
      // 폰은 2배로 키우고 끌어서 본다.
      const zoom = w < 700 ? 2 : Math.max(2, Math.min(4, Math.floor(w / P.W)));
      const h = w < 700 ? Math.min(P.H * zoom, Math.round(window.innerHeight * 0.88)) : P.H * zoom;
      game.scale.resize(Math.min(w, P.W * zoom), h);
      const cm = scene.cameras?.main;
      if (cm) {
        cm.setZoom(zoom);
        cm.setBounds(0, 0, P.W, P.H);
        const vw = Math.min(w, P.W * zoom) / zoom, vh = h / zoom;
        cm.centerOn(vw >= P.W ? P.W / 2 : vw / 2, vh >= P.H ? P.H / 2 : vh / 2);
        onCam();
      }
    };
    const onCam = () => { const cm = scene.cameras.main; setCam({ x: cm.worldView.x, y: cm.worldView.y, zoom: cm.zoom }); };
    const ro = new ResizeObserver(fit);
    ro.observe(hostEl);
    game.events.once("ready", () => {
      scene.events.on("camera", onCam);
      scene.events.on("built", (P: Plan) => { setPlan(P); fit(); });
      scene.events.on("talk", (spot: string) => setTalk(spot));
    });
    return () => { ro.disconnect(); game.destroy(true); el.remove(); sceneRef.current = null; };
  }, []);
  useEffect(() => { sceneRef.current?.setPlant(state); }, [state]);

  const mk = (m: Market) => account?.markets?.[m];
  const inc = account?.income;
  // 보이는 통화가 다 어림이면 머리줄에 한 번만 적는다(값마다 되풀이하면 숫자가 안 읽힌다).
  const allPartial = () => curs.length > 0 && curs.every((c) => inc?.partial.includes(c));
  const partial = (cur: string) => (inc?.partial.includes(cur) && !allPartial() ? " (어림)" : "");
  const curs = (["KRW", "USD"] as const).filter((c) => items.some((i) => i.currency === c) || (divs[c] ?? 0) !== 0 || (inc?.realized[c] ?? 0) !== 0);

  // ── 말 거는 자리 → 대화. 일어난 일만, 명령형 없이. ──
  const talkView = ((): TalkView | null => {
    if (!talk) return null;
    const ORDER_NOTE = <p className="plant-note">주문은 아직 이 화면에서 내지 않는다 — 토스에서 낸 거래가 그대로 비친다.</p>;
    if (talk === "office") {
      const lines: string[] = [];
      for (const m of ["kr", "us"] as const) {
        const ph = phaseOf(m);
        if (ph) lines.push(`${MARKET_NAME[m]}: ${PHASE_WORDS[ph.phase]}${ph.next ? ` · 다음 ${PHASE_WORDS[ph.next.phase].split(" — ")[0]} ${stampOf(ph.next.at)}` : ""}.`);
        const s = mk(m);
        if (s) lines.push(`${MARKET_NAME[m]} 평가 ${money(s.value, s.currency)} — 산 값보다 ${money(s.pnl, s.currency, true)}(${rate(s.pnlRate)}), 오늘 ${money(s.daily, s.currency, true)}.`);
      }
      if (index) lines.push(`창밖은 ${outsideWords(index)}.`);
      return { who: "관제 요원 · 사무실", face: { sheet: "p_seated", frame: "boss" }, lines, extra: ORDER_NOTE };
    }
    if (talk === "vault") {
      const lines: string[] = [];
      if (!inc) lines.push(account?.incomeLoading ? "거래내역을 읽는 중이다 — 조금 뒤 금고 장부가 채워진다." : "거래내역을 아직 못 읽었다.");
      else {
        lines.push(`${inc.year}년에 받은 배당: ${curs.map((c) => money(divs[c] ?? 0, c)).join(" · ")}(세후).`);
        lines.push(`${inc.month}월 배당: ${curs.map((c) => money(inc.monthDividends[c] ?? 0, c)).join(" · ")}.`);
        lines.push(`${inc.year}년 판 주식의 실현손익(이동평균 단가 기준): ${curs.map((c) => `${money(inc.realized[c] ?? 0, c, true)}${partial(c)}`).join(" · ")}.`);
        if (inc.partial.length) lines.push("어림 — 다른 곳에서 옮겨 온 주식이 있어 그 산 값을 모른다. 그 몫은 0원에 산 것으로 셌다.");
        if (inc.truncated) lines.push("거래내역이 길어 앞쪽 일부를 못 읽었다.");
        lines.push(`금괴 하나 = 올해 배당 ${money(GOLD_UNIT.krw, "KRW")} · ${money(GOLD_UNIT.usd, "USD")}(왼쪽 원화, 오른쪽 달러 — 통화는 더하지 않는다).`);
      }
      return { who: "금고지기", face: { sheet: "p_seated", frame: "b" }, lines };
    }
    const it = items[Number(talk.split(":")[1])];
    if (!it) return null;
    const f = lineOf(it), p = pulseOf(it);
    const ph = phaseOf(it.market);
    const lines: string[] = [];
    lines.push(`${qty(it.quantity)} 가지고 있다 — 평균 ${money(it.avg, it.currency)}에 샀고 지금 ${money(it.last, it.currency)}.`);
    lines.push(`산 값 ${money(it.invested, it.currency)} → 지금 ${money(it.value, it.currency)} (${money(it.pnl, it.currency, true)}, ${rate(it.pnlRate)}). 오늘 ${rate(it.dailyRate)}.`);
    lines.push(pileWords(it));
    const act = account?.activity?.[it.symbol];
    if (act && (act.bought || act.sold)) lines.push(`최근 30일 — ${[act.bought ? `${qty(act.bought)} 더 들였다` : "", act.sold ? `${qty(act.sold)} 내보냈다` : ""].filter(Boolean).join(", ")}(마지막 ${act.lastTrade?.slice(5).replace("-", "/")}).`);
    const dv = act?.dividends[it.currency];
    if (dv) lines.push(`올해 이 종목에서 받은 배당 ${money(dv, it.currency)} — 기계 옆 동전으로 놓았다.`);
    if (f?.vi) lines.push("VI가 걸려 라인을 잠시 세웠다 — 2분 동안 단일가로 주문을 모은다.");
    if (f?.auction) lines.push("단일가 시간이라 주문만 모으고 벨트는 세워 뒀다.");
    if (f?.limit?.near === "upper") lines.push("상한가 근처 — 벨트 끝에 상자가 막혀 쌓였다.");
    if (f?.limit?.near === "lower") lines.push("하한가 근처 — 벨트 끝에 상자가 막혀 쌓였다.");
    const ticks = f?.ticks ?? [];
    if (ticks.length) {
      const up = ticks.filter((t) => t.side === "up").length, dn = ticks.filter((t) => t.side === "down").length;
      lines.push(`방금 체결 ${ticks.length}건 — 값이 오른 체결 ${up}개는 기계가 만들어 더미로, 내린 체결 ${dn}개는 더미에서 빠져 가운데 벨트로 나갔다.`);
    }
    if (p?.rvol != null && (f?.active ?? p.open)) lines.push(`작업자 ${Math.max(1, Math.min(3, p.workers))}명 — 최근 15분 거래량이 평소의 ${p.rvol.toFixed(1)}배.`);
    if (p?.alarm) lines.push("최근 15분 움직임이 평소보다 커서 경광등이 켜졌다.");
    const warn = (f?.warnings ?? []).map((w) => w.name ?? w.code);
    if (warn.length) lines.push(`유의사항이 붙었다: ${warn.join("·")} — 발판에 노란 테이프를 둘렀다.`);
    if (ph && !(f?.active)) lines.push(`${MARKET_NAME[it.market]}은 ${PHASE_WORDS[ph.phase]}${ph.next ? ` · 다음 ${PHASE_WORDS[ph.next.phase].split(" — ")[0]} ${stampOf(ph.next.at)}` : ""}.`);
    return { who: `반장 · ${it.name} 라인`, face: { sheet: "p_worker", frame: `${hatOf(items.indexOf(it))}_idle` }, lines: lines.slice(0, 7), extra: ORDER_NOTE };
  })();

  const [away, dismissAway] = useAway(account, all, pileOfItem);
  const [help, setHelp] = useState(false);
  const z = cam.zoom;
  const at = (x: number, y: number, w?: number, h?: number) => ({ left: x * z, top: y * z, width: w != null ? w * z : undefined, height: h != null ? h * z : undefined });
  const placeOf = (spot: string) => {
    const P = sceneRef.current?.planOf();
    if (!P) return "bottom" as const;
    const y = spot.startsWith("line:") ? P.lines[Number(spot.split(":")[1])]?.hit.y ?? 0 : spot === "vault" ? P.vault.y : P.office.y;
    return y > P.H * 0.5 ? "top" as const : "bottom" as const;
  };

  return (
    <div className="plant">
      <header className="plant-top">
        <h1>내 주식 공장</h1>
        <p className="plant-status">
          {(["kr", "us"] as const).map((m) => { const ph = phaseOf(m); return ph ? `${MARKET_NAME[m]} ${PHASE_WORDS[ph.phase].split(" — ")[0]}` : null; }).filter(Boolean).join(" · ") || "장 운영 시간을 받는 중"}
          {index ? ` · 창밖: ${outsideWords(index)}` : ""}
        </p>
      </header>
      {away && <Away view={away} onClose={dismissAway} />}
      {accDown && <p className="offline plant-offline" role="status">서버와 끊겼다 — 다시 잇는 중이다. 그림은 마지막으로 받은 그대로다.</p>}
      {account && !account.available && <p className="plant-empty" role="status">{account.reason ?? "계좌를 읽지 못했다."}</p>}
      {notice && <p className="plant-notice" role="status">{notice}</p>}
      <div className="plant-bar">
        {pages > 1 && (
          <div className="plant-pages" role="tablist" aria-label="창고">
            {Array.from({ length: pages }, (_, k) => (
              <button key={k} role="tab" aria-selected={k === pg} data-on={k === pg} onClick={() => { setPage(k); setTalk(null); }}>
                {k + 1}창고 <small>{Math.min(MAX_LINES, all.length - k * MAX_LINES)}라인</small></button>
            ))}
          </div>
        )}
        <button className="plant-help" onClick={() => setHelp(true)} aria-haspopup="dialog" title="그림 읽는 법">?</button>
      </div>
      <div className="plant-stage">
        <div ref={host} className="plant-canvas" aria-label="내 주식 공장 — 라인·사무실·금고를 누르면 그 자리 사람이 말을 건다. 끌면 화면이 옮겨진다." />
        {plan && (
          <div className="plant-labels" style={{ transform: `translate(${-cam.x * z}px, ${-cam.y * z}px)`, fontSize: 4.6 * z }}>
            <div className="plant-banner" data-market={site} title={tvMain?.proxy ? `미국 지수는 토스에 없어 지수 ETF(${tvRows.map((r) => r.proxy).join("·")})로 본다` : undefined}
              style={at(plan.tv.x - 3, plan.tv.y + plan.tv.h + 1, plan.tv.w + 6, 13)}>
              {tvRows.length ? tvRows.map((r, k) => (
                <span key={r.key} data-main={k === 0}>
                  {r.name} <b>{r.last != null ? r.last.toLocaleString("ko-KR", { maximumFractionDigits: 2 }) : "—"}</b>{" "}
                  <i className={tone(r.change)}>{r.change == null ? "—" : `${r.change > 0 ? "+" : r.change < 0 ? "−" : ""}${Math.abs(r.change).toFixed(2)}%`}</i>
                </span>)) : <span>지수를 받는 중</span>}
              <small>{MARKET_NAME[site]} {PHASE_SHORT[phaseOf(site)?.phase ?? ""] ?? ""}</small>
            </div>
            {plan.lines.slice(0, items.length).map((l) => {
              const it = items[l.i];
              const f = lineOf(it);
              return (
                <div key={l.i} className="plant-card" data-line={l.i} data-open={state.lines[l.i]?.open ?? false} data-hat={hatOf(l.i)}
                  title={`${it.name} · ${money(it.value, it.currency)} · ${qty(it.quantity)} · 산 값 대비 ${rate(it.pnlRate)} · 오늘 ${rate(it.dailyRate)}`}
                  style={at(l.card.x, l.card.y, l.card.w, CARD.h)}>
                  <i className="pc-badge" aria-hidden="true">{it.name.replace(/^[^0-9A-Za-z가-힣]+/, "").slice(0, 1)}</i>
                  <div className="pc-l"><b>{it.name}</b><span>{qty(it.quantity, true)}</span></div>
                  <div className="pc-r"><strong>{short(it.value, it.currency)}</strong><em className={tone(it.pnlRate)}>{rate1(it.pnlRate)}</em></div>
                  {(f?.vi || f?.limit?.near || f?.warnings?.length) ? <i className="plant-flag" aria-label="알림">!</i> : null}
                  {(() => {
                    const a = account?.activity?.[it.symbol];
                    if (!a || !(a.bought || a.sold)) return null;
                    return <i className="plant-tag" data-tag={a.bought >= a.sold ? "in" : "out"}>
                      {a.bought ? `+${qty(a.bought)} 들임` : ""}{a.bought && a.sold ? " · " : ""}{a.sold ? `−${qty(a.sold)} 내보냄` : ""}</i>;
                  })()}
                </div>
              );
            })}
            {plan.lines.slice(0, items.length).map((l) => (lineOf(items[l.i])?.limit?.near
              ? <div key={`full${l.i}`} className="plant-full" style={at(l.pile.x - 2, l.pile.y - 2.5 * PILE.h, PILE.cols * PILE.w + 4)}>
                  {lineOf(items[l.i])?.limit?.near === "upper" ? "만차" : "정체"}</div> : null))}
            {(["kr", "us"] as const).map((m, k) => {
              const s = mk(m), b = plan.boards[k];
              return (
                <div key={m} className="plant-board" data-market={m} style={at(b.x + 4, b.y + 4, b.w - 8, b.h - 9)}>
                  <header><b>{MARKET_NAME[m]} 총 수익률</b><small>{all.filter((i) => i.market === m).length}종목</small></header>
                  {s ? (<div className="pb-body">
                    <strong className={tone(s.pnlRate)}>{rate(s.pnlRate)}</strong>
                    <dl>
                      <dt>손익</dt><dd className={tone(s.pnl)}>{money(s.pnl, s.currency, true)}</dd>
                      <dt>평가</dt><dd>{money(s.value, s.currency)}</dd>
                      <dt>오늘</dt><dd className={tone(s.daily)}>{money(s.daily, s.currency, true)}</dd>
                    </dl>
                  </div>) : <span className="pb-none">가진 종목 없음</span>}
                </div>
              );
            })}
            <div className="plant-slate" style={at(plan.slate.x, plan.slate.y, plan.slate.w, plan.slate.h)}>
              <div><span><i data-dot="gold" />{inc ? `${inc.month}월 배당` : "이달 배당"}</span>
                <b>{inc ? curs.map((c) => money(inc.monthDividends[c] ?? 0, c)).join(" · ") : account?.incomeLoading ? "거래내역 읽는 중…" : "—"}</b></div>
              <div data-wide title={inc ? curs.map((c) => `${money((divs[c] ?? 0) + (inc.realized[c] ?? 0), c, true)}${partial(c)}`).join(" · ") : undefined}>
                <span><i data-dot="red" />{inc?.year ?? ""} 실현수익 (배당+매매차익{allPartial() ? ", 어림" : ""})</span>
                <b>{inc ? curs.map((c) => `${money((divs[c] ?? 0) + (inc.realized[c] ?? 0), c, true)}${partial(c)}`).join(" · ")
                  : account?.incomeLoading ? "거래내역 읽는 중…" : account?.available ? "거래내역을 못 읽었다" : "—"}</b></div>
            </div>
            {/* 진열장 이름표 — 유리장 위 틀에 걸린 탭, 안쪽 눈금 글자 */}
            {/* 참고 그림처럼 숫자는 유리장 위 탭에, 눈금은 유리 안 오른쪽 딱지에. */}
            <div className="plant-tab" style={at(plan.cases[0].x + 6, plan.cases[0].y - 2, plan.cases[0].w - 12)}>{inc?.year ?? ""} 배당</div>
            <div className="plant-glass" style={at(plan.cases[0].x + 6, plan.cases[0].y + 9, plan.cases[0].w - 12)}>
              <span>{inc ? curs.map((c) => money(divs[c] ?? 0, c)).join(" · ") : "—"}</span></div>
            <div className="plant-tab" data-tone="green"
              title={`토스가 원화로 환산해 낸 전체 수익률 — 노란 선까지가 산 값 · 오늘 ${rate1(account?.all?.dailyRate)}`}
              style={at(plan.cases[1].x + 6, plan.cases[1].y - 2, plan.cases[1].w - 12)}>
              내 금고 <b className={tone(account?.all?.pnlRate)}>{rate(account?.all?.pnlRate)}</b></div>
            <div className="plant-glass" style={at(plan.cases[1].x + 6, plan.cases[1].y + 9, plan.cases[1].w - 12)}><span>2배</span></div>
            <div className="plant-glass" data-mid style={at(plan.cases[1].x + 6, plan.cases[1].y + 30, plan.cases[1].w - 12)}><span>산 값</span></div>
          </div>
        )}
        {talk && talkView && <Talk view={talkView} talkKey={talk} place={placeOf(talk)} onClose={() => setTalk(null)} />}
      </div>
      {account?.available && items.length === 0 && <p className="plant-empty">토스 계좌에 가진 종목이 없다 — 사면 이 자리에 라인이 생긴다.</p>}
      {help && <Legend max={MAX_LINES} onClose={() => setHelp(false)} />}
    </div>
  );
}
