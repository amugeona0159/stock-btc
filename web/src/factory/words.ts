/** 공장 화면들이 같이 쓰는 말·작은 도구 — 내 주식 공장(`plant/`)·차트 옆 공장(`SoloFactory`)·앱(`#app`).
 *
 *  옛 공장 화면(지도·지역 건물·타임머신, `FactoryApp`)을 20단계에서 지우며 여기로 옮겼다(되살리려면 git 태그 `old-factory`).
 *  문장은 일어난 일만 — 명령형을 쓰지 않는다. 같은 상황을 화면마다 다르게 말하지 않게 한 곳에 둔다. */
import { useEffect, useState } from "react";

import type { FactoryOutside, FactoryPulse, OutsideIndex } from "../types";

export const WEATHER_WORDS = { sun: "맑음", cloud: "흐림", rain: "비" } as const;
const WEEKDAYS = "일월화수목금토";
const pct = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);

const BEFORE: Record<string, string> = { pre: "프리마켓", open_auction: "시가 단일가", day: "데이마켓" };
/** 몇 일 장의 날씨인가. 장중이면 말하지 않는다(그게 기본). 닫혔으면 "오늘 마감" 이나 "12/11 장". */
export function sessionOf(o: OutsideIndex): string {
  if (o.open && o.isToday) return "";
  // 정규장 전인데 오늘 봉이 이미 있다(미국 일봉은 프리마켓부터 선다) — 끝난 장이 아니라 장 전 값이다.
  if (o.isToday && o.phase && BEFORE[o.phase]) return BEFORE[o.phase];
  if (o.isToday) return "오늘 마감";
  if (!o.day) return "";
  const [, m, d] = o.day.split("-").map(Number);
  return `${m}/${d} 장`;
}
/** "코스닥 비(−3.53%)" — 지수 이름이 앞에 와서 내 종목 % 와 헷갈리지 않는다. 미국은 ETF 로 본다("QQQ 로 봄"). */
export function outsideWords(o: OutsideIndex): string {
  const pc = o.change === null ? "" : `${o.change >= 0 ? "+" : ""}${o.change.toFixed(2)}%`;
  const c = `(${[sessionOf(o), pc, o.proxy ? `${o.proxy} 로 봄` : ""].filter(Boolean).join(", ")})`;
  return o.weather ? `${o.name} ${WEATHER_WORDS[o.weather]}${c}` : `${o.name} 시세 없음`;
}
/** 종목들이 상장된 시장 지수 하나 — 평가액이 큰 쪽. 없으면 그 시장 기본 지수. */
export function outsideOf(
  out: FactoryOutside | null,
  lines: Array<{ provider: string; symbol: string; value: number | null }>,
  market: string | null,
): OutsideIndex | null {
  if (!out) return null;
  const weight: Record<string, number> = {};
  for (const l of lines) {
    const k = out.items[`${l.provider}:${l.symbol}`]?.index;
    if (k) weight[k] = (weight[k] ?? 0) + (l.value && l.value > 0 ? l.value : 0) + 1e-9;
  }
  const best = Object.entries(weight).sort((a, b) => b[1] - a[1])[0]?.[0] ?? (market ? out.defaults[market] : undefined);
  return best ? out.indexes[best] ?? null : null;
}

