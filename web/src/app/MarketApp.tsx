/** 앱(`#app`) — 토스 Open API 위에 우리 디자인으로 만든 투자 앱 껍데기 + 투자 공장(`docs/FACTORY.md` 19단계).
 *
 *  **토스 앱을 베끼지 않는다.** 토스의 코드·그림·로고·화면 배치를 가져오지 않고, 공식 Open API 로 받은 시세 위에
 *  이 저장소의 색(`theme.css`)과 공장 기능을 얹는다. 시세·장 운영·이름은 전부 서버가 토스로 받은 것이다.
 *  27단계부터 **실제 계좌·실제 주문**이다(사용자 2026-12-15: "게임 지갑은 실제 지갑으로 대체돼야 하고, 실제 주문 기능도").
 *  보유·현금은 토스 계좌(`/api/factory/account`), 주문은 확인표 → 확인 두 걸음(`order/OrderPanel`). 게임 지갑은 걷었다. */
import { useEffect, useMemo, useState, Suspense, lazy } from "react";

import { api, factory } from "../api";
import { formatPrice, pricePrecision } from "../price";
import type { Candle, FactoryOutside, FactoryQuote, OutsideIndex } from "../types";
import type { AccountView } from "../plant/PlantView";
import { PendingOrders, type OrderTarget } from "../order/OrderPanel";
import TradeBox from "../order/TradeBox";
import { CondList } from "../order/CondPanel";
import { WEATHER_WORDS, closedWords, qtyWords, sessionOf, useVisible } from "../factory/words";
// 공장(Phaser)은 열 때만 불러온다(지시 14-1).
const SoloFactory = lazy(() => import("../factory/SoloFactory"));
import "./app.css";

type Pair = { provider: string; symbol: string };
type Route = { page: "home" } | { page: "search" } | { page: "stock"; provider: string; symbol: string };

/** 토스로 사고 시세를 받는 시장 — 주문은 이 둘만 된다. */
const TOSS = ["toss_kr", "toss_us"];
const INDEXES = ["KOSPI", "KOSDAQ", "NASDAQ", "SP500"];
const WATCH_KEY = "app.watch";
/** 처음 연 사람의 관심 목록 — 비어 있으면 홈이 빈칸뿐이라 예시 둘을 넣어 둔다(추천이 아니다, 화면이 그렇게 밝힌다). */
const WATCH_SEED = ["toss_kr:005930", "toss_us:AAPL"];
const QUOTE_MS = 20_000;
const INDEX_MS = 60_000;
const ICON = { sun: "☀", cloud: "☁", rain: "☂" } as const;
const RANGES = [{ key: "1m", label: "1달", n: 22 }, { key: "3m", label: "3달", n: 66 }, { key: "1y", label: "1년", n: 250 }] as const;

