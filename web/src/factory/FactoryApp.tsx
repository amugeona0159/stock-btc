/** 투자 공장 — 들고 있는 종목을 생산 라인으로 그린다. 설계는 `docs/FACTORY.md`. */
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { api, factory, positions as ledger } from "../api";
import { formatPrice, pricePrecision } from "../price";
import type { BuildItem, FactoryOutside, OutsideIndex, FactoryPulse, SettleLine, SettleReport, FactoryQuote, GameWallet, Position, RiskSize, TimeFill, TimeState, TimeTrip, TimeWallet } from "../types";
import { sizeWords } from "../say";
import "galmuri/dist/galmuri.css";

import { MAP_SIZE, drawMap, moveOf, outsideOf, spotsOf, type MapRegion } from "./map";
import { LANDSCAPE, MAX_LINES, landscapeLayout, PLATE, capacity, cell, crates, drawScene, portraitLayout, sceneTime, seedOf, slots, type Layout, type SceneState } from "./scene";
import "./factory.css";

type Mode = "real" | "game" | "time";
type View = "map" | "factory";
/** 도크 탭(docs/FACTORY.md 5단계). */
type Tab = "buy" | "lines" | "grow" | "log" | "clock";
/** 탭바 글리프. 갈무리에 있는 글자만 쓴다(그림 글꼴을 더 들이지 않는다). */
const TAB_ICON: Record<Tab, string> = { buy: "＋", lines: "≡", grow: "▲", log: "□", clock: "◷" };
export const WEATHER_WORDS = { sun: "맑음", cloud: "흐림", rain: "비" } as const;
/** "코스닥 비(−3.53%)" — 날씨 말 뒤에 지수 변동을 붙인다. 내 종목 % 와 헷갈리지 않게 지수 이름이 앞에 온다.
 *  미국은 토스에 지수가 없어 ETF 로 본다 — "나스닥100 맑음(+1.09%, QQQ 로 봄)". */
/** 몇 일 장의 날씨인가. 장중이면 말하지 않는다(그게 기본). 닫혔으면 "오늘 마감" 이나 "12/11 장". */
export function sessionOf(o: OutsideIndex): string {
  if (o.open && o.isToday) return "";
  if (o.isToday) return "오늘 마감";
  if (!o.day) return "";
  const [, m, d] = o.day.split("-").map(Number);
  return `${m}/${d} 장`;
}
export function outsideWords(o: OutsideIndex): string {
  const pc = o.change === null ? "" : `${o.change >= 0 ? "+" : ""}${o.change.toFixed(2)}%`;
  const c = `(${[sessionOf(o), pc, o.proxy ? `${o.proxy} 로 봄` : ""].filter(Boolean).join(", ")})`;
  return o.weather ? `${o.name} ${WEATHER_WORDS[o.weather]}${c}` : `${o.name} 시세 없음`;
}
const OUTSIDE_MS = 60_000;
type Currency = "KRW" | "USD" | "JPY";
const CURRENCIES: Currency[] = ["KRW", "USD", "JPY"];
const CUR_WORD: Record<Currency, string> = { KRW: "원화", USD: "달러", JPY: "엔화" };
const REFRESH_MS = 20_000;
/** 서버가 끊겼을 때 다시 잇는 주기. */
const RETRY_MS = 5_000;
/** 1분봉 맥박. 서버도 30초 캐시라 더 자주 물어도 같은 답이다. */
const PULSE_MS = 30_000;
/** 「!」 를 이미 본 시각(라인별 마지막 사건 at). 새 사건이 오면 다시 튄다. */
const SEEN_KEY = "factory.seen";
const VISIT_KEY = "factory.visit";
/** 이만큼 비웠을 때만 "자리 비운 사이" 를 띄운다 — 새로고침마다 뜨면 잡음이다. */
const AWAY_HOURS = 1;
interface Visit { at: number; mode: "game"; started?: string; totals: Record<string, number> }
/** 세로 배치를 쓰는 화면 — 세로로 든 폰. */
const PORTRAIT = "(max-width: 600px) and (orientation: portrait)";
const GRADE_TIP = "5%마다 한 단계 (쓰고 있는 통화마다 잰 성장률의 평균, 꾸미기·건물에 쓴 돈 포함)";

interface Item {
  provider: string;
  symbol: string;
  shares: number;
  cost: number;
  currency: Currency;
  market: string | null;
  ledgerAlert: boolean;
  /** 서버가 아는 이름(게임 지갑). 시세가 오기 전에도 `KRW-BTC` 대신 이름을 쓴다. */
  name?: string | null;
}

interface Line extends Item {
  quote: FactoryQuote | null;
  label: string;
  value: number | null;
  changePct: number | null;
  pnlPct: number | null;
  /** 살아있는 공장(목표 4) — 1분봉으로 잰 '지금'. 타임머신·아직 못 받음이면 null. */
  live: FactoryPulse | null;
}

const key = (i: { provider: string; symbol: string }) => `${i.provider}:${i.symbol}`;
const pct = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);
const tone = (v: number | null) => (v === null ? undefined : v >= 0 ? "up" : "down");

/** 원화는 만·억으로 줄인다. 판 위의 숫자는 자릿수부터 읽히는 게 중요하다. */
function money(v: number, cur: Currency, compact = false): string {
  if (cur === "USD") return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (cur === "JPY") {
    if (compact && Math.abs(v) >= 1e4) return `${(v / 1e4).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만엔`;
    return `¥${Math.round(v).toLocaleString("ko-KR")}`;
  }
  if (compact && Math.abs(v) >= 1e8) return `${(v / 1e8).toFixed(2)}억원`;
  if (compact && Math.abs(v) >= 1e4) return `${(v / 1e4).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만원`;
  return `₩${Math.round(v).toLocaleString("ko-KR")}`;
}

function labelOf(q: FactoryQuote | null, symbol: string, name?: string | null) {
  return q?.name ?? name ?? q?.ticker ?? symbol;
}

