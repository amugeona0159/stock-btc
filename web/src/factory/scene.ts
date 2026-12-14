/** 공장 장면 한 장. 논리 해상도 480×270 에 그리고 CSS 가 키운다.
 *  글자는 여기 그리지 않는다 — `FactoryApp` 이 같은 좌표(`cell`·`slots`·`Layout`)로
 *  DOM 을 얹는다. 좌표를 두 곳에 적으면 그림과 글자가 어긋난다. */
import { BOSS, CREW, PAL, PLANT, RAMP, TROPHY, WORKER, WORKER_LIFT, drawSprite } from "./sprites";
import type { Weather } from "./map";

export const MAX_LINES = 8;

interface Box { x: number; y: number; w: number; h: number }
/** 장면 배치. **가로**(데스크톱·가로 폰, 480×270)와 **세로**(폰, 폭 180 — 2배면 360px 라 390px 폰에 맞는다).
 *  좌표는 여기 한 곳에서만 나온다 — 그림(이 파일)과 글자(`FactoryApp` 의 DOM)가 같은 배치를 읽는다. */
export interface Layout {
  W: number; H: number; portrait: boolean;
  hall: Box; office: Box; vaults: Box;
  /** 라인 칸 수(열 × 행). 세로는 라인 수 + 빈 칸 하나만큼만 그린다. */
  cols: number; rows: number;
  boardH: number;
  /** 라인 확대 배율. 라인이 하나·둘뿐이면 2배로 크게 — 빈 바닥이 공장을 덮지 않게. 정수배라 픽셀이 안 번진다. */
  zoom: 1 | 2;
}
export const LANDSCAPE: Layout = {
  W: 480, H: 270, portrait: false,
  hall: { x: 6, y: 34, w: 300, h: 230 }, office: { x: 312, y: 34, w: 162, h: 116 },
  vaults: { x: 314, y: 158, w: 160, h: 104 }, cols: 2, rows: 4, boardH: 42, zoom: 1,
};
/** 한 종목 공장(차트 화면의 「공장」·「미니」). 사무실·금고 없이 2배 라인 하나만 — 차트가 보던 그 종목. */
const NONE = { x: 0, y: 0, w: 0, h: 0 };
export const SOLO: Layout = {
  W: 312, H: 150, portrait: false,
  hall: { x: 6, y: 34, w: 300, h: 112 }, office: NONE, vaults: NONE, cols: 1, rows: 1, boardH: 0, zoom: 2,
};
/** 가로 배치. 칸이 둘 이하(라인 + 빈 부지)면 2배 칸 두 줄, 아니면 2열 × 4행. */
export function landscapeLayout(cellsNeeded: number): Layout {
  return cellsNeeded <= 2 ? { ...LANDSCAPE, cols: 1, rows: 2, zoom: 2 } : LANDSCAPE;
}
/** 세로: 벽·창 → **라인**(한 줄에 하나) → 사무실(판) → 금고. 폰 첫 화면에 내 종목이 돌고 있는 게 먼저 보여야 한다 —
 *  판·금고가 위에 있을 때는 라인을 보려고 매번 스크롤해야 했다(2026-12-13 사용자 확인). */
export function portraitLayout(lines: number, spare = true): Layout {
  // 가진 만큼만(하나면 한 칸). 게임 판이면 옆에 빈 부지 하나 — 사기로 가는 문.
  const rows = Math.max(1, Math.min(MAX_LINES, lines + (spare ? 1 : 0)));
  const hall = { x: 6, y: 36, w: 168, h: rows * 56 + 6 };
  const office = { x: 6, y: hall.y + hall.h + 10, w: 168, h: 84 };
  const vaults = { x: 6, y: office.y + office.h + 8, w: 168, h: 50 };
  return { W: 180, H: vaults.y + vaults.h + 6, portrait: true, hall, office, vaults, cols: 1, rows, boardH: 36, zoom: 1 };
}
export const capacity = (L: Layout) => L.cols * L.rows;

/** 판(사무실 벽)과 금고를 **통화 수만큼** 나눈다.
 *  지역 공장은 그 지역 통화 한 칸, 전체 공장은 쓰고 있는 통화만(엔화를 안 쓰면 두 칸). */
export function slots(n: number, L: Layout = LANDSCAPE) {
  const gap = 4;
  const bw = Math.floor((L.office.w - 8 - gap * (n - 1)) / n);
  const vw = Math.floor((L.vaults.w - gap * (n - 1)) / n);
  return Array.from({ length: n }, (_, i) => ({
    board: { x: L.office.x + 4 + i * (bw + gap), y: L.office.y + 4, w: bw, h: L.boardH },
    vault: { x: L.vaults.x + i * (vw + gap), y: L.vaults.y, w: vw, h: L.vaults.h },
  }));
}
export function cell(i: number, L: Layout = LANDSCAPE) {
  if (L.zoom === 2) return { x: L.hall.x + 6, y: L.hall.y + 3 + i * 112, w: 288, h: 108, k: 2 };
  const col = i % L.cols;
  const row = Math.floor(i / L.cols);
  // 세로는 한 열 — 칸(144)을 홀 가운데에 둔다.
  const x0 = L.cols === 1 ? L.hall.x + Math.floor((L.hall.w - 144) / 2) : L.hall.x + 4;
  return { x: x0 + col * 148, y: L.hall.y + 4 + row * 56, w: 144, h: 54, k: 1 };
}

