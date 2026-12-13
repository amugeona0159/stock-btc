/** 차트 화면의 한 종목 공장 — 차트를 켜 둔 채 「공장」 으로 바꾸거나 「미니」 로 구석에 띄운다.
 *
 *  사용자가 원한 것: "어차피 차트 안 끄니까 그렇게 두고 방치형처럼, 무료함을 달랠 수 있게".
 *  그래서 **지금 차트가 보는 그 종목** 하나를 크게 돌리고, 차트로 들어오는 체결마다 무대가 반응한다(▲·▼).
 *  그림·문장 규칙은 투자 공장과 한 벌이다 — `scene.drawScene` · `pulse.py` · `liveWords` 를 그대로 쓴다. */
import { useEffect, useRef, useState } from "react";

import { factory, positions as ledger } from "../api";
import type { FactoryPulse, FactoryQuote } from "../types";
import { closedWords, crateWords, liveWords, qtyWords, useVisible } from "./FactoryApp";
import { PLATE, SOLO, cell, drawScene, seedOf, type SceneState } from "./scene";

const PULSE_MS = 30_000;
const QUOTE_MS = 20_000;
const HOLD_MS = 60_000;
/** 체결 반응은 1초에 이만큼까지 — 코인은 초당 수십 번 튄다. */
const POP_GAP_MS = 250;

/** "자리 비운 사이" 한 줄은 **닫을 때까지** 남는다 — 공장↔차트를 바꾸며 컴포넌트가 내려가도.
 *  (정산은 서버에서 이미 끝나서, 여기서 잃으면 다시 못 본다. 평가표 V5 가 잡았다.) */
let pendingAway: string | null = null;
const awayListeners = new Set<(v: string | null) => void>();
/** 응답이 컴포넌트가 내려간 **뒤에** 올 수도 있다 — 그때 떠 있는 쪽(공장↔미니)에 알린다. */
function announceAway(v: string | null) {
  pendingAway = v;
  awayListeners.forEach((f) => f(v));
}

interface Props {
  provider: string;
  symbol: string;
  /** 차트가 받는 실시간 마지막 값. 바뀔 때마다 무대가 반응한다. */
  price: number | null;
  variant: "full" | "mini";
  onBig?: () => void;
  onClose?: () => void;
}

