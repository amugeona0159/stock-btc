/** 물류센터 아래 도크 — 「라인」(가진 종목) · 「사기」(토스 종목 찾기). 고르면 그 종목을 게임으로 사고판다.
 *
 *  체결가는 서버가 시세로 정한다(화면이 값을 보내지 않는다). 장이 닫혀 있으면 버튼이 잠기고 이유를 적는다.
 *  명령형 문장을 쓰지 않는다. 서버 오류 글은 사람 말로 바꿔 낸다. */
import { useEffect, useState } from "react";

import { api, factory } from "../api";
import type { FactoryQuote, GameWallet } from "../types";
import { closedWords, qtyWords } from "../factory/words";

type Pair = { provider: string; symbol: string };
type Held = GameWallet["holdings"][number];
const key = (p: Pair) => `${p.provider}:${p.symbol}`;

export function money(v: number, cur: string): string {
  if (cur === "USD") return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (cur === "JPY") return `¥${Math.round(v).toLocaleString("ko-KR")}`;
  return `${Math.round(v).toLocaleString("ko-KR")}원`;
}
const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
/** 서버가 준 말이 사람 문장이면 그대로, 아니면(Failed to fetch 같은 날것) 한 줄로 바꾼다. */
const human = (e: unknown) => {
  const m = e instanceof Error ? e.message : "";
  return /[가-힣]/.test(m) ? m : "지금은 서버에 닿지 않아 체결하지 못했다.";
};

interface Props {
  provider: string;
  held: Held[];
  quotes: FactoryQuote[];
  wallet: GameWallet | null;
  /** 체결이 끝나면 — 새 지갑과 어느 종목을 어느 쪽으로 했는지(장면이 내 트럭을 보낸다). */
  onTraded: (w: GameWallet, pair: Pair, side: "buy" | "sell") => void;
  /** 라인을 고르면 장면이 그 레인으로 간다. */
  onFocus: (pair: Pair) => void;
}

export function Dock({ provider, held, quotes, wallet, onTraded, onFocus }: Props) {
  const [tab, setTab] = useState<"lines" | "buy">(held.length ? "lines" : "buy");
  const [pick, setPick] = useState<Pair | null>(null);
  const site = provider === "toss_us" ? "미국" : "국내";
  useEffect(() => { setPick(null); }, [provider]);

  return (
    <section className="world-dock">
      <div className="world-tabs" role="tablist" aria-label="도크">
        <button role="tab" aria-selected={tab === "lines"} onClick={() => setTab("lines")}>라인 {held.length}</button>
        <button role="tab" aria-selected={tab === "buy"} onClick={() => setTab("buy")}>사기</button>
      </div>
      {tab === "lines" && (
        <ul className="world-lines">
          {held.length === 0 && <li className="dim">{site} 종목을 사면 라인이 생긴다.</li>}
          {held.map((h) => {
            const q = quotes.find((x) => x.symbol === h.symbol);
            const c = q?.price != null && q.prevClose ? (q.price / q.prevClose - 1) * 100 : null;
            return (
              <li key={key(h)}>
                <button data-symbol={h.symbol} aria-pressed={pick ? key(pick) === key(h) : false}
                        onClick={() => { setPick(h); onFocus(h); }}>
                  <b>{q?.name ?? h.name ?? h.symbol}</b>
                  <span className="dim">{qtyWords(h)}{c !== null && <em className={c >= 0 ? "up" : "down"}> · 오늘 {pct(c)}</em>}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {tab === "buy" && <Find provider={provider} site={site} onPick={setPick} />}
      {pick && <Trade pair={pick} wallet={wallet} onTraded={onTraded} />}
    </section>
  );
}

function Find({ provider, site, onPick }: { provider: string; site: string; onPick: (p: Pair) => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Array<Pair & { label: string }> | null>(null);
  useEffect(() => {
    if (!q.trim()) { setRows(null); return; }
    const id = window.setTimeout(() => {
      api.search(q.trim(), provider).then((r) => {
        const out = r.groups.flatMap((g) => g.items.filter(() => g.provider === provider)
          .map((it) => ({ provider, symbol: it.symbol, label: it.label })));
        setRows(out.slice(0, 12));
      }).catch(() => setRows([]));
    }, 300);
    return () => window.clearTimeout(id);
  }, [q, provider]);
  return (
    <div className="world-find">
      <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="종목 찾기"
             placeholder={provider === "toss_us" ? "AAPL · 애플 · 엔비디아" : "삼성전자 · 005930"} />
      {rows === null && <p className="dim">토스증권 {site} 종목에서 찾는다.</p>}
      {rows?.length === 0 && <p className="dim">맞는 {site} 종목이 없다.</p>}
      <ul className="world-lines">
        {rows?.map((r) => (
          <li key={key(r)}><button data-symbol={r.symbol} onClick={() => onPick(r)}><b>{r.label}</b></button></li>
        ))}
      </ul>
    </div>
  );
}

export function Trade({ pair, wallet, onTraded }: { pair: Pair; wallet: GameWallet | null; onTraded: Props["onTraded"] }) {
  const [q, setQ] = useState<FactoryQuote | null>(null);
  const [shares, setShares] = useState(1);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    setQ(null); setNote(null); setShares(1);
    factory.quotes([pair]).then((r) => setQ(r.quotes.find((x) => x.symbol === pair.symbol) ?? null)).catch(() => setQ(null));
  }, [pair.provider, pair.symbol]);   // eslint-disable-line react-hooks/exhaustive-deps
  const held = wallet?.holdings.find((h) => h.provider === pair.provider && h.symbol === pair.symbol);
  const cash = q && wallet ? wallet.cash?.[q.currency] ?? 0 : null;
  const closed = q?.marketOpen === false;
  const go = (side: "buy" | "sell") => {
    setBusy(true); setNote(null);
    factory.trade({ ...pair, side, shares }).then((r) => {
      onTraded(r.wallet, pair, side);
      setNote(`${side === "buy" ? "샀다" : "팔았다"} — ${qtyWords({ shares: r.trade.shares, market: q?.market ?? null })}, ${money(r.trade.price, r.trade.currency)}에 체결(게임). 내 트럭이 ${side === "buy" ? "입고" : "출고"} 도크에 댄다.`);
    }).catch((e) => setNote(human(e))).finally(() => setBusy(false));
  };
  return (
    <div className="world-trade" data-trade={pair.symbol}>
      <p>
        <b>{q?.name ?? pair.symbol}</b>{" "}
        {q?.price != null ? money(q.price, q.currency) : q?.error ? "시세 없음" : "…"}
        <span className="dim"> · {held && held.shares > 0 ? `${qtyWords(held)} 보유` : "들고 있지 않다"}
          {cash !== null && q && ` · 게임 현금 ${money(cash, q.currency)}`}</span>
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
      {closed && <p className="dim">{closedWords(q?.nextOpen, q?.holiday)} — 장이 열려 있을 때만 체결한다.</p>}
      {note && <p className="world-note" role="status">{note}</p>}
    </div>
  );
}
