/** 도트 세상 화면 — 국내공장·해외공장(물류센터). 장면은 `CenterScene`, 여기는 자료를 모아 넘기고 글자를 얹는다.
 *
 *  자료: 게임 지갑(가진 종목 = 레인) · 맥박(`/pulse`: 작업자·입출고·경광등) · 창밖(`/outside`: 날씨) · 시세(이름·오늘 %).
 *  탭이 안 보이면 묻지 않는다(`useVisible`). 서버 오류 글을 그대로 내지 않는다. 명령형 문장을 쓰지 않는다. */
import Phaser from "phaser";
import { useEffect, useMemo, useRef, useState } from "react";

import { factory } from "../api";
import type { FactoryOutside, FactoryPulse, FactoryQuote, GameWallet } from "../types";
import { closedWords, outsideWords, qtyWords, useVisible } from "../factory/FactoryApp";
import { CenterScene, type WorldState } from "./CenterScene";
import type { Floor } from "./layout";
import "./world.css";

type Market = "kr" | "us";
const SITE: Record<Market, { provider: string; name: string; zone: string }> = {
  kr: { provider: "toss_kr", name: "국내공장", zone: "Asia/Seoul" },
  us: { provider: "toss_us", name: "해외공장", zone: "America/New_York" },
};
const SITE_KEY = "world.site";
const MAX_LANES = 8;

function localHour(zone: string): number {
  return Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(new Date()));
}
const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;

/** 주기 요청 한 벌 — 안 보이면 멈춘다. */
function usePoll<T>(fn: (() => Promise<T>) | null, ms: number, deps: unknown[]): T | null {
  const visible = useVisible();
  const [v, setV] = useState<T | null>(null);
  useEffect(() => {
    if (!visible || !fn) return;
    let alive = true;
    const pull = () => fn().then((r) => alive && setV(r)).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, ms);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, ...deps]);
  return v;
}

export default function WorldView() {
  const [site, setSite] = useState<Market>(() => (localStorage.getItem(SITE_KEY) === "us" ? "us" : "kr"));
  useEffect(() => { try { localStorage.setItem(SITE_KEY, site); } catch { /* 무시 */ } }, [site]);
  const provider = SITE[site].provider;

  const wallet = usePoll<GameWallet>(() => factory.wallet(), 20_000, []);
  const held = useMemo(() => (wallet?.holdings ?? [])
    .filter((h) => h.provider === provider && h.shares > 0).slice(0, MAX_LANES), [wallet, provider]);
  const items = useMemo(() => held.map((h) => ({ provider: h.provider, symbol: h.symbol })), [held]);
  const sig = items.map((i) => i.symbol).join(",");
  const pulse = usePoll<{ pulse: FactoryPulse[] }>(items.length ? () => factory.pulse(items) : null, 30_000, [sig]);
  const quotes = usePoll<{ quotes: FactoryQuote[] }>(items.length ? () => factory.quotes(items) : null, 20_000, [sig]);
  const outside = usePoll<FactoryOutside>(() => factory.outside(items, [site]), 60_000, [sig, site]);
  // 산 게 없어도 장이 열렸는지는 안다 — 시장 대표 종목 하나의 맥박이 아니라 지역 기본 지수 줄의 `open` 을 쓴다.
  const index = outside ? outside.indexes[
    (items[0] && outside.items[`${items[0].provider}:${items[0].symbol}`]?.index) || outside.defaults[site]] : undefined;

  const night = (() => { const h = localHour(SITE[site].zone); return h < 7 || h >= 18; })();
  const state: WorldState = useMemo(() => ({
    weather: index?.weather ?? null,
    night,
    lanes: held.map((h) => {
      const p = pulse?.pulse.find((x) => x.symbol === h.symbol);
      return { key: `${h.provider}:${h.symbol}`, shares: h.shares, open: !!p?.open, workers: p?.workers ?? 0,
               flow: p?.flow ?? "even", alarm: !!p?.alarm };
    }),
  }), [held, pulse, index, night]);

  // ── Phaser ──
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<CenterScene | null>(null);
  const [floor, setFloor] = useState<Floor | null>(null);
  const [cam, setCam] = useState({ x: 0, y: 0, zoom: 2 });
  useEffect(() => {
    const el = host.current!;
    const scene = new CenterScene();
    sceneRef.current = scene;
    (window as unknown as { __world?: CenterScene }).__world = scene;     // 검사(worldcheck)가 장면 상태를 읽는다
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: el, pixelArt: true, backgroundColor: "#15131b",
      width: el.clientWidth || 360, height: 400, scene: [scene], banner: false,
      scale: { mode: Phaser.Scale.NONE },
    });
    const fit = () => {
      const F = scene.floorPlan();
      const w = el.parentElement?.parentElement?.clientWidth || 360;   // 무대 바깥 폭(무대는 캔버스만큼 줄어든다)
      // 정수 배율만(docs/WORLD.md). 넓은 화면은 센터 전체가 들어가는 가장 큰 배율, 폰은 2배로 키우고 끌어서 본다.
      const room = Math.round(window.innerHeight * 0.8);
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
    ro.observe(el);
    const onCam = () => { const cm = scene.cameras.main; setCam({ x: cm.worldView.x, y: cm.worldView.y, zoom: cm.zoom }); };
    game.events.once("ready", () => {
      scene.events.on("camera", onCam);
      scene.events.on("built", (F: Floor) => { setFloor(F); fit(); });
    });
    return () => { ro.disconnect(); game.destroy(true); sceneRef.current = null; };
  }, []);
  useEffect(() => { sceneRef.current?.setWorld(state); }, [state]);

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
          {held.length === 0 ? "가진 종목이 없어 레인이 비어 있다"
            : allClosed && anyPulse ? `셔터가 내려갔다 — ${closedWords(anyPulse.nextOpen, anyPulse.holiday)}`
            : `레인 ${held.length}개 가동`}
        </p>
      </header>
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
                     style={{ left: l.label.x * cam.zoom, top: l.label.y * cam.zoom }}>
                  {h ? (<>
                    <b>{q?.name ?? h.name ?? h.symbol}</b>
                    <span>{qtyWords(h)}{c !== null && <em className={c >= 0 ? "up" : "down"}> · 오늘 {pct(c)}</em>}</span>
                  </>) : <span>빈 레인 — 사면 라인이 생긴다</span>}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <p className="world-legend">
        상자 = 가진 수량(상자 하나 단위는 수량에 따라 1·10·100주) · 작업자 = 최근 15분 거래량 · 입고 트럭이 많으면 사는 쪽이, 출고 트럭이 많으면 파는 쪽이 급했다(추정)
        · 마당 날씨 = 시장 지수(±0.5%). 화면을 끌어 옮길 수 있다.
      </p>
    </div>
  );
}
