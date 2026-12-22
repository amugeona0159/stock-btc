/** 라인 상세의 「생산 일지」(2026-12-17 ⑤, 목업 4판 `web/art/mock_line.py`) — 그 종목 일봉 24개를 도트로 그린다.
 *
 *  캔버스는 작은 픽셀 판(W×H)을 정수 2배로 키워 보인다 — 봉·심지·눈금이 한 픽셀 격자에 선다(흐린 선 없음).
 *  글(가격 눈금·평단·현재가·날짜)은 캔버스에 쓰지 않고 DOM 으로 얹는다 — 캔버스에 한글·숫자를 그리면 흐려진다.
 *  색은 한국식(오름 빨강·내림 파랑), 매수 평균가는 금색 점선. 지표·예측은 그리지 않는다(지표 계산은 서버, 여기선 봉만). */
import { useEffect, useRef, useState } from "react";

import { factory } from "../api";
import { useView } from "./view";
import type { Candle } from "../types";

/** 판 크기 — 봉이 40개 넘으면(보기 설정 「길이」) 한 픽셀 격자를 두 배로 촘촘히(1배 확대) 둬서 보이는 넓이는 그대로. */
//  판 넓이는 놓인 칸에 맞춘다(폰의 아래 창은 초상화 옆이라 300px 이 안 된다 — 넓이를 못 줄이면 오른쪽 가격 칸이 통째로 잘렸다).
function dims(n: number, room: number) {
  const k = n > 40 ? 2 : 1, w = Math.max(110, Math.min(164, Math.floor(room / 2)));
  return { W: w * k, H: 74 * k, AX: 34 * k, VOL: 10 * k, PAD: 3 * k, S: 2 / k };
}
const C = {
  bg: "#211b27", grid: "#3a3040", vol: "#4a3d52",
  up: "#d0342c", upHi: "#ff6b57", down: "#2f62c8", downHi: "#6fa3ff", avg: "#e0b23a",
};

/** 눈금 간격 — 1·2·5 × 10^k 중 범위를 세 칸 남짓으로 나누는 것. */
function stepOf(range: number) {
  const raw = range / 3, k = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 5, 10].map((m) => m * k).find((s) => s >= raw) ?? 10 * k;
}

