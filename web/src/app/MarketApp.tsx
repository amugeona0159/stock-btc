/** 앱(`#app`) — 토스 Open API 위에 우리 디자인으로 만든 투자 앱 껍데기 + 투자 공장(`docs/FACTORY.md` 19단계).
 *
 *  **토스 앱을 베끼지 않는다.** 토스의 코드·그림·로고·화면 배치를 가져오지 않고, 공식 Open API 로 받은 시세 위에
 *  이 저장소의 색(`theme.css`)과 공장 기능을 얹는다. 시세·장 운영·이름은 전부 서버가 토스로 받은 것이다.
 *  게임 지갑은 실제 돈·장부와 따로다 — 이 화면의 「사기」「팔기」 는 게임 체결뿐이다. */
import { useEffect, useMemo, useState } from "react";

import { api, factory } from "../api";
import { formatPrice, pricePrecision } from "../price";
import type { Candle, FactoryOutside, FactoryQuote, GameWallet, OutsideIndex } from "../types";
import { WEATHER_WORDS, closedWords, qtyWords, sessionOf, useVisible } from "../factory/FactoryApp";
import SoloFactory from "../factory/SoloFactory";
import "./app.css";

type Pair = { provider: string; symbol: string };
type Route = { page: "home" } | { page: "search" } | { page: "stock"; provider: string; symbol: string };