export interface SceneLine {
  /** 종목 이름에서 뽑은 고정 난수. 기계 모양·바닥 얼룩이 새로고침해도 같다. */
  seed: number;
  changePct: number | null;
  spark: number[];
  alert: boolean;
  /** 가진 수량(주·개). 창고 상자로 그린다 — `crates()`. */
  shares: number;
  /** 살아있는 공장(목표 4) — 서버가 1분봉에서 잰 '지금'. 없으면(타임머신·아직 못 받음) 예전 그림. */
  live?: LiveLine;
}
export interface LiveLine {
  open: boolean;
  /** 작업자 1~5 (거래량 배수). 닫혔으면 0. */
  workers: number;
  /** 사는 쪽이 급함 = 입고(트럭이 원료를 내린다) · 파는 쪽이 급함 = 출고(택배가 떠난다). 추정. */
  flow: "in" | "out" | "even";
  alarm: boolean;
  change15: number | null;
}

export interface SceneState {
  layout: Layout;
  lines: Array<SceneLine | null>;
  grade: number;
  /** 산 장식 id (`game.SHOP`). 등급은 창문 수만 정하고, 장식은 사야 생긴다. */
  decor: string[];
  /** 통화별 현금 비중 0~1. 없는 통화는 빈 금고. */
  cashRatio: Record<string, number | null>;
  /** 판·금고에 그릴 통화(순서대로). */
  currencies: string[];
  /** 라인 뒤에 빈 부지 하나를 그릴까(게임 판 — 사기로 가는 문). 실제 보유는 여기서 안 사므로 없다. */
  spare: boolean;
  /** 창밖 날씨 — **시장 전체**(상장 시장 지수, `map.outsideOf`·서버 `factory/outside.py`, ±0.5%). 없으면 맑은 유리만. */
  weather?: Weather;
}

/** 주 수 → 창고 상자. **크기가 아니라 개수로** 센다(아이소타입). 상자 하나의 단위는 1·10·100…주 중
 *  아홉 상자를 넘지 않는 가장 작은 것 — 그래서 상자 수가 곧 맨 앞자리 숫자다(37주 = 10주 상자 3개 + 70%).
 *  1 보다 작게는 안 내린다: 0.001 BTC 는 "상자 하나의 0.1%" 라야 '1개도 안 된다' 가 보인다.
 *  화면 문장(`FactoryApp`)도 이 함수를 쓴다 — 그림과 글이 다른 단위를 말하면 안 된다. */
export function crates(shares: number): { unit: number; full: number; part: number } {
  if (!(shares > 0)) return { unit: 1, full: 0, part: 0 };
  let unit = 1;
  while (shares / unit > 9) unit *= 10;
  const n = shares / unit;
  const full = Math.floor(n + 1e-9);
  return { unit, full, part: Math.max(0, n - full) };
}
/** 단위마다 상자 띠 색 — 1주는 맨 나무, 10주부터 색 띠. */
const UNIT_BAND = ["", RAMP.sky[2], RAMP.green[2], RAMP.gold[2], RAMP.red[2], RAMP.bloom[1]];


/** 문자열 → 고정 난수. 같은 종목은 언제 열어도 같은 공장이어야 한다(진짜 장소처럼). */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 빛은 왼쪽 위 한 곳. 물건마다 위·왼쪽은 밝게, 아래·오른쪽은 어둡게, 바닥엔 그림자. */
function block(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
               ramp: string[], floorShadow = true) {
  if (floorShadow) rect(ctx, PAL.shadow, x + 2, y + h, w, 2);
  rect(ctx, PAL.frame, x - 1, y - 1, w + 2, h + 2);
  rect(ctx, ramp[2], x, y, w, h);
  rect(ctx, ramp[3], x, y, w, 1);
  rect(ctx, ramp[3], x, y, 1, h);
  rect(ctx, ramp[1], x, y + h - 1, w, 1);
  rect(ctx, ramp[1], x + w - 1, y, 1, h);
}

/** 라인 이름표. 화면 위에 붙인 위젯이 아니라 공장 벽에 박힌 나무 명판이다. 글자는 DOM 이 얹는다. */
export const PLATE = { dx: 2, dy: 1, w: 112, h: 17 };
function plate(ctx: CanvasRenderingContext2D, x: number, y: number, dim: boolean) {
  const { w, h } = PLATE;
  // 어두운 판 + 한 단계 밝은 테두리(위·왼쪽이 더 밝다). 글자 대비를 판이 맡는다.
  rect(ctx, PAL.shadow, x + 1, y + 1, w, h);
  rect(ctx, dim ? PAL.floorLine : PAL.plate, x - 1, y - 1, w + 1, h + 1);
  rect(ctx, dim ? PAL.floor : PAL.plateLight, x - 1, y - 1, w + 1, 1);
  rect(ctx, dim ? PAL.floor : PAL.plateLight, x - 1, y - 1, 1, h + 1);
  rect(ctx, dim ? PAL.floorLine : PAL.frame, x, y, w - 1, h - 1);
  for (const [sx, sy] of [[x + 1, y + 1], [x + w - 3, y + 1], [x + 1, y + h - 3], [x + w - 3, y + h - 3]]) {
    rect(ctx, PAL.metalLight, sx, sy, 1, 1);
  }
}