/** 탭이 보이는가. 안 보이면 묻지 않는다 — 아무도 안 보는 그림을 위해 서버·거래소를 두드리지 않는다. */
export function useVisible(): boolean {
  const [v, setV] = useState(() => document.visibilityState !== "hidden");
  useEffect(() => {
    const on = () => setV(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return v;
}

/** 다시 보기 예약 — 미니의 ▶ 가 걸고, 큰 공장이 그 종목을 열 때 꺼낸다. 한 번 꺼내면 사라진다. */
let pendingReplay: { provider?: string; symbol?: string; at?: number } | null = null;
export function queueReplay(p: { provider?: string; symbol?: string; at?: number }) { pendingReplay = p; }
export function takeReplay(provider: string, symbol: string): { at?: number } | null {
  const p = pendingReplay;
  if (!p || (p.provider && (p.provider !== provider || p.symbol !== symbol))) return null;
  pendingReplay = null;
  return p;
}

/** 수량 — 주식은 "주", 코인은 "개". 소수는 넷째 자리까지. */
export function qtyWords(l: { shares: number; market: string | null }): string {
  return `${shareNum(l.shares)}${l.market === "crypto" ? "개" : "주"}`;
}
/** 수량 글 — **올려 적지 않는다**(가진 것보다 많게 보이면 팔 수 있는 양을 잘못 읽는다). 1 미만(소수 주식)은 유효숫자 `sig` 자리까지 내림,
 *  1 이상은 소수 넷째 자리까지 내림. 예전엔 반올림이라 0.000168주가 「0.0002주」, 0.0265주가 「0.027주」로 부풀었다(실계좌). */
export function shareNum(q: number, sig = 3): string {
  if (!(q > 0)) return q.toLocaleString("ko-KR");
  const p = q < 1 ? Math.pow(10, sig - 1 - Math.floor(Math.log10(q))) : 1e4;
  const f = Math.floor(q * p * (1 + 1e-12)) / p;
  return f.toLocaleString("ko-KR", { maximumFractionDigits: 12 });
}
/** 랙의 상자 — 상자 하나 단위(1·10·100…)와 꽉 찬 상자 수, 덜 찬 상자의 비율. 그림과 문장이 같은 함수로 센다. */
export function crates(shares: number): { unit: number; full: number; part: number } {
  if (!(shares > 0)) return { unit: 1, full: 0, part: 0 };
  let unit = 1;
  while (shares / unit > 9) unit *= 10;
  const n = shares / unit;
  const full = Math.floor(n + 1e-9);
  return { unit, full, part: Math.max(0, n - full) };
}
export function crateWords(l: { shares: number; market: string | null }): string {
  const { unit, full, part } = crates(l.shares);
  const u = `${unit.toLocaleString("ko-KR")}${l.market === "crypto" ? "개" : "주"}`;
  const bits: string[] = [];
  if (full > 0) bits.push(`꽉 찬 상자 ${full}개`);
  if (part > 0) bits.push(`${part < 0.01 ? "1%도 안 찬" : `${Math.round(part * 100)}% 찬`} 상자 1개`);
  return `창고에 ${bits.join(" + ") || "상자 없음"} (상자 하나 = ${u})`;
}

/** 닫힌 장 문장. 평일인데 쉬는 날이면(토스 장 운영 정보) "오늘은 휴장일" 을 앞에. */
export function closedWords(nextOpen: number | null | undefined, holiday?: boolean, phase?: string): string {
  // 정규장 밖이지만 거래가 되는 단계(프리마켓·애프터마켓·데이마켓·단일가)면 그 이름을 — 「장이 닫혀 있다」는 틀린 말이다.
  const live = phase ? OUTSIDE[phase] : undefined;
  const head = holiday ? "오늘은 휴장일 · " : "";
  const when = (at: number) => { const d = new Date(at);
    return `${d.getMonth() + 1}/${d.getDate()} (${WEEKDAYS[d.getDay()]}) ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  if (live) return nextOpen ? `${live} · 다음 정규장 ${when(nextOpen)}` : live;
  if (!nextOpen) return `${head}장이 닫혀 있다`;
  return `${head}장이 닫혀 있다 · 다음 개장 ${when(nextOpen)}`;
}
const OUTSIDE: Record<string, string> = { pre: "프리마켓", after: "애프터마켓", day: "데이마켓", open_auction: "시가 단일가", close_auction: "종가 단일가" };

/** 라인의 '지금' 을 문장으로(1분봉 맥박). **명령하지 않는다** — 일어난 일만. */
export function liveWords(p: FactoryPulse): string[] {
  if (p.error) return ["1분봉을 못 받았다 — 공장은 지난 그림 그대로다."];
  if (!p.open) return [`셔터가 내려갔다. ${closedWords(p.nextOpen, p.holiday)}.`];
  const out: string[] = [];
  out.push(p.rvol === null ? `작업자 ${p.workers}명 — 거래량을 아직 못 쟀다.`
    : `작업자 ${p.workers}명 — 최근 15분 거래량이 평소의 ${p.rvol.toFixed(1)}배.`);
  const share = p.buyShare === null ? "" : ` (사는 쪽 ${Math.round(p.buyShare * 100)}%, 추정)`;
  out.push(p.flow === "in" ? `사려는 쪽이 더 급하다 — 입고 트럭이 들어온다${share}.`
    : p.flow === "out" ? `팔려는 쪽이 더 급하다 — 출고 트럭이 빠르게 나간다${share}.`
    : `사고파는 힘이 비슷하다${share}.`);
  if (p.change15 !== null) out.push(`최근 15분 ${pct(p.change15)}${p.alarm ? " — 평소보다 크게 움직여 경광등이 켜졌다." : "."}`);
  return out;
}
