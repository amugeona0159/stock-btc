/** 차트 화면의 한 종목 공장 — 차트를 켜 둔 채 「공장」 으로 바꾸거나 「미니」 로 구석에 띄운다.
 *
 *  사용자가 원한 것: "어차피 차트 안 끄니까 그렇게 두고 방치형처럼, 무료함을 달랠 수 있게".
 *  그래서 **지금 차트가 보는 그 종목** 하나를 크게 돌리고, 차트로 들어오는 체결마다 무대가 반응한다(▲·▼).
 *  그림은 내 주식 공장(21단계)의 라인 하나 — `plant/LineStage` 가 `#factory` 와 같은 `PlantScene` 으로 그린다.
 *  체결 반응: 토스 종목은 바닥 시세(`/floor` 실제 체결), 그 밖(코인 등)은 차트로 들어오는 값의 오르내림이 벨트 위 상자가 된다. */
import { useEffect, useMemo, useRef, useState } from "react";

import { factory, positions as ledger } from "../api";
import type { FactoryOutside, FactoryPulse, FactoryQuote, FactoryReplay } from "../types";
import { closedWords, outsideOf, outsideWords, crateWords, liveWords, qtyWords, queueReplay, takeReplay, useVisible } from "./words";
import { Journal } from "./Journal";
import { Visits } from "./Visits";
import "./factory.css";
import type { Phase, PlantState, Tick } from "../plant/PlantScene";
import { CROP, LineStage, PLATE_TOP } from "../plant/LineStage";

const ZONE: Record<string, string> = { kr: "Asia/Seoul", us: "America/New_York" };
const TOSS = ["toss_kr", "toss_us"];
interface FloorLane { active?: boolean; phase?: Phase; auction?: boolean; ticks?: Tick[]; vi?: boolean; error?: string;
  queues?: { inQueue: number; outQueue: number } | null; limit?: { near: "upper" | "lower" | null } | null; warnings?: unknown[] }

const PULSE_MS = 30_000;
const QUOTE_MS = 20_000;
const HOLD_MS = 60_000;
/** 체결 반응은 1초에 이만큼까지 — 코인은 초당 수십 번 튄다. */
const POP_GAP_MS = 250;

/** 미니의 「▶」 → 큰 공장으로 가서 바로 다시 보기. 컴포넌트가 바뀌므로 모듈에 잠깐 들고 간다. */
/** 다시 보기 속도 — 1배는 1분을 0.25초에(정규장 390분 ≈ 100초). */
/** 알림 띠 — 확인한 알림(종목마다 마지막 시각)과, 새로 띄울 만큼 최근인지. */
const ALERT_SEEN_KEY = "factory.alertSeen";
const ALERT_FRESH_MS = 24 * 3600_000;
const hhmm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const REPLAY_STEP_MS = 250;
const SPEEDS = [1, 4, 16];
/** 대량 체결: 직전 갱신 사이 거래량 증가가 평소 증가의 이 배수 이상. */
const BIG_TRADE = 6;

interface Props {
  provider: string;
  symbol: string;
  /** 차트가 받는 실시간 마지막 값. 바뀔 때마다 무대가 반응한다. */
  price: number | null;
  /** 차트의 진행 중인 봉 거래량. 한 번에 크게 늘면 "대량 체결" 반응. */
  volume?: number | null;
  variant: "full" | "mini";
  onBig?: () => void;
  onClose?: () => void;
  /** 견학 도감에서 다른 종목을 누르면 — 차트 화면의 종목 고르기(`selectSymbol`)로. */
  onPick?: (provider: string, symbol: string) => void;
}

