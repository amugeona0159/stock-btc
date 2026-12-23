/** 안 가진 종목 새로 사기 — 토스 종목을 찾아 고르면 같은 주문판(`OrderPanel`)이 열린다.
 *  검색은 `#app` 찾기와 같은 규칙(통합 검색 → 토스 시장으로 꺼냄). 지금 값은 공장 시세(`/api/factory/quotes`)로 받는다 —
 *  못 받으면 「지금 값 모름」으로 두고 확인표가 토스에 다시 묻는다.
 */
import { useEffect, useState } from "react";
import { api, factory } from "../api";
import OrderPanel, { type OrderTarget } from "./OrderPanel";
import "./order.css";

type Skin = "plant" | "app";
type Hit = { provider: "toss_kr" | "toss_us"; symbol: string; label: string; name: string; where: string };
const TOSS = ["toss_kr", "toss_us"] as const;

export default function NewBuy({ skin, cash, held, onDone, watch }: {
  skin: Skin;
  cash?: Partial<Record<"KRW" | "USD", number | null>> | null;
  /** 이미 가진 종목(provider:symbol → 수량) — 고르면 매도도 같은 판에서 된다 */
  held?: Record<string, number>;
  onDone?: (msg: string) => void;
  /** 견학 공장(⑥, 공장 화면만) — 고른 종목을 이 브라우저의 관심 목록에 넣는다. 주문과는 상관없다. */
  watch?: { has: (provider: string, symbol: string) => boolean; add: (w: { provider: "toss_kr" | "toss_us"; symbol: string; name: string }) => void };
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [pick, setPick] = useState<OrderTarget | null>(null);
  useEffect(() => {
    if (!q.trim()) { setHits(null); return; }
    let alive = true;
    const id = window.setTimeout(() => {
      api.search(q.trim()).then((r) => {
        const seen = new Set<string>();
        const out = r.groups.flatMap((g) => g.items.slice(0, 6).flatMap((it) => {
          const via = [g.provider, ...(it.also ?? [])].find((p): p is Hit["provider"] => (TOSS as readonly string[]).includes(p));
          if (!via || seen.has(`${via}:${it.symbol}`)) return [];
          seen.add(`${via}:${it.symbol}`);
          return [{ provider: via, symbol: it.symbol, label: it.label, name: it.name ?? it.label, where: via === "toss_kr" ? "국내" : "미국" }];
        }));
        if (alive) setHits(out.slice(0, 8));
      }).catch(() => alive && setHits([]));
    }, 300);
    return () => { alive = false; window.clearTimeout(id); };
  }, [q]);

  const choose = (h: Hit) => {
    const currency = h.provider === "toss_kr" ? "KRW" : "USD";
    const base: OrderTarget = { provider: h.provider, symbol: h.symbol, name: h.name, currency, last: null,
      held: held?.[`${h.provider}:${h.symbol}`] ?? null, cash: cash?.[currency] ?? null };
    setPick(base);
    factory.quotes([{ provider: h.provider, symbol: h.symbol }]).then((r) => {
      const x = r.quotes[0];
      if (x && x.price != null) setPick((p) => (p && p.symbol === h.symbol ? { ...p, last: x.price!, name: x.name ?? p.name } : p));
    }).catch(() => undefined);
  };

  if (pick) {
    return (
      <div className="ord-new" data-skin={skin}>
        <p className="ord-new-head">
          <b>{pick.name}</b> <span className="dim">{pick.symbol} · {pick.provider === "toss_kr" ? "국내" : "미국"}</span>
          {watch && !held?.[`${pick.provider}:${pick.symbol}`] && (watch.has(pick.provider, pick.symbol)
            ? <span className="ord-new-watch" data-on="1">관심 종목</span>
            : <button type="button" className="ord-new-watch" onClick={() => watch.add({ provider: pick.provider as "toss_kr" | "toss_us", symbol: pick.symbol, name: pick.name })}
                title="사지 않고 관심 종목으로 공장에 세워 둬요 — 이 브라우저에만 저장돼요">관심 종목에 넣기</button>)}
          <button type="button" className="ord-new-back" onClick={() => setPick(null)}>다른 종목</button>
        </p>
        <OrderPanel key={`${pick.provider}:${pick.symbol}:${pick.last ?? "?"}`} t={pick} skin={skin} onDone={onDone} />
      </div>
    );
  }
  return (
    <div className="ord-new" data-skin={skin}>
      <label className="ord-field ord-new-find"><span>종목 찾기</span>
        <span className="ord-step"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름·번호·티커 (삼성전자 · 005930 · AAPL)"
          aria-label="새로 살 종목 찾기" /></span>
      </label>
      {hits === null && <p className="ord-hint dim">토스증권 국내·미국 종목만 나와요. 종목을 고르면 주문판이 열려요. 주문은 확인표를 거쳐야 나가요.</p>}
      {hits?.length === 0 && <p className="ord-hint dim">토스 종목 중에 맞는 게 없어요.</p>}
      {hits && hits.length > 0 && (
        <ul className="ord-hits" aria-label="찾은 종목">
          {hits.map((h) => (
            <li key={`${h.provider}:${h.symbol}`}>
              <button type="button" onClick={() => choose(h)} data-symbol={h.symbol}>
                <b>{h.label}</b> <span className="dim">{h.where}{held?.[`${h.provider}:${h.symbol}`] ? " · 보유 중" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
