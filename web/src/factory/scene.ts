/** 공장 장면 한 장. 논리 해상도 480×270 에 그리고 CSS 가 키운다.
 *  글자는 여기 그리지 않는다 — `FactoryApp` 이 같은 좌표(`cell`·`OFFICE`·`VAULTS`)로
 *  DOM 을 얹는다. 좌표를 두 곳에 적으면 그림과 글자가 어긋난다. */
import { BOSS, CREW, PAL, PLANT, TROPHY, WORKER, WORKER_LIFT, drawSprite } from "./sprites";

export const W = 480;
export const H = 270;
export const MAX_LINES = 8;

const HALL = { x: 6, y: 34, w: 300, h: 230 };
export const OFFICE = { x: 312, y: 34, w: 162, h: 116 };
export const VAULTS = [
  { currency: "KRW", x: 314, y: 158, w: 78, h: 104 },
  { currency: "USD", x: 396, y: 158, w: 78, h: 104 },
];

export function cell(i: number) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return { x: HALL.x + 4 + col * 148, y: HALL.y + 4 + row * 56, w: 144, h: 54 };
}

export interface SceneLine {
  changePct: number | null;
  spark: number[];
  alert: boolean;
}

export interface SceneState {
  lines: Array<SceneLine | null>;
  grade: number;
  /** 산 장식 id (`game.SHOP`). 등급은 창문 수만 정하고, 장식은 사야 생긴다. */
  decor: string[];
  /** 통화별 현금 비중 0~1. 없는 통화는 빈 금고. */
  cashRatio: Record<string, number | null>;
}

