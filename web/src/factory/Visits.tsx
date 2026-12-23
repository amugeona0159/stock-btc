import { useEffect, useState } from "react";
import { factory } from "../api";
import type { FactoryVisit } from "../types";

/** 견학 도감 — 큰 공장으로 구경한 종목들. **산 종목이 아니다**(산 것을 모으면 "채우려고 더 산다" 가 된다).
 *  전체 개수·남은 칸·보상이 없다. 처음 본 날 · 마지막으로 본 날 · 쌓인 일지 수만. */
/** 이만큼 머물러야 견학으로 친다 — 처음 열릴 때 기본 종목이 잠깐 떴다 바뀌는 것까지 적히지 않게. */
const DWELL_MS = 5000;
const WHERE: Record<string, string> = { toss_kr: "국내 주식", toss_us: "미국 주식", upbit: "업비트", binance: "바이낸스", yahoo: "야후", kis: "한국투자" };
const md = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`; };

export function Visits({ provider, symbol, onPick }: {
  provider: string; symbol: string; onPick?: (provider: string, symbol: string) => void;
}) {
  const [rows, setRows] = useState<FactoryVisit[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => factory.visits().then((r) => alive && setRows(r.visits)).catch(() => undefined);
    load();
    // 머문 뒤에 적고 다시 읽는다 — 처음 온 종목도 곧 도감에 보이게
    const id = window.setTimeout(() => { factory.visit(provider, symbol).catch(() => undefined).then(load); }, DWELL_MS);
    return () => { alive = false; window.clearTimeout(id); };
  }, [provider, symbol]);
  if (!rows?.length) return null;
  // 같은 이름을 두 곳(예: 바이낸스·업비트 비트코인)에서 봤으면 어디 것인지 붙인다
  const named = (v: FactoryVisit) => v.name ?? v.ticker;
  const twice = new Set(rows.map(named).filter((n, i, a) => a.indexOf(n) !== i));
  return (
    <div className="card visits">
      <h3>본 종목</h3>
      <p className="dim">공장 화면에서 5초 넘게 본 종목이에요(처음 본 순서). 보유 종목이 아니라 구경한 종목이에요.</p>
      <ul className="visit-list">
        {rows.map((v) => {
          const here = v.provider === provider && v.symbol === symbol;
          return (
            <li key={`${v.provider}:${v.symbol}`} data-here={here}>
              <button disabled={here || !onPick} onClick={() => onPick?.(v.provider, v.symbol)}
                      aria-label={`${v.name ?? v.ticker} 공장 보기`}>
                <b>{v.name ?? v.ticker}</b>
                <span className="dim">{v.name ? v.ticker : WHERE[v.provider] ?? v.provider}{twice.has(named(v)) && v.name ? ` · ${WHERE[v.provider] ?? v.provider}` : ""}</span>
                <span className="dim">처음 {md(v.first)} · 최근 {md(v.last)}{v.journalDays ? ` · 기록 ${v.journalDays}일` : ""}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