export default function SoloFactory({ provider, symbol, price, variant, onBig, onClose }: Props) {
  const visible = useVisible();
  // 폰에서 미니는 접힌 한 줄로 시작한다 — 펼치면 차트의 절반을 덮는다(390px 화면에서 실제로 그랬다).
  const [folded, setFolded] = useState(() => variant === "mini" && window.matchMedia("(max-width: 600px)").matches);
  const [pulse, setPulse] = useState<FactoryPulse | null>(null);
  const [quote, setQuote] = useState<FactoryQuote | null>(null);
  const [held, setHeld] = useState<{ shares: number; from: "실제 보유" | "게임" } | null>(null);
  const item = { provider, symbol };

  // 맥박·시세·보유 — 탭이 안 보이면 묻지 않는다.
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const pull = () => factory.pulse([item]).then((r) => alive && setPulse(r.pulse[0] ?? null)).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, PULSE_MS);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, symbol, visible]);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const pull = () => factory.quotes([item]).then((r) => alive && setQuote(r.quotes[0] ?? null)).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, QUOTE_MS);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, symbol, visible]);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const pull = async () => {
      // 실제 장부가 먼저다(실제로 산 것). 없으면 게임 지갑. 둘 다 없으면 "구경 중" — 상자 없는 라인.
      const [p, w] = await Promise.all([ledger.list().catch(() => null), factory.wallet().catch(() => null)]);
      if (!alive) return;
      const real = p?.positions.find((x) => x.status === "open" && x.provider === provider && x.symbol === symbol);
      const game = w?.holdings.find((h) => h.provider === provider && h.symbol === symbol);
      setHeld(real ? { shares: real.sharesLeft >= 0 ? real.sharesLeft : real.shares, from: "실제 보유" }
        : game ? { shares: game.shares, from: "게임" } : null);
    };
    pull();
    const id = window.setInterval(pull, HOLD_MS);
    return () => { alive = false; window.clearInterval(id); };
  }, [provider, symbol, visible]);

  // 방치형 정산 — 차트만 켜 둔 날에도 내 공장(게임 지갑 라인들)은 일한다. 1분마다 센다(서버가 두 번 세지 않는다).
  // 공장 화면을 안 열고 돌아온 날은 보고서 대신 한 줄로 알린다 — 여기서 센 시간은 공장 화면에서 다시 안 나온다.
  const [parts, setParts] = useState<number | null>(null);
  const [awayNote, setAwayNoteState] = useState<string | null>(pendingAway);
  useEffect(() => {
    awayListeners.add(setAwayNoteState);
    setAwayNoteState(pendingAway);
    return () => { awayListeners.delete(setAwayNoteState); };
  }, []);
  const setAwayNote = announceAway;
  useEffect(() => {
    if (!visible) return;
    const run = () => factory.settle().then((r) => {
      setParts(r.wallet.parts ?? null);
      const span = Math.max(0, ...r.lines.map((l) => (l.to ?? 0) - (l.from ?? 0)));
      // 30분 넘는 구간은 자리를 비웠다 왔을 때만 생긴다(열려 있으면 1분마다 센다) — "첫 응답" 으로 가르지 않는다.
      // 개발 모드가 정산을 두 번 동시에 보내고 빈 응답이 먼저 오면, 첫 응답으로 가르는 식은 진짜를 버린다.
      if (span >= 30 * 60_000 && r.gained >= 1) setAwayNote(`자리 비운 사이 내 공장이 ⚙ +${Math.floor(r.gained)} 만들었다`);
    }).catch(() => undefined);
    run();
    const id = window.setInterval(run, 60_000);
    return () => window.clearInterval(id);
  }, [visible]);

  // 체결 반응 — 차트의 실시간 값이 바뀔 때마다 ▲/▼ 하나. 숫자가 아니라 "뭔가 일어났다" 는 느낌만.
  const [pops, setPops] = useState<Array<{ id: number; up: boolean; x: number }>>([]);
  const lastPrice = useRef<number | null>(null);
  const lastPop = useRef(0);
  useEffect(() => {
    const prev = lastPrice.current;
    lastPrice.current = price;
    if (price === null || prev === null || price === prev) return;
    const now = Date.now();
    if (now - lastPop.current < POP_GAP_MS) return;
    lastPop.current = now;
    const pop = { id: now, up: price > prev, x: 30 + Math.random() * 80 };
    setPops((old) => [...old.slice(-5), pop]);
    window.setTimeout(() => setPops((old) => old.filter((p) => p.id !== pop.id)), 1200);
  }, [price]);

  const changePct = quote?.price != null && quote.prevClose ? (quote.price / quote.prevClose - 1) * 100 : null;
  const market = quote?.market ?? null;
  const label = quote?.name ?? quote?.ticker ?? symbol;
  const scene: SceneState = {
    layout: SOLO,
    lines: [{
      seed: seedOf(`${provider}:${symbol}`), changePct, spark: quote?.spark ?? [], shares: held?.shares ?? 0,
      alert: changePct !== null && changePct <= -5,
      live: pulse && !pulse.error ? { open: pulse.open, workers: pulse.workers, flow: pulse.flow, alarm: pulse.alarm,
                                      change15: pulse.change15 } : undefined,
    }],
    grade: 1, decor: [], cashRatio: {}, currencies: [], spare: false,
  };
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  // 정수 배율로만(픽셀이 안 번지게). 미니는 1배 고정, 큰 화면은 칸 폭에 맞춰 2~4배.
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(variant === "mini" ? 1 : 2);
  useEffect(() => {
    if (variant === "mini" || !box.current) return;
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width, h = e.contentRect.height - 140;
      setScale(Math.max(1, Math.min(4, Math.floor(w / SOLO.W), Math.floor(Math.max(h, SOLO.H) / SOLO.H))));
    });
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [variant]);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      drawScene(ctx, sceneRef.current, (now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const c = cell(0, SOLO);
  const pos = (dx: number, dy: number, w?: number, h?: number) => ({
    left: `${((c.x + dx * c.k) / SOLO.W) * 100}%`, top: `${((c.y + dy * c.k) / SOLO.H) * 100}%`,
    width: w ? `${((w * c.k) / SOLO.W) * 100}%` : undefined, height: h ? `${((h * c.k) / SOLO.H) * 100}%` : undefined,
  });
  const qty = held ? qtyWords({ shares: held.shares, market }) : "보유 없음";
  const words = pulse ? liveWords(pulse) : ["1분봉을 받는 중…"];
  const summary = pulse?.error ? "1분봉 없음" : !pulse ? "…" : !pulse.open ? "휴무"
    : `작업자 ${pulse.workers}명 · ${pulse.flow === "in" ? "입고" : pulse.flow === "out" ? "출고" : "보통"}`;

  return (
    <div className={`factory solo solo-${variant}`} ref={box}>
      {variant === "mini" && (
        <div className="solo-head">
          <span className="name">{label}</span>
          <span className="dim">{summary}</span>
          {parts !== null && <a className="parts" href="#factory" title="내 공장 부품 — 들고 있는 동안 라인이 만든다">⚙ {Math.floor(parts)}</a>}
          <button onClick={() => setFolded((v) => !v)} aria-expanded={!folded} title={folded ? "공장 펼치기" : "한 줄로 접기"}>
            {folded ? "▴" : "▾"}</button>
          {onBig && <button onClick={onBig} title="공장 화면으로 크게">크게</button>}
          {onClose && <button onClick={onClose} aria-label="미니 공장 닫기">×</button>}
        </div>
      )}
      {awayNote && (
        <div className="solo-away" role="status">
          {awayNote} · <a href="#factory">보러 가기</a>
          <button onClick={() => setAwayNote(null)} aria-label="알림 닫기">×</button>
        </div>
      )}
      <div className="stage" hidden={folded} data-scale={Math.min(scale, 4)} style={{ width: SOLO.W * scale, height: SOLO.H * scale }}>
        <canvas ref={canvas} width={SOLO.W} height={SOLO.H} role="img"
                aria-label={`${label} 공장 — ${qty}. ${words.join(" ")}`} />
        <div className="lab line" data-zoom={2} style={pos(PLATE.dx + 3, PLATE.dy, PLATE.w - 7, PLATE.h - 1)}>
          <span className="head">
            <span className="name">{label}</span>
            <span className="dim">오늘 <i className={changePct === null ? undefined : changePct >= 0 ? "up" : "down"}>
              {changePct === null ? "—" : `${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%`}</i></span>
          </span>
          <span><b className="qty">{held ? qty : "구경 중"}</b>{held ? ` · ${held.from}` : " · 보유 없음"}</span>
        </div>
        {pulse && !pulse.open && (
          <span className="lab shut" data-zoom={2} style={pos(8, 25, 128)}>
            휴무 · {closedWords(pulse.nextOpen).replace("장이 닫혀 있다 · ", "")}
          </span>
        )}
        {pops.map((p) => (
          <span key={p.id} className="pop" data-up={p.up} style={pos(p.x, 22)}>{p.up ? "▲" : "▼"}</span>
        ))}
      </div>
      {variant === "full" && (
        <div className="solo-words card">
          <h3>{label} — 지금 공장</h3>
          {words.map((t) => <p key={t}>{t}</p>)}
          {held && <p className="dim">{qty} ({held.from}) — {crateWords({ shares: held.shares, market })}</p>}
          {!held && <p className="dim">이 종목은 가지고 있지 않다 — 공장을 구경만 한다(창고가 비어 있다).</p>}
          <p className="dim">차트로 들어오는 체결마다 ▲·▼ 가 튄다. 사고파는 쪽은 1분봉으로 짐작한 값이다.</p>
          {parts !== null && <p>내 공장 부품 <b>⚙ {Math.floor(parts)}</b> — 차트를 켜 둔 동안에도 게임 지갑 라인들이 만들고 있다.</p>}
          <a href="#factory">내 공장 전체 보기 →</a>
        </div>
      )}
    </div>
  );
}