function parse(hash: string): Route {
  const parts = hash.replace(/^#app\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  if (parts[0] === "search") return { page: "search" };
  if (parts[0] === "s" && parts[1] && parts[2]) return { page: "stock", provider: parts[1], symbol: parts[2] };
  return { page: "home" };
}
const stockHref = (p: Pair) => `#app/s/${encodeURIComponent(p.provider)}/${encodeURIComponent(p.symbol)}`;
const key = (p: Pair) => `${p.provider}:${p.symbol}`;
const unkey = (k: string): Pair => { const [provider, symbol] = k.split(":"); return { provider, symbol }; };

function loadWatch(): string[] {
  try {
    const raw = localStorage.getItem(WATCH_KEY);
    return raw === null ? WATCH_SEED : (JSON.parse(raw) as string[]);
  } catch { return WATCH_SEED; }
}
function saveWatch(list: string[]) {
  try { localStorage.setItem(WATCH_KEY, JSON.stringify(list)); } catch { /* 사파리 프라이빗 — 이번 세션만 */ }
}

function money(v: number, cur: string, closes: number[] = []): string {
  const p = cur === "KRW" ? 0 : Math.max(2, pricePrecision(closes));
  const n = formatPrice(v, p);
  // 원화는 ₩ 를 앞에 — 같은 앱 안의 확인표·공장·차트가 다 그렇게 쓴다(2026-12-23 세 화면 통일).
  return cur === "KRW" ? `₩${n}` : cur === "USD" ? `$${n}` : `¥${n}`;
}
function changeOf(q: FactoryQuote | undefined): number | null {
  if (!q || q.price == null || !q.prevClose) return null;
  return (q.price / q.prevClose - 1) * 100;
}
// 반올림이 뜻을 바꾸지 않게(−99.998% 를 −100.00% 「다 잃음」으로 적지 않게) 자릿수를 늘린다 — 공장 `rate` 와 같은 규칙.
const pct = (v: number | null) => {
  if (v === null) return "—";
  let k = 2;
  while (k < 4 && Math.abs(v) < 100 && Number(Math.abs(v).toFixed(k)) >= 100) k++;
  return `${v >= 0 ? "+" : ""}${v.toFixed(k)}%`;
};
const tone = (v: number | null) => (v === null || Math.abs(v) < 0.005 ? "flat" : v > 0 ? "up" : "down");

export default function MarketApp() {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => { setRoute(parse(window.location.hash)); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const [watch, setWatch] = useState<string[]>(loadWatch);
  const toggleWatch = (p: Pair) => {
    const k = key(p);
    const next = watch.includes(k) ? watch.filter((x) => x !== k) : [...watch, k];
    setWatch(next); saveWatch(next);
  };
  const [acct, setAcct] = useState<AccountView | null>(null);
  const [again, setAgain] = useState(0);
  const [offline, setOffline] = useState(false);
  const visible = useVisible();
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const pull = () => factory.account<AccountView>().then((w) => { if (alive) { setAcct(w); setOffline(false); } })
      .catch(() => alive && setOffline(true));
    pull();
    const id = window.setInterval(pull, QUOTE_MS);
    return () => { alive = false; window.clearInterval(id); };
  }, [visible, again]);
  /** 주문이 토스에 들어가면 계좌를 곧바로 다시 읽는다(서버가 묵힘을 버려 둔다). */
  const reload = () => setAgain((n) => n + 1);

  const tab = route.page === "stock" ? "home" : route.page;
  return (
    <div className="mapp" data-page={route.page}>
      {offline && <div className="mapp-offline" role="status">서버와 연결이 끊겼어요 — 다시 연결하는 중이에요. 오래 이러면 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요.</div>}
      {acct?.virtual && <div className="mapp-virtual" role="status">가상 토스 — 보유·현금·주문이 실제 계좌가 아니에요</div>}
      <main className="mapp-body">
        {route.page === "home" && <Home watch={watch} acct={acct} offline={offline} />}
        {route.page === "search" && <Search />}
        {route.page === "stock" && (
          <Stock pair={{ provider: route.provider, symbol: route.symbol }} acct={acct} onOrder={reload}
                 watched={watch.includes(`${route.provider}:${route.symbol}`)} onWatch={toggleWatch} />
        )}
      </main>
      <nav className="mapp-tabs" aria-label="앱 탭">
        <a href="#app" data-on={tab === "home"}>홈</a>
        <a href="#app/search" data-on={tab === "search"}>찾기</a>
        <a href="#factory" title="내 계좌를 공장 그림으로">내 계좌 그림</a>
        <a href="#chart">차트</a>
      </nav>
    </div>
  );
}

/** 주기 시세. 탭이 안 보이면 묻지 않는다(`useVisible`, W7). */
function useQuotes(pairs: Pair[]): Record<string, FactoryQuote> {
  const visible = useVisible();
  const [quotes, setQuotes] = useState<Record<string, FactoryQuote>>({});
  const sig = pairs.map(key).join(",");
  useEffect(() => {
    if (!visible || !pairs.length) return;
    let alive = true;
    const pull = () => factory.quotes(pairs).then((r) => {
      if (alive) setQuotes(Object.fromEntries(r.quotes.map((q) => [key(q), q])));
    }).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, QUOTE_MS);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, visible]);
  return quotes;
}

