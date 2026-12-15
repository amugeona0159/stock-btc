/** "지난번 본 뒤로" — 방치형 게임의 '자리 비운 사이' 한 장(`docs/RESEARCH-PLANT.md`). **보상이 아니라 보고**다.
 *
 *  마지막으로 본 계좌(이 브라우저 localStorage)와 지금 계좌를 견줘 바뀐 것만 적는다 — 시장별 평가액, 더미가 오르내린 라인,
 *  새로 생긴·없어진 라인, 새로 들어온 배당. 10분 안에 다시 열었거나 바뀐 게 없으면 띄우지 않는다. 명령형 없음. */
import { useEffect, useState } from "react";

import type { AccountItem, AccountView } from "./PlantView";
import { PxX } from "./PxX";

const KEY = "plant.seen";
const MIN_GAP_MS = 10 * 60_000;
interface Seen { at: number; lines: Record<string, { name: string; pile: number }>; markets: Record<string, { value: number | null; currency: string }>; div: Record<string, number> }
export interface AwayView { since: number; bits: string[] }

const moneyOf = (v: number, cur: string) => (cur === "KRW" ? `₩${Math.round(Math.abs(v)).toLocaleString("ko-KR")}`
  : `$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const signed = (v: number, cur: string) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${moneyOf(v, cur)}`;

function snapshot(a: AccountView, items: AccountItem[], pile: (it: AccountItem) => number): Seen {
  return {
    at: Date.now(),
    lines: Object.fromEntries(items.map((it) => [`${it.provider}:${it.symbol}`, { name: it.name, pile: pile(it) }])),
    markets: Object.fromEntries(Object.entries(a.markets ?? {}).map(([m, s]) => [m, { value: s?.value ?? null, currency: s?.currency ?? "KRW" }])),
    div: { ...(a.income?.dividends ?? {}) },
  };
}

export function diff(prev: Seen, now: Seen): string[] {
  const bits: string[] = [];
  for (const [m, s] of Object.entries(now.markets)) {
    const p = prev.markets[m];
    if (p?.value != null && s.value != null && Math.abs(s.value - p.value) >= (s.currency === "KRW" ? 1 : 0.01)) {
      bits.push(`${m === "kr" ? "국장" : "미장"} 평가 ${signed(s.value - p.value, s.currency)}`);
    }
  }
  const ups: string[] = [], downs: string[] = [], added: string[] = [], gone: string[] = [];
  for (const [k, l] of Object.entries(now.lines)) {
    const p = prev.lines[k];
    if (!p) added.push(l.name);
    else if (l.pile > p.pile) ups.push(`${l.name} +${l.pile - p.pile}상자`);
    else if (l.pile < p.pile) downs.push(`${l.name} −${p.pile - l.pile}상자`);
  }
  for (const [k, p] of Object.entries(prev.lines)) if (!now.lines[k]) gone.push(p.name);
  if (added.length) bits.push(`새 라인: ${added.join(", ")}`);
  if (gone.length) bits.push(`라인을 걷어냄: ${gone.join(", ")}`);
  if (ups.length) bits.push(`더미가 높아진 라인: ${ups.join(", ")}`);
  if (downs.length) bits.push(`더미가 낮아진 라인: ${downs.join(", ")}`);
  const div = Object.entries(now.div).map(([cur, v]) => [cur, v - (prev.div[cur] ?? 0)] as const).filter(([, d]) => d > 0);
  if (div.length) bits.push(`새 배당 ${div.map(([cur, d]) => moneyOf(d, cur)).join(" · ")}`);
  return bits;
}

/** 계좌가 처음 도착하면 한 번 견준다. 견준 뒤 지금을 '마지막으로 본 것' 으로 적는다. */
export function useAway(account: AccountView | null, items: AccountItem[], pile: (it: AccountItem) => number): [AwayView | null, () => void] {
  const [view, setView] = useState<AwayView | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done || !account?.available || !account.items) return;
    setDone(true);
    const now = snapshot(account, items, pile);
    let prev: Seen | null = null;
    try { prev = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { prev = null; }
    if (prev && now.at - prev.at >= MIN_GAP_MS) {
      const bits = diff(prev, now);
      if (bits.length) setView({ since: prev.at, bits });
    }
    try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* 무시 */ }
  }, [account, items, pile, done]);
  // 머무는 동안에도 '마지막으로 본 것' 을 새로 — 다음에 열 때 그사이만 견준다.
  useEffect(() => {
    if (!done || !account?.available) return;
    try { localStorage.setItem(KEY, JSON.stringify(snapshot(account, items, pile))); } catch { /* 무시 */ }
  }, [account, items, pile, done]);
  return [view, () => setView(null)];
}

export function Away({ view, onClose }: { view: AwayView; onClose: () => void }) {
  const d = new Date(view.since);
  const when = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return (
    <section className="plant-away" role="status" aria-label="지난번 본 뒤로">
      <b>{when}에 본 뒤로</b>
      <ul>{view.bits.map((b) => <li key={b}>{b}</li>)}</ul>
      <button onClick={onClose} aria-label="닫기"><PxX /></button>
    </section>
  );
}