function rect(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

/** 창 유리 안의 날씨. 유리(26×16) 밖으로 안 나가게 잘라 그리고, 창살은 그 위에 얹는다.
 *  움직임은 그림 시계(`t`)로만 — 진짜 시각을 쓰면 '움직임 줄이기' 를 우회한다(12단계의 벽시계 초침). */
function pane(ctx: CanvasRenderingContext2D, x: number, y: number, weather: Weather, t: number, i: number) {
  const W = 26, H = 16;
  const clip = (px: number, py: number, w: number, h: number, c: string) => {
    const x0 = Math.max(px, x), x1 = Math.min(px + w, x + W);
    const y0 = Math.max(py, y), y1 = Math.min(py + h, y + H);
    if (x1 > x0 && y1 > y0) rect(ctx, c, x0, y0, x1 - x0, y1 - y0);
  };
  if (weather === "rain") {
    rect(ctx, RAMP.metal[2], x, y, W, H);
    clip(x, y, W, 4, RAMP.metal[3]);
    for (let k = 0; k < 4; k++) {
      const fall = Math.floor((t * 24 + k * 7 + i * 5) % (H + 3)) - 3;
      clip(x + 3 + k * 6 + (i % 2), y + fall, 1, 3, RAMP.sky[3]);
    }
    return;
  }
  if (weather === "cloud") {
    rect(ctx, RAMP.sky[1], x, y, W, H);
    const drift = Math.floor((t * 2 + i * 11) % (W + 12)) - 12;
    clip(x + drift, y + 4, 12, 3, RAMP.chalk[2]);
    clip(x + drift + 2, y + 2, 6, 2, RAMP.chalk[2]);
    clip(x + drift, y + 7, 12, 1, RAMP.metal[3]);
    return;
  }
  rect(ctx, PAL.glass, x, y, W, H);
  if (weather === "sun" && i === 0) {                // 해는 첫 창 하나에만 — 창마다 해가 뜨면 해가 여럿이다
    clip(x + 17, y + 2, 6, 6, RAMP.gold[2]);
    clip(x + 18, y + 3, 2, 2, RAMP.gold[3]);
  }
}

function backdrop(ctx: CanvasRenderingContext2D, L: Layout, grade: number, decor: Set<string>, t: number, weather: Weather = null) {
  const { W, H } = L, HALL = L.hall;
  // 벽: 벽돌 줄눈
  rect(ctx, PAL.wall, 0, 0, W, H);
  for (let y = 0; y < 32; y += 6) {
    rect(ctx, PAL.wallLine, 0, y, W, 1);
    for (let x = (y / 6) % 2 ? 0 : 6; x < W; x += 12) rect(ctx, PAL.wallLine, x, y, 1, 6);
  }
  rect(ctx, PAL.wallDark, 0, 31, W, 2);
  // 창문 — 등급이 오르면 늘어난다
  // 세로는 폭이 좁아 넷까지(양쪽에 둘씩) — 그 위 등급은 건물·꾸미기가 보여 준다.
  const windows = Math.min(2 + grade, L.portrait ? 4 : 8);
  // 가운데(시계 자리)를 비우고 양쪽 절반에 나눠 단다 — 여덟 개면 하나가 시계를 덮었다.
  const left = Math.ceil(windows / 2);
  const side = (W - 60) / 2;
  for (let i = 0; i < windows; i++) {
    const s = i < left ? 0 : 1;
    const k = s ? i - left : i;
    const n = s ? windows - left : left;
    const x = (s ? W - 8 - side : 8) + (k + 0.5) * (side / n) - 15;
    rect(ctx, PAL.frame, x, 5, 30, 20);
    pane(ctx, x + 2, 7, weather, t, i);
    rect(ctx, PAL.frame, x + 14, 7, 2, 16);
    rect(ctx, PAL.frame, x + 2, 14, 26, 2);
    rect(ctx, PAL.glassDark, x + 2, 21, 26, 2);
    rect(ctx, PAL.glassLight, x + 4, 9, 6, 2);
    rect(ctx, PAL.wallDark, x - 1, 26, 32, 1);
  }
  // 시계 — 실제 시각
  const now = new Date();
  const cx = Math.floor(W / 2), cy = 15;
  rect(ctx, PAL.frame, cx - 7, cy - 7, 15, 15);
  rect(ctx, PAL.white, cx - 6, cy - 6, 13, 13);
  const hand = (len: number, frac: number, color: string) => {
    const a = frac * Math.PI * 2 - Math.PI / 2;
    for (let r = 0; r <= len; r++) rect(ctx, color, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1, 1);
  };
  hand(3, ((now.getHours() % 12) + now.getMinutes() / 60) / 12, PAL.frame);
  hand(5, now.getMinutes() / 60, PAL.frame);
  // 초침은 그림 시계(t)가 아니라 진짜 시각으로 돈다 — '움직임 줄이기' 면 빼야 그림이 0.5초 한 칸을 지킨다.
  if (!REDUCE?.matches) hand(5, (now.getSeconds() + (t % 1)) / 60, PAL.red);

  // 바닥: 판자
  rect(ctx, PAL.frame, HALL.x - 2, HALL.y - 2, HALL.w + 4, HALL.h + 4);
  rect(ctx, PAL.floor, HALL.x, HALL.y, HALL.w, HALL.h);
  for (let y = HALL.y; y < HALL.y + HALL.h; y += 8) {
    rect(ctx, PAL.floorLine, HALL.x, y, HALL.w, 1);
    for (let x = HALL.x + ((y / 8) % 3) * 10; x < HALL.x + HALL.w; x += 30) rect(ctx, PAL.floorLine, x, y, 1, 8);
  }
  // 바닥이 닳은 자리 — 고정 난수라 매번 같은 곳이다
  const wear = rng(7);
  for (let n = 0; n < 26; n++) {
    const sx = HALL.x + Math.floor(wear() * (HALL.w - 6)), sy = HALL.y + Math.floor(wear() * (HALL.h - 3));
    rect(ctx, n % 3 ? PAL.floorLine : PAL.floorDark, sx, sy, 2 + Math.floor(wear() * 3), 1);
  }
  // 창틀 아래 그림자와 벽 위 밝은 줄
  rect(ctx, PAL.wallLight, 0, 0, W, 1);
  // 가운데 세로 배관(두 열일 때만 — 열 사이)
  if (L.cols === 2) {
    rect(ctx, PAL.metalDark, HALL.x + 147, HALL.y, 4, HALL.h);
    rect(ctx, PAL.metalLight, HALL.x + 148, HALL.y, 1, HALL.h);
  }
  // 산 장식
  if (decor.has("plants")) {
    drawSprite(ctx, PLANT, HALL.x + 2, HALL.y + HALL.h - 10);
    drawSprite(ctx, PLANT, HALL.x + HALL.w - 10, HALL.y + HALL.h - 10);
  }
  if (decor.has("goldbelt")) {
    rect(ctx, PAL.gold, HALL.x - 2, HALL.y - 2, HALL.w + 4, 1);
    rect(ctx, PAL.gold, HALL.x - 2, HALL.y + HALL.h + 1, HALL.w + 4, 1);
  }
}

function sparkline(ctx: CanvasRenderingContext2D, spark: number[], x: number, y: number, w: number, h: number, color: string) {
  rect(ctx, PAL.screen, x, y, w, h);
  for (let gx = x + 3; gx < x + w; gx += 4) rect(ctx, PAL.screenGrid, gx, y, 1, h);
  if (spark.length < 2) return;
  const lo = Math.min(...spark), hi = Math.max(...spark);
  const span = hi - lo || 1;
  let prev: number | null = null;
  for (let i = 0; i < w; i++) {
    const v = spark[Math.round((i / (w - 1)) * (spark.length - 1))];
    const py = y + h - 1 - Math.round(((v - lo) / span) * (h - 1));
    if (prev !== null) {
      const top = Math.min(prev, py), bottom = Math.max(prev, py);
      rect(ctx, color, x + i, top, 1, bottom - top + 1);
    } else rect(ctx, color, x + i, py, 1, 1);
    prev = py;
  }
}

/** 작업자 자리(벨트 위 x). 앞에서부터 채운다 — 한 명이면 늘 같은 자리라 예전 그림과 같다. */
const POSTS = [72, 54, 90, 38, 106];

function productionLine(ctx: CanvasRenderingContext2D, L: Layout, i: number, line: SceneLine | null, decor: Set<string>, t: number) {
  // 칸 안 좌표(0,0 기준)로 그리고 칸 배율만큼 키운다 — 큰 칸도 같은 그림이다.
  const c = cell(i, L);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(c.k, c.k);
  const x = 0, y = 0;
  const live = line?.live;
  const shut = !!live && !live.open;
  const change = live?.change15 ?? line?.changePct ?? 0;
  const color = !line || line.changePct === null ? PAL.flat : (line.changePct ?? 0) >= 0 ? PAL.up : PAL.down;
  // 벨트 속도: 살아 있으면 작업자 수(거래량)와 15분 변동, 아니면 예전처럼 오늘 변동.
  const speed = !line || shut ? 0
    : live ? 3 + live.workers * 5 + Math.min(Math.abs(change), 5) * 3
    : 8 + Math.min(Math.abs(line.changePct ?? 0), 10) * 7;
  const beltX = x + 28, beltY = y + 38, beltW = 91;   // 끝(x+121~)은 창고 선반
  const flow = live?.open ? live.flow : "even";

  // 기계 — 종목마다 세 가지 중 하나(고정 난수). 여덟 라인이 복사본처럼 보이지 않게.
  const seed = line?.seed ?? i * 977;
  const kind = seed % 3;
  const ramp = line && !shut ? RAMP.metal.slice(0, 4) : [RAMP.metal[0], RAMP.metal[0], RAMP.metal[1], RAMP.metal[2]];
  if (kind === 1) {
    block(ctx, x + 3, y + 25, 24, 20, ramp);
    rect(ctx, PAL.frame, x + 8, y + 19, 14, 6);
    rect(ctx, ramp[1], x + 9, y + 20, 12, 4);
    rect(ctx, ramp[3], x + 9, y + 20, 12, 1);
  } else if (kind === 2) {
    block(ctx, x + 3, y + 23, 24, 22, ramp);
    const lift = line && !shut ? Math.round((Math.sin(t * (2 + Math.abs(change))) + 1) * 1.5) : 0;
    rect(ctx, PAL.frame, x + 24, y + 30 + lift, 8, 3);
    rect(ctx, ramp[3], x + 24, y + 30 + lift, 8, 1);
  } else {
    block(ctx, x + 3, y + 23, 24, 22, ramp);
  }
  sparkline(ctx, line?.spark ?? [], x + 5, y + (kind === 1 ? 28 : 26), 20, 10, shut ? PAL.flat : color);
  rect(ctx, ramp[1], x + 6, y + 40, 4, 3);
  rect(ctx, line && !shut ? color : ramp[1], x + 20, y + 40, 4, 3);
  plate(ctx, x + PLATE.dx, y + PLATE.dy, !line);
  // 경고등 — 장부 경고·급한 움직임(서버가 잰 경광등)
  if (line?.alert || live?.alarm) rect(ctx, Math.floor(t * 3) % 2 ? PAL.red : PAL.frame, x + 13, y + 19, 4, 3);

  // 작업자 — 벨트 뒤에 선다. 살아 있으면 거래량만큼(1~5명), 닫혔으면 아무도 없다.
  const crewN = !line ? 1 : shut ? 0 : live ? live.workers : 1;
  const lifting = !!line && change > 0.3;
  for (let k = 0; k < crewN; k++) {
    const busy = live ? live.workers >= 4 : lifting;
    const bob = line ? Math.round(Math.sin(t * (busy ? 7 : lifting ? 6 : 2) + i + k * 1.7) * (busy || lifting ? 1.5 : 0.6)) : 0;
    // 북적이면 자리에서 조금씩 오간다
    const sway = live && live.workers >= 3 ? Math.round(Math.sin(t * 1.3 + k * 2.1) * 3) : 0;
    const wx = x + POSTS[k] + sway, wy = y + 25 + bob;
    // 부품 상점 '금빛 안전모' — 옷 색은 그대로 두고 모자만 금색(누가 누군지는 옷으로 갈린다)
    const crew = decor.has("helmets") ? { ...CREW[(i + k) % CREW.length], y: PAL.gold } : CREW[(i + k) % CREW.length];
    rect(ctx, PAL.shadow, wx + 1, y + 41, 9, 1);
    drawSprite(ctx, lifting ? WORKER_LIFT : WORKER, wx, wy, crew, (i + k) % 2 === 1);
    if (decor.has("helmets")) rect(ctx, PAL.goldLight, wx + 3, wy + 1, 2, 1);
    if (lifting && k === 0) {
      rect(ctx, PAL.crateDark, wx + 2, wy - 6, 6, 5);
      rect(ctx, PAL.up, wx + 3, wy - 5, 4, 3);
    }
    if (line && change < -3 && k === 0) rect(ctx, PAL.glass, wx + 9, wy + 2 + (Math.floor(t * 2) % 3), 1, 2);
  }

  // 벨트
  rect(ctx, PAL.shadow, beltX + 1, beltY + 7, beltW, 2);
  rect(ctx, PAL.frame, beltX - 1, beltY - 1, beltW + 2, 8);
  const gold = decor.has("goldbelt");
  rect(ctx, gold ? PAL.goldDark : PAL.belt, beltX, beltY, beltW, 6);
  const offset = (t * speed) % 6;
  for (let sx = beltX + offset; sx < beltX + beltW; sx += 6) rect(ctx, gold ? PAL.gold : PAL.beltLine, sx, beltY + 1, 1, 4);
  for (const lx of [beltX + 4, beltX + beltW - 6]) rect(ctx, PAL.metalDark, lx, beltY + 7, 2, 6);
  // 부품 상점 '라인 등불' — 벨트 위 갓등 셋. 장이 닫히면 꺼진다(셔터가 내려간 공장에 불이 켜져 있으면 이상하다).
  if (decor.has("lamps")) {
    for (const lx of [beltX + 18, beltX + 44, beltX + 70]) {
      rect(ctx, PAL.frame, lx + 2, y + 12, 1, 5);
      rect(ctx, RAMP.metal[2], lx, y + 17, 5, 2);
      if (!shut) {
        rect(ctx, Math.floor(t * 0.7 + lx) % 9 ? PAL.goldLight : PAL.gold, lx + 1, y + 19, 3, 1);
        // 갓에서 벨트까지 퍼지는 빛 — 아래로 갈수록 넓고 옅게(회색 얼룩이 아니라 노란 빛으로 읽히게)
        for (let ry = y + 20, k = 0; ry < beltY + 6; ry += 2, k++) {
          ctx.globalAlpha = Math.max(0.06, 0.22 - k * 0.012);
          const half = 2 + Math.floor(k / 2);
          rect(ctx, PAL.gold, lx + 2 - half, ry, half * 2 + 1, 2);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  // 상자 — 오르면 초록, 내리면 빨강. 입고면 촘촘히, 출고면 빠르게.
  if (line && !shut) {
    const gap = flow === "in" ? 14 : 22;
    const run = flow === "out" ? speed * 1.6 : speed;
    const shift = (t * run) % gap;
    for (let bx = beltX + shift - gap; bx < beltX + beltW - 6; bx += gap) {
      if (bx < beltX) continue;
      rect(ctx, PAL.crateDark, bx, beltY - 6, 7, 6);
      rect(ctx, PAL.crate, bx + 1, beltY - 5, 5, 4);
      rect(ctx, PAL.crateLight, bx + 1, beltY - 5, 5, 1);
      rect(ctx, color, bx + 2, beltY - 4, 3, 2);
    }
  }
  // 로봇 팔 — 라인이 돌 때만 움직인다
  if (decor.has("robot") && !shut) {
    const rx = x + 112, swing = line ? Math.round(Math.sin(t * (speed / 6)) * 4) : 0;
    rect(ctx, PAL.metalDark, rx, y + 20, 6, 3);
    rect(ctx, PAL.metal, rx + 2, y + 23, 2, 6);
    rect(ctx, PAL.metalLight, rx + 2 + swing, y + 29, 2, 2);
    rect(ctx, PAL.metal, rx + 1 + swing, y + 31, 4, 1);
    rect(ctx, PAL.y, rx + 2, y + 21, 2, 1);
  }

  // 끝의 창고 — 가진 수량만큼 상자(`crates`). 차는 그 앞을 오간다: 입고 트럭이 원료를 내리고, 출고 택배가 떠난다.
  if (line) rack(ctx, x, y, line.shares);
  if (line && !shut) {
    if (flow === "in") truck(ctx, x, y, t, decor.has("paint"));
    if (flow === "out") van(ctx, x, y, t, speed, decor.has("paint"));
  }

  // 셔터 — 장이 닫혔다. 벨트·작업자 자리를 덮는다(글자 "휴무 · 다음 개장" 은 DOM).
  if (shut) shutter(ctx, x, y);
  ctx.restore();
}

/** 창고 선반 — 세 칸 × 세 단, 아래에서부터 채운다. 남는 몫은 덜 찬 상자. */
function rack(ctx: CanvasRenderingContext2D, x: number, y: number, shares: number) {
  const { unit, full, part } = crates(shares);
  const band = UNIT_BAND[Math.min(UNIT_BAND.length - 1, Math.round(Math.log10(unit)))];
  const rx = x + 121;
  // 높은 선반 — 아래로 트럭·택배가 드나든다(차가 상자를 가리지 않게).
  rect(ctx, PAL.metalDark, rx, y + 17, 1, 32);              // 기둥
  rect(ctx, PAL.metalDark, rx + 21, y + 17, 1, 32);
  rect(ctx, PAL.metal, rx, y + 17, 22, 1);                  // 지붕
  const shelves = [y + 38, y + 31, y + 24];
  for (const sy of shelves) rect(ctx, PAL.metal, rx, sy, 22, 1);
  const n = full + (part > 0 ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const cx = rx + 1 + (k % 3) * 7, cy = shelves[Math.floor(k / 3)] - 6;
    if (cy === undefined || Number.isNaN(cy)) break;
    const isPart = k === full;
    rect(ctx, PAL.frame, cx, cy, 6, 6);
    if (isPart) {
      // 덜 찬 상자: 빈 상자 안을 몫만큼 아래에서 채운다(0 보다 크면 최소 1칸 — 0.1% 도 '조금은 있다').
      rect(ctx, PAL.crateDark, cx + 1, cy + 1, 4, 4);
      const h = Math.max(1, Math.round(part * 4));
      rect(ctx, PAL.crate, cx + 1, cy + 5 - h, 4, h);
    } else {
      rect(ctx, PAL.crate, cx + 1, cy + 1, 4, 4);
      rect(ctx, PAL.crateLight, cx + 1, cy + 1, 4, 1);
      if (band) rect(ctx, band, cx + 1, cy + 3, 4, 1);
    }
  }
}

/** 빈 부지 — 라인을 더 들일 자리. 분필 점선 테두리와 고깔 하나. 글은 DOM. */
function vacantLot(ctx: CanvasRenderingContext2D, L: Layout, i: number, t: number) {
  // 칸 안 좌표(0,0 기준)로 그리고 칸 배율만큼 키운다 — 큰 칸도 같은 그림이다.
  const c = cell(i, L);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(c.k, c.k);
  const x = 0, y = 0;
  const dash = Math.floor(t * 2) % 2;
  for (let dx = 4 + dash * 2; dx < 140; dx += 4) { rect(ctx, PAL.floorDark, x + dx, y + 20, 2, 1); rect(ctx, PAL.floorDark, x + dx, y + 50, 2, 1); }
  for (let dy = 20; dy < 51; dy += 4) { rect(ctx, PAL.floorDark, x + 4, y + dy, 1, 2); rect(ctx, PAL.floorDark, x + 139, y + dy, 1, 2); }
  for (const cx of [x + 14, x + 126]) {                       // 고깔
    rect(ctx, RAMP.red[2], cx + 2, y + 38, 3, 3);
    rect(ctx, PAL.white, cx + 1, y + 41, 5, 1);
    rect(ctx, RAMP.red[2], cx, y + 42, 7, 3);
    rect(ctx, PAL.frame, cx - 1, y + 45, 9, 1);
  }
  ctx.restore();
}

/** 입고 트럭: 들어와서 원료를 내리고 떠난다(반복). 서 있는 동안만 선반 앞을 가린다. */
function truck(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, paint = false) {
  const f = (t % 5) / 5;
  // 0~0.2 들어옴 · 0.2~0.7 내림 · 0.7~0.9 나감 · 나머지는 없음
  if (f >= 0.9) return;
  const dx = f < 0.2 ? Math.round((0.2 - f) / 0.2 * 26) : f > 0.7 ? Math.round((f - 0.7) / 0.2 * 26) : 0;
  const tx = x + 120 + dx, ty = y + 39;
  if (tx > x + 138) return;
  const clipW = (w: number, at: number) => Math.max(0, Math.min(w, x + 144 - at));
  rect(ctx, PAL.frame, tx - 1, ty, clipW(19, tx - 1), 10);
  const [body, top] = paint ? [RAMP.sky[1], PAL.gold] : [RAMP.green[1], RAMP.green[2]];   // 부품 상점 '도색'
  rect(ctx, body, tx, ty + 1, clipW(10, tx), 7);       // 짐칸
  rect(ctx, top, tx, ty + 1, clipW(10, tx), 1);
  if (tx + 11 < x + 144) rect(ctx, paint ? RAMP.sky[2] : RAMP.green[2], tx + 11, ty + 3, clipW(6, tx + 11), 5);   // 운전석
  for (const wx of [tx + 2, tx + 12]) if (wx + 3 <= x + 144) rect(ctx, PAL.frame, wx, ty + 10, 3, 2);
  if (dx === 0) {                                               // 내리는 상자 — 짐칸에서 선반으로
    const g = ((t % 5) / 5 - 0.2) / 0.5;
    rect(ctx, PAL.crateDark, tx + 3 + Math.round(g * 8), ty - 3 - Math.round(Math.sin(g * Math.PI) * 5), 4, 3);
  }
}

/** 출고 택배차: 짐을 싣고 오른쪽으로 떠났다가 다시 온다. 빠를수록 자주. */
function van(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, speed: number, paint = false) {
  const cycle = Math.max(1.2, 4 - speed / 12);
  const f = (t % cycle) / cycle;
  const dx = f < 0.5 ? 0 : Math.round((f - 0.5) * 2 * 30);   // 반은 서 있고 반은 떠난다
  const vx = x + 120 + dx, vy = y + 40;
  if (vx > x + 140) return;                                  // 칸 밖으로 나가면 안 그린다(옆 라인을 침범하지 않게)
  const w = Math.min(18, x + 144 - vx);
  rect(ctx, PAL.frame, vx - 1, vy, w + 1, 11);
  rect(ctx, PAL.white, vx, vy + 1, w - 1, 8);
  rect(ctx, paint ? PAL.gold : RAMP.red[2], vx, vy + 5, w - 1, 2);            // 택배 띠(도색하면 금띠)
  if (w > 12) rect(ctx, PAL.glass, vx + 13, vy + 2, 3, 3);
  for (const wx of [vx + 2, vx + 12]) if (wx + 3 <= x + 144) rect(ctx, PAL.frame, wx, vy + 10, 3, 2);
  if (dx > 0) rect(ctx, PAL.flat, vx - 4 - (Math.floor(t * 8) % 3), vy + 8, 2, 1);   // 매연
}

/** 셔터 — 골함석 문, 자물쇠. */
function shutter(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const sx = x + 2, sy = y + 19, sw = 141, sh = 33;
  rect(ctx, PAL.frame, sx - 1, sy - 1, sw + 2, sh + 2);
  rect(ctx, RAMP.metal[2], sx, sy, sw, sh);
  for (let ry = sy + 2; ry < sy + sh; ry += 3) rect(ctx, RAMP.metal[1], sx, ry, sw, 1);
  rect(ctx, RAMP.metal[3], sx, sy, sw, 1);
  rect(ctx, RAMP.metal[0], sx, sy + sh - 3, sw, 3);
  rect(ctx, PAL.gold, sx + sw / 2 - 2, sy + sh - 7, 5, 4);        // 자물쇠
  rect(ctx, PAL.frame, sx + sw / 2 - 1, sy + sh - 9, 3, 2);
}

function office(ctx: CanvasRenderingContext2D, L: Layout, decor: Set<string>, t: number, n: number) {
  const { x, y, w, h } = L.office;
  rect(ctx, PAL.frame, x - 2, y - 2, w + 4, h + 4);
  rect(ctx, PAL.wall, x, y, w, h);
  rect(ctx, PAL.floorDark, x, y + h - 22, w, 22);
  for (let fx = x; fx < x + w; fx += 12) rect(ctx, PAL.floor, fx, y + h - 22, 1, 22);
  // 통화마다 판 하나(글자는 DOM). 칠판색
  for (const { board: b } of slots(n, L)) {
    rect(ctx, PAL.frame, b.x, b.y, b.w, b.h);
    rect(ctx, PAL.board, b.x + 2, b.y + 2, b.w - 4, b.h - 4);
    rect(ctx, PAL.screen, b.x + 2, b.y + 2, b.w - 4, 1);
  }
  // 책상 + 모니터 + 사장
  const dx = x + 50, dy = y + h - 32;
  drawSprite(ctx, BOSS, dx + 22, dy - 6 + Math.round(Math.sin(t * 1.5)));
  rect(ctx, PAL.wood, dx, dy + 4, 56, 6);
  rect(ctx, PAL.woodLight, dx, dy + 4, 56, 1);
  rect(ctx, PAL.wood, dx + 2, dy + 10, 3, 10);
  rect(ctx, PAL.wood, dx + 51, dy + 10, 3, 10);
  rect(ctx, PAL.frame, dx + 4, dy - 6, 14, 10);
  rect(ctx, PAL.screen, dx + 5, dy - 5, 12, 7);
  rect(ctx, PAL.up, dx + 6, dy - 2 - (Math.floor(t * 2) % 3), 2, 1);
  drawSprite(ctx, PLANT, x + 110, y + h - 30);
  if (decor.has("trophy")) drawSprite(ctx, TROPHY, dx + 44, dy - 3);
  if (decor.has("poster")) {
    rect(ctx, PAL.frame, x + 6, y + 56, 18, 22);
    rect(ctx, PAL.white, x + 7, y + 57, 16, 20);
    for (let k = 0; k < 12; k++) rect(ctx, k > 8 ? PAL.up : PAL.down, x + 9 + k, y + 72 - Math.round(Math.abs(Math.sin(k * 0.9)) * 6 + k * 0.6), 1, 2);
    rect(ctx, PAL.frame, x + 9, y + 59, 8, 1);
  }
  if (decor.has("sofa")) {
    rect(ctx, RAMP.red[1], x + 4, y + h - 30, 24, 6);
    rect(ctx, RAMP.red[2], x + 4, y + h - 30, 24, 1);
    rect(ctx, RAMP.red[2], x + 4, y + h - 24, 24, 5);
    rect(ctx, RAMP.red[3], x + 5, y + h - 24, 22, 1);
    rect(ctx, RAMP.red[0], x + 4, y + h - 19, 3, 3);
    rect(ctx, RAMP.red[0], x + 25, y + h - 19, 3, 3);
  }
  if (decor.has("aquarium")) {
    const ax = x + 30, ay = y + h - 38;
    rect(ctx, PAL.frame, ax, ay, 18, 14);
    rect(ctx, RAMP.sky[1], ax + 1, ay + 2, 16, 11);
    rect(ctx, RAMP.sky[0], ax + 1, ay + 10, 16, 3);
    rect(ctx, PAL.leaf, ax + 3, ay + 9, 1, 4);
    rect(ctx, PAL.leaf, ax + 13, ay + 8, 1, 5);
    const fx = ax + 2 + Math.round((Math.sin(t * 0.8) + 1) * 6);
    rect(ctx, RAMP.gold[2], fx, ay + 5, 3, 2);
    rect(ctx, PAL.white, ax + 8, ay + 3 + (Math.floor(t * 2) % 6), 1, 1);
    rect(ctx, PAL.wood, ax + 2, ay + 14, 14, 8);
  }
  if (decor.has("vending")) {
    const vx = x + w - 20, vy = y + h - 46;
    rect(ctx, PAL.frame, vx, vy, 16, 26);
    rect(ctx, RAMP.red[2], vx + 1, vy + 1, 14, 24);
    rect(ctx, RAMP.red[3], vx + 1, vy + 1, 1, 24);
    rect(ctx, RAMP.red[1], vx + 14, vy + 1, 1, 24);
    rect(ctx, PAL.glass, vx + 3, vy + 3, 7, 14);
    for (let k = 0; k < 3; k++) rect(ctx, [PAL.gold, PAL.up, PAL.white][k], vx + 4, vy + 5 + k * 4, 5, 2);
    rect(ctx, PAL.frame, vx + 3, vy + 19, 7, 3);
    rect(ctx, PAL.white, vx + 11, vy + 5, 2, 4);
  }
  if (decor.has("neon")) {
    // 간판 불빛
    const on = Math.floor(t * 2) % 2 === 0;
    rect(ctx, on ? PAL.gold : PAL.goldDark, x + 4, y + 50, w - 8, 2);
  }
}

function vault(ctx: CanvasRenderingContext2D, v: { x: number; y: number; w: number; h: number },
               ratio: number | null) {
  const { x, y, w, h } = v;
  rect(ctx, PAL.frame, x - 2, y - 2, w + 4, h + 4);
  rect(ctx, PAL.metalDark, x, y, w, h);
  rect(ctx, PAL.metal, x + 3, y + 14, w - 6, h - 17);
  rect(ctx, RAMP.metal[0], x + 5, y + 16, w - 10, h - 21);
  if (ratio === null) return;
  // 금괴: 현금 비중만큼
  // 줄 수는 금고 높이에서 — 가로(104)는 아홉 줄, 세로(50)는 세 줄.
  const cols = Math.max(1, Math.floor((w - 10) / 11)), rows = Math.max(1, Math.floor((h - 18) / 9));
  const bars = Math.round(Math.max(0, Math.min(1, ratio)) * cols * rows);
  for (let n = 0; n < bars; n++) {
    const c = n % cols, r = Math.floor(n / cols);
    const bx = x + 7 + c * 11, by = y + h - 12 - r * 9;
    rect(ctx, PAL.goldDark, bx, by, 9, 6);
    rect(ctx, PAL.gold, bx + 1, by, 7, 4);
    rect(ctx, PAL.white, bx + 2, by + 1, 2, 1);
  }
}

/** 공장 고양이. 바닥 아래쪽을 왔다 갔다 한다. */
function cat(ctx: CanvasRenderingContext2D, HALL: Box, t: number) {
  const span = HALL.w - 40;
  const phase = (t * 10) % (span * 2);
  const right = phase < span;
  const cx = HALL.x + 20 + (right ? phase : span * 2 - phase);
  const cy = HALL.y + HALL.h - 7;
  const step = Math.floor(t * 6) % 2;
  const col = RAMP.metal[1];
  rect(ctx, col, cx, cy, 7, 3);
  rect(ctx, col, right ? cx + 6 : cx - 2, cy - 2, 3, 3);
  rect(ctx, col, right ? cx + 6 : cx - 2, cy - 3, 1, 1);
  rect(ctx, col, right ? cx + 8 : cx, cy - 3, 1, 1);
  rect(ctx, PAL.gold, right ? cx + 7 : cx - 1, cy - 1, 1, 1);
  rect(ctx, col, right ? cx - 2 : cx + 7, cy - 2 + step, 2, 1);
  rect(ctx, col, cx + 1 + step, cy + 3, 1, 1);
  rect(ctx, col, cx + 5 - step, cy + 3, 1, 1);
}

export function drawScene(ctx: CanvasRenderingContext2D, state: SceneState, t: number) {
  ctx.imageSmoothingEnabled = false;
  const L = state.layout;
  const decor = new Set(state.decor);
  backdrop(ctx, L, state.grade, decor, t, state.weather ?? null);
  // 가진 라인만 돈다. 빈 칸은 맨바닥 — 게임 판이면 바로 다음 칸 하나만 "공사 예정 부지".
  state.lines.forEach((line, i) => productionLine(ctx, L, i, line, decor, t));
  if (state.spare && state.lines.length < capacity(L)) vacantLot(ctx, L, state.lines.length, t);
  if (decor.has("cat")) cat(ctx, L.hall, t);
  if (!state.currencies.length) return;           // 한 종목 공장(SOLO)은 사무실·금고가 없다
  office(ctx, L, decor, t, state.currencies.length);
  slots(state.currencies.length, L).forEach((s, i) =>
    vault(ctx, s.vault, state.cashRatio[state.currencies[i]] ?? null));
}

/** 그림 시계. '움직임 줄이기'면 4분의 1 속도로, 0.5초마다 한 칸씩만 간다 — 끄지 않는 이유는
 *  작업자 수·입고/출고가 곧 장의 상태라서다(멈추면 정보가 사라진다). 설정을 바꾸면 바로 따른다. */
const REDUCE = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
export function sceneTime(seconds: number): number {
  return REDUCE?.matches ? Math.floor(seconds * 2) / 8 : seconds;
}