function Home({ watch, acct, offline }: { watch: string[]; acct: AccountView | null; offline: boolean }) {
  const visible = useVisible();
  const [outside, setOutside] = useState<FactoryOutside | null>(null);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const pull = () => factory.outside([], [], INDEXES).then((r) => alive && setOutside(r)).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, INDEX_MS);
    return () => { alive = false; window.clearInterval(id); };
  }, [visible]);
  const held = useMemo(() => (acct?.items ?? []).filter((h) => TOSS.includes(h.provider) && h.quantity > 0), [acct]);
  const pairs = useMemo(() => {
    const all = [...held.map(key), ...watch];
    return [...new Set(all)].map(unkey);
  }, [held, watch]);
  const quotes = useQuotes(pairs);

  return (
    <>
      <header className="mapp-head">
        <b>마켓렌즈</b>
        <span className="dim">내 토스증권 계좌 · 시세와 주문</span>
      </header>
      <section className="mapp-card">
        <h2>오늘 시장 날씨</h2>
        <div className="mapp-indexes">
          {INDEXES.map((k) => <IndexTile key={k} o={outside?.indexes[k]} down={offline} />)}
        </div>
        {/* 칸마다 「못 받았어요」만 넷이면 왜인지·무엇을 할지가 없었다(지시 21-3 하루 시계, daycheck 고장 「서버 꺼짐」). */}
        {offline && !outside && <p className="dim small">서버와 연결이 끊겨 지수를 못 받았어요 — 다시 연결되면 채워져요.</p>}
        <p className="dim small">지수가 ±0.5% 넘게 오르면 맑음, 내리면 비. 미국은 토스에 지수가 없어 <span className="nowrap">ETF(QQQ·SPY)로</span> 봐요.</p>
      </section>
      <section className="mapp-card" data-account>
        <h2>내 계좌 <span className="dim small">토스증권{acct?.accountType ? ` ${acct.accountType}` : ""} · 「내 계좌 그림」과 같은 보유</span></h2>
        {acct === null ? <p className="dim">{offline ? "서버와 연결이 끊겨 계좌를 못 받았어요 — 다시 연결되면 채워져요" : "계좌를 받는 중…"}</p>
          : !acct.available ? <p className="dim">{acct.reason ?? "토스 계좌를 못 받았어요"}</p>
          : held.length === 0 ? <p className="dim">보유 종목이 없어요. 종목 화면에서 토스로 사면 여기와 공장에 표시돼요.</p>
          : held.map((h) => (
            <Row key={key(h)} pair={h} q={quotes[key(h)]} sub={`${qtyWords({ shares: h.quantity, market: h.market })} 보유`} />
          ))}
        {acct?.available && (acct.orders?.length ?? 0) > 0 && <p className="dim small">체결 대기 주문 {acct.orders!.length}건 — 종목 화면에서 정정·취소돼요.</p>}
      </section>
      <section className="mapp-card">
        <h2>관심 종목</h2>
        {watch.length === 0
          ? <p className="dim">비어 있어요. 종목 화면에서 ☆ 를 누르면 담겨요.</p>
          : watch.map(unkey).map((p) => <Row key={key(p)} pair={p} q={quotes[key(p)]} />)}
        {watch.join() === WATCH_SEED.join() && <p className="dim small">처음 넣어 둔 예시 둘이에요 — 추천이 아니에요.</p>}
      </section>
    </>
  );
}

