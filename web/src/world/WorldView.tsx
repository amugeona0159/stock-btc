/** 도트 세상 화면 — 국내공장·해외공장(물류센터). 장면은 `CenterScene`, 여기는 자료를 모아 넘기고 글자를 얹는다.
 *
 *  자료: 게임 지갑(가진 종목 = 레인) · 맥박(`/pulse`: 작업자·입출고·경광등) · 창밖(`/outside`: 날씨) · 시세(이름·오늘 %).
 *  탭이 안 보이면 묻지 않는다(`useVisible`). 서버 오류 글을 그대로 내지 않는다. 명령형 문장을 쓰지 않는다. */
import Phaser from "phaser";
import { useEffect, useMemo, useRef, useState } from "react";

import { factory } from "../api";
import type { FactoryOutside, FactoryPulse, FactoryQuote, GameWallet } from "../types";
import { closedWords, outsideWords, qtyWords, useVisible } from "../factory/words";
import { CenterScene, type Phase, type Tick, type WorldState } from "./CenterScene";
import { LANE_W, T, type Floor } from "./layout";
import { Board, carriersOf, type BoardView } from "./Board";
import { Dock } from "./Dock";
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
  queues?: { inQueue: number; outQueue: number } | null; limit?: { near: "upper" | "lower" | null } | null;
  warnings?: Array<{ code: string; name: string | null }>; vi?: boolean; error?: string;
}
interface FloorView { lanes: FloorLane[]; phases: Record<string, { phase: Phase; next: { phase: Phase; at: number } | null }> }
const stampOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const MAX_LANES = 8;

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
  useEffect(() => {
    // 마운트마다 새 그릇 — 개발 모드가 이펙트를 두 번 돌릴 때 앞 게임의 캔버스가 늦게 지워져 둘이 겹치지 않게.
    const hostEl = host.current!;
    const el = document.createElement("div");
    hostEl.appendChild(el);
    const scene = new CenterScene();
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

  const allClosed = state.lanes.length > 0 && state.lanes.every((l) => !l.open);
  const anyPulse = pulse?.pulse[0];
  const nameOf = (sym: string) => quotes?.quotes.find((q) => q.symbol === sym);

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
        <div ref={host} className="world-canvas" />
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
      </div>
      <Board site={site} board={board}
             names={Object.fromEntries(held.map((h) => [h.symbol, nameOf(h.symbol)?.name ?? h.name ?? h.symbol]))} />
      <Dock provider={provider} held={held} quotes={quotes?.quotes ?? []} wallet={wallet} onTraded={onTraded} onFocus={onFocus} />
      <p className="world-legend">
        상자 = 가진 수량(상자 하나 단위는 수량에 따라 1·10·100주) · 작업자 = 최근 15분 거래량 · 입고 트럭이 많으면 사는 쪽이, 출고 트럭이 많으면 파는 쪽이 급했다(추정)
        · 벨트 위 상자 하나 = 실제 체결 하나(오른 체결은 입고, 내린 체결은 출고로 추정) · 도로에 선 트럭 = 호가 잔량이 두터운 쪽
        · 마당 날씨 = 시장 지수(±0.5%). 화면을 끌어 옮길 수 있다.
      </p>
    </div>
  );
}
