/** 공장 장면 한 장. 논리 해상도 480×270 에 그리고 CSS 가 키운다.
 *  글자는 여기 그리지 않는다 — `FactoryApp` 이 같은 좌표(`cell`·`slots`·`Layout`)로
 *  DOM 을 얹는다. 좌표를 두 곳에 적으면 그림과 글자가 어긋난다. */
import { BOSS, CREW, PAL, PLANT, RAMP, TROPHY, WORKER, WORKER_LIFT, drawSprite } from "./sprites";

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
}
export const LANDSCAPE: Layout = {
  W: 480, H: 270, portrait: false,
  hall: { x: 6, y: 34, w: 300, h: 230 }, office: { x: 312, y: 34, w: 162, h: 116 },
  vaults: { x: 314, y: 158, w: 160, h: 104 }, cols: 2, rows: 4, boardH: 42,
};
/** 세로: 벽·창 → 사무실(판) → 금고 → 라인(한 줄에 하나). 위에서부터 "얼마 있나 → 무엇이 도나" 순서로 읽힌다. */
export function portraitLayout(lines: number): Layout {
  const rows = Math.max(2, Math.min(MAX_LINES, lines + 1));
  const office = { x: 6, y: 36, w: 168, h: 84 };
  const vaults = { x: 6, y: office.y + office.h + 8, w: 168, h: 50 };
  const hall = { x: 6, y: vaults.y + vaults.h + 10, w: 168, h: rows * 56 + 6 };
  return { W: 180, H: hall.y + hall.h + 6, portrait: true, hall, office, vaults, cols: 1, rows, boardH: 36 };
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
  const col = i % L.cols;
  const row = Math.floor(i / L.cols);
  // 세로는 한 열 — 칸(144)을 홀 가운데에 둔다.
  const x0 = L.cols === 1 ? L.hall.x + Math.floor((L.hall.w - 144) / 2) : L.hall.x + 4;
  return { x: x0 + col * 148, y: L.hall.y + 4 + row * 56, w: 144, h: 54 };
}

export interface SceneLine {
  /** 종목 이름에서 뽑은 고정 난수. 기계 모양·바닥 얼룩이 새로고침해도 같다. */
  seed: number;
  changePct: number | null;
  spark: number[];
  alert: boolean;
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
}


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

function backdrop(ctx: CanvasRenderingContext2D, L: Layout, grade: number, decor: Set<string>, t: number) {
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
    rect(ctx, PAL.glass, x + 2, 7, 26, 16);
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
  hand(5, (now.getSeconds() + (t % 1)) / 60, PAL.red);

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
const POSTS = [78, 58, 98, 40, 112];

function productionLine(ctx: CanvasRenderingContext2D, L: Layout, i: number, line: SceneLine | null, decor: Set<string>, t: number) {
  const { x, y } = cell(i, L);
  const live = line?.live;
  const shut = !!live && !live.open;
  const change = live?.change15 ?? line?.changePct ?? 0;
  const color = !line || line.changePct === null ? PAL.flat : (line.changePct ?? 0) >= 0 ? PAL.up : PAL.down;
  // 벨트 속도: 살아 있으면 작업자 수(거래량)와 15분 변동, 아니면 예전처럼 오늘 변동.
  const speed = !line || shut ? 0
    : live ? 3 + live.workers * 5 + Math.min(Math.abs(change), 5) * 3
    : 8 + Math.min(Math.abs(line.changePct ?? 0), 10) * 7;
  const beltX = x + 28, beltY = y + 38, beltW = 108;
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
    const crew = CREW[(i + k) % CREW.length];
    rect(ctx, PAL.shadow, wx + 1, y + 41, 9, 1);
    drawSprite(ctx, lifting ? WORKER_LIFT : WORKER, wx, wy, crew, (i + k) % 2 === 1);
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

  // 끝의 하역장 — 입고면 상자가 높이 쌓이고 트럭이 원료를 내린다, 출고면 택배차가 떠난다.
  rect(ctx, PAL.woodLight, x + 137, y + 44, 7, 2);
  if (line && !shut) {
    const stack = flow === "in" ? 4 : flow === "out" ? 1 : 1 + (seed >> 3) % 3;
    for (let k = 0; k < stack; k++) {
      rect(ctx, PAL.frame, x + 137, y + 37 - k * 6, 7, 6);
      rect(ctx, PAL.crate, x + 138, y + 38 - k * 6, 5, 4);
      rect(ctx, PAL.crateLight, x + 138, y + 38 - k * 6, 5, 1);
    }
    if (flow === "in") truck(ctx, x, y, t);
    if (flow === "out") van(ctx, x, y, t, speed);
  }

  // 셔터 — 장이 닫혔다. 벨트·작업자 자리를 덮는다(글자 "휴무 · 다음 개장" 은 DOM).
  if (shut) shutter(ctx, x, y);
}

/** 입고 트럭: 하역장 앞에 서서 원료 상자를 하나씩 내린다. */
function truck(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const tx = x + 118, ty = y + 30;
  rect(ctx, PAL.shadow, tx + 1, ty + 12, 18, 2);
  rect(ctx, PAL.frame, tx - 1, ty + 1, 13, 10);
  rect(ctx, RAMP.green[1], tx, ty + 2, 11, 8);          // 짐칸
  rect(ctx, RAMP.green[2], tx, ty + 2, 11, 1);
  rect(ctx, PAL.frame, tx + 11, ty + 4, 7, 7);
  rect(ctx, RAMP.green[2], tx + 12, ty + 5, 5, 5);      // 운전석
  rect(ctx, PAL.glass, tx + 14, ty + 6, 3, 2);
  for (const wx of [tx + 2, tx + 13]) rect(ctx, PAL.frame, wx, ty + 11, 3, 2);
  // 내리는 상자 — 짐칸에서 쌓인 곳으로 옮겨 간다
  const f = (t * 0.8) % 1;
  rect(ctx, PAL.crateDark, tx + 3 + Math.round(f * 14), ty - 2 - Math.round(Math.sin(f * Math.PI) * 4), 4, 3);
}

/** 출고 택배차: 짐을 싣고 오른쪽으로 떠났다가 다시 온다. 빠를수록 자주. */
function van(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, speed: number) {
  const cycle = Math.max(1.2, 4 - speed / 12);
  const f = (t % cycle) / cycle;
  const dx = f < 0.5 ? 0 : Math.round((f - 0.5) * 2 * 30);   // 반은 서 있고 반은 떠난다
  const vx = x + 120 + dx, vy = y + 31;
  if (vx > x + 140) return;                                  // 칸 밖으로 나가면 안 그린다(옆 라인을 침범하지 않게)
  const w = Math.min(18, x + 144 - vx);
  rect(ctx, PAL.frame, vx - 1, vy, w + 1, 11);
  rect(ctx, PAL.white, vx, vy + 1, w - 1, 8);
  rect(ctx, RAMP.red[2], vx, vy + 5, w - 1, 2);            // 택배 띠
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
  backdrop(ctx, L, state.grade, decor, t);
  for (let i = 0; i < capacity(L); i++) productionLine(ctx, L, i, state.lines[i] ?? null, decor, t);
  if (decor.has("cat")) cat(ctx, L.hall, t);
  office(ctx, L, decor, t, state.currencies.length);
  slots(state.currencies.length, L).forEach((s, i) =>
    vault(ctx, s.vault, state.cashRatio[state.currencies[i]] ?? null));
}