/** 토스로 사고 시세를 받는 시장. 게임의 `game.BUYABLE` 과 같은 둘이다. */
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
export const stockHref = (p: Pair) => `#app/s/${encodeURIComponent(p.provider)}/${encodeURIComponent(p.symbol)}`;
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
  return cur === "KRW" ? `${n}원` : cur === "USD" ? `$${n}` : `¥${n}`;
}
function changeOf(q: FactoryQuote | undefined): number | null {
  if (!q || q.price == null || !q.prevClose) return null;
  return (q.price / q.prevClose - 1) * 100;
}
const pct = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);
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
  const [wallet, setWallet] = useState<GameWallet | null>(null);
  const [offline, setOffline] = useState(false);
  const visible = useVisible();
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const pull = () => factory.wallet().then((w) => { if (alive) { setWallet(w); setOffline(false); } })
      .catch(() => alive && setOffline(true));
    pull();
    const id = window.setInterval(pull, QUOTE_MS);
    return () => { alive = false; window.clearInterval(id); };
  }, [visible]);

  const tab = route.page === "stock" ? "home" : route.page;
  return (
    <div className="mapp" data-page={route.page}>
      {offline && <div className="mapp-offline" role="status">서버에 닿지 않는다 — 다시 잇는 중</div>}
      <main className="mapp-body">
        {route.page === "home" && <Home watch={watch} wallet={wallet} />}
        {route.page === "search" && <Search />}
        {route.page === "stock" && (
          <Stock pair={{ provider: route.provider, symbol: route.symbol }} wallet={wallet} onWallet={setWallet}
                 watched={watch.includes(`${route.provider}:${route.symbol}`)} onWatch={toggleWatch} />
        )}
      </main>
      <nav className="mapp-tabs" aria-label="앱 탭">
        <a href="#app" data-on={tab === "home"}>홈</a>
        <a href="#app/search" data-on={tab === "search"}>찾기</a>
        <a href="#factory">공장</a>
        <a href="#">차트</a>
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

function Home({ watch, wallet }: { watch: string[]; wallet: GameWallet | null }) {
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
  const held = useMemo(() => (wallet?.holdings ?? []).filter((h) => h.shares > 0), [wallet]);
  const pairs = useMemo(() => {
    const all = [...held.map(key), ...watch];
    return [...new Set(all)].map(unkey);
  }, [held, watch]);
  const quotes = useQuotes(pairs);

  return (
    <>
      <header className="mapp-head">
        <b>마켓렌즈</b>
        <span className="dim">토스증권 시세 · 공장이 붙은 투자 화면</span>
      </header>
      <section className="mapp-card">
        <h2>오늘 시장 날씨</h2>
        <div className="mapp-indexes">
          {INDEXES.map((k) => <IndexTile key={k} o={outside?.indexes[k]} />)}
        </div>
        <p className="dim small">지수가 ±0.5% 넘게 오르면 맑음, 내리면 비. 미국은 토스에 지수가 없어 ETF(QQQ·SPY)로 본다.</p>
      </section>
      <section className="mapp-card">
        <h2>내 공장 <span className="dim small">게임 지갑 — 실제 돈과 따로</span></h2>
        {held.length === 0
          ? <p className="dim">게임으로 산 종목이 아직 없다. 종목 화면에서 사면 여기와 공장에 라인이 생긴다.</p>
          : held.map((h) => (
            <Row key={key(h)} pair={h} q={quotes[key(h)]} sub={`${qtyWords(h)} 보유`} />
          ))}
      </section>
      <section className="mapp-card">
        <h2>관심 종목</h2>
        {watch.length === 0
          ? <p className="dim">비어 있다. 종목 화면의 ☆ 로 담는다.</p>
          : watch.map(unkey).map((p) => <Row key={key(p)} pair={p} q={quotes[key(p)]} />)}
        {watch.join() === WATCH_SEED.join() && <p className="dim small">처음 넣어 둔 예시 둘이다 — 추천이 아니다.</p>}
      </section>
    </>
  );
}

function IndexTile({ o }: { o: OutsideIndex | undefined }) {
  if (!o) return <div className="mapp-index" data-wait="true"><span className="dim">불러오는 중</span></div>;
  const when = sessionOf(o);
  return (
    <div className="mapp-index" data-weather={o.weather ?? "none"} data-index={o.key} title={o.proxy ? `${o.proxy} 로 봄` : undefined}>
      <span className="name">{o.name}</span>
      <span className="icon" aria-hidden>{o.weather ? ICON[o.weather] : "·"}</span>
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
             placeholder="종목 이름이나 번호 (삼성전자 · 005930 · AAPL)" aria-label="종목 찾기" />
      <section className="mapp-card">
        {rows === null && <p className="dim">이름·번호·티커로 찾는다. 일본 종목과 코인은 지금 보류라 안 나온다.</p>}
        {rows?.length === 0 && <p className="dim">토스 종목 중에 맞는 게 없다.</p>}
        {rows?.map((r) => (
          <a key={key(r)} className="mapp-row" href={stockHref(r)} data-symbol={r.symbol}>
            <span className="who"><b>{r.label}</b><span className="dim small">{r.where}</span></span>
          </a>
        ))}
      </section>
    </>
  );
}

function Stock({ pair, wallet, onWallet, watched, onWatch }: {
  pair: Pair; wallet: GameWallet | null; onWallet: (w: GameWallet) => void; watched: boolean; onWatch: (p: Pair) => void;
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
        {q && q.marketOpen === false && <p className="dim small" data-closed>{closedWords(q.nextOpen, q.holiday)}</p>}
        <LineChart candles={candles} cur={q?.currency ?? "KRW"} />
        <div className="mapp-seg" role="group" aria-label="기간">
          {RANGES.map((r) => <button key={r.key} aria-pressed={r.key === range} onClick={() => setRange(r.key)}>{r.label}</button>)}
        </div>
      </section>
      {toss
        ? <Trade pair={pair} q={q} wallet={wallet} onWallet={onWallet} />
        : <section className="mapp-card"><p className="dim">토스 종목이 아니라 게임에서 새로 살 수 없다(보류). 들고 있던 것은 공장에서 판다.</p></section>}
      <section className="mapp-card mapp-factory">
        <h2>이 종목의 공장 <span className="dim small">1분봉으로 움직인다</span></h2>
        <SoloFactory provider={pair.provider} symbol={pair.symbol} price={q?.price ?? null} variant="full"
                     onPick={(p, s) => { window.location.hash = stockHref({ provider: p, symbol: s }); }} />
      </section>
    </>
  );
}

function LineChart({ candles, cur }: { candles: Candle[] | null; cur: string }) {
  if (candles === null) return <div className="mapp-chart" data-wait="true" />;
  const closes = candles.map((k) => k.close);
  if (closes.length < 2) return <div className="mapp-chart"><span className="dim">일봉을 못 받았다</span></div>;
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

function Trade({ pair, q, wallet, onWallet }: { pair: Pair; q: FactoryQuote | undefined; wallet: GameWallet | null; onWallet: (w: GameWallet) => void }) {
  const [shares, setShares] = useState(1);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const held = wallet?.holdings.find((h) => h.provider === pair.provider && h.symbol === pair.symbol);
  const cash = q && wallet ? wallet.cash[q.currency] ?? 0 : null;
  const closed = q?.marketOpen === false;
  const go = (side: "buy" | "sell") => {
    setBusy(true); setNote(null);
    factory.trade({ ...pair, side, shares }).then((r) => {
      onWallet(r.wallet);
      setNote(`${side === "buy" ? "샀다" : "팔았다"} — ${qtyWords({ shares: r.trade.shares, market: q?.market ?? null })}, ${money(r.trade.price, r.trade.currency)}에 체결(게임).`);
    }).catch((e: Error) => setNote(e.message)).finally(() => setBusy(false));
  };
  return (
    <section className="mapp-card mapp-trade">
      <h2>게임으로 사고팔기 <span className="dim small">실제 계좌와 따로 · 체결가는 서버가 시세로 정한다</span></h2>
      <p className="small">
        {held && held.shares > 0 ? `${qtyWords(held)} 보유 · 평균 ${money(held.avg, held.currency)}` : "들고 있지 않다"}
        {cash !== null && q && <span className="dim"> · 게임 현금 {money(cash, q.currency)}</span>}
      </p>
      <div className="row">
        <label className="qty">
          <button onClick={() => setShares(Math.max(1, shares - 1))} aria-label="한 주 줄이기">−</button>
          <input type="number" min={1} step={1} value={shares} aria-label="주 수"
                 onChange={(e) => setShares(Math.max(1, Math.floor(Number(e.target.value) || 1)))} />
          <button onClick={() => setShares(shares + 1)} aria-label="한 주 늘리기">＋</button>
        </label>
        <button className="buy" disabled={busy || closed || !q?.price} onClick={() => go("buy")}>사기</button>
        <button className="sell" disabled={busy || closed || !held || held.shares <= 0} onClick={() => go("sell")}>팔기</button>
      </div>
      {closed && <p className="dim small">장이 열려 있을 때만 체결한다 — 닫힌 장에 지난 종가로 사면 마감 뒤 소식을 보고 사는 셈이다.</p>}
      {note && <p className="mapp-note" role="status">{note}</p>}
    </section>
  );
}