function rect(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function backdrop(ctx: CanvasRenderingContext2D, grade: number, decor: Set<string>, t: number) {
  // 벽: 벽돌 줄눈
  rect(ctx, PAL.wall, 0, 0, W, H);
  for (let y = 0; y < 32; y += 6) {
    rect(ctx, PAL.wallLine, 0, y, W, 1);
    for (let x = (y / 6) % 2 ? 0 : 6; x < W; x += 12) rect(ctx, PAL.wallLine, x, y, 1, 6);
  }
  rect(ctx, PAL.wallDark, 0, 31, W, 2);
  // 창문 — 등급이 오르면 늘어난다
  const windows = Math.min(2 + grade, 8);
  // 가운데(시계 자리)를 비우고 양쪽 절반에 나눠 단다 — 여덟 개면 하나가 시계를 덮었다.
  const left = Math.ceil(windows / 2);
  for (let i = 0; i < windows; i++) {
    const side = i < left ? 0 : 1;
    const k = side ? i - left : i;
    const n = side ? windows - left : left;
    const x = (side ? 262 : 8) + (k + 0.5) * (210 / n) - 15;
    rect(ctx, PAL.frame, x, 5, 30, 20);
    rect(ctx, PAL.glass, x + 2, 7, 26, 16);
    rect(ctx, PAL.frame, x + 14, 7, 2, 16);
    rect(ctx, PAL.frame, x + 2, 14, 26, 2);
    rect(ctx, PAL.glassLight, x + 4, 9, 6, 2);
  }
  // 시계 — 실제 시각
  const now = new Date();
  const cx = 240, cy = 15;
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
  // 가운데 세로 배관
  rect(ctx, PAL.metalDark, HALL.x + 147, HALL.y, 4, HALL.h);
  rect(ctx, PAL.metalLight, HALL.x + 148, HALL.y, 1, HALL.h);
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

function productionLine(ctx: CanvasRenderingContext2D, i: number, line: SceneLine | null, decor: Set<string>, t: number) {
  const { x, y } = cell(i);
  const crew = CREW[i % CREW.length];
  const change = line?.changePct ?? 0;
  const color = !line || line.changePct === null ? PAL.flat : change >= 0 ? PAL.up : PAL.down;
  // 컨베이어 속도는 오늘 변동의 크기다
  const speed = line ? 8 + Math.min(Math.abs(change), 10) * 7 : 0;
  const beltX = x + 28, beltY = y + 38, beltW = 108;

  // 기계 + 모니터
  rect(ctx, PAL.frame, x + 2, y + 22, 26, 24);
  rect(ctx, line ? PAL.metal : PAL.metalDark, x + 3, y + 23, 24, 22);
  rect(ctx, PAL.metalLight, x + 3, y + 23, 24, 1);
  sparkline(ctx, line?.spark ?? [], x + 5, y + 26, 20, 11, color);
  rect(ctx, PAL.metalDark, x + 6, y + 40, 4, 3);
  rect(ctx, line ? color : PAL.metalDark, x + 20, y + 40, 4, 3);
  // 경고등
  if (line?.alert) rect(ctx, Math.floor(t * 3) % 2 ? PAL.red : PAL.frame, x + 13, y + 19, 4, 3);

  // 작업자 — 벨트 뒤에 선다
  const lifting = line && change > 0.3;
  const bob = line ? Math.round(Math.sin(t * (lifting ? 6 : 2) + i) * (lifting ? 1.5 : 0.6)) : 0;
  const wx = x + 78, wy = y + 25 + bob;
  drawSprite(ctx, lifting ? WORKER_LIFT : WORKER, wx, wy, crew, i % 2 === 1);
  if (lifting) {
    rect(ctx, PAL.crateDark, wx + 2, wy - 6, 6, 5);
    rect(ctx, PAL.up, wx + 3, wy - 5, 4, 3);
  }
  if (line && change < -3) rect(ctx, PAL.glass, wx + 9, wy + 2 + (Math.floor(t * 2) % 3), 1, 2);

  // 벨트
  rect(ctx, PAL.frame, beltX - 1, beltY - 1, beltW + 2, 8);
  const gold = decor.has("goldbelt");
  rect(ctx, gold ? PAL.goldDark : PAL.belt, beltX, beltY, beltW, 6);
  const offset = (t * speed) % 6;
  for (let sx = beltX + offset; sx < beltX + beltW; sx += 6) rect(ctx, gold ? PAL.gold : PAL.beltLine, sx, beltY + 1, 1, 4);
  for (const lx of [beltX + 4, beltX + beltW - 6]) rect(ctx, PAL.metalDark, lx, beltY + 7, 2, 6);

  // 상자 — 오르면 초록, 내리면 빨강
  if (line) {
    const gap = 22;
    const shift = (t * speed) % gap;
    for (let bx = beltX + shift - gap; bx < beltX + beltW - 6; bx += gap) {
      if (bx < beltX) continue;
      rect(ctx, PAL.crateDark, bx, beltY - 6, 7, 6);
      rect(ctx, PAL.crate, bx + 1, beltY - 5, 5, 4);
      rect(ctx, color, bx + 2, beltY - 4, 3, 2);
    }
  }
  // 로봇 팔 — 라인이 돌 때만 움직인다
  if (decor.has("robot")) {
    const rx = x + 112, swing = line ? Math.round(Math.sin(t * (speed / 6)) * 4) : 0;
    rect(ctx, PAL.metalDark, rx, y + 20, 6, 3);
    rect(ctx, PAL.metal, rx + 2, y + 23, 2, 6);
    rect(ctx, PAL.metalLight, rx + 2 + swing, y + 29, 2, 2);
    rect(ctx, PAL.metal, rx + 1 + swing, y + 31, 4, 1);
    rect(ctx, PAL.y, rx + 2, y + 21, 2, 1);
  }
  // 끝의 팔레트
  rect(ctx, PAL.woodLight, x + 137, y + 44, 7, 2);
}

function office(ctx: CanvasRenderingContext2D, decor: Set<string>, t: number) {
  const { x, y, w, h } = OFFICE;
  rect(ctx, PAL.frame, x - 2, y - 2, w + 4, h + 4);
  rect(ctx, PAL.wall, x, y, w, h);
  rect(ctx, PAL.floorDark, x, y + h - 22, w, 22);
  for (let fx = x; fx < x + w; fx += 12) rect(ctx, PAL.floor, fx, y + h - 22, 1, 22);
  // 판 두 개(글자는 DOM). 칠판색
  for (let i = 0; i < 2; i++) {
    const bx = x + 4 + i * 79;
    rect(ctx, PAL.frame, bx, y + 4, 75, 42);
    rect(ctx, "#1f3a2e", bx + 2, y + 6, 71, 38);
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
    rect(ctx, "#7a2f3a", x + 4, y + h - 30, 24, 6);
    rect(ctx, "#9c3d4b", x + 4, y + h - 24, 24, 5);
    rect(ctx, "#5e2430", x + 4, y + h - 19, 3, 3);
    rect(ctx, "#5e2430", x + 25, y + h - 19, 3, 3);
  }
  if (decor.has("aquarium")) {
    const ax = x + 30, ay = y + h - 38;
    rect(ctx, PAL.frame, ax, ay, 18, 14);
    rect(ctx, "#2f7fb5", ax + 1, ay + 2, 16, 11);
    rect(ctx, PAL.leaf, ax + 3, ay + 9, 1, 4);
    rect(ctx, PAL.leaf, ax + 13, ay + 8, 1, 5);
    const fx = ax + 2 + Math.round((Math.sin(t * 0.8) + 1) * 6);
    rect(ctx, "#ff9f43", fx, ay + 5, 3, 2);
    rect(ctx, PAL.white, ax + 8, ay + 3 + (Math.floor(t * 2) % 6), 1, 1);
    rect(ctx, PAL.wood, ax + 2, ay + 14, 14, 8);
  }
  if (decor.has("vending")) {
    const vx = x + w - 20, vy = y + h - 46;
    rect(ctx, PAL.frame, vx, vy, 16, 26);
    rect(ctx, "#c0392b", vx + 1, vy + 1, 14, 24);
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

function vault(ctx: CanvasRenderingContext2D, v: (typeof VAULTS)[number], ratio: number | null) {
  const { x, y, w, h } = v;
  rect(ctx, PAL.frame, x - 2, y - 2, w + 4, h + 4);
  rect(ctx, PAL.metalDark, x, y, w, h);
  rect(ctx, PAL.metal, x + 3, y + 14, w - 6, h - 17);
  rect(ctx, "#2b3038", x + 5, y + 16, w - 10, h - 21);
  if (ratio === null) return;
  // 금괴: 현금 비중만큼
  const cols = 6, rows = 9;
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
function cat(ctx: CanvasRenderingContext2D, t: number) {
  const span = HALL.w - 40;
  const phase = (t * 10) % (span * 2);
  const right = phase < span;
  const cx = HALL.x + 20 + (right ? phase : span * 2 - phase);
  const cy = HALL.y + HALL.h - 7;
  const step = Math.floor(t * 6) % 2;
  const col = "#3a3a44";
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
  const decor = new Set(state.decor);
  backdrop(ctx, state.grade, decor, t);
  for (let i = 0; i < MAX_LINES; i++) productionLine(ctx, i, state.lines[i] ?? null, decor, t);
  if (decor.has("cat")) cat(ctx, t);
  office(ctx, decor, t);
  for (const v of VAULTS) vault(ctx, v, state.cashRatio[v.currency] ?? null);
}