/** 화면 좌표(논리 좌표, 배치 `L`)를 백분율로. 그림과 글자가 같은 좌표계를 쓴다. */
/** 칸 안 좌표(칸 배율 1 기준) → 화면 위치. 2배 칸이면 자리·크기가 같이 두 배가 된다. */
function inCell(L: Layout, c: { x: number; y: number; k: number }, dx: number, dy: number, w?: number, h?: number) {
  return at(L, c.x + dx * c.k, c.y + dy * c.k, w && w * c.k, h && h * c.k);
}
function at(L: Layout, x: number, y: number, w?: number, h?: number) {
  const { W, H } = L;
  return {
    left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`,
    width: w ? `${(w / W) * 100}%` : undefined, height: h ? `${(h / H) * 100}%` : undefined,
  };
}

/** 탭이 보이는가. 안 보이면 묻지 않는다 — 아무도 안 보는 그림을 위해 서버·거래소를 두드리지 않는다(W7). */
export function useVisible(): boolean {
  const [v, setV] = useState(() => document.visibilityState !== "hidden");
  useEffect(() => {
    const on = () => setV(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return v;
}
const GUIDE_KEY = "factory.guided";
/** 처음 온 사람에게 세 장(W5). 명령하지 않고 "무엇이 무엇인지" 만. */
const GUIDE: Array<[string, string]> = [
  ["산 종목 하나가 라인 하나", "가진 만큼만 라인이 돈다. 시장이 붐비면 작업자가 늘고, 장이 닫히면 셔터가 내려간다. 그림은 실제 시세(1분봉)에서만 나온다."],
  ["명판 읽는 법", "명판에는 가진 수량 · 평가액 · 손익이 적혀 있다. 라인 끝 창고 상자 수가 곧 수량이다. 명판을 누르면 자세한 설명, 「!」 는 새 소식."],
  ["게임 돈은 진짜 돈과 따로", "게임 지갑은 실제 계좌·장부와 섞이지 않는다. 「사기」 탭에서 종목을 찾아 사 볼 수 있고, 「실제 보유」 는 장부를 그대로 그린다."],
];
function Guide({ onDone }: { onDone: () => void }) {
  const [k, setK] = useState(0);
  const [title, body] = GUIDE[k];
  const last = k === GUIDE.length - 1;
  return (
    <div className="guide-back">
      <div className="guide card" role="dialog" aria-modal="true" aria-label="투자 공장 안내">
        <span className="dim">{k + 1} / {GUIDE.length}</span>
        <h3>{title}</h3>
        <p>{body}</p>
        <div className="acts">
          <button onClick={onDone}>건너뛰기</button>
          <button className="primary" autoFocus onClick={() => (last ? onDone() : setK(k + 1))}>{last ? "시작" : "다음"}</button>
        </div>
      </div>
    </div>
  );
}

export default function FactoryApp() {
  const visible = useVisible();
  const [guided, setGuided] = useState(() => localStorage.getItem(GUIDE_KEY) === "1");
  const endGuide = () => { localStorage.setItem(GUIDE_KEY, "1"); setGuided(true); };
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem("factory.mode") as Mode) || "game");
  const [wallet, setWallet] = useState<GameWallet | null>(null);
  const [real, setReal] = useState<Position[]>([]);
  const [quotes, setQuotes] = useState<Record<string, FactoryQuote>>({});
  const [error, setError] = useState<string | null>(null);
  // 지도가 첫 화면이다. 지역을 누르면 그 지역 공장으로 들어간다.
  const [view, setView] = useState<View>(() => (localStorage.getItem("factory.view") as View) || "map");
  const [region, setRegion] = useState<string>(() => localStorage.getItem("factory.region") || "all");
  // 실제 장부에는 시장이 없으므로 프로바이더 목록에서 잇는다(`info.market`).
  const [markets, setMarkets] = useState<Record<string, string>>({});
  // 타임머신 판. 게임 지갑과 파일이 따로라(`timemachine.json`) 상태도 따로 든다.
  const [time, setTime] = useState<TimeState | null>(null);
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem("factory.tab") as Tab) || "buy");
  // 무대에서 누른 라인. 「라인」 탭이 그 줄을 펼친다.
  const [selected, setSelected] = useState<string | null>(null);
  const [seen, setSeen] = useState<Record<string, number>>(() => {
    try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}"); } catch { return {}; }
  });
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setSheet(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  // 무대 위 반응(체결·건설·등급). 장부의 안내 글과 별개로 **그림 안에서** 답한다 — 손이 한 일이 세계를 바꿨다는 표시.
  const [toast, setToast] = useState<{ id: number; text: string; tone?: "up" | "down" } | null>(null);
  const shout = useCallback((text: string, tone?: "up" | "down") => setToast({ id: Date.now(), text, tone }), []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // 앱(홈 화면)으로 열면 상태 막대 색이 차트 화면의 검정 그대로라 공장 나무 지붕과 끊겨 보인다 — 공장에 있는 동안만 바꾼다.
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const before = meta.content;
    meta.content = "#9c5b3a";
    return () => { meta.content = before; };
  }, []);
  useEffect(() => localStorage.setItem("factory.mode", mode), [mode]);
  useEffect(() => localStorage.setItem("factory.view", view), [view]);
  useEffect(() => localStorage.setItem("factory.region", region), [region]);
  useEffect(() => localStorage.setItem("factory.tab", tab), [tab]);
  useEffect(() => {
    api.providers().then((r) => setMarkets(Object.fromEntries(r.providers.map((x) => [x.key, x.market]))))
      .catch(() => undefined);
  }, []);

  const reload = useCallback(async () => {
    try {
      const [w, p, t] = await Promise.all([factory.wallet(), ledger.list(), factory.tm.state()]);
      setWallet(w);
      setTime(t);
      setReal(p.positions.filter((x) => x.status === "open"));
      setError(null);
    } catch (e) {
      // 날것의 오류 글(Failed to fetch 등)은 사람에게 안 보인다 — 끊겼다는 사실만 띠로(W4).
      console.warn("factory reload", e);
      setError("offline");
    }
  }, []);
  useEffect(() => {
    if (!visible) return;
    reload();
    // 등급·판은 서버가 시세로 잰다 — 시세와 같은 주기로 다시 받는다. 끊겼으면 5초마다 다시 잇는다.
    const id = window.setInterval(reload, error ? RETRY_MS : REFRESH_MS);
    return () => window.clearInterval(id);
  }, [reload, visible, error]);

  // 방치형 정산 — 게임 판일 때 열자마자, 그리고 1분마다. 처음 정산이 30분 넘는 시간을 덮으면 보고서를 띄운다.
  const [away, setAway] = useState<SettleReport | null>(null);
  useEffect(() => {
    if (mode !== "game" || !visible) return;
    // 응답은 버리지 않는다 — 정산은 서버에서 이미 끝났다. 버리면 그 보고서는 영영 못 본다
    // (개발 모드가 이펙트를 두 번 돌릴 때 첫 응답을 버려서 실제로 보고서가 사라졌다).
    const run = () => factory.settle().then((r) => {
      setWallet(r.wallet);
      const span = Math.max(0, ...r.lines.map((l) => (l.to ?? 0) - (l.from ?? 0)));
      const dropped = r.lines.some((l) => (l.dropped ?? 0) > 0);
      // "첫 응답" 으로 가르지 않는다 — 동시에 간 두 정산 중 빈 쪽이 먼저 오면 진짜 보고서를 버린다(차트 쪽 V5 에서 잡음).
      if ((span >= 30 * 60_000 || dropped) && r.lines.some((l) => !l.error)) setAway(r);
    }).catch(() => undefined);
    run();
    const id = window.setInterval(run, 60_000);
    return () => window.clearInterval(id);
  }, [mode, visible]);

  // 게임처럼 노는 판 — 게임 지갑이거나 타임머신 판. 실제 보유 모드에서는 없다.
  const play: GameWallet | null = mode === "time" ? (time?.active ? time : null)
    : mode === "game" ? wallet : null;
  const clock = mode === "time" && time?.active ? time.clock : null;
  const today = clock ? "그날" : "오늘";

  const items: Item[] = useMemo(() => {
    if (mode !== "real") {
      return (play?.holdings ?? []).map((h) => ({
        provider: h.provider, symbol: h.symbol, shares: h.shares, cost: h.avg, currency: h.currency,
        market: h.market, ledgerAlert: false, name: h.name,
      }));
    }
    return real.map((p) => ({
      provider: p.provider, symbol: p.symbol,
      // 남은 주수가 안 적혔으면(음수) 산 주수 그대로다 — `positions/store.py` 의 약속.
      shares: p.sharesLeft >= 0 ? p.sharesLeft : p.shares,
      cost: p.entry, currency: p.currency, market: markets[p.provider] ?? null,
      ledgerAlert: p.stopHitAt !== null,
    })).filter((i) => i.shares > 0);
  }, [mode, play, real, markets]);

  // 타임머신 시세는 그 날짜까지 자른 값이라 지금 시세와 섞이면 안 된다 — 열쇠에 날짜를 붙인다.
  const qk = (i: { provider: string; symbol: string }) => (clock ? `${clock}|` : "") + key(i);
  const itemKeys = items.map(qk).join(",");
  useEffect(() => {
    if (!items.length || !visible) return;
    let alive = true;
    const fetch = clock ? factory.tm.quotes : factory.quotes;
    const pull = () => fetch(items).then((r) => {
      if (!alive) return;
      setQuotes((old) => ({ ...old, ...Object.fromEntries(r.quotes.map((q) => [qk(q), q])) }));
    }).catch(() => undefined);
    pull();
    // 지난 날은 안 바뀐다. 다시 받을 일은 시계가 움직일 때뿐이다.
    const id = clock ? undefined : window.setInterval(pull, REFRESH_MS);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKeys, visible]);

  // 살아있는 공장 — 1분봉 맥박. 타임머신은 과거라 안 받는다(그날의 1분봉을 지금 그리면 거짓말이다).
  const [pulses, setPulses] = useState<Record<string, FactoryPulse>>({});
  const liveKeys = mode === "time" ? "" : items.map(key).join(",");
  useEffect(() => {
    if (!liveKeys || !visible) return;
    let alive = true;
    const pull = () => factory.pulse(items).then((r) => {
      if (!alive) return;
      setPulses((old) => ({ ...old, ...Object.fromEntries(r.pulse.map((x) => [key(x), x])) }));
    }).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, PULSE_MS);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveKeys, visible]);

  // 창밖 날씨 — 시장 지수(코스피·코스닥·나스닥·S&P 500·닛케이·비트코인). 타임머신은 과거라 안 받는다.
  const [outside, setOutside] = useState<FactoryOutside | null>(null);
  const openMarkets = (wallet?.regions ?? []).map((r) => r.market).filter((m): m is string => !!m).join(",");
  useEffect(() => {
    if (mode === "time" || !visible) return;
    let alive = true;
    const pull = () => factory.outside(items, openMarkets.split(",").filter(Boolean))
      .then((r) => { if (alive) setOutside(r); }).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, OUTSIDE_MS);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveKeys, openMarkets, visible, mode]);

  const lines: Line[] = useMemo(() => items.map((i) => {
    const q = quotes[qk(i)] ?? null;
    const price = q?.price ?? null;
    return {
      ...i, quote: q, label: labelOf(q, i.symbol, i.name),
      value: price === null ? null : price * i.shares,
      changePct: price !== null && q?.prevClose ? (price / q.prevClose - 1) * 100 : null,
      pnlPct: price !== null && i.cost ? (price / i.cost - 1) * 100 : null,
      live: mode === "time" ? null : pulses[key(i)] ?? null,
    };
  }).sort((a, b) => (b.value ?? 0) - (a.value ?? 0)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [items, quotes, clock, pulses, mode]);

  // 라인을 열면 그 라인의 사건을 본 것으로 친다 — 「!」 가 더는 튀지 않는다(새 사건이 오면 다시).
  const latestOf = (l: Line) => Math.max(0, ...(l.live?.events ?? []).map((e) => e.at));
  const openedLatest = selected ? latestOf(lines.find((l) => key(l) === selected) ?? ({} as Line)) : 0;
  useEffect(() => {
    if (!selected || !openedLatest || (seen[selected] ?? 0) >= openedLatest) return;
    const next = { ...seen, [selected]: openedLatest };
    setSeen(next);
    localStorage.setItem(SEEN_KEY, JSON.stringify(next));
  }, [selected, openedLatest, seen]);

  const regions = wallet?.regions ?? [];
  const here = regions.find((r) => r.id === region && r.market);
  // 지역 공장은 그 시장의 라인만. '전체' 는 지금까지처럼 한 공장에 다 모은다.
  const local = here ? lines.filter((l) => l.market === here.market) : lines;
  const shown = local.slice(0, MAX_LINES);
  const stored = local.length - shown.length;

  // 세로 폰이면 세로 배치(폭 180 → 2배 360px). 가로 폰·데스크톱은 그대로 480×270.
  const [portrait, setPortrait] = useState(() => window.matchMedia(PORTRAIT).matches);
  useEffect(() => {
    const mq = window.matchMedia(PORTRAIT);
    const on = () => setPortrait(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // 지도도 세로 폰에서는 세로 한 장(섬을 위아래로 쌓는다). 글자 좌표는 W·H 만 쓴다.
  const L: Layout = view === "map"
    ? (portrait ? { ...LANDSCAPE, ...MAP_SIZE.portrait, portrait: true } : LANDSCAPE)
    : portrait ? portraitLayout(shown.length, play !== null) : landscapeLayout(shown.length + (play ? 1 : 0));

  const sky = (ls: Line[], market: string | null) => (mode === "time" ? null : outsideOf(outside, ls, market));
  const mapRegions: MapRegion[] = regions.map((r) => {
    const mine = lines.filter((l) => r.market && l.market === r.market);
    return { id: r.id, open: r.market !== null, count: mine.length, level: mode === "time" ? 0 : r.level ?? 0,
             weather: r.market ? sky(mine, r.market)?.weather ?? null : null };
  });
  const mapRef = useRef(mapRegions);
  mapRef.current = mapRegions;
  const viewRef = useRef(view);
  viewRef.current = view;

  // 통화별 판. **통화를 더하지 않는다** — 원화 판과 달러 판이 따로다.
  const boards = useMemo(() => CURRENCIES.map((cur) => {
    const mine = lines.filter((l) => l.currency === cur);
    const held = mine.reduce((s, l) => s + (l.value ?? l.cost * l.shares), 0);
    const cost = mine.reduce((s, l) => s + l.cost * l.shares, 0);
    if (play) {
      // 게임 판은 서버가 잰 값 그대로 — 등급과 같은 자로 잰다. 꾸미기에 쓴 돈도 공장 가치다.
      const s = play.standing.byCurrency[cur];
      const cash = play.cash[cur] ?? 0;
      return { cur, held: s?.held ?? held, cash, total: cash + (s?.held ?? held) + (s?.decor ?? 0),
               growth: s?.growth ?? null, count: mine.length, start: play.startCash[cur] ?? 0 };
    }
    const growth = cost ? (held / cost - 1) * 100 : null;
    return { cur, held, cash: null as number | null, total: held, growth, count: mine.length, start: cost };
  }), [lines, play]);

  // 공장 등급은 서버가 잰다(`game.standing`). 실제 모드에서도 같은 공장이라 같은 등급이다.
  // 타임머신은 자기 판의 등급을 쓴다 — 과거에서 번 것이 지금 공장 등급을 올리면 안 된다.
  const grade = (mode === "time" ? play : wallet)?.standing.grade ?? 1;
  // 등급이 오르면 무대가 알린다. 내려간 것은 HUD 막대가 그대로 보여 준다(처음부터 다시 할 때 "내려왔다" 가 뜨면 이상하다).
  const lastGrade = useRef<{ mode: Mode; grade: number } | null>(null);
  useEffect(() => {
    const prev = lastGrade.current;
    lastGrade.current = { mode, grade };
    if (prev && prev.mode === mode && grade > prev.grade && mode !== "real") shout(`Lv.${grade} 달성!`, "up");
  }, [mode, grade, shout]);

  // 판·금고에 그릴 통화. 지역 공장은 그 지역 통화 하나, 전체는 쓰고 있는 것만 —
  // 엔화를 한 번도 안 쓴 사람에게 빈 엔화 금고를 그리면 칸만 좁아진다.
  const jpyUsed = lines.some((l) => l.currency === "JPY")
    || (play !== null && Math.abs((play.cash.JPY ?? 0) - (play.startCash.JPY ?? 0)) > 1e-9);
  const shownCur: Currency[] = here ? [here.currency as Currency]
    : CURRENCIES.filter((c) => c !== "JPY" || jpyUsed);
  const shownBoards = shownCur.map((c) => boards.find((b) => b.cur === c)!);
  const slotsAt = slots(shownCur.length, L);
  const tight = shownCur.length > 2;

  const outdoor = sky(local, here?.market ?? null);
  const scene: SceneState = {
    layout: L,
    lines: shown.map((l) => ({
      seed: seedOf(key(l)),
      shares: l.shares,
      changePct: l.changePct,
      spark: l.quote?.spark ?? [],
      alert: l.ledgerAlert || (l.changePct !== null && l.changePct <= -5),
      live: l.live && !l.live.error ? { open: l.live.open, workers: l.live.workers, flow: l.live.flow,
                                        alarm: l.live.alarm, change15: l.live.change15 } : undefined,
    })),
    grade,
    decor: mode === "time" ? [] : [...(wallet?.decor ?? []), ...(wallet?.perks ?? []).filter((p) => p.owned).map((p) => p.id)],
    cashRatio: Object.fromEntries(boards.map((b) => [b.cur,
      b.cash === null || b.total <= 0 ? null : b.cash / b.total])),
    currencies: shownCur,
    spare: play !== null,
    // 창밖은 시장 전체 — 지역 공장이면 그 지역 지수, '전체' 면 평가액이 제일 큰 지수.
    weather: outdoor?.weather ?? null,
  };
  const sceneRef = useRef(scene);
  const layoutRef = useRef(L);
  layoutRef.current = L;
  sceneRef.current = scene;

  // **정수 배율로만 키운다**(2배·3배). 소수 배율이면 픽셀 폭이 2px·3px 로 들쭉날쭉해
  // 컨베이어가 움직일 때 떨린다. 좁은 화면은 2배로 두고 상자 안에서 가로로 민다.
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(2);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const fit = () => {
      const r = node.getBoundingClientRect();
      const { W, H } = layoutRef.current;
      const room = Math.floor(Math.min(r.width / W, (window.innerHeight - r.top - 16) / H));
      setScale(r.width < W * 2 ? 2 : Math.max(2, room));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    window.addEventListener("resize", fit);
    return () => { observer.disconnect(); window.removeEventListener("resize", fit); };
  }, []);

  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    const start = performance.now();
    const tick = () => {
      const t = sceneTime((performance.now() - start) / 1000);
      if (viewRef.current === "map") drawMap(ctx, mapRef.current, t, layoutRef.current.portrait);
      else drawScene(ctx, sceneRef.current, t);
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, []);

  const openChart = (l: { provider: string; symbol: string }) => {
    window.location.hash = `chart?provider=${encodeURIComponent(l.provider)}&symbol=${encodeURIComponent(l.symbol)}`;
  };

  // 무대를 누르면 도크가 답한다 — 명판은 「라인」 탭의 그 줄을 펼친다(바로 차트로 나가지 않는다).
  // 폰에서는 도크가 **아래에서 올라오는 시트**다(앱처럼). 탭·명판·목표를 누르면 열리고, 「닫기」나 같은 탭으로 닫는다.
  // 데스크톱에서는 시트 상태를 안 본다(도크가 늘 옆에 있다).
  const side = useRef<HTMLElement>(null);
  const goTab = (t: Tab) => { setTab(t); setSheet(true); };
  const pickLine = (l: Line, el?: HTMLElement) => {
    setSelected(key(l));
    goTab("lines");
    // 세로 폰: 시트가 아래 58% 를 덮는다 — 누른 명판이 시트 바로 위에 오게 올려 준다(어느 라인을 열었는지 보이게).
    if (el && portrait) {
      // 시트가 열리며 그림 아래 여백이 생긴 **다음**에 내려야 한다 — 같은 틱에 내리면 페이지 끝에 걸려 덜 내려간다.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const top = el.getBoundingClientRect().top + window.scrollY;
        // 시트 위 끝 = 화면의 42% − 탭바(60). 명판(약 40px)이 그 바로 위에 오게.
        const sheetTop = window.innerHeight * 0.42 - 60;
        window.scrollTo({ top: Math.max(0, top - sheetTop + 48), behavior: "smooth" });
      }));
    }
  };
  const tapBar = (t: Tab) => (sheet && active === t ? setSheet(false) : goTab(t));

  // 도크 탭. 모드마다 다르다(docs/FACTORY.md 5단계). 고른 탭이 이 모드에 없으면 첫 탭.
  const tabs: Array<[Tab, string]> = mode === "real" ? [["lines", `라인 ${lines.length}`]]
    : mode === "time" ? (time?.active
      ? [["clock", "시계"], ["buy", "사기"], ["lines", `라인 ${lines.length}`], ["log", "기록"]]
      : [["clock", "시계"]])
    : [["buy", "사기"], ["lines", `라인 ${lines.length}`], ["grow", "키우기"], ["log", "기록"]];
  const active: Tab = tabs.some(([t]) => t === tab) ? tab : tabs[0][0];
  // 타임머신 출발 전에는 할 일이 출발 하나뿐이다 — 시트를 열어 둔다.
  const waiting = mode === "time" && time !== null && !time.active;
  useEffect(() => { if (waiting) setSheet(true); }, [waiting]);

  // HUD — 등급 막대. 식은 서버(`standing`)의 값으로만 — 여기서는 칸을 채우기만 한다.
  const standing = (mode === "time" ? play : wallet)?.standing ?? null;
  const step = standing?.step ?? 5;
  const top = standing?.max ?? 10;
  const fill = !standing ? 0 : grade >= top ? 1
    : Math.max(0, Math.min(1, (standing.growth - (grade - 1) * step) / step));
  const need = standing && grade < top ? grade * step - standing.growth : null;
  // 지갑 칸 — 쓰고 있는 통화만. 게임은 현금, 실제 보유는 평가액(현금은 장부 밖이다).
  const goals = mode === "game" && wallet ? goalsOf(wallet, lines.length === 0) : null;

  // ── 자리 비운 사이(키우기 장르의 "돌아왔다" 화면) ──
  // 지난 방문의 공장 가치를 기억해 두었다가, 한 시간 넘게 비웠으면 그 사이 변한 만큼을 **문장으로** 먼저 보여 준다.
  // 보상이 아니다 — 시장이 움직인 것이라고 밝힌다(접속 보상을 만들면 매일 들어와 뭔가 하게 만드는 고리가 된다).
  const visitRef = useRef<Visit | null | undefined>(undefined);
  if (visitRef.current === undefined) {
    try { visitRef.current = JSON.parse(localStorage.getItem(VISIT_KEY) ?? "null"); } catch { visitRef.current = null; }
  }
  const [welcome, setWelcome] = useState<{ hours: number; rows: Array<{ cur: Currency; from: number; to: number }> } | null>(null);
  const welcomed = useRef(false);
  const ready = mode === "game" && wallet !== null && lines.every((l) => l.value !== null);
  useEffect(() => {
    if (!ready || !wallet) return;
    const totals = Object.fromEntries(boards.map((b) => [b.cur, b.total]));
    if (!welcomed.current) {
      welcomed.current = true;
      const prev = visitRef.current;
      const hours = prev ? (Date.now() - prev.at) / 3_600_000 : 0;
      // 그 사이 "처음부터" 를 눌렀으면 견줄 수 없다.
      if (prev && prev.mode === "game" && hours >= AWAY_HOURS && (!prev.started || prev.started === wallet.started)) {
        const all = boards.filter((b) => prev.totals[b.cur] > 0 && (b.cur !== "JPY" || jpyUsed))
          .map((b) => ({ cur: b.cur, from: prev.totals[b.cur], to: b.total }));
        // 안 움직인 통화(손 안 댄 달러 +0.00%)는 줄만 차지한다 — 다 안 움직였을 때만 그대로 보인다.
        const moved = all.filter((r) => Math.abs(r.to / r.from - 1) >= 0.0005);
        const rows = moved.length ? moved : all;
        if (rows.length) setWelcome({ hours, rows });
      }
    }
    localStorage.setItem(VISIT_KEY, JSON.stringify({ at: Date.now(), mode: "game", started: wallet.started, totals } satisfies Visit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, boards]);
  const purse = boards.filter((b) => (play ? b.cur !== "JPY" || jpyUsed : b.count > 0));
  // 그림을 못 보는 사람(화면 낭독기)에게 그림이 말하는 것을 한 문장으로(W3).
  const sceneWords = view === "map"
    ? `세계 지도 — ${mapRegions.filter((r) => r.open).map((r) => `${regions.find((x) => x.id === r.id)?.name ?? r.id} ${r.count}종목`).join(", ")}`
    : `공장 그림 — 라인 ${shown.length}개${shown.length ? ": " + shown.map((l) => `${l.label} ${qtyWords(l)} ${today} ${pct(l.changePct)}${l.live && !l.live.open ? " 휴무" : ""}`).join(", ") : ""}. `
      + shownBoards.map((b) => `${CUR_WORD[b.cur]} 공장 가치 ${money(b.total, b.cur, true)}`).join(", ")
      + (outdoor?.weather ? `. 창밖은 ${outsideWords(outdoor)}` : "");

  return (
    <div className="factory">
      <header className="factory-top">
        <a href="#">← 차트</a>
        <b>투자 공장</b>
        <div className="seg">
          <button data-active={mode === "real"} onClick={() => setMode("real")}>실제 보유</button>
          <button data-active={mode === "game"} onClick={() => setMode("game")}>게임</button>
          <button data-active={mode === "time"} onClick={() => setMode("time")}>타임머신</button>
        </div>
        {clock && <span className="grade clock" title="이날 종가까지만 보인다">{clock} {weekday(clock)}</span>}
        {/* 판이 없으면(타임머신 출발 전) 잴 것이 없다 — 빈 막대를 그리지 않는다. */}
        {standing && <div className="hud">
          <span className="grade" title={`시작 대비 성장 ${GRADE_TIP}`}>Lv.{grade}</span>
          <span className="xp" title={standing ? `시작 대비 ${pct(standing.growth)}` : undefined}>
            <span style={{ width: `${fill * 100}%` }} />
          </span>
          <span className="xp-word">
            {need === null ? (standing ? "최고 등급" : "")
              : <><span className="xp-to">Lv.{grade + 1}까지 </span>+{Math.max(0, need).toFixed(1)}%p</>}
          </span>
          {mode === "game" && wallet?.parts !== undefined && (
            <span className="parts" title="부품 — 라인이 들고 있는 동안 만든다. 돈이 아니다(창고 넓히기에 쓴다)">
              ⚙ {Math.floor(wallet.parts).toLocaleString("ko-KR")}
            </span>
          )}
          {purse.length > 0 && <span className="purse-word">{play ? "현금" : "평가"}</span>}
          {purse.map((b) => (
            <span key={b.cur} className="coin" title={`${CUR_WORD[b.cur]} ${play ? "현금" : "평가액"}`}>
              {money(play ? b.cash ?? 0 : b.total, b.cur, true)}
            </span>
          ))}
        </div>}
      </header>
      {error && (
        <div className="offline" role="alert">
          서버와 연결이 끊겼다 — 5초마다 다시 잇는 중. 그림은 마지막으로 받은 그대로다.
        </div>
      )}
      {!guided && wallet && <Guide onDone={endGuide} />}

      {/* 타임머신 출발 전에는 공장이 비어 있다 — 폰에서는 출발 칸을 위로 올린다(그림이 한 화면을 다 먹는다). */}
      <div className="factory-body" data-sheet={sheet ? "open" : "closed"}>
        {/* 폰: 시트가 열려 있을 때 그림을 누르면 시트가 닫힌다(앱의 반쪽 시트처럼). 명판·버튼은 자기 일을 한다. */}
        <div className="factory-main" onClick={(e) => {
          if (sheet && !(e.target as HTMLElement).closest("button")) setSheet(false);
        }}>
        {/* 보는 곳과 지역은 무대 바로 위 — 무엇을 바꾸는 버튼인지 자리로 읽힌다. */}
        {/* 폰에서는 목표 카드가 그림 아래 멀리 있다 — 제일 앞의 목표 하나를 그림 위에 한 줄로. */}
        {!wallet && !error && <div className="loading" role="status">공장 불러오는 중…</div>}
        {away && mode === "game" && <AwayReport report={away} onClose={() => setAway(null)} onGrow={() => { setAway(null); goTab("grow"); }} />}
        {welcome && mode === "game" && <Welcome {...welcome} onClose={() => setWelcome(null)} />}
        {goals && <div className="goal-strip"><GoalRow goal={goals[0]} onTab={goTab} /></div>}
        <div className="stage-bar">
          <div className="seg">
            <button data-active={view === "map"} onClick={() => setView("map")}>지도</button>
            <button data-active={view === "factory"} onClick={() => setView("factory")}>공장</button>
          </div>
          {view === "factory" && (
            <div className="seg">
              <button data-active={!here} onClick={() => setRegion("all")}>전체</button>
              {regions.filter((r) => r.market).map((r) => (
                <button key={r.id} data-active={here?.id === r.id} onClick={() => setRegion(r.id)}>{r.name}</button>
              ))}
            </div>
          )}
        </div>
        {/* 폰에서는 장면을 줄이지 않고 가로로 민다 — 줄이면 이름표를 못 읽는다. */}
        <div className="stage-scroll" ref={box}>
        <div className="stage" data-scale={Math.min(scale, 4)}
             style={{ width: L.W * scale, height: L.H * scale }}>
          <canvas ref={canvas} width={L.W} height={L.H} role="img" aria-label={sceneWords} />
          {toast && <div key={toast.id} className="toast" data-tone={toast.tone} role="status">{toast.text}</div>}

          {view === "map" && regions.map((r) => {
            const spot = spotsOf(L.portrait)[r.id];
            if (!spot) return null;
            const m = mapRegions.find((x) => x.id === r.id)!;
            const mine = lines.filter((l) => r.market && l.market === r.market);
            const avg = moveOf(mine.map((l) => ({ change: l.changePct, value: l.value })));
            const idx = r.market ? sky(mine, r.market) : null;
            return (
              <button key={r.id} className="lab line region" disabled={!r.market}
                      style={at(L, spot.label[0], spot.label[1], 112, 24)}
                      onClick={() => { setRegion(r.id); setView("factory"); }}
                      title={r.market ? `${r.name} 공장으로` : r.paused ? "보류 — 토스 기준을 먼저 완성한 뒤 연다" : "아직 데이터가 없는 지역"}>
                <span className="head">
                  <span className="name">{r.name}</span>
                  <span className="dim" data-index-change={idx?.change ?? undefined}
                        title={idx ? `창밖 = ${outsideWords(idx)} · 토스 기준` : r.market ? "토스에 이 시장 지수가 없어 날씨를 안 그린다" : undefined}>
                    {r.market ? (idx?.weather ? `${idx.name} ${WEATHER_WORDS[idx.weather]}` : m.count ? "" : "빈 땅") : r.paused ? "보류" : "준비 중"}</span>
                </span>
                <span>
                  {r.market ? (m.count ? `${r.building} ${m.count}라인 ` : "아직 산 게 없다") : r.paused ? "토스 기준을 먼저 완성한 뒤 연다" : "데이터가 생기면 열린다"}
                  {avg !== null && <i className={tone(avg)}>{today} {pct(avg)}</i>}
                </span>
              </button>
            );
          })}

          {view === "factory" && shown.map((l, i) => {
            const c = cell(i, L);
            return (
              <button key={key(l)} className="lab line" data-selected={selected === key(l)} data-zoom={c.k}
                      style={inCell(L, c, PLATE.dx + 3, PLATE.dy, PLATE.w - 7, PLATE.h - 1)}
                      onClick={(e) => { e.stopPropagation(); pickLine(l, e.currentTarget); }} title="이 라인 열기">
                {/* 두 줄만. 세 줄이면 아래 기계와 작업자를 가린다. */}
                <span className="head">
                  <span className="name">{l.label}</span>
                  <span className="dim">{today} <i className={tone(l.changePct)}>{pct(l.changePct)}</i></span>
                </span>
                <span>
                  <b className="qty">{qtyWords(l)}</b>{" · "}
                  {l.value === null ? (l.quote?.error ? "시세 없음" : "…") : money(l.value, l.currency, true)}{" "}
                  <i className={tone(l.pnlPct)}>{pct(l.pnlPct)}</i>
                </span>
              </button>
            );
          })}
          {view === "factory" && shown.map((l, i) => {
            const c = cell(i, L), ev = l.live?.events ?? [];
            const fresh = latestOf(l) > (seen[key(l)] ?? 0);
            return [
              ev.length > 0 && (
                <button key={`bang-${key(l)}`} className="lab bang" data-fresh={fresh} data-zoom={c.k}
                        style={inCell(L, c, 117, 2, 12, 15)}
                        aria-label={`${l.label} 소식 ${ev.length}건`} title={`소식 ${ev.length}건`}
                        onClick={(e) => { e.stopPropagation(); pickLine(l, e.currentTarget); }}>!</button>
              ),
              l.live && !l.live.open && (
                <span key={`shut-${key(l)}`} className="lab shut" data-zoom={c.k} style={inCell(L, c, 8, 25, 128)}>
                  휴무 · {closedWords(l.live.nextOpen, l.live.holiday).replace("장이 닫혀 있다 · ", "")}
                </span>
              ),
            ];
          })}
          {/* 빈 칸은 그리지 않는다 — 가진 만큼만 돈다. 게임 판이면 다음 칸 하나가 "공사 예정 부지"(사기로 가는 문). */}
          {view === "factory" && play && shown.length < capacity(L) && (() => {
            const c = cell(shown.length, L);
            return (
              <button key="empty-0" className="lab line empty" data-zoom={c.k} style={inCell(L, c, 8, 26, 128)}
                      onClick={() => goTab("buy")}>+ 새 라인 — 눌러서 종목 사기</button>
            );
          })()}
          {view === "factory" && stored > 0 && <span className="lab dim" style={at(L, 230, 255)}>창고 {stored}종목</span>}

          {view === "factory" && shownBoards.map((b, i) => (
            <div key={b.cur} className="lab board" style={at(L, slotsAt[i].board.x + 2, L.office.y + 7, slotsAt[i].board.w - 4)}>
              {/* 세 칸이면 좁아서 통화 이름만 */}
              <span>{CUR_WORD[b.cur]}{tight ? "" : ` · ${play ? "공장 가치" : "평가액"}`}</span>
              <b>{money(b.total, b.cur, true)}</b>
              <i className={tone(b.growth)}>{b.count || b.cash ? pct(b.growth) : "—"}</i>
            </div>
          ))}

          {view === "factory" && shownBoards.map((b, i) => {
            const v = slotsAt[i].vault;
            return (
              <span key={b.cur} className="lab vault" style={at(L, v.x + 3, v.y + 2, v.w - 6)}>
                {b.cash === null ? (tight ? "장부 밖" : "현금은 장부 밖")
                  : `${tight ? "" : "현금 "}${money(b.cash, b.cur, true)}`}
              </span>
            );
          })}
        </div>
        </div>
        </div>

        <aside className="factory-side" ref={side} data-sheet={sheet ? "open" : "closed"}>
          {/* 폰 시트의 머리 — 지금 탭 이름과 닫기. 데스크톱에서는 안 보인다. */}
          <div className="sheet-head">
            <b>{tabs.find(([t]) => t === active)?.[1]}</b>
            <button className="sheet-close" onClick={() => setSheet(false)} aria-label="시트 닫기">닫기 ▼</button>
          </div>
          {goals && <Goals goals={goals} onTab={goTab} />}
          {tabs.length > 1 && (
            <div className="dock-tabs" role="tablist">
              {tabs.map(([t, label]) => (
                <button key={t} role="tab" data-active={active === t} onClick={() => setTab(t)}>{label}</button>
              ))}
            </div>
          )}
          {mode === "time" && time && (
            <div className="pane" hidden={active !== "clock"}>
              <TimePanel time={time} onTime={setTime} boards={boards} />
            </div>
          )}
          {mode === "time" && time?.active && (
            <GamePanel wallet={time} lines={lines} tm tab={active} selected={selected} onSelect={setSelected}
                       onTab={setTab} onChart={openChart} onToast={shout} onWallet={(w) => setTime(w as TimeWallet)}
                       onReset={async () => setTime(await factory.tm.stop())} />
          )}
          {mode === "game" && wallet && (
            <GamePanel wallet={wallet} lines={lines} tab={active} selected={selected} onSelect={setSelected}
                       onTab={setTab} onChart={openChart} onToast={shout} onWallet={setWallet}
                       onReset={async () => setWallet(await factory.reset())} />
          )}
          {mode === "real" && <RealPanel lines={lines} selected={selected} onSelect={setSelected} onChart={openChart} />}
        </aside>
      </div>

      {/* 폰 아래 탭바 — 엄지가 닿는 자리. 데스크톱에서는 안 보인다(도크 탭이 같은 일을 한다). */}
      <nav className="tabbar" role="tablist">
        {tabs.map(([t, label]) => (
          <button key={t} role="tab" data-active={sheet && active === t} onClick={() => tapBar(t)}>
            <i aria-hidden>{TAB_ICON[t]}</i>{label}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** 자리 비운 사이 — 통화마다 한 줄. **통화를 더하지 않는다.** 문장이 먼저, 숫자는 괄호 안. */
/** 자리 비운 사이 공장이 만든 것 — 실제 5분봉에서 센 것. **손익은 여기 안 쓴다**(그건 위 Welcome 과 라인 탭). */
/** 다시 보기 예약 — 미니의 ▶ 나 보고서의 "그때 보기" 가 걸고, 큰 공장이 그 종목을 열 때 꺼낸다.
 *  종목이 없으면 아무 종목이나(미니는 이미 그 종목 위에 있다). 한 번 꺼내면 사라진다. */
let pendingReplay: { provider?: string; symbol?: string; at?: number } | null = null;
export function queueReplay(p: { provider?: string; symbol?: string; at?: number }) { pendingReplay = p; }
export function takeReplay(provider: string, symbol: string): { at?: number } | null {
  const p = pendingReplay;
  if (!p || (p.provider && (p.provider !== provider || p.symbol !== symbol))) return null;
  pendingReplay = null;
  return p;
}
function watchThen(l: SettleLine) {
  queueReplay({ provider: l.provider, symbol: l.symbol, at: l.busiest!.at });
  localStorage.setItem("chart.screen", "factory");
  window.location.hash = `#chart?provider=${encodeURIComponent(l.provider)}&symbol=${encodeURIComponent(l.symbol)}`;
}

function AwayReport({ report, onClose, onGrow }: { report: SettleReport; onClose: () => void; onGrow: () => void }) {
  const lines = report.lines.filter((l) => !l.error && (l.to ?? 0) > (l.from ?? 0));
  const longest = Math.max(0, ...lines.map((l) => (l.to! - l.from!) / 60_000));
  const dropped = Math.max(0, ...report.lines.map((l) => l.dropped ?? 0));
  return (
    <div className="card welcome away" role="status">
      <h3>자리 비운 사이 공장이 만든 것 ({span(longest)})</h3>
      <p><b>⚙ +{Math.floor(report.gained).toLocaleString("ko-KR")}</b> <span className="dim">부품</span></p>
      {lines.map((l) => (
        <p key={`${l.provider}:${l.symbol}`} className="away-line">{awayWords(l)}
          {l.busiest && <> <button className="away-watch" onClick={() => watchThen(l)}>▶ 그때 보기</button></>}</p>
      ))}
      {dropped > 0 && (
        <p className="note-ish">창고가 {report.capHours}시간에서 찼다 — 넘친 {span(dropped)}은 못 담았다.{" "}
          <button className="link" onClick={onGrow}>창고 넓히기</button></p>
      )}
      <p className="dim">부품은 시장이 열려 있던 시간 × 그때 붐빈 정도로 센다. 손익·매매 횟수와는 무관하다.</p>
      <button onClick={onClose}>확인</button>
    </div>
  );
}
function span(min: number): string {
  if (min >= 48 * 60) return `${Math.round(min / 1440)}일`;
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h}시간${m ? ` ${m}분` : ""}` : `${m}분`;
}
/** 한 라인의 보고 한 줄 — 일어난 일만. */
export function awayWords(l: SettleLine): string {
  const name = l.name ?? l.symbol;
  if (!l.minutes) return `${name} — 그동안 장이 닫혀 셔터가 내려가 있었다.`;
  const bits = [`${name} — ${span(l.minutes)} 가동, ⚙ +${Math.floor(l.parts ?? 0)}`];
  if (l.busiest) {
    const d = new Date(l.busiest.at);
    bits.push(`제일 붐빈 때 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}(작업자 ${l.busiest.workers}명)`);
  }
  if ((l.inMinutes ?? 0) || (l.outMinutes ?? 0)) bits.push(`입고 ${span(l.inMinutes ?? 0)} · 출고 ${span(l.outMinutes ?? 0)}(추정)`);
  if (l.change != null) bits.push(`그 사이 ${pct(l.change)}`);
  if ((l.share ?? 1) < 1) bits.push(`작은 라인이라 ${(l.share ?? 1) < 0.01 ? "1%도 안 되게" : `${Math.round((l.share ?? 1) * 100)}%`}만(원금이 시작 자금의 1%를 넘으면 다 만든다)`);
  return bits.join(" · ");
}

/** 창고 — 자리를 비워도 쌓이는 시간. 부품으로 넓힌다. */
function Store({ wallet, onWallet, onToast }: { wallet: GameWallet; onWallet: (w: GameWallet) => void; onToast: (t: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!wallet.store) return null;
  const { level, hours, next } = wallet.store;
  const parts = wallet.parts ?? 0;
  return (
    <div className="card store">
      <h3>창고 Lv.{level + 1}</h3>
      <p>자리를 비워도 <b>{hours}시간</b>까지 쌓인다. 지금 부품 ⚙ {Math.floor(parts).toLocaleString("ko-KR")}.</p>
      {next ? (
        <button disabled={busy || parts < next.cost} onClick={async () => {
          setBusy(true);
          try {
            const r = await factory.store();
            onWallet(r.wallet);
            onToast(`창고 ${next.hours}시간!`);
            setNote(null);
          } catch (e) { setNote(String((e as Error).message ?? e)); }
          setBusy(false);
        }}>넓히기 ⚙ {next.cost} → {next.hours}시간</button>
      ) : <p className="dim">제일 넓은 창고다.</p>}
      {next && parts < next.cost && <p className="dim">⚙ {Math.ceil(next.cost - parts)}개 더 모이면 넓힐 수 있다.</p>}
      {note && <div className="note">{note}</div>}
    </div>
  );
}

/** 부품 상점 — 공장 모습만 바뀐다. 등급·현금·체결에는 아무 영향이 없다고 카드가 먼저 말한다. */
function PerkShop({ wallet, onWallet, onToast }: { wallet: GameWallet; onWallet: (w: GameWallet) => void; onToast: (t: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (!wallet.perks?.length) return null;
  const parts = wallet.parts ?? 0;
  return (
    <div className="card perk-shop">
      <h3>부품 상점</h3>
      <p className="dim">모습만 바뀐다 — 등급·현금·매매와는 상관없다.</p>
      {wallet.perks.map((p) => (
        <div key={p.id} className="row perk" data-owned={p.owned}>
          <span>{p.name} <i className="dim">{p.where}</i></span>
          {p.owned ? <span className="dim">달았다</span> : (
            <button disabled={busy !== null || parts < p.cost} onClick={async () => {
              setBusy(p.id);
              try {
                const r = await factory.perk(p.id);
                onWallet(r.wallet);
                onToast(`${p.name}!`);
                setNote(null);
              } catch (e) { setNote(String((e as Error).message ?? e)); }
              setBusy(null);
            }}>⚙ {p.cost}</button>
          )}
        </div>
      ))}
      {note && <div className="note">{note}</div>}
    </div>
  );
}

function Welcome({ hours, rows, onClose }: {
  hours: number; rows: Array<{ cur: Currency; from: number; to: number }>; onClose: () => void;
}) {
  const away = hours >= 48 ? `${Math.round(hours / 24)}일` : `${Math.round(hours)}시간`;
  return (
    <div className="card welcome" role="status">
      <h3>자리 비운 사이 ({away})</h3>
      {rows.map((r) => {
        const g = (r.to / r.from - 1) * 100;
        const words = Math.abs(g) < 0.05 ? "그대로다" : g > 0 ? "늘었다" : "줄었다";
        return (
          <div key={r.cur} className="row">
            <span>{CUR_WORD[r.cur]} 공장 가치가 {words}</span>
            <span><i className={tone(g)}>{pct(g)}</i> <span className="dim">({money(r.from, r.cur, true)} → {money(r.to, r.cur, true)})</span></span>
          </div>
        );
      })}
      <p className="dim">그동안 내가 한 일은 없다 — 시장이 움직인 만큼이다. 보상이 아니라 결과다.</p>
      <button onClick={onClose}>확인</button>
    </div>
  );
}

interface Goal { key: string; text: ReactNode; go?: [Tab, string] }

/** 다음 목표 — **등급과 건설에서만** 나온다. 매매 횟수·접속 일수는 목표가 아니다(docs/ANALYSIS.md).
 *  열리는 것·살 수 있는 것은 서버가 준 목록(`shop`·`builds`)에서 고른다 — 값과 등급을 다시 적지 않는다.
 *  카드(데스크톱)와 한 줄 띠(폰)가 **같은 목록**을 읽는다 — 두 곳이 다른 목표를 말하지 않게. */
function goalsOf(wallet: GameWallet, empty: boolean): Goal[] {
  const grade = wallet.standing.grade;
  // 지역마다 다음 한 단계만 지을 수 있다(순서대로).
  const nextBuilds = wallet.regions.map((r) => wallet.builds.find((b) => b.region === r.id && !b.owned))
    .filter((b): b is BuildItem => !!b);
  const things = [
    ...nextBuilds.map((b) => ({ name: b.name, grade: b.grade, price: b.price, cur: b.currency as Currency })),
    ...wallet.shop.filter((i) => !i.owned).map((i) => ({ name: i.name, grade: i.grade, price: i.price, cur: wallet.shopCurrency as Currency })),
  ];
  const opens = things.filter((t) => t.grade === grade + 1).map((t) => t.name);
  const ready = things.filter((t) => t.grade <= grade && (wallet.cash[t.cur] ?? 0) >= t.price)
    .sort((a, b) => a.grade - b.grade).slice(0, 2);
  const g = wallet.standing.growth;
  const out: Goal[] = [];
  if (empty) out.push({ key: "empty", text: "빈 공장이다. 종목을 사면 라인이 하나 돈다.", go: ["buy", "사기"] });
  // 수수료만큼의 −0.01% 로 경고하면 잡음이다 — 반 걸음 넘게 빠졌을 때만.
  if (g <= -0.5) out.push({ key: "down", text: <>시작보다 <i className="down">{pct(g)}</i> — 0% 위로 올라와야 막대가 찬다.</> });
  if (opens.length) {
    out.push({ key: "opens", text: `Lv.${grade + 1} 이 되면 열린다: ${opens.slice(0, 3).join(" · ")}${opens.length > 3 ? ` 외 ${opens.length - 3}` : ""}` });
  }
  if (ready.length) {
    out.push({ key: "ready", text: `지금 들일 수 있다: ${ready.map((t) => `${t.name}(${money(t.price, t.cur, true)})`).join(" · ")}`, go: ["grow", "키우기"] });
  }
  // 방치형: 창고. 부품은 들고 있는 시간에서만 나오므로 "더 사고팔아라" 가 되지 않는다.
  const st = wallet.store, parts = wallet.parts ?? 0;
  if (!empty && st?.next) {
    out.push(parts >= st.next.cost
      ? { key: "store", text: `창고를 넓힐 수 있다: ⚙ ${st.next.cost} → 자리 비워도 ${st.next.hours}시간까지`, go: ["grow", "키우기"] }
      : { key: "store", text: `⚙ ${Math.ceil(st.next.cost - parts)} 더 모이면 창고 ${st.next.hours}시간 — 들고 있는 동안 라인이 만든다` });
  }
  if (!out.length) out.push({ key: "done", text: <span className="dim">열 것이 다 열렸다. 공장 가치를 지키는 게 남은 일이다.</span> });
  return out;
}

function GoalRow({ goal, onTab }: { goal: Goal; onTab: (t: Tab) => void }) {
  return (
    <div className="goal">
      <span>{goal.text}</span>
      {goal.go && <button onClick={() => onTab(goal.go![0])}>{goal.go[1]}</button>}
    </div>
  );
}

function Goals({ goals, onTab }: { goals: Goal[]; onTab: (t: Tab) => void }) {
  return (
    <div className="card goals">
      <h3>다음 목표</h3>
      {goals.map((g) => <GoalRow key={g.key} goal={g} onTab={onTab} />)}
    </div>
  );
}

function RealPanel({ lines, selected, onSelect, onChart }: {
  lines: Line[]; selected: string | null; onSelect: (k: string | null) => void; onChart: (l: Line) => void;
}) {
  return (
    <div className="card">
      <h3>실제 보유</h3>
      <p className="dim">
        차트 화면 <b>보유</b> 탭의 장부를 그대로 그린다. 여기서는 사고팔지 않는다 —
        장부는 실제 잔고와 같아야 하기 때문이다.
      </p>
      {lines.length === 0 && <p>장부가 비어 있다. 차트 화면 보유 탭에서 산 것을 적으면 라인이 생긴다.</p>}
      {lines.map((l) => {
        const open = selected === key(l);
        return (
          <div key={key(l)} className="holding" data-open={open}>
            <button className="row pick" onClick={() => onSelect(open ? null : key(l))}>
              <span>{l.label}</span>
              <i className={tone(l.pnlPct)}>{pct(l.pnlPct)}</i>
            </button>
            {open && <Stock l={l} />}
            {open && <LiveInfo l={l} />}
            {open && <div className="acts"><button onClick={() => onChart(l)}>차트로</button></div>}
          </div>
        );
      })}
    </div>
  );
}

interface Pick { provider: string; symbol: string; label: string }

function GamePanel({ wallet, lines, onWallet, onReset, tm = false, tab, selected, onSelect, onTab, onChart, onToast }: {
  wallet: GameWallet; lines: Line[]; onWallet: (w: GameWallet) => void;
  onReset: () => Promise<void>;
  /** 지금 보이는 도크 탭. 나머지 탭은 **감춰 둘 뿐 지우지 않는다** — 고른 종목이 탭을 오가도 남는다. */
  tab: Tab;
  selected: string | null;
  onSelect: (k: string | null) => void;
  onTab: (t: Tab) => void;
  onChart: (l: Line) => void;
  onToast: (text: string, tone?: "up" | "down") => void;
  /** 타임머신 판. 주문은 접수만 되고 다음 날 시가에 체결된다. */
  tm?: boolean;
}) {
  const clock = tm ? (wallet as TimeWallet).clock : null;
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Pick[]>([]);
  const [pick, setPick] = useState<Pick | null>(null);
  const [fetched, setFetched] = useState<FactoryQuote | null>(null);
  // 고른 종목의 시세만 쓴다. 종목을 바꾼 직후 한 프레임 동안 **앞 종목의 값이 새 이름 옆에** 뜨던 것을 막는다
  // (평가표 F6 이 잡았다 — 비트코인 값·장 상태로 삼성전자를 그리고 있었다).
  const quote = fetched && pick && fetched.provider === pick.provider && fetched.symbol === pick.symbol ? fetched : null;
  const [shares, setShares] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  // 사기 탭이 열리면 바로 칠 수 있게. 고른 종목이 있으면 그대로 둔다.
  useEffect(() => { if (tab === "buy" && !pick) search.current?.focus({ preventScroll: true }); }, [tab, pick]);

  useEffect(() => {
    if (q.trim().length < 1) { setFound([]); return; }
    const id = window.setTimeout(() => {
      api.search(q.trim()).then((r) => {
        // 통합 검색은 같은 시장의 같은 심볼을 한 줄로 접는다 — "AAPL" 이면 토스 미국 종목이 야후 줄의 `also` 안에 들어간다.
        // 그래서 살 수 있는 시장이 그 줄의 주인이 아니어도 `also` 에 있으면 그 시장으로 꺼낸다(토스로만 사는 게임).
        const nameOf: Record<string, string> = {
          ...Object.fromEntries(r.groups.map((g) => [g.provider, g.name])),
          toss_kr: "국내주식 (토스증권)", toss_us: "미국주식 (토스증권)", upbit: "업비트",
        };
        const seen = new Set<string>();
        const rows = r.groups.flatMap((g) => g.items.slice(0, 4).flatMap((it) => {
          const via = [g.provider, ...(it.also ?? [])].find((p) => wallet.tradable.includes(p));
          if (!via || seen.has(`${via}:${it.symbol}`)) return [];
          seen.add(`${via}:${it.symbol}`);
          return [{ provider: via, symbol: it.symbol, label: `${it.label} · ${nameOf[via] ?? via}` }];
        }));
        setFound(rows.slice(0, 8));
      }).catch(() => setFound([]));
    }, 300);
    return () => window.clearTimeout(id);
  }, [q, wallet.tradable]);

  useEffect(() => {
    if (!pick) return;
    (clock ? factory.tm.quotes : factory.quotes)([pick])
      .then((r) => setFetched(r.quotes[0] ?? null)).catch(() => undefined);
  }, [pick, clock]);

  const cur = (quote?.currency ?? "KRW") as Currency;
  // 지금 게임만 장 시간을 본다. 타임머신은 원래 다음 날 시가에 체결한다.
  const closed = !tm && quote?.marketOpen === false;
  // 타임머신은 기다리는 사기 주문 몫을 묶어 둔다 — 안 빼면 현금보다 많이 주문하게 된다.
  const held = tm ? ((wallet as TimeWallet).reserved?.[cur] ?? 0) : 0;
  const cash = Math.max(0, (wallet.cash[cur] ?? 0) - held);
  const price = quote?.price ?? null;
  const precision = pricePrecision(quote?.spark ?? []);
  // 몇 주 살까: 이 통화의 게임 자산 전체를 계좌로 본다(현금 + 들고 있는 것).
  const capital = cash + (wallet.standing.byCurrency[cur]?.held ?? 0);
  const [size, setSize] = useState<RiskSize | null>(null);
  useEffect(() => {
    setSize(null);
    // 타임머신에서는 안 낸다 — 손절폭(ATR)을 **지금** 시세로 재므로 그날에는 없던 정보다.
    if (tm || !pick || !price || capital <= 0) return;
    ledger.size(pick.provider, pick.symbol, capital, price).then(setSize).catch(() => setSize(null));
  }, [tm, pick, price, capital]);

  const trade = async (target: Pick, side: "buy" | "sell", n: number) => {
    if (!(n > 0)) return;
    setBusy(true);
    setNote(null);
    try {
      if (tm) {
        const r = await factory.tm.order({ provider: target.provider, symbol: target.symbol, side, shares: n });
        onWallet(r.wallet);
        setNote(`${side === "buy" ? "사기" : "팔기"} 주문 접수 · ${target.label.split(" · ")[0]} ${Math.round(n * 1e4) / 1e4} — 다음 날 시가에 체결된다`);
        onToast(`${target.label.split(" · ")[0]} ${side === "buy" ? "사기" : "팔기"} 주문 접수`);
        setShares("");
        return;
      }
      const r = await factory.trade({ provider: target.provider, symbol: target.symbol, side, shares: n });
      onWallet(r.wallet);
      const t = r.trade;
      const name = target.label.split(" · ")[0];
      onToast(side === "buy" ? `${name} 라인 가동!`
        : `${name} 출하${t.gain !== null ? ` · ${t.gain >= 0 ? "+" : ""}${money(t.gain, t.currency, true)}` : ""}`,
        side === "sell" && t.gain !== null ? (t.gain >= 0 ? "up" : "down") : undefined);
      setNote(`${side === "buy" ? "샀다" : "팔았다"} · ${target.label.split(" · ")[0]} ${t.shares} @ ${formatPrice(t.price, pricePrecision([t.price]))}`
        + (t.gain !== null ? ` · 손익 ${money(t.gain, t.currency)}` : ""));
      setShares("");
    } catch (e) {
      setNote(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };

  // 주식은 1주 단위로 내린다 — "삼성전자 41.5074주" 는 실제로 사는 모양이 아니다. 코인은 소수로 산다.
  // 1주도 못 사는 값이면(비싼 주식에 10%) 소수로 둔다 — 0주를 채워 넣으면 버튼이 아무 일도 안 한다.
  const lot = (n: number) => {
    const whole = Math.floor(n);
    return quote?.market !== "crypto" && whole >= 1 ? whole : Math.floor(n * 1e4) / 1e4;
  };
  const shut = (l: Line) => !tm && l.quote?.marketOpen === false;
  const half = (l: Line) => (l.market === "crypto" ? l.shares / 2 : Math.floor(l.shares / 2));
  const fraction = (f: number) => {
    if (!price) return;
    // 수수료 몫을 남긴다 — 딱 맞춰 사면 수수료 때문에 거절된다.
    setShares(String(lot((cash * f) / (price * (1 + wallet.fee)))));
  };

  return (
    <>
      <div className="pane" hidden={tab !== "buy"}>
      <div className="card">
        <h3>사기</h3>
        <input ref={search} placeholder="종목 찾기 — 삼성, 비트코인, AAPL, 7203.T" value={q} onChange={(e) => setQ(e.target.value)} />
        {found.length > 0 && (
          <div className="found">
            {found.map((f) => (
              <button key={key(f)} onClick={() => { setPick(f); setQ(""); setFound([]); }}>{f.label}</button>
            ))}
          </div>
        )}
        {pick && (
          <div className="ticket">
            <div className="row"><b>{pick.label}</b></div>
            <div className="row">
              <span className="dim">{clock ? `${clock} 종가` : "지금"}</span>
              <span>{price === null ? (quote?.error ? "시세 없음" : "…") : formatPrice(price, precision)}</span>
            </div>
            <div className="row">
              <span className="dim">쓸 수 있는 현금{held > 0 ? " (대기 주문 몫 뺌)" : ""}</span>
              <span>{money(cash, cur)}</span>
            </div>
            {size && (
              <div className="advice">
                <p>{sizeWords(size)}</p>
                <button onClick={() => setShares(String(lot(Math.min(size.shares, cash / (price! * (1 + wallet.fee))))))}>
                  권장 수량
                </button>
              </div>
            )}
            <div className="seg">
              {[0.1, 0.25, 0.5, 1].map((f) => (
                <button key={f} onClick={() => fraction(f)} disabled={!price}>{f === 1 ? "전부" : `${f * 100}%`}</button>
              ))}
            </div>
            <input placeholder="수량" inputMode="decimal" value={shares} onChange={(e) => setShares(e.target.value)} />
            {price !== null && Number(shares) > 0 && (
              <div className="dim">약 {money(Number(shares) * price, cur)} (수수료 {(wallet.fee * 100).toFixed(2)}% 별도)</div>
            )}
            {closed && <div className="note">{closedWords(quote?.nextOpen, quote?.holiday)} — 마감 뒤 소식을 보고 지난 종가에 사는 길을 막는다.</div>}
            <button className="primary" disabled={busy || closed || !price || !(Number(shares) > 0)}
                    onClick={() => trade(pick, "buy", Number(shares))}>{tm ? "사기 주문" : "사기"}</button>
            <div className="dim">{tm
              ? "본 종가에 사면 답을 보고 사는 셈이라, 다음 날 시가에 체결한다. 현금은 그때 다시 잰다."
              : "체결가는 누르는 순간의 시세다 — 위에 보이는 값과 조금 다를 수 있다."}</div>
          </div>
        )}
        {note && <div className="note">{note}</div>}
      </div>

      </div>

      <div className="pane" hidden={tab !== "lines"}>
      <div className="card">
        <h3>내 라인</h3>
        {lines.length === 0 && <p className="dim">아직 산 게 없다. 원화 {money(wallet.cash.KRW ?? 0, "KRW", true)} · 달러 {money(wallet.cash.USD ?? 0, "USD")} · 엔화 {money(wallet.cash.JPY ?? 0, "JPY", true)} 로 시작한다. 통화끼리는 바꿀 수 없다.</p>}
        {lines.length > 0 && <p className="dim">줄을 누르면 펼쳐진다. 공장 그림의 명판을 눌러도 된다.</p>}
        {lines.map((l) => {
          const open = selected === key(l);
          return (
            <div key={key(l)} className="holding" data-open={open}>
              <button className="row pick" onClick={() => onSelect(open ? null : key(l))}>
                <span>{l.label}</span>
                <i className={tone(l.pnlPct)}>{pct(l.pnlPct)}</i>
              </button>
              <div className="row dim">
                <span>{qtyWords(l)} · 평단 {formatPrice(l.cost, pricePrecision(l.quote?.spark ?? [l.cost]))}</span>
                {l.value !== null && <span>{money(l.value, l.currency, true)}</span>}
              </div>
              {open && <Stock l={l} />}
              {open && <LiveInfo l={l} />}
              {open && (
                <div className="acts">
                  {!tm && <button onClick={() => onChart(l)}>차트로</button>}
                  <button onClick={() => { setPick({ provider: l.provider, symbol: l.symbol, label: l.label }); onTab("buy"); }}>더 사기</button>
                  {/* 주식은 정수 주로(5주 → 2주). 1주뿐이면 절반이 없다. */}
                  <button disabled={busy || shut(l) || half(l) <= 0} title={shut(l) ? closedWords(l.quote?.nextOpen, l.quote?.holiday) : undefined}
                          onClick={() => trade({ ...l }, "sell", half(l))}>절반 팔기</button>
                  <button disabled={busy || shut(l)} title={shut(l) ? closedWords(l.quote?.nextOpen, l.quote?.holiday) : undefined}
                          onClick={() => trade({ ...l }, "sell", l.shares)}>전부 팔기</button>
                </div>
              )}
              {open && shut(l) && <div className="dim">{closedWords(l.quote?.nextOpen, l.quote?.holiday)}</div>}
            </div>
          );
        })}
        {note && tab === "lines" && <div className="note">{note}</div>}
      </div>
      </div>

      {!tm && (
        <div className="pane" hidden={tab !== "grow"}>
          <Store wallet={wallet} onWallet={onWallet} onToast={onToast} />
          <PerkShop wallet={wallet} onWallet={onWallet} onToast={onToast} />
          <Builds wallet={wallet} onWallet={onWallet} onToast={onToast} />
          <Shop wallet={wallet} onWallet={onWallet} onToast={onToast} />
        </div>
      )}

      <div className="pane" hidden={tab !== "log"}>
      <LedgerSum log={wallet.log} />
      {wallet.log.length === 0 && <div className="card"><h3>최근 체결</h3><p className="dim">아직 없다.</p></div>}
      {wallet.log.length > 0 && (
        <div className="card">
          <h3>최근 체결</h3>
          {wallet.log.slice(0, 6).map((t, i) => (
            <div key={i} className="row dim">
              <span>{t.side === "decor" ? `꾸미기 ${t.symbol}` : `${t.side === "buy" ? "산" : "판"} ${t.symbol} ${Math.round(t.shares * 1e4) / 1e4}`}</span>
              {t.gain !== null ? <i className={tone(t.gain)}>{money(t.gain, t.currency)}</i> : <span>{money(t.price * t.shares, t.currency)}</span>}
            </div>
          ))}
        </div>
      )}
      </div>

      {/* 타임머신은 끝내기를 시계 탭에 둔다 — 출발·넘기기·끝내기가 한 곳이다. */}
      <div className="pane" hidden={tab !== (tm ? "clock" : "log")}>
      <div className="card">
        <button className={confirmReset ? "danger" : ""} onClick={async () => {
          if (!confirmReset) { setConfirmReset(true); return; }
          await onReset();
          setConfirmReset(false);
        }} onBlur={() => setConfirmReset(false)}>
          {confirmReset ? (tm ? "한 번 더 누르면 현재로 돌아온다" : "한 번 더 누르면 처음부터")
            : (tm ? "타임머신 끝내기" : "게임 처음부터")}
        </button>
      </div>
      </div>
    </>
  );
}

const WEEKDAYS = "일월화수목금토";

/** 장이 닫혔을 때 한 줄. 시각은 이 PC 의 시간대로 적는다. */
/** 판 것의 실현 손익을 **통화별로**(W8). 더하지 않는다. 몇 번 팔았는지는 세지 않는다 — 횟수는 목표가 아니다. */
function LedgerSum({ log }: { log: GameWallet["log"] }) {
  const sums = CURRENCIES.map((cur) => ({ cur, gain: log.filter((t) => t.side === "sell" && t.currency === cur && t.gain !== null)
    .reduce((s, t) => s + (t.gain ?? 0), 0), any: log.some((t) => t.side === "sell" && t.currency === cur) })).filter((x) => x.any);
  return (
    <div className="card ledger-sum">
      <h3>판 것의 손익</h3>
      {sums.length === 0 ? <p className="dim">아직 판 것이 없다. 팔면 여기에 통화별로 쌓인다.</p>
        : sums.map((x) => (
          <div key={x.cur} className="row">
            <span>{CUR_WORD[x.cur]}</span>
            <i className={tone(x.gain)}>{x.gain >= 0 ? "+" : "−"}{money(Math.abs(x.gain), x.cur)}</i>
          </div>
        ))}
      <p className="dim">수수료를 뺀 값. 아직 들고 있는 것은 「라인」 탭의 손익에 있다. 기록은 최근 50건까지 남는다 — 그보다 오래 판 것은 빠진다.</p>
    </div>
  );
}

/** 수량 — 주식은 "주", 코인은 "개". 소수는 넷째 자리까지. */
export function qtyWords(l: { shares: number; market: string | null }): string {
  const n = Math.round(l.shares * 1e4) / 1e4;
  return `${n.toLocaleString("ko-KR", { maximumFractionDigits: 4 })}${l.market === "crypto" ? "개" : "주"}`;
}
/** 창고 상자 읽는 법 — 그림(`scene.crates`)과 같은 함수로 센다. */
export function crateWords(l: { shares: number; market: string | null }): string {
  const { unit, full, part } = crates(l.shares);
  const u = `${unit.toLocaleString("ko-KR")}${l.market === "crypto" ? "개" : "주"}`;
  const bits: string[] = [];
  if (full > 0) bits.push(`꽉 찬 상자 ${full}개`);
  if (part > 0) bits.push(`${part < 0.01 ? "1%도 안 찬" : `${Math.round(part * 100)}% 찬`} 상자 1개`);
  return `창고에 ${bits.join(" + ") || "상자 없음"} (상자 하나 = ${u})`;
}
function Stock({ l }: { l: Line }) {
  return <p className="stock"><b>{qtyWords(l)}</b> 보유 — {crateWords(l)}</p>;
}

/** 라인의 '지금' 을 문장으로. **명령하지 않는다** — 일어난 일만 적는다(사라/팔라 없음). */
export function liveWords(p: FactoryPulse): string[] {
  if (p.error) return ["1분봉을 못 받았다 — 공장은 지난 그림 그대로다."];
  if (!p.open) return [`셔터가 내려갔다. ${closedWords(p.nextOpen, p.holiday)}.`];
  const out: string[] = [];
  out.push(p.rvol === null ? `작업자 ${p.workers}명 — 거래량을 아직 못 쟀다.`
    : `작업자 ${p.workers}명 — 최근 15분 거래량이 평소의 ${p.rvol.toFixed(1)}배.`);
  const share = p.buyShare === null ? "" : ` (사는 쪽 ${Math.round(p.buyShare * 100)}%, 추정)`;
  out.push(p.flow === "in" ? `사려는 쪽이 더 급하다 — 원료 트럭이 들어온다${share}.`
    : p.flow === "out" ? `팔려는 쪽이 더 급하다 — 택배가 빠르게 나간다${share}.`
    : `사고파는 힘이 비슷하다${share}.`);
  if (p.change15 !== null) out.push(`최근 15분 ${pct(p.change15)}${p.alarm ? " — 평소보다 크게 움직여 경광등이 켜졌다." : "."}`);
  return out;
}

function LiveInfo({ l }: { l: Line }) {
  const p = l.live;
  if (!p) return null;
  return (
    <div className="live">
      {liveWords(p).map((t) => <p key={t}>{t}</p>)}
      {p.events.length > 0 && (
        <ul className="events">
          {[...p.events].sort((a, b) => b.at - a.at).map((e) => (
            <li key={`${e.at}-${e.title}`}>
              <span className="dim">{stamp(e.at)} · {e.source}</span>
              <b>{e.title}</b>
              {e.note && <span className="dim">{e.note}</span>}
            </li>
          ))}
        </ul>
      )}
      <p className="dim small">사고파는 쪽은 1분봉 종가 위치로 짐작한 값이다. 체결 내역이 아니다.</p>
    </div>
  );
}
function stamp(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
  return Date.now() - ms < 20 * 3600_000 ? `${hh}:${mm}` : `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

