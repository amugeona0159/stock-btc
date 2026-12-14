/** 도트 세상 화면 — 국내공장·해외공장(물류센터). 장면은 `CenterScene`, 여기는 자료를 모아 넘기고 글자를 얹는다.
 *
 *  자료: 게임 지갑(가진 종목 = 레인) · 맥박(`/pulse`: 작업자·입출고·경광등) · 창밖(`/outside`: 날씨) · 시세(이름·오늘 %).
 *  탭이 안 보이면 묻지 않는다(`useVisible`). 서버 오류 글을 그대로 내지 않는다. 명령형 문장을 쓰지 않는다. */
import Phaser from "phaser";
import { useEffect, useMemo, useRef, useState } from "react";

import { factory } from "../api";
import type { FactoryOutside, FactoryPulse, FactoryQuote, GameWallet } from "../types";
import { closedWords, liveWords, outsideWords, qtyWords, useVisible } from "../factory/words";
import { CenterScene, type Phase, type Tick, type WorldState } from "./CenterScene";
import { LANE_W, T, type Floor } from "./layout";
import { Board, carriersOf, words as flowWords, type BoardView } from "./Board";
import { Dock, Trade } from "./Dock";
import { Talk, type TalkView } from "./Talk";
import type { SpotKind } from "./boss";
import "./world.css";

type Market = "kr" | "us";
const SITE: Record<Market, { provider: string; name: string; zone: string }> = {
  kr: { provider: "toss_kr", name: "국내공장", zone: "Asia/Seoul" },
  us: { provider: "toss_us", name: "해외공장", zone: "America/New_York" },
};
const SITE_KEY = "world.site";
/** 근무 단계 → 사람 말. 명령하지 않고 지금 무엇이 일어나는지만. */
export const PHASE_WORDS: Record<Phase, string> = {
  pre: "프리마켓 — 야간조, 거래가 난 레인만 움직인다",
  open_auction: "시가 단일가 — 아침 조회, 주문은 쌓이고 벨트는 멈췄다",
  regular: "정규장 — 전 레인 가동",
  close_auction: "종가 단일가 — 마감 종, 벨트가 멈췄다",
  after: "애프터마켓 — 거래가 난 레인만 소수 인원",
  day: "데이마켓(토스 주간거래) — 거래가 난 레인만 움직인다",
  closed: "장이 닫혔다 — 소등, 경비 순찰",
  holiday: "오늘은 휴장일 — 정문에 휴무",
};
interface FloorLane {
  provider: string; symbol: string; phase?: Phase; active?: boolean; auction?: boolean; ticks?: Tick[];
  queues?: { bid?: number; ask?: number; inQueue: number; outQueue: number } | null; limit?: { near: "upper" | "lower" | null } | null;
  warnings?: Array<{ code: string; name: string | null }>; vi?: boolean; error?: string;
}
interface FloorView { lanes: FloorLane[]; phases: Record<string, { phase: Phase; next: { phase: Phase; at: number } | null }> }
const stampOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const MAX_LANES = 8;
const CARRIER_NAME = { foreigner: "외국인", institution: "기관", individual: "개인" } as const;
const big = (n: number) => (n >= 10_000 ? `${(n / 10_000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만` : n.toLocaleString("ko-KR"));
interface TalkAt { kind: SpotKind; lane: number | null; place: "top" | "bottom" }

function localHour(zone: string): number {
  return Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(new Date()));
}
const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;

/** 주기 요청 한 벌 — 안 보이면 멈춘다. */
function usePoll<T>(fn: (() => Promise<T>) | null, ms: number, deps: unknown[]): [T | null, (v: T) => void, boolean] {
  const visible = useVisible();
  const [v, setV] = useState<T | null>(null);
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (!visible || !fn) return;
    let alive = true;
    const pull = () => fn().then((r) => { if (alive) { setV(r); setDown(false); } }).catch(() => alive && setDown(true));
    pull();
    const id = window.setInterval(pull, ms);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, ...deps]);
  return [v, setV, down];
}