function IndexTile({ o, down }: { o: OutsideIndex | undefined; down: boolean }) {
  // 서버가 꺼져 있으면 「불러오는 중」이 끝없이 남는다 — 못 불러왔다고 말한다(지시 12, 오류 상태 그림).
  if (!o) return <div className="mapp-index" data-wait="true"><span className="dim">{down ? "못 받았어요" : "받는 중"}</span></div>;
  const when = sessionOf(o);
  return (
    <div className="mapp-index" data-weather={o.weather ?? "none"} data-index={o.key} title={o.proxy ? `${o.proxy} 값으로 봐요` : undefined}>
      <span className="name">{o.name}</span>
      {o.weather && <span className="icon" aria-hidden>{ICON[o.weather]}</span>}
      <b className={tone(o.change)}>{pct(o.change)}</b>
      <span className="dim small">{o.weather ? WEATHER_WORDS[o.weather] : "시세 없음"}{when ? ` · ${when}` : ""}</span>
    </div>
  );
}

function Spark({ values, t }: { values: number[]; t: string }) {
  if (values.length < 2) return <svg className="spark" viewBox="0 0 60 24" />;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const d = values.map((v, i) => `${(i / (values.length - 1)) * 60},${22 - ((v - lo) / span) * 20}`).join(" ");
  return <svg className={`spark ${t}`} viewBox="0 0 60 24" aria-hidden><polyline points={d} /></svg>;
}

function Row({ pair, q, sub }: { pair: Pair; q: FactoryQuote | undefined; sub?: string }) {
  const c = changeOf(q);
  return (
    <a className="mapp-row" href={stockHref(pair)} data-symbol={pair.symbol}>
      <span className="who">
        <b>{q?.name ?? pair.symbol}</b>
        <span className="dim small">{sub ?? (q?.ticker ?? pair.symbol)}</span>
      </span>
      <Spark values={q?.spark ?? []} t={tone(c)} />
      <span className="px">
        <b>{q?.price != null ? money(q.price, q.currency, q.spark) : q?.error ? "시세 없음" : "…"}</b>
        <span className={`small ${tone(c)}`}>{pct(c)}</span>
      </span>
    </a>
  );
}

function Search() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Array<Pair & { label: string; where: string }> | null>(null);
  useEffect(() => {
    if (!q.trim()) { setRows(null); return; }
    const id = window.setTimeout(() => {
      api.search(q.trim()).then((r) => {
        // 통합 검색은 같은 종목을 한 줄로 접고 다른 시장을 `also` 에 남긴다 — 토스 시장으로 꺼낸다(공장 「사기」 와 같은 규칙).
        const seen = new Set<string>();
        const out = r.groups.flatMap((g) => g.items.slice(0, 6).flatMap((it) => {
          const via = [g.provider, ...(it.also ?? [])].find((p) => TOSS.includes(p));
          if (!via || seen.has(`${via}:${it.symbol}`)) return [];
          seen.add(`${via}:${it.symbol}`);
          return [{ provider: via, symbol: it.symbol, label: it.label, where: via === "toss_kr" ? "국내" : "미국" }];
        }));
        setRows(out.slice(0, 20));
      }).catch(() => setRows([]));
    }, 300);
    return () => window.clearTimeout(id);
  }, [q]);
  return (
    <>
      <header className="mapp-head"><b>찾기</b><span className="dim">토스증권 국내·미국 종목</span></header>
      <input className="mapp-search" autoFocus value={q} onChange={(e) => setQ(e.target.value)}
             placeholder="이름·종목 코드 (삼성전자 · 005930 · AAPL)" aria-label="종목 찾기" />
      <section className="mapp-card">
        {rows === null && <p className="dim">이름·종목 코드·티커로 찾아요. 일본 주식과 코인은 아직 찾을 수 없어요.</p>}
        {rows?.length === 0 && <p className="dim">토스 종목 중에 맞는 게 없어요.</p>}
        {rows?.map((r) => (
          <a key={key(r)} className="mapp-row" href={stockHref(r)} data-symbol={r.symbol}>
            <span className="who"><b>{r.label}</b><span className="dim small">{r.where}</span></span>
          </a>
        ))}
      </section>
    </>
  );
}