/** 닫힌 장 문장. 평일인데 쉬는 날이면(토스 장 운영 정보) "오늘은 휴장일" 을 앞에 — 사람이 '왜 닫혔지' 하는 날이다. */
export function closedWords(nextOpen: number | null | undefined, holiday?: boolean): string {
  const head = holiday ? "오늘은 휴장일 · " : "";
  if (!nextOpen) return `${head}장이 닫혀 있다`;
  const d = new Date(nextOpen);
  const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
  return `${head}장이 닫혀 있다 · 다음 개장 ${d.getMonth() + 1}/${d.getDate()} (${WEEKDAYS[d.getDay()]}) ${hh}:${mm}`;
}
function weekday(day: string): string {
  return `(${WEEKDAYS[new Date(`${day}T00:00:00`).getDay()]})`;
}

/** 날짜 문자열을 그대로 다룬다. `Date` → `toISOString` 은 UTC 로 바꿔 쓰므로 KST 자정이 전날이 된다
 *  (실제로 "1년 전" 이 하루 밀려 2025-12-11 로 찍혔다). 2/29 는 2/28 로. */
function shiftYears(day: string, years: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(y - years, m, 0).getDate();     // 그 해 그 달의 마지막 날
  return `${y - years}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** 이름이 붙은 출발점. 날짜는 확실한 것만 — 시장이 실제로 꺾인 날이다. */
const MOMENTS = [
  { day: "2020-02-19", label: "코로나 폭락 직전" },
  { day: "2022-01-03", label: "2022 하락장 시작" },
];

/** 타임머신 조종석 — 출발, 시계 넘기기, 대기 주문. */
function TimePanel({ time, onTime, boards }: {
  time: TimeState; onTime: (t: TimeState) => void;
  boards: Array<{ cur: Currency; growth: number | null; count: number }>;
}) {
  const [day, setDay] = useState(() => shiftYears(time.maxClock, 1));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [fills, setFills] = useState<TimeFill[]>([]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try { await job(); } catch (e) { setNote(String((e as Error).message ?? e)); } finally { setBusy(false); }
  };

  if (!time.active) {
    const presets = [
      { day: shiftYears(time.maxClock, 1), label: "1년 전" },
      { day: shiftYears(time.maxClock, 3), label: "3년 전" },
      ...MOMENTS,
    ].filter((p) => p.day >= time.minClock && p.day <= time.maxClock);
    return (
      <div className="card">
        <h3>타임머신</h3>
        <p className="dim">
          과거 어느 날에 서서 같은 게임을 한다. <b>그날 뒤는 안 보인다.</b> 시계를 하루·일주일씩
          넘기면 그 사이의 시세가 열린다. 실제 장부와 지금 게임 지갑은 건드리지 않는다.
        </p>
        <div className="seg presets">
          {presets.map((p) => (
            <button key={p.day} data-active={day === p.day} onClick={() => setDay(p.day)}>{p.label}</button>
          ))}
        </div>
        <input type="date" value={day} min={time.minClock} max={time.maxClock}
               onChange={(e) => setDay(e.target.value)} />
        <button className="primary" disabled={busy || !day}
                onClick={() => run(async () => onTime(await factory.tm.start(day)))}>
          {day} 로 출발
        </button>
        {note && <div className="note">{note}</div>}
        {time.history.length > 0 && (
          <div className="scorecard">
            <div className="row"><b>지난 여행</b><span className="dim">끝낼 때마다 한 줄 · 지우지 않는다</span></div>
            <p>{tripWords(time.history)}</p>
            {time.history.map((trip, i) => (
              <div key={i} className="trip">
                <div className="row">
                  <span>{trip.origin} → {trip.clock} <span className="dim">({trip.days}일 · 매매 {trip.trades}번)</span></span>
                  <button disabled={busy} onClick={() => setDay(trip.origin)} title="같은 날에서 다시 해 본다">다시</button>
                </div>
                {Object.entries(trip.byCurrency).map(([cur, c]) => (
                  <div key={cur} className="row dim">
                    <span>
                      {CUR_WORD[cur as Currency] ?? cur} {pct(c.growth)}
                      {c.benchmark !== null && c.name && (
                        <> · <i className={tone(c.growth - c.benchmark)}>{beatWords(c.growth, c.benchmark, c.name)}</i></>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const elapsed = Math.round((Date.parse(time.clock) - Date.parse(time.origin)) / 86_400_000);
  const atEnd = time.clock >= time.maxClock;
  const step = (days: number) => run(async () => {
    const r = await factory.tm.step(days);
    onTime(r.wallet);
    setFills(r.done);
  });
  return (
    <div className="card">
      <h3>타임머신 · {time.clock} {weekday(time.clock)}</h3>
      <p className="dim">{time.origin} 출발 · {elapsed}일째. 이날 종가까지만 보인다.</p>
      <div className="seg">
        {[[1, "하루"], [7, "일주일"], [30, "한 달"]].map(([n, label]) => (
          <button key={n} disabled={busy || atEnd} onClick={() => step(n as number)}>{label} ▶</button>
        ))}
      </div>
      {atEnd && <p>어제까지 왔다. 끝내면 현재로 돌아온다.</p>}
      <Scorecard time={time} boards={boards} />
      {time.pending.length > 0 && (
        <>
          <div className="row"><b>기다리는 주문</b>
            <button disabled={busy} onClick={() => run(async () => onTime(await factory.tm.cancel()))}>전부 취소</button>
          </div>
          {time.pending.map((o, i) => (
            <div key={i} className="row dim">
              <span>{o.side === "buy" ? "사기" : "팔기"} {o.name ?? o.ticker} {Math.round(o.shares * 1e4) / 1e4}</span>
              <span>{o.placed} 접수</span>
            </div>
          ))}
        </>
      )}
      {fills.map((f, i) => (
        <div key={i} className="row dim">
          <span>{f.at} 시가 · {f.side === "buy" ? "산" : "판"} {f.symbol} {Math.round(f.shares * 1e4) / 1e4}</span>
          {f.refused ? <i className="down">{f.refused}</i>
            : <span>{formatPrice(f.price, pricePrecision([f.price]))}</span>}
        </div>
      ))}
      {note && <div className="note">{note}</div>}
    </div>
  );
}

/** 시장 지수와 견준 말. 성적표와 지난 여행이 같은 문장을 쓴다(`say.ts` 와 같은 이유 — 두 곳이 다른 말을 하지 않게). */
function beatWords(mine: number, mark: number, name: string): string {
  const diff = mine - mark;
  if (Math.abs(diff) < 0.1) return "시장과 거의 같다";
  return diff > 0 ? `${name}보다 ${diff.toFixed(1)}%p 앞섰다` : `${name}보다 ${(-diff).toFixed(1)}%p 뒤졌다`;
}

/** 지난 여행 요약 — 통화 칸마다 지수를 이겼는지 센다. **표본 수를 같이 말한다**: 세 번 중 두 번
 *  이긴 것과 서른 번 중 스무 번 이긴 것은 다른 말이다(CLAUDE.md "사례 수와 거리를 반드시 같이 낸다"). */
function tripWords(trips: TimeTrip[]): string {
  let won = 0, lost = 0, even = 0;
  for (const t of trips) {
    for (const c of Object.values(t.byCurrency)) {
      if (c.benchmark === null) continue;
      const d = c.growth - c.benchmark;
      if (Math.abs(d) < 0.1) even += 1; else if (d > 0) won += 1; else lost += 1;
    }
  }
  const n = won + lost + even;
  if (!n) return "지수와 견줄 수 있는 기록이 아직 없다.";
  const head = `최근 ${trips.length}번 여행, 통화 칸 ${n}개 중 ${won}개가 지수를 이겼다`
    + (lost ? ` · ${lost}개 졌다` : "") + (even ? ` · ${even}개 비겼다` : "") + ".";
  return n < 10 ? `${head} 아직 칸이 적어 실력과 운을 가르기 어렵다.` : head;
}

/** 성적표 — 내 판과 "지수만 들고 있었으면" 을 통화마다 나란히. 문장이 먼저, 숫자는 괄호 안.
 *  **매매 횟수로 점수를 주지 않는다** — 많이 사고판다고 잘한 게 아니다(docs/ANALYSIS.md). */
function Scorecard({ time, boards }: {
  time: TimeWallet; boards: Array<{ cur: Currency; growth: number | null; count: number }>;
}) {
  const rows = boards.map((b) => ({ ...b, mark: time.benchmark?.[b.cur] }))
    .filter((r) => r.mark && r.mark.growth !== null && r.growth !== null);
  if (!rows.length) return <p className="dim">하루 이상 지나면 성적표가 나온다.</p>;
  return (
    <div className="scorecard">
      <div className="row"><b>성적표</b><span className="dim">지수만 들고 있었으면과 비교</span></div>
      {rows.map((r) => {
        const diff = r.growth! - r.mark!.growth!;
        const words = beatWords(r.growth!, r.mark!.growth!, r.mark!.name);
        return (
          <div key={r.cur} className="row">
            <span>{CUR_WORD[r.cur]} · <i className={tone(diff)}>{words}</i></span>
            <span className="dim">내 판 {pct(r.growth)} · {r.mark!.name} {pct(r.mark!.growth)}</span>
          </div>
        );
      })}
      {rows.some((r) => r.count === 0) && (
        <p className="dim">아무것도 안 산 통화는 현금 그대로(0%)로 잰다 — 시장이 내렸으면 그것도 앞선 것이다.</p>
      )}
    </div>
  );
}

/** 지역 건물. 목록·값·등급 제한은 서버(`game.BUILDS`)가 준다. 지역마다 **다음 한 단계**만 보인다. */
function Builds({ wallet, onWallet, onToast }: { wallet: GameWallet; onWallet: (w: GameWallet) => void; onToast: (t: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const grade = wallet.standing.grade;
  const build = async (id: string) => {
    setBusy(id);
    setNote(null);
    try {
      const r = await factory.build(id);
      onWallet(r.wallet);
      setNote(`${r.trade.symbol} 을(를) 지었다`);
      onToast(`${r.trade.symbol} 완공!`);
    } catch (e) {
      setNote(String((e as Error).message ?? e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="card">
      <h3>지역 키우기</h3>
      <p className="dim">
        그 지역 통화로 짓는다. 건물은 돈을 벌어 주지 않지만 공장 가치에 남아 등급이 안 떨어진다.
      </p>
      {wallet.regions.filter((r) => r.market).map((r) => {
        const mine = wallet.builds.filter((b) => b.region === r.id);
        const next = mine.find((b) => !b.owned);
        const cur = r.currency as Currency;
        const locked = next ? grade < next.grade : false;
        return (
          <div key={r.id} className="row shop-item" data-locked={locked}>
            <span>
              <b>{r.name}</b>
              <span className="dim"> · {r.level}/3{next ? ` · 다음 ${next.name}` : " · 다 지었다"}</span>
            </span>
            {!next ? <i className="up">완성</i>
              : locked ? <span className="dim">Lv.{next.grade}</span>
              : (
                <button disabled={busy !== null || (wallet.cash[cur] ?? 0) < next.price} onClick={() => build(next.id)}>
                  {money(next.price, cur, true)}
                </button>
              )}
          </div>
        );
      })}
      {note && <div className="note">{note}</div>}
    </div>
  );
}

/** 꾸미기 상점. 목록·값·등급 제한은 서버(`game.SHOP`)가 준다 — 여기 다시 적지 않는다. */
function Shop({ wallet, onWallet, onToast }: { wallet: GameWallet; onWallet: (w: GameWallet) => void; onToast: (t: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const grade = wallet.standing.grade;
  const cash = wallet.cash[wallet.shopCurrency] ?? 0;
  const buy = async (id: string) => {
    setBusy(id);
    setNote(null);
    try {
      const r = await factory.decor(id);
      onWallet(r.wallet);
      setNote(`${r.trade.symbol} 을(를) 들였다`);
      onToast(`${r.trade.symbol} 들임`);
    } catch (e) {
      setNote(String((e as Error).message ?? e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="card">
      <h3>꾸미기 상점</h3>
      <p className="dim">
        원화 현금으로 산다. 장식은 돈을 벌어 주지 않지만 공장 가치에는 그대로 남아 등급이 안 떨어진다.
      </p>
      {wallet.shop.map((item) => {
        const locked = grade < item.grade;
        return (
          <div key={item.id} className="row shop-item" data-owned={item.owned} data-locked={locked}>
            <span>
              <b>{item.name}</b>
              <span className="dim"> · {item.where}</span>
            </span>
            {item.owned ? <i className="up">있음</i>
              : locked ? <span className="dim">Lv.{item.grade}</span>
              : (
                <button disabled={busy !== null || cash < item.price} onClick={() => buy(item.id)}>
                  {money(item.price, wallet.shopCurrency, true)}
                </button>
              )}
          </div>
        );
      })}
      {note && <div className="note">{note}</div>}
    </div>
  );
}