export function LineChart({ provider, symbol, avg, last, currency }: {
  provider: string; symbol: string; avg: number | null; last: number | null; currency: string;
}) {
  const [bars, setBars] = useState<Candle[] | null>(null);
  // 기본 봉·길이는 보기 설정 한 벌(`view.ts`). 꼬리표(목업 4판 — 토스가 주는 봉 셋)로 바꾼 것은 이 창 안에서만.
  const [pref] = useView();
  const fig = useRef<HTMLElement>(null);
  const [room, setRoom] = useState(328);
  useEffect(() => {
    const el = fig.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth || 328));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const N = pref.bars, { W, H, AX, VOL, PAD, S } = dims(N, room);
  const [tf, setTf] = useState(pref.tf);
  useEffect(() => { setTf(pref.tf); }, [pref.tf]);
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    setBars(null);
    factory.candles(provider, symbol, tf, N + 1)
      .then((r) => { if (live) setBars(Array.isArray(r?.candles) ? r.candles.slice(-N) : []); })
      .catch(() => { if (live) setBars([]); });
    return () => { live = false; };
  }, [provider, symbol, tf, N]);

  const ok = !!bars && bars.length >= 2;
  const lo0 = ok ? Math.min(...bars!.map((b) => b.low)) : 0, hi0 = ok ? Math.max(...bars!.map((b) => b.high)) : 1;
  // 매수 평균가는 범위 안팎 30% 까지만 끼운다 — 아주 멀면 봉이 납작해지므로 끝에 화살표 글로만 알린다.
  const span = hi0 - lo0 || hi0 * 0.02 || 1;
  const avgIn = avg != null && avg > lo0 - span * 0.3 && avg < hi0 + span * 0.3;
  const lo = Math.min(lo0, avgIn ? avg! : lo0), hi = Math.max(hi0, avgIn ? avg! : hi0);
  const top = PAD + 2, bot = H - VOL - PAD - 2, gw = W - AX;
  const y = (v: number) => Math.round(bot - ((v - lo) / (hi - lo || 1)) * (bot - top));
  const step = Math.floor((gw - PAD * 2) / N);

  useEffect(() => {
    const g = cv.current?.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, W, H);
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    if (!ok) return;
    const px = (x: number, yy: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, yy, w, h); };
    // 눈금 — 점선(두 칸에 하나)
    const st = stepOf(hi - lo);
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) for (let x = 1; x < gw; x += 2) px(x, y(v), 1, 1, C.grid);
    const vmax = Math.max(...bars!.map((b) => b.volume), 1);
    const x0 = gw - PAD - step * bars!.length;
    bars!.forEach((b, i) => {
      const up = b.close >= b.open, col = up ? C.up : C.down, hi2 = up ? C.upHi : C.downHi;
      const x = x0 + i * step, bw = Math.max(1, step - 1), mid = x + Math.floor(bw / 2);
      const yo = y(b.open), yc = y(b.close), yt = Math.min(yo, yc), h = Math.max(1, Math.abs(yo - yc));
      px(mid, y(b.high), 1, Math.max(1, y(b.low) - y(b.high) + 1), col);       // 심지 — 몸통과 같은 색
      px(x, yt, bw, h, col);
      if (h > 1 && bw > 2) px(x, yt, 1, h - 1, hi2);                                     // 왼쪽 빛 줄(빛은 왼쪽 위)
      const vh = Math.max(1, Math.round((b.volume / vmax) * (VOL - 1)));
      px(x, H - PAD - vh, bw, vh, C.vol);                                       // 거래량 — 밝기 한 단만
    });
    if (avgIn) for (let x = 1; x < gw; x += 4) px(x, y(avg!), 2, 1, C.avg);     // 매수 평균가 점선
    // 오른쪽 가격 칸 가르는 줄
    px(gw, 0, 1, H, "#2a1e2a");
  }, [bars, ok, avg, avgIn, lo, hi, gw, step, W, H, VOL, PAD]);

  // 가격 칸은 34칸(68px) — 달러도 1,000 넘으면 센트를 뗀다(눈금 글이 잘리지 않게).
  const money = (v: number) => currency === "USD" ? `$${v.toLocaleString("en-US", v >= 1000 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : v.toLocaleString("ko-KR", { maximumFractionDigits: 0 });
  const tags: Array<{ k: string; v: number; cls: string }> = [];
  if (ok && last != null && last > 0) tags.push({ k: "now", v: Math.min(hi, Math.max(lo, last)), cls: bars![bars!.length - 1].close >= bars![bars!.length - 2].close ? "up" : "down" });
  if (ok && avgIn) tags.push({ k: "avg", v: avg!, cls: "avg" });
  // 꼬리표는 그림판 안으로 눌러 놓은 자리에 선다 — 눈금은 그 자리에서 꼬리표 높이(약 13px)만큼 비킨다(360 폭에서 겹쳤다).
  const tagY = (v: number) => Math.min(H * S - 7, Math.max(7, y(v) * S));
  const ticks: number[] = [];
  if (ok) { const st = stepOf(hi - lo); for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) if (tags.every((t) => Math.abs(tagY(t.v) - y(v) * S) >= 14)) ticks.push(v); }
  // 일·주봉은 현지 날짜를 UTC 자정으로 찍는 약속(CLAUDE.md) — UTC 로 읽는다. 분봉은 이 PC 시각(한국)으로.
  const day = (t: number) => { const d = new Date(t * 1000);
    return tf === "1m" ? d.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }) : `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
  const x0 = gw - PAD - step * (bars?.length ?? 0);
  // 날짜 셋 — 첫 것은 봉 왼쪽에, 가운데는 봉 가운데에, 마지막은 봉 오른쪽 끝에 맞춘다(왼쪽 맞춤이면 좁은 창에서 마지막 날짜가 판 밖으로 잘렸다 — 폰 실계좌).
  // 봉이 적으면 셋이 같은 봉을 가리키거나 붙어서 겹친다(가상 토스 일봉 2개에서 「12/2112/22」) — 같은 봉은 한 번, 마지막 날짜와 40px 안이면 뺀다.
  const at = (i: number, k: number) => (x0 + i * step + (k === 2 ? step - 1 : k === 1 ? step / 2 : 0)) * S;
  const marks = ok ? [0, Math.floor(bars!.length / 2), bars!.length - 1]
    .map((i, k) => ({ i, k, x: at(i, k), t: day(bars![i].time) }))
    .filter((m, _, all) => m.k === 2 || (m.i !== bars!.length - 1 && all[2].x - m.x >= 40 + (m.k === 1 ? 20 : 0)
      && (m.k === 0 || m.x - all[0].x >= 50))) : [];

  return (
    <figure ref={fig} className="lc" aria-label={`차트 — ${tf === "1m" ? "1분봉" : tf === "1d" ? "일봉" : "주봉"} ${bars?.length ?? 0}개`} style={{ width: W * S }}>
      <figcaption>차트
        <span className="lc-tf" role="tablist" aria-label="봉 길이">
          {([["1m", "분"], ["1d", "일"], ["1w", "주"]] as const).map(([k, w]) => (
            <button key={k} type="button" role="tab" aria-selected={tf === k} data-on={tf === k ? "1" : undefined} onClick={() => setTf(k)}>{w}</button>))}
        </span>
        <small>{tf === "1m" ? "1분봉" : tf === "1d" ? "일봉" : "주봉"} {bars?.length ?? N}개{ok && avg != null && <span className="lc-key">금색 = 매수 평균가</span>}</small></figcaption>
      <div className="lc-plot" style={{ width: W * S, height: H * S }}>
        <canvas ref={cv} width={W} height={H} style={{ width: W * S, height: H * S }} />
        {ticks.map((v) => <span key={v} className="lc-tick" style={{ top: y(v) * S, left: (gw + 2) * S }}>{money(v)}</span>)}
        {tags.map((t) => <span key={t.k} className="lc-tag" data-k={t.cls} style={{ top: tagY(t.v), left: (gw + 1) * S }}>{money(t.v)}</span>)}
        {ok && avg != null && !avgIn && <span className="lc-far">매수 평균가 {money(avg)} {avg > hi ? "▲ 위쪽" : "▼ 아래쪽"}</span>}
        {!ok && <span className="lc-wait">{bars ? "봉을 받지 못함" : "봉 받는 중…"}</span>}
      </div>
      <div className="lc-days" style={{ width: gw * S }}>
        {marks.map((m) => <span key={m.k} style={{ left: m.x,
          transform: m.k === 2 ? "translateX(-100%)" : m.k === 1 ? "translateX(-50%)" : undefined }}>{m.t}</span>)}
      </div>
    </figure>
  );
}