function Stock({ pair, acct, onOrder, watched, onWatch }: {
  pair: Pair; acct: AccountView | null; onOrder: () => void; watched: boolean; onWatch: (p: Pair) => void;
}) {
  const quotes = useQuotes([pair]);
  const q = quotes[key(pair)];
  const c = changeOf(q);
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("3m");
  const [candles, setCandles] = useState<Candle[] | null>(null);
  useEffect(() => {
    setCandles(null);
    const n = RANGES.find((r) => r.key === range)!.n;
    factory.candles(pair.provider, pair.symbol, "1d", n).then((r) => setCandles(r.candles)).catch(() => setCandles([]));
  }, [pair.provider, pair.symbol, range]);
  const toss = TOSS.includes(pair.provider);

  return (
    <>
      <header className="mapp-head stock">
        <a className="back" href="#app" aria-label="홈으로">‹</a>
        <span className="who">
          <b>{q?.name ?? pair.symbol}</b>
          <span className="dim small">{q?.ticker ?? pair.symbol} · {pair.provider === "toss_kr" ? "국내" : pair.provider === "toss_us" ? "미국" : pair.provider}</span>
        </span>
        <button className="star" aria-pressed={watched} onClick={() => onWatch(pair)} title={watched ? "관심에서 빼기" : "관심에 담기"}>
          {watched ? "★" : "☆"}
        </button>
      </header>
      <section className="mapp-card mapp-price">
        <b className="now">{q?.price != null ? money(q.price, q.currency, q.spark) : q?.error ? "시세 없음" : "…"}</b>
        <span className={tone(c)}>{pct(c)} <span className="dim small">전일 종가 대비</span></span>
        {q && q.marketOpen === false && <p className="dim small" data-closed>{closedWords(q.nextOpen, q.holiday, q.phase)}</p>}
        <LineChart candles={candles} cur={q?.currency ?? "KRW"} />
        <div className="mapp-seg" role="group" aria-label="기간">
          {RANGES.map((r) => <button key={r.key} aria-pressed={r.key === range} onClick={() => setRange(r.key)}>{r.label}</button>)}
        </div>
      </section>
      {toss
        ? <Trade pair={pair} q={q} acct={acct} onOrder={onOrder} />
        : <section className="mapp-card"><p className="dim">토스 종목이 아니라 주문할 수 없어요 — 주문은 토스 국내·미국 종목만 돼요.</p></section>}
      <section className="mapp-card mapp-factory">
        <h2>이 종목의 공장 <span className="dim small">1분봉으로 움직여요</span></h2>
        <Suspense fallback={null}>
        <SoloFactory provider={pair.provider} symbol={pair.symbol} price={q?.price ?? null} variant="full"
                     onPick={(p, s) => { window.location.hash = stockHref({ provider: p, symbol: s }); }} />
        </Suspense>
      </section>
    </>
  );
}