/** 레인에 붙는 한 줄 — 비상 정지·만차·유의사항. 일어난 일만 적는다. */
function laneNote(f: FloorLane | undefined) {
  if (!f) return null;
  const bits: string[] = [];
  if (f.vi) bits.push("VI 발동 — 라인 일시 정지");
  if (f.limit?.near === "upper") bits.push("상한가 근처 — 입고 도크 만차");
  if (f.limit?.near === "lower") bits.push("하한가 근처 — 출고 도크 막힘");
  const names = (f.warnings ?? []).map((w) => w.name ?? w.code);
  if (names.length) bits.push(`유의: ${names.join("·")}`);
  return bits.length ? <span className="note" data-note>{bits.join(" · ")}</span> : null;
}

export default function WorldView() {
  const [site, setSite] = useState<Market>(() => (localStorage.getItem(SITE_KEY) === "us" ? "us" : "kr"));
  useEffect(() => { try { localStorage.setItem(SITE_KEY, site); } catch { /* 무시 */ } }, [site]);
  const provider = SITE[site].provider;

  const [wallet, setWallet, down] = usePoll<GameWallet>(() => factory.wallet(), 20_000, []);
  const held = useMemo(() => (wallet?.holdings ?? [])
    .filter((h) => h.provider === provider && h.shares > 0).slice(0, MAX_LANES), [wallet, provider]);
  const items = useMemo(() => held.map((h) => ({ provider: h.provider, symbol: h.symbol })), [held]);
  const sig = items.map((i) => i.symbol).join(",");
  const [pulse] = usePoll<{ pulse: FactoryPulse[] }>(items.length ? () => factory.pulse(items) : null, 30_000, [sig]);
  const [quotes] = usePoll<{ quotes: FactoryQuote[] }>(items.length ? () => factory.quotes(items) : null, 20_000, [sig]);
  // 바닥(체결·호가·상하한가·유의사항·근무 단계) — 3초. 빈 공장이어도 근무 단계는 받는다(대표 종목 없이 phase 만).
  const [floorView] = usePoll<FloorView>(() => (items.length
    ? factory.floor<FloorView>(items)
    : factory.phase<{ phases: FloorView["phases"] }>([site]).then((p) => ({ lanes: [], phases: p.phases }))), 3_000, [sig, site]);
  // 사무동 게시판 — 투자자별 매매는 하루 한 번 확정·장중 잠정이 몇 분 단위라 1분이면 넉넉하다.
  const [board] = usePoll<BoardView>(() => factory.board<BoardView>(site === "kr" ? items : [], site === "us"), 60_000, [sig, site]);
  const [outside] = usePoll<FactoryOutside>(() => factory.outside(items, [site]), 60_000, [sig, site]);
  // 산 게 없어도 장이 열렸는지는 안다 — 시장 대표 종목 하나의 맥박이 아니라 지역 기본 지수 줄의 `open` 을 쓴다.
  const index = outside ? outside.indexes[
    (items[0] && outside.items[`${items[0].provider}:${items[0].symbol}`]?.index) || outside.defaults[site]] : undefined;

  const night = (() => { const h = localHour(SITE[site].zone); return h < 7 || h >= 18; })();
  const state: WorldState = useMemo(() => ({
    weather: index?.weather ?? null,
    night, site, holiday: floorView?.phases[site]?.phase === "holiday",
    lanes: held.map((h) => {
      const p = pulse?.pulse.find((x) => x.symbol === h.symbol);
      const f = floorView?.lanes.find((x) => x.symbol === h.symbol && !x.error);
      return {
        key: `${h.provider}:${h.symbol}`, shares: h.shares,
        // 바닥 자료가 있으면 그 판정(장 밖 근무는 실제 체결이 있어야 가동), 없으면 맥박(정규장)으로.
        open: f ? !!f.active : !!p?.open,
        phase: f?.phase, auction: !!f?.auction,
        workers: p?.workers || (f?.active ? 2 : 0), flow: p?.flow ?? "even", alarm: !!p?.alarm,
        ticks: f?.ticks, queue: f?.queues ? { in: f.queues.inQueue, out: f.queues.outQueue } : null,
        near: f?.limit?.near ?? null, vi: !!f?.vi, warned: !!f?.warnings?.length,
        ...(() => { const c = carriersOf(board?.flows.find((x) => x.symbol === h.symbol)); return { carrierIn: c.in, carrierOut: c.out }; })(),
      };
    }),
  }), [held, pulse, floorView, index, night, board, site]);
  const phase = floorView?.phases[site];

  // ── Phaser ──
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<CenterScene | null>(null);
  const [floor, setFloor] = useState<Floor | null>(null);
  const [cam, setCam] = useState({ x: 0, y: 0, zoom: 2 });
  const [talk, setTalk] = useState<TalkAt | null>(null);
  const held_keys = useRef<Record<string, boolean>>({});
  useEffect(() => {
    // 마운트마다 새 그릇 — 개발 모드가 이펙트를 두 번 돌릴 때 앞 게임의 캔버스가 늦게 지워져 둘이 겹치지 않게.
    const hostEl = host.current!;
    const el = document.createElement("div");
    hostEl.appendChild(el);
    const scene = new CenterScene();
    scene.enableBoss();
    sceneRef.current = scene;
    (window as unknown as { __world?: CenterScene }).__world = scene;     // 검사(worldcheck)가 장면 상태를 읽는다
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: el, pixelArt: true, backgroundColor: "#15131b",
      width: hostEl.clientWidth || 360, height: 400, scene: [scene], banner: false,
      scale: { mode: Phaser.Scale.NONE },
    });
    const fit = () => {
      const F = scene.floorPlan();
      const w = hostEl.parentElement?.parentElement?.clientWidth || 360;   // 무대 바깥 폭(무대는 캔버스만큼 줄어든다)
      // 정수 배율만(docs/WORLD.md). 넓은 화면은 센터 전체가 들어가는 가장 큰 배율, 폰은 2배로 키우고 끌어서 본다.
      const room = Math.round(window.innerHeight * 0.85);
      const zoom = w < 700 ? 2 : Math.max(1, Math.min(4, Math.floor(w / F.W), Math.floor(room / F.H)));
      const h = Math.min(F.H * zoom, room);
      game.scale.resize(Math.min(w, F.W * zoom), h);
      const cm = scene.cameras?.main;
      if (cm) {
        cm.setZoom(zoom);
        cm.setBounds(0, 0, Math.max(F.W, w / zoom), F.H);
        // 센터가 다 들어가면 가운데, 안 들어가면(폰) 첫 레인의 이름표가 보이게 위·왼쪽부터 — 나머지는 끌어서 본다.
        const vw = Math.min(w, F.W * zoom) / zoom, vh = h / zoom;
        const lane0 = F.lanes[0];
        cm.centerOn(vw >= F.W ? F.W / 2 : Math.min(F.W - vw / 2, Math.max(vw / 2, lane0.x + 3 * 16)),
                    vh >= F.H ? F.H / 2 : vh / 2);

      }
    };
    const ro = new ResizeObserver(fit);
    ro.observe(hostEl);
    const onCam = () => { const cm = scene.cameras.main; setCam({ x: cm.worldView.x, y: cm.worldView.y, zoom: cm.zoom }); };
    game.events.once("ready", () => {
      scene.events.on("camera", onCam);
      scene.events.on("built", (F: Floor) => { setFloor(F); fit(); });
      scene.events.on("talk", (e: { kind: SpotKind; lane: number | null; y: number }) =>
        setTalk({ kind: e.kind, lane: e.lane, place: e.y > scene.floorPlan().H * 0.5 ? "top" : "bottom" }));
      scene.events.on("hush", () => setTalk(null));
    });
    return () => { ro.disconnect(); game.destroy(true); el.remove(); sceneRef.current = null; };
  }, []);
  // 내 게임 체결 → 그 레인에 내 색 트럭(레인이 새로 생겼으면 장면이 다시 지어진 뒤에 보낸다).
  const truckRef = useRef<{ symbol: string; side: "buy" | "sell" } | null>(null);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.setWorld(state);
    const t = truckRef.current;
    if (t) {
      truckRef.current = null;
      const i = held.findIndex((h) => h.symbol === t.symbol);
      // 다 팔아 레인이 사라졌으면 트럭을 보낼 레인도 없다.
      if (i >= 0) scene.myTruck(i, t.side);
    }
  }, [state, held]);
  const onTraded = (w: GameWallet, pair: { symbol: string }, side: "buy" | "sell") => {
    truckRef.current = { symbol: pair.symbol, side };
    setWallet(w);
  };
  const onFocus = (pair: { symbol: string }) => {
    const i = held.findIndex((h) => h.symbol === pair.symbol);
    if (i >= 0) sceneRef.current?.focus(i);
  };

  const nameOf = (sym: string) => quotes?.quotes.find((q) => q.symbol === sym);
  // ── 사장이 말을 건 자리 → 대화. 일어난 일만, 명령형 없이. ──
  const talkView = ((): TalkView | null => {
    if (!talk) return null;
    const i = talk.lane ?? -1;
    const h = i >= 0 ? held[i] : undefined;
    const q = h && nameOf(h.symbol);
    const name = h ? q?.name ?? h.name ?? h.symbol : "";
    const f = h ? floorView?.lanes.find((x) => x.symbol === h.symbol && !x.error) : undefined;
    const p = h ? pulse?.pulse.find((x) => x.symbol === h.symbol) : undefined;
    const row = h ? board?.flows.find((x) => x.symbol === h.symbol && !x.error) : undefined;
    const ph = phase?.phase;
    if (talk.kind === "office") {
      const hasBoard = site === "us" ? !!board?.fx : !!board?.flows.some((r) => !r.error && (r.day || r.today));
      const lines = [index ? `바깥 날씨는 ${outsideWords(index)}.` : "지수를 아직 못 받았다."];
      if (ph) lines.push(`지금은 ${PHASE_WORDS[ph]}.`);
      if (site === "us" && board?.fx) lines.push(`달러는 ${board.fx.rate.toLocaleString("ko-KR")}원${board.fx.change === "up" ? " ▲" : board.fx.change === "down" ? " ▼" : ""} — 해외공장 짐값을 원화로 셀 때의 값이다.`);
      if (site === "kr" && board?.flows.some((r) => r.day)) lines.push("벽 게시판에 레인마다 외국인·기관·개인이 실어 오고 간 양을 붙여 뒀다.");
      return { who: "관제 요원", face: { sheet: "worker", frame: "down0" }, lines,
        extra: hasBoard ? <button onClick={() => document.querySelector(".world-board")?.scrollIntoView({ behavior: "smooth", block: "center" })}>게시판 보기</button> : undefined };
    }
    if (talk.kind === "booth") {
      const lines: string[] = [];
      if (ph) lines.push(`지금은 ${PHASE_WORDS[ph]}.`);
      else lines.push("장 운영 시간을 받는 중이다.");
      if (phase?.next) lines.push(`다음은 ${PHASE_WORDS[phase.next.phase].split(" — ")[0]} — ${stampOf(phase.next.at)}부터.`);
      if (ph === "holiday") lines.push("휴장일이라 정문에 진입 금지 표지를 세워 뒀다.");
      lines.push(`${SITE[site].name} 시계는 ${SITE[site].zone === "Asia/Seoul" ? "서울" : "뉴욕"} 시각을 따른다.`);
      return { who: "경비원", face: { sheet: "guard", frame: "down0" }, lines };
    }
    if (!h) {
      return { who: "반장", face: { sheet: "worker", frame: "down0" },
        lines: ["아직 빈 레인이다 — 종목을 사면 이 자리에 라인이 생긴다.", "아래 도크의 「사기」에서 토스 종목을 찾을 수 있다."] };
    }
    const c = q?.price != null && q.prevClose ? (q.price / q.prevClose - 1) * 100 : null;
    if (talk.kind === "lane") {
      const lines: string[] = [];
      if (f?.vi) lines.push("VI가 걸려 라인을 잠시 세웠다 — 2분 동안 단일가로 주문을 모은 뒤 다시 돈다.");
      if (f?.auction) lines.push("단일가 시간이라 주문만 모으고 벨트는 세워 뒀다.");
      if (f?.limit?.near === "upper") lines.push("상한가 근처라 입고 도크가 만차다 — 사려는 주문은 쌓이는데 받을 물건이 없다.");
      if (f?.limit?.near === "lower") lines.push("하한가 근처라 출고 도크가 막혔다 — 팔려는 주문이 줄을 섰다.");
      if (p && !p.error && p.open) lines.push(...liveWords(p).slice(0, 2));
      else if (state.lanes[i] && !state.lanes[i].open && !f?.auction) lines.push(p ? `셔터를 내렸다 — ${closedWords(p.nextOpen, p.holiday)}.` : "셔터를 내렸다.");
      const ticks = f?.ticks ?? [];
      if (ticks.length) {
        const up = ticks.filter((t) => t.side === "up").length, dn = ticks.filter((t) => t.side === "down").length;
        lines.push(`방금 체결 ${ticks.length}건 — 오른 체결 ${up} · 내린 체결 ${dn}(벨트에 입고·출고로 올렸다, 추정).`);
      }
      const warn = (f?.warnings ?? []).map((w) => w.name ?? w.code);
      if (warn.length) lines.push(`유의사항이 붙었다: ${warn.join("·")} — 입구에 노란 테이프를 둘렀다.`);
      lines.push(`창고에는 ${qtyWords(h)}${c !== null ? ` — 오늘 ${c >= 0 ? "+" : ""}${c.toFixed(2)}%` : ""}.`);
      return { who: `반장 · ${name} 레인`, face: { sheet: "worker", frame: "down0" }, lines: lines.slice(0, 5) };
    }
    if (talk.kind === "queue") {
      const qs = f?.queues;
      const lines = qs && qs.bid != null && qs.ask != null && qs.bid + qs.ask > 0
        ? [`호가에 걸린 잔량 — 사려는 쪽 ${big(qs.bid)}주 · 팔려는 쪽 ${big(qs.ask)}주.`,
           `${qs.bid >= qs.ask ? "사려는 쪽이 더 두텁다" : "팔려는 쪽이 더 두텁다"}(${Math.round((Math.max(qs.bid, qs.ask) / (qs.bid + qs.ask)) * 100)}%) — 그쪽 도크 앞에 트럭을 세워 그렸다.`,
           "잔량은 언제든 빠질 수 있는 주문이라, 체결과는 다르다."]
        : ["호가 잔량을 아직 못 받았다."];
      return { who: `대기 트럭 기사 · ${name}`, face: { sheet: "worker", frame: "right0" }, lines };
    }
    // 입고·출고 도크 — 운송사(투자자)와 줄, 그리고 이 자리에서 바로 사고판다.
    const inbound = talk.kind === "in";
    const cr = carriersOf(row);
    const who = inbound ? cr.in : cr.out;
    const lines: string[] = [];
    if (site === "us") lines.push("해외공장은 투자자별 매매 자료가 없어 기본 트럭이 오간다.");
    else if (who && row?.day) lines.push(`${inbound ? "지난 거래일에 가장 많이 실어 온 쪽" : "지난 거래일에 가장 많이 실어 간 쪽"}은 ${CARRIER_NAME[who]}이다(${flowWords(row.day)}).`);
    else lines.push("투자자별 매매 자료가 아직 없다.");
    if (f?.limit?.near === (inbound ? "upper" : "lower")) lines.push(inbound ? "상한가 근처라 입고 도크가 만차다." : "하한가 근처라 출고 도크가 막혔다.");
    if (f?.queues) lines.push(`도로에 ${inbound ? "사려는" : "팔려는"} 쪽 트럭 ${inbound ? f.queues.inQueue : f.queues.outQueue}대(호가 잔량으로 그림).`);
    return { who: `${inbound ? "입고" : "출고"} 도크 · ${name}`, face: { sheet: "worker", frame: "carry_down0" }, lines,
      extra: <Trade pair={h} wallet={wallet} onTraded={onTraded} /> };
  })();
  const closeTalk = () => { sceneRef.current?.hush(); setTalk(null); };
  // 방향키·Enter — 캔버스에 초점이 있을 때만(입력창 글쓰기와 겹치지 않게).
  const onKey = (e: React.KeyboardEvent, down: boolean) => {
    const sc = sceneRef.current;
    if (!sc) return;
    const dir: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (dir[e.key]) {
      e.preventDefault();
      held_keys.current[e.key] = down;
      let x = 0, y = 0;
      for (const [k, v] of Object.entries(held_keys.current)) if (v) { x += dir[k][0]; y += dir[k][1]; }
      sc.setKeys(x, y);
    } else if (down && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      sc.interactNearest();
    }
  };

  const allClosed = state.lanes.length > 0 && state.lanes.every((l) => !l.open);
  const anyPulse = pulse?.pulse[0];

  return (
    <div className="world">
      <header className="world-top">
        <div className="world-sites" role="tablist" aria-label="공장">
          {(["kr", "us"] as const).map((m) => (
            <button key={m} role="tab" aria-selected={site === m} onClick={() => setSite(m)}>{SITE[m].name}</button>
          ))}
        </div>
        <p className="world-status" data-weather={index?.weather ?? "none"}>
          {index ? `바깥: ${outsideWords(index)}` : "바깥 날씨를 받는 중"}
          {" · "}
          {phase ? PHASE_WORDS[phase.phase] : held.length === 0 ? "가진 종목이 없어 레인이 비어 있다"
            : allClosed && anyPulse ? `셔터가 내려갔다 — ${closedWords(anyPulse.nextOpen, anyPulse.holiday)}`
            : `레인 ${held.length}개 가동`}
          {phase?.next && ` · 다음: ${PHASE_WORDS[phase.next.phase].split(" — ")[0]} ${stampOf(phase.next.at)}`}
          {held.length === 0 && " · 가진 종목이 없어 레인이 비어 있다"}
        </p>
      </header>
      {/* 서버 오류 글은 그대로 내지 않는다 — 끊겼다는 사실만 띠 하나로. 다시 이어지면 사라진다. */}
      {down && <p className="offline world-offline" role="status">서버와 끊겼다 — 다시 잇는 중이다. 그림은 마지막으로 받은 그대로다.</p>}
      <div className="world-stage">
        <div ref={host} className="world-canvas" tabIndex={0}
             aria-label="물류센터 — 누른 곳으로 사장이 걸어가고, 레인·도크·사무동·경비실·줄 선 트럭에 닿으면 말을 건다. 방향키로 걷고 Enter 로 말을 건다."
             onKeyDown={(e) => onKey(e, true)} onKeyUp={(e) => onKey(e, false)}
             onBlur={() => { held_keys.current = {}; sceneRef.current?.setKeys(0, 0); }} />
        {floor && (
          <div className="world-labels" style={{ transform: `translate(${-cam.x * cam.zoom}px, ${-cam.y * cam.zoom}px)` }}>
            {floor.lanes.map((l, i) => {
              const h = held[i];
              const q = h && nameOf(h.symbol);
              const c = q?.price != null && q.prevClose ? (q.price / q.prevClose - 1) * 100 : null;
              return (
                <div key={l.i} className="world-label" data-lane={i} data-open={state.lanes[i]?.open ?? false}
                     style={{ left: l.label.x * cam.zoom, top: l.label.y * cam.zoom, maxWidth: (LANE_W * T - 4) * cam.zoom }}>
                  {h ? (<>
                    <b>{q?.name ?? h.name ?? h.symbol}</b>
                    <span>{qtyWords(h)}{c !== null && <em className={c >= 0 ? "up" : "down"}> · 오늘 {pct(c)}</em>}</span>
                    {laneNote(floorView?.lanes.find((x) => x.symbol === h.symbol))}
                  </>) : <span>빈 레인 — 사면 라인이 생긴다</span>}
                </div>
              );
            })}
          </div>
        )}
        {talk && talkView && (
          <Talk view={talkView} talkKey={`${site}:${talk.kind}:${talk.lane ?? ""}`} place={talk.place} onClose={closeTalk} />
        )}
      </div>
      <Board site={site} board={board}
             names={Object.fromEntries(held.map((h) => [h.symbol, nameOf(h.symbol)?.name ?? h.name ?? h.symbol]))} />
      <Dock provider={provider} held={held} quotes={quotes?.quotes ?? []} wallet={wallet} onTraded={onTraded} onFocus={onFocus} />
      <p className="world-legend">
        상자 = 가진 수량(상자 하나 단위는 수량에 따라 1·10·100주) · 작업자 = 최근 15분 거래량 · 입고 트럭이 많으면 사는 쪽이, 출고 트럭이 많으면 파는 쪽이 급했다(추정)
        · 벨트 위 상자 하나 = 실제 체결 하나(오른 체결은 입고, 내린 체결은 출고로 추정) · 도로에 선 트럭 = 호가 잔량이 두터운 쪽
        · 마당 날씨 = 시장 지수(±0.5%). 누른 곳으로 사장(흰 안전모)이 걸어가고, 레인·도크·사무동·경비실·줄 선 트럭에 닿으면 그 자리 사람이 말을 건다. 끌면 화면이 옮겨진다.
      </p>
    </div>
  );
}