export default function SoloFactory({ provider, symbol, price, volume = null, variant, onBig, onClose, onPick }: Props) {
  const visible = useVisible();
  // 폰에서 미니는 접힌 한 줄로 시작한다 — 펼치면 차트의 절반을 덮는다(390px 화면에서 실제로 그랬다).
  const [folded, setFolded] = useState(() => variant === "mini" && window.matchMedia("(max-width: 600px)").matches);
  const [pulse, setPulse] = useState<FactoryPulse | null>(null);
  const [quote, setQuote] = useState<FactoryQuote | null>(null);
  const [held, setHeld] = useState<{ shares: number; from: "토스 계좌" | "보유 기록" } | null>(null);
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
  // 창밖 = 그 종목이 상장된 시장 지수(코스피·코스닥·나스닥…). 지수는 천천히 변하니 1분마다.
  const [outside, setOutside] = useState<FactoryOutside | null>(null);
  useEffect(() => {
    setOutside(null);
    if (!visible) return;
    let alive = true;
    const pull = () => factory.outside([item], []).then((r) => alive && setOutside(r)).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, 60_000);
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
      // 토스 계좌가 먼저다(실제로 가진 것, 27단계에 게임 지갑을 걷었다). 토스 밖 종목(코인 등)은 손으로 적은 장부. 둘 다 없으면 "구경 중" — 상자 없는 라인.
      const [acct, p] = await Promise.all([
        factory.account<{ available: boolean; items?: Array<{ provider: string; symbol: string; quantity: number }> }>().catch(() => null),
        ledger.list().catch(() => null)]);
      if (!alive) return;
      const toss = acct?.available ? acct.items?.find((h) => h.provider === provider && h.symbol === symbol && h.quantity > 0) : undefined;
      const real = p?.positions.find((x) => x.status === "open" && x.provider === provider && x.symbol === symbol);
      setHeld(toss ? { shares: toss.quantity, from: "토스 계좌" }
        : real ? { shares: real.sharesLeft >= 0 ? real.sharesLeft : real.shares, from: "보유 기록" } : null);
    };
    pull();
    const id = window.setInterval(pull, HOLD_MS);
    return () => { alive = false; window.clearInterval(id); };
  }, [provider, symbol, visible]);

  // 방치형 부품(⚙)·자리 비운 사이 알림은 20단계에서 접었다(사용자: "일단 접고 새로") — 옛 공장째 지웠다(git 태그 `old-factory`).

  // 체결 반응 — 값이 바뀔 때마다 ▲/▼ 하나. 숫자가 아니라 "뭔가 일어났다" 는 느낌만.
  const [pops, setPops] = useState<Array<{ id: number; up: boolean; x: number; big?: boolean }>>([]);
  const lastPop = useRef(0);
  // 토스가 아닌 종목은 차트 값의 오르내림이 벨트 위 상자가 된다(오름 = 입고, 내림 = 출고 — 추정).
  const [chartTicks, setChartTicks] = useState<Tick[]>([]);
  const addPop = (up: boolean, big = false) => {
    const now = Date.now();
    setChartTicks((old) => [...old.slice(-29), { at: now, price: 0, size: big ? 2 : 1, side: up ? "up" : "down" }]);
    if (!big && now - lastPop.current < POP_GAP_MS) return;
    lastPop.current = now;
    const pop = { id: now + Math.random(), up, big, x: big ? 50 : 30 + Math.random() * 80 };
    setPops((old) => [...old.slice(-5), pop]);
    window.setTimeout(() => setPops((old) => old.filter((p) => p.id !== pop.id)), big ? 1800 : 1200);
  };

  // 지난 장 다시 보기 — 분마다 그때의 공장. 도는 동안은 실시간 대신 그 분이 그림을 맡는다.
  const [replay, setReplay] = useState<{ data: FactoryReplay; i: number; speed: number; playing: boolean } | null>(null);
  const [replayNote, setReplayNote] = useState<string | null>(null);
  const startReplay = async (at?: number) => {
    setReplayNote("지난 1분봉을 받는 중…");
    try {
      const data = await factory.replay(provider, symbol);
      const f = data.frames;
      if (!f.length) { setReplayNote("다시 볼 봉이 없어요."); return; }
      // 보고서의 "제일 붐빈 때" 에서 왔으면 그 10분 앞부터. 받은 구간 밖이면 처음부터 틀고 그렇다고 말한다.
      const k = at === undefined ? 0 : f.findIndex((x) => x.at >= at);
      const inside = at === undefined || (k >= 0 && at >= f[0].at);
      setReplayNote(inside ? null : `${clock(at!)}은 다시 볼 수 있는 구간(${clock(f[0].at)}~${clock(f[f.length - 1].at)}) 밖이라 처음부터 틀어요.`);
      setReplay({ data, i: inside ? Math.max(0, k - 10) : 0, speed: 4, playing: true });
    } catch { setReplayNote("1분봉을 받지 못했어요. 잠시 뒤 다시 눌러 주세요."); }
  };
  useEffect(() => {
    setReplay(null); setReplayNote(null);
    // 예약은 그 종목이 맞을 때만 꺼낸다 — 차트가 해시의 종목으로 바뀌기 전에 꺼내면 엉뚱한 종목을 튼다.
    const want = variant === "full" ? takeReplay(provider, symbol) : null;
    if (want) void startReplay(want.at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, symbol]);
  const playing = replay?.playing ?? false;
  const speed = replay?.speed ?? 1;
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setReplay((r) => {
      if (!r) return r;
      const i = r.i + 1;
      if (i >= r.data.frames.length) return { ...r, playing: false };
      return { ...r, i };
    }), REPLAY_STEP_MS / speed);
    return () => window.clearInterval(id);
  }, [playing, speed]);
  const frame = replay ? replay.data.frames[replay.i] : null;
  const prevFrame = replay && replay.i > 0 ? replay.data.frames[replay.i - 1] : null;
  useEffect(() => {
    if (!frame || !prevFrame || frame.price === prevFrame.price) return;
    addPop(frame.price > prevFrame.price, (frame.rvol ?? 0) >= 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame?.at]);

  const lastPrice = useRef<number | null>(null);
  useEffect(() => {
    const prev = lastPrice.current;
    lastPrice.current = price;
    if (replay || price === null || prev === null || price === prev) return;
    addPop(price > prev);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [price]);

  // 대량 체결 — 진행 중인 봉의 거래량이 한 번에 평소보다 크게 늘면 무대가 흔들리고 "대량 체결!".
  // 새 봉이 시작되면(거래량이 줄면) 기준만 다시 잡는다.
  const lastVol = useRef<number | null>(null);
  const usualStep = useRef<{ avg: number; n: number }>({ avg: 0, n: 0 });
  // 흔들림은 속성으로만 켜고 끈다 — `key` 로 다시 그리면 캔버스가 새로 생겨 그리기 고리가 끊긴다.
  const [shaking, setShaking] = useState(false);
  const setBurst = (_: number) => { setShaking(true); window.setTimeout(() => setShaking(false), 650); };
  useEffect(() => {
    const prev = lastVol.current;
    lastVol.current = volume;
    if (replay || volume === null || prev === null || volume <= prev) return;
    const step = volume - prev, u = usualStep.current;
    if (u.n >= 10 && u.avg > 0 && step >= BIG_TRADE * u.avg) {
      addPop(true, true);
      setBurst(Date.now());
    }
    u.avg = u.n === 0 ? step : u.avg * 0.9 + step * 0.1;
    u.n += 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volume]);

  // 내가 걸어 둔 가격 알림이 닿았다 — 서버가 맥박에 실어 보낸다(`pulse.alert_events`). 하루 지난 것은 새로 안 띄운다.
  // 확인한 것은 종목마다 기억한다. 문장은 알림이 쓴 그대로(명령형은 알림 쪽에서 이미 막는다).
  const [alertSeen, setAlertSeen] = useState<Record<string, number>>(() => {
    try { return JSON.parse(localStorage.getItem(ALERT_SEEN_KEY) ?? "{}"); } catch { return {}; }
  });
  const alertKey = `${provider}:${symbol}`;
  const lastAlert = (pulse?.events ?? []).filter((e) => e.kind === "alert").sort((a, b) => b.at - a.at)[0];
  const freshAlert = lastAlert && lastAlert.at > (alertSeen[alertKey] ?? 0) && Date.now() - lastAlert.at < ALERT_FRESH_MS
    ? lastAlert : null;
  const ackAlert = () => {
    if (!freshAlert) return;
    const next = { ...alertSeen, [alertKey]: freshAlert.at };
    setAlertSeen(next);
    localStorage.setItem(ALERT_SEEN_KEY, JSON.stringify(next));
  };
  const changePct = quote?.price != null && quote.prevClose ? (quote.price / quote.prevClose - 1) * 100 : null;
  const market = quote?.market ?? null;
  const label = quote?.name ?? quote?.ticker ?? symbol;
  const outdoor = outsideOf(outside, [{ provider, symbol, value: 1 }], market);
  // 토스 종목은 공장 바닥 시세(실제 체결·호가 줄·상하한가·VI·유의) — 큰 센터와 같은 `/floor`.
  const [floorLane, setFloorLane] = useState<FloorLane | null>(null);
  useEffect(() => {
    setFloorLane(null);
    if (!visible || !TOSS.includes(provider)) return;
    let alive = true;
    const pull = () => factory.floor<{ lanes: FloorLane[] }>([item])
      .then((r) => alive && setFloorLane(r.lanes[0] && !r.lanes[0].error ? r.lanes[0] : null)).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, 3_000);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, symbol, visible]);
  // 다시 보기 중에는 그 분의 오르내림이 상자가 된다.
  const replayTicks = useMemo<Tick[]>(() => (frame && prevFrame && frame.price !== prevFrame.price
    ? [{ at: frame.at, price: frame.price, size: (frame.rvol ?? 0) >= 4 ? 2 : 1, side: frame.price > prevFrame.price ? "up" : "down" }] : []),
  [frame, prevFrame]);
  const zone = ZONE[market ?? ""] ?? "Asia/Seoul";
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(new Date()));
  const f = frame ? null : floorLane;
  const lineOpen = frame ? true : f ? !!f.active : !!pulse?.open && !pulse.error;
  const ticks = frame ? replayTicks : f?.ticks?.length ? f.ticks : chartTicks;
  const traced = (f?.ticks ?? []).filter((t) => t.price != null).map((t) => t.price as number);
  const world: PlantState = {
    // 창밖은 이 종목이 아니라 시장 전체(15단계).
    weather: outdoor?.weather ?? null,
    night: !frame && (hour < 7 || hour >= 18),
    vault: { krw: 0, usd: 0 }, total: null,
    dark: !lineOpen && !f?.auction,
    lines: [{
      key: `${provider}:${symbol}`,
      open: lineOpen, auction: !!f?.auction,
      workers: frame ? frame.workers : pulse?.workers || (f?.active ? 2 : 0),
      alarm: frame ? frame.alarm : !!pulse?.alarm || (!!freshAlert && !frame),
      ticks, near: f?.limit?.near ?? null, vi: !!f?.vi, warned: !!f?.warnings?.length,
      trace: traced.length >= 2 ? traced.slice(-24) : (pulse?.minutes ?? []).slice(-24),
      day: changePct == null ? null : changePct / 100,
      // 산 값은 여기서 모른다(토스 계좌·장부마다 다르다) — 가졌으면 원금선만, 안 가졌으면 더미 없이 구경.
      worth: null, watch: !held,
    }],
  };

  // 정수 배율로만(픽셀이 안 번지게). 미니는 1배 고정, 큰 화면은 칸 폭·창 높이에 맞춰 2~4배.
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(variant === "mini" ? 1 : 2);
  useEffect(() => {
    if (variant === "mini" || !box.current) return;
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width - 24;
      setScale(Math.max(1, Math.min(3, Math.floor(w / CROP.w), Math.floor((window.innerHeight * 0.85) / CROP.h))));
    });
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [variant]);
  /** 무대 위 글자 자리(잘라 본 칸의 비율). */
  const pos = (x: number, y: number, w?: number) => ({ left: `${x}%`, top: `${y}%`, width: w ? `${w}%` : undefined });
  const qty = held ? qtyWords({ shares: held.shares, market }) : "보유 없음";
  const words = pulse ? liveWords(pulse) : ["1분봉을 받는 중…"];
  // 다시 보기 버튼 이름 — 무엇을 다시 트는지 미리 밝힌다.
  const replayWord = market === "crypto" ? "최근 6시간 다시 보기" : pulse?.open ? "오늘 장 처음부터 다시 보기" : "지난 장 다시 보기";
  const clock = (ms: number) => {
    const d = new Date(ms);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  // 정규장이 닫혀도 장 밖(애프터·프리·NXT)에 실제 체결이 나면 라인이 돈다 — 글도 그림과 같은 근거(floor.active)를 본다.
  const offHours = !frame && !!f?.active && !!pulse && !pulse.open;
  const summary = pulse?.error ? "1분봉 없음" : !pulse ? "…" : offHours ? "정규장 밖 체결 중" : !pulse.open ? "휴무"
    : `활발도 ${pulse.workers}/5 · ${pulse.flow === "in" ? "매수 우세" : pulse.flow === "out" ? "매도 우세" : "비슷"}`;

  return (
    <div className={`factory solo solo-${variant}`} ref={box}>
      {variant === "mini" && (
        <div className="solo-head" data-alarm={pulse?.alarm ? "true" : "false"} data-alert={freshAlert ? "true" : "false"}>
          <span className="name">{freshAlert && <span aria-hidden="true">🔔 </span>}{label}</span>
          <span className="dim">{summary}</span>
          <button onClick={() => setFolded((v) => !v)} aria-expanded={!folded} title={folded ? "공장 펼치기" : "한 줄로 접기"}>
            {folded ? "▴" : "▾"}</button>
          {onBig && pulse && !pulse.open && (
            <button onClick={() => { queueReplay({ provider, symbol }); onBig(); }} title="지난 장을 큰 공장에서 다시 보기" aria-label="지난 장 다시 보기">▶</button>
          )}
          {onBig && <button onClick={onBig} title="공장 화면으로 크게">크게</button>}
          {onClose && <button onClick={onClose} aria-label="미니 공장 닫기">×</button>}
        </div>
      )}
      {freshAlert && (
        <div className="solo-alert" role="status">
          <span>🔔 <b>{freshAlert.title}</b> · {hhmm(freshAlert.at)}{freshAlert.note && variant === "full" ? ` — ${freshAlert.note}` : ""}</span>
          <button onClick={ackAlert}>확인</button>
        </div>
      )}
      <div className="stage" hidden={folded} data-burst={shaking ? "true" : "false"} data-scale={Math.min(scale, 4)}>
        <LineStage state={world} zoom={scale}
                   label={`${label} 공장 — ${qty}. ${words.join(" ")}${outdoor?.weather ? ` 시장 전체는 ${outsideWords(outdoor)}.` : ""}`}>
        <div className="lab line solo-plate" data-zoom={2} style={pos(1, PLATE_TOP, 98)}>
          <span className="head">
            <span className="name">{label}</span>
            {frame ? <span className="dim replay-clock">다시 보기 {clock(frame.at)}</span> : <span className="dim">오늘 <i className={changePct === null ? undefined : changePct >= 0 ? "up" : "down"}>
              {changePct === null ? "—" : `${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%`}</i></span>}
          </span>
          <span><b className="qty">{held ? qty : "미보유"}</b>{held ? ` · ${held.from}` : " · 보유 없음"}</span>
        </div>
        {pulse && !pulse.open && !frame && !lineOpen && !f?.auction && (
          <span className="lab shut" data-zoom={2} style={pos(4, 34, 92)}>
            휴무 · {closedWords(pulse.nextOpen, pulse.holiday).replace("장이 닫혀 있어요 · ", "")}
          </span>
        )}
        {pops.map((p) => (
          <span key={p.id} className="pop" data-up={p.up} data-big={p.big ? "true" : "false"} style={pos(30 + (p.x / 110) * 55, 64)}>
            {p.big ? "큰 체결" : p.up ? "▲" : "▼"}</span>
        ))}
        </LineStage>
      </div>
      {variant === "full" && replay && frame && (
        <div className="replay-bar" role="group" aria-label="다시 보기">
          <span className="replay-clock">{replay.data.session === "recent" ? "최근 6시간" : "지난 장"} · {clock(frame.at)}</span>
          <span className="replay-track"><span style={{ width: `${((replay.i + 1) / replay.data.frames.length) * 100}%` }} /></span>
          <button onClick={() => setReplay((r) => r && (r.i >= r.data.frames.length - 1
            ? { ...r, i: 0, playing: true } : { ...r, playing: !r.playing }))}>
            {replay.playing ? "멈춤" : replay.i >= replay.data.frames.length - 1 ? "처음부터" : "재생"}</button>
          {SPEEDS.map((k) => (
            <button key={k} data-active={replay.speed === k} onClick={() => setReplay((r) => r && { ...r, speed: k })}>{k}×</button>
          ))}
          <button onClick={() => setReplay(null)}>지금으로</button>
        </div>
      )}
      {variant === "full" && (
        <div className="solo-words card">
          <h3>{label} — {frame ? `다시 보기 ${clock(frame.at)}` : "지금"}</h3>
          {frame ? (
            <p title="거래 활발도 = 최근 15분 1분봉 거래량 평균 ÷ 그 앞 1분봉 거래량의 중앙값 → 0.5배 미만 1 · 0.9 미만 2 · 1.6 미만 3 · 3 미만 4 · 그 이상 5">거래 활발도 {frame.workers}/5 · {frame.flow === "in" ? "매수 우세" : frame.flow === "out" ? "매도 우세" : "매수·매도 비슷"}
              {frame.change15 !== null && ` · 그 15분 ${frame.change15 >= 0 ? "+" : ""}${frame.change15.toFixed(2)}%`}{frame.alarm && " · 급변동"} (추정)</p>
          ) : words.map((t) => <p key={t}>{t}</p>)}
          {outdoor?.weather && !frame && <p className="dim outside-words">시장 전체 — {outsideWords(outdoor)} · 토스 기준.</p>}
          {!replay && <button className="replay-start" onClick={() => void startReplay()}>▶ {replayWord}</button>}
          {replayNote && <p className="dim">{replayNote}</p>}
          {held && <p className="dim">{qty} ({held.from}) — {crateWords({ shares: held.shares, market })}</p>}
          {!held && <p className="dim">보유하지 않은 종목이라 시세만 보여 줘요.</p>}
          <p className="dim">체결마다 ▲·▼로 보여 줘요. 매수·매도 우세는 1분봉으로 추정한 값이에요.</p>
          <a href="#factory">내 공장 전체 보기 →</a>
        </div>
      )}
      {variant === "full" && <Journal provider={provider} symbol={symbol} />}
      {variant === "full" && <Visits provider={provider} symbol={symbol} onPick={onPick} />}
    </div>
  );
}