function LineChart({ candles, cur }: { candles: Candle[] | null; cur: string }) {
  if (candles === null) return <div className="mapp-chart" data-wait="true" />;
  const closes = candles.map((k) => k.close);
  if (closes.length < 2) return <div className="mapp-chart"><span className="dim">일봉을 못 받았어요 — 잠시 뒤 다시 열어 주세요</span></div>;
  const W = 320, H = 140, lo = Math.min(...closes), hi = Math.max(...closes), span = hi - lo || 1;
  const pts = closes.map((v, i) => [(i / (closes.length - 1)) * W, 8 + (1 - (v - lo) / span) * (H - 16)]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const t = tone((closes.at(-1)! / closes[0] - 1) * 100);
  // 일봉 시각은 현지 날짜를 UTC 자정으로 찍는다(CLAUDE.md 캔들 스키마) — UTC 로 읽어야 하루가 안 밀린다.
  // 해가 바뀌는 구간이면 첫 날에 연도를 붙인다("12/5" 만으로는 작년인지 모른다).
  const years = new Date(candles[0].time * 1000).getUTCFullYear() !== new Date(candles.at(-1)!.time * 1000).getUTCFullYear();
  const day = (k: Candle, withYear = false) => {
    const d = new Date(k.time * 1000);
    return `${withYear ? `${String(d.getUTCFullYear()).slice(2)}.` : ""}${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  };
  return (
    <div className="mapp-chart" data-points={closes.length}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={t} aria-label="일봉 종가 선">
        <polygon points={`0,${H} ${line} ${W},${H}`} className="fill" />
        <polyline points={line} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="axis dim small">
        <span>{day(candles[0], years)}</span>
        <span>최고 {money(hi, cur, closes)} · 최저 {money(lo, cur, closes)}</span>
        <span>{day(candles.at(-1)!)}</span>
      </div>
    </div>
  );
}

function Trade({ pair, q, acct, onOrder }: { pair: Pair; q: FactoryQuote | undefined; acct: AccountView | null; onOrder: () => void }) {
  const held = acct?.items?.find((h) => h.provider === pair.provider && h.symbol === pair.symbol);
  const cur = (q?.currency ?? (pair.provider === "toss_kr" ? "KRW" : "USD")) as "KRW" | "USD";
  // 판매 가능 수량은 종목마다 한 번 묻는다(라인 대화와 같은 `/api/factory/stock`) — 주문이 나가면 다시.
  const [sellable, setSellable] = useState<number | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    factory.stock<{ sellable: number | null }>(pair.provider, pair.symbol).then((r) => alive && setSellable(r.sellable)).catch(() => undefined);
    return () => { alive = false; };
  }, [pair.provider, pair.symbol, n]);
  const mine = (acct?.orders ?? []).filter((o) => o.symbol === pair.symbol).map((o) => ({ ...o, name: o.name ?? q?.name ?? null }));
  // 결과 한 줄은 주문 칸 맨 위(29단계) — 목록 안에 두면 취소로 목록이 비는 순간 같이 사라진다.
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  useEffect(() => setDoneMsg(null), [pair.provider, pair.symbol]);
  const done = (msg: string) => { setDoneMsg(msg); onOrder(); setN((x) => x + 1); };
  const conds = (acct?.conditional ?? []).filter((c) => c.symbol === pair.symbol && c.ref);
  if (acct && !acct.available) {
    return <section className="mapp-card mapp-trade"><h2>주문</h2><p className="dim">{acct.reason ?? "토스 계좌를 못 읽어 주문할 수 없어요"}</p></section>;
  }
  const target: OrderTarget = { provider: pair.provider as "toss_kr" | "toss_us", symbol: pair.symbol, name: q?.name ?? pair.symbol, currency: cur,
    last: q?.price ?? null, held: held?.quantity ?? null, avg: held?.avg ?? null, cash: acct?.cash?.[cur] ?? null, sellable };
  return (
    <section className="mapp-card mapp-trade" data-skin="app">
      <h2>주문 <span className="dim small">{acct?.virtual ? "가상 토스" : "토스증권 실제 계좌"} · 확인표를 거쳐야 나가요</span></h2>
      {doneMsg && <p key={doneMsg} ref={(el) => el?.scrollIntoView({ block: "center" })} className="ord-result" data-ok="true" role="status">{doneMsg}</p>}
      <TradeBox key={key(pair)} skin="app" onDone={done} t={target} />
      {mine.length > 0 && <>
        <h2 className="mapp-sub">체결 대기 <span className="dim small">{mine.length}건</span></h2>
        <PendingOrders orders={mine} skin="app" onDone={done} />
      </>}
      {conds.length > 0 && <>
        <h2 className="mapp-sub">걸어 둔 조건주문 <span className="dim small">{conds.length}건</span></h2>
        <CondList conds={conds} t={target} skin="app" onDone={done} />
      </>}
    </section>
  );
}
