/** 세계 지도 — 시장이 곧 지역이다(`game.REGIONS`). 지역마다 그날 성적을 날씨로 그린다.
 *  색은 `RAMP` 에서만, 빛은 왼쪽 위(`docs/FACTORY.md` 디자인 규칙). 글자는 DOM 이 얹는다. */
import { PAL, RAMP } from "./sprites";

export type Weather = "sun" | "cloud" | "rain" | null;

export interface MapRegion {
  id: string;
  open: boolean;
  /** 지은 건물 단계(0~3). */
  level: number;
  weather: Weather;
  /** 보유 종목 수. 0 이면 빈 땅(공사 표지). */
  count: number;
}

/** 지역 자리. 서버 표에 없는 id 는 그리지 않는다 — 새 지역은 여기 자리를 먼저 만든다. */
type Spot = { land: Array<[number, number, number, number]>; bx: number; by: number; label: [number, number] };
export const SPOTS: Record<string, Spot> = {
  seoul: {
    land: [[40, 78, 130, 96], [28, 98, 160, 72], [52, 168, 110, 26], [70, 62, 80, 20]],
    bx: 84, by: 112, label: [44, 196],
  },
  crypto: {
    land: [[214, 178, 84, 44], [224, 168, 60, 12], [226, 220, 56, 10]],
    bx: 238, by: 176, label: [206, 236],
  },
  newyork: {
    land: [[326, 56, 136, 120], [340, 44, 104, 16], [334, 174, 112, 22]],
    bx: 352, by: 66, label: [330, 200],
  },
  tokyo: {
    land: [[222, 40, 58, 40], [232, 32, 38, 10]],
    bx: 236, by: 44, label: [214, 86],
  },
};

/** 세로 지도(폰). 섬 모양은 그대로 두고 **옮기기만** 한다 — 본사가 맨 위, 지사가 아래로.
 *  모양을 두 벌 그리면 한쪽만 고쳐지는 날이 온다. 옮길 거리만 여기 적는다. */
const PORTRAIT_SHIFT: Record<string, [number, number]> = {
  seoul: [-18, -47], crypto: [-170, 35], tokyo: [-180, 300], newyork: [-304, 415],
};
function shift(sp: Spot, [dx, dy]: [number, number]): Spot {
  return { land: sp.land.map(([x, y, w, h]) => [x + dx, y + dy, w, h]), bx: sp.bx + dx, by: sp.by + dy,
           label: [sp.label[0] + dx, sp.label[1] + dy] };
}
export const PORTRAIT_SPOTS: Record<string, Spot> = Object.fromEntries(
  Object.entries(SPOTS).map(([id, sp]) => [id, shift(sp, PORTRAIT_SHIFT[id] ?? [0, 0])]));
export const MAP_SIZE = { landscape: { W: 480, H: 270 }, portrait: { W: 180, H: 650 } } as const;
export const spotsOf = (portrait: boolean) => (portrait ? PORTRAIT_SPOTS : SPOTS);

// 지금 그리는 지도의 크기·자리. `drawMap` 이 그리기 전에 정한다(한 프레임 안에서만 쓴다).
let W = 480, H = 270;
let SP: Record<string, Spot> = SPOTS;

function rect(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function sea(ctx: CanvasRenderingContext2D, t: number) {
  rect(ctx, RAMP.sky[1], 0, 0, W, H);
  // 물결 — 고정 격자에서 시간에 따라 반짝인다
  for (let y = 6; y < H; y += 12) {
    for (let x = (y / 12) % 2 ? 0 : 10; x < W; x += 20) {
      const on = Math.floor(t * 1.5 + x * 0.13 + y * 0.07) % 3 === 0;
      rect(ctx, on ? RAMP.sky[2] : RAMP.sky[0], x, y, 4, 1);
    }
  }
}

function land(ctx: CanvasRenderingContext2D, parts: Array<[number, number, number, number]>, open: boolean) {
  // 그림자(오른쪽 아래) → 모래 테두리 → 풀. 빛은 왼쪽 위.
  for (const [x, y, w, h] of parts) rect(ctx, RAMP.sky[0], x + 3, y + 3, w, h);
  for (const [x, y, w, h] of parts) rect(ctx, open ? RAMP.wall[3] : RAMP.metal[2], x - 2, y - 2, w + 4, h + 4);
  for (const [x, y, w, h] of parts) rect(ctx, open ? RAMP.green[2] : RAMP.metal[1], x, y, w, h);
  for (const [x, y, w] of parts) rect(ctx, open ? RAMP.green[3] : RAMP.metal[2], x, y, w, 1);
}

function factory(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  rect(ctx, PAL.shadow, x + 2, y + 38, 60, 3);
  rect(ctx, PAL.frame, x - 1, y + 9, 62, 30);
  rect(ctx, RAMP.wall[1], x, y + 10, 60, 28);
  rect(ctx, RAMP.wall[2], x, y + 10, 60, 1);
  for (let k = 0; k < 4; k++) {
    rect(ctx, PAL.frame, x + 4 + k * 14, y + 16, 9, 8);
    rect(ctx, RAMP.sky[2], x + 5 + k * 14, y + 17, 7, 6);
  }
  rect(ctx, PAL.frame, x + 24, y + 28, 12, 10);
  rect(ctx, RAMP.wood[2], x + 25, y + 29, 10, 9);
  // 굴뚝과 연기
  rect(ctx, PAL.frame, x + 46, y - 6, 8, 16);
  rect(ctx, RAMP.red[2], x + 47, y - 5, 6, 15);
  for (let k = 0; k < 3; k++) {
    const rise = (t * 6 + k * 7) % 21;
    rect(ctx, RAMP.chalk[2], x + 48 + Math.round(Math.sin(t + k) * 2), y - 8 - rise, 3, 2);
  }
}

function rig(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  rect(ctx, PAL.shadow, x + 2, y + 24, 34, 2);
  for (let k = 0; k < 2; k++) {
    const rx = x + k * 18;
    rect(ctx, PAL.frame, rx - 1, y - 1, 16, 25);
    rect(ctx, RAMP.metal[1], rx, y, 14, 23);
    rect(ctx, RAMP.metal[2], rx, y, 14, 1);
    for (let led = 0; led < 4; led++) {
      const on = Math.floor(t * 4 + led + k * 2) % 3 !== 0;
      rect(ctx, on ? RAMP.green[3] : RAMP.green[0], rx + 3, y + 4 + led * 5, 2, 2);
      rect(ctx, RAMP.metal[0], rx + 7, y + 4 + led * 5, 5, 2);
    }
  }
  // 야자수
  rect(ctx, RAMP.wood[1], x + 44, y + 4, 2, 20);
  rect(ctx, RAMP.green[2], x + 38, y + 1, 14, 3);
  rect(ctx, RAMP.green[3], x + 40, y, 10, 1);
}

function towers(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const blocks: Array<[number, number, number]> = [[0, 40, 16], [18, 70, 20], [40, 54, 14], [56, 88, 18], [76, 46, 16]];
  for (const [dx, h, w] of blocks) {
    const top = y + 100 - h;
    rect(ctx, PAL.shadow, x + dx + 2, y + 100, w, 2);
    rect(ctx, PAL.frame, x + dx - 1, top - 1, w + 2, h + 1);
    rect(ctx, RAMP.metal[2], x + dx, top, w, h);
    rect(ctx, RAMP.metal[3], x + dx, top, 1, h);
    rect(ctx, RAMP.metal[1], x + dx + w - 1, top, 1, h);
    for (let wy = top + 4; wy < y + 96; wy += 6) {
      for (let wx = x + dx + 3; wx < x + dx + w - 3; wx += 4) {
        const lit = (wx * 7 + wy * 13 + Math.floor(t / 3)) % 5 < 2;
        rect(ctx, lit ? RAMP.gold[3] : RAMP.metal[0], wx, wy, 2, 3);
      }
    }
  }
  // 가장 높은 빌딩 꼭대기 불빛
  rect(ctx, Math.floor(t * 2) % 2 ? RAMP.red[3] : RAMP.red[1], x + 64, y + 9, 2, 2);
}

function tower(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  // 붉은·흰 띠의 철탑과 낮은 집 두 채. 철탑은 아래로 갈수록 벌어진다.
  const cx = x + 18;
  rect(ctx, PAL.shadow, cx - 7, y + 31, 17, 2);
  for (let k = 0; k < 30; k++) {
    const half = Math.round(1 + (k / 30) * 6);
    const col = Math.floor(k / 5) % 2 ? RAMP.chalk[2] : RAMP.red[2];
    rect(ctx, col, cx - half, y + k, 1, 1);
    rect(ctx, col, cx + half, y + k, 1, 1);
    if (k % 5 === 0) rect(ctx, col, cx - half, y + k, half * 2 + 1, 1);
  }
  rect(ctx, PAL.frame, cx - 3, y + 10, 7, 3);
  rect(ctx, RAMP.sky[2], cx - 2, y + 11, 5, 1);
  rect(ctx, RAMP.red[2], cx, y - 8, 1, 8);
  rect(ctx, Math.floor(t * 2) % 2 ? RAMP.red[3] : RAMP.red[1], cx, y - 9, 1, 1);
  for (const [hx, hw] of [[x - 2, 10], [x + 28, 12]]) {
    rect(ctx, PAL.frame, hx - 1, y + 21, hw + 2, 10);
    rect(ctx, RAMP.wall[2], hx, y + 24, hw, 7);
    rect(ctx, RAMP.metal[1], hx - 1, y + 21, hw + 2, 3);
    rect(ctx, RAMP.sky[2], hx + 2, y + 26, 2, 2);
  }
}

function fog(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  // 준비 중인 지역 — 공사 표지와 안개
  rect(ctx, RAMP.wood[1], x + 12, y + 14, 2, 14);
  rect(ctx, PAL.frame, x + 2, y + 4, 24, 12);
  rect(ctx, RAMP.gold[2], x + 3, y + 5, 22, 10);
  for (let k = 0; k < 4; k++) rect(ctx, PAL.frame, x + 5 + k * 6, y + 7 + (k % 2) * 3, 3, 3);
  const drift = Math.round(Math.sin(t * 0.5) * 4);
  for (let k = 0; k < 3; k++) rect(ctx, RAMP.metal[4], x - 8 + drift + k * 16, y + 24 + (k % 2) * 4, 18, 3);
}

function construction(ctx: CanvasRenderingContext2D, x: number, y: number) {
  // 열렸지만 아직 아무것도 없는 땅 — 말뚝과 줄
  for (let k = 0; k < 4; k++) rect(ctx, RAMP.wood[1], x + k * 14, y + 20, 2, 10);
  rect(ctx, RAMP.gold[2], x, y + 23, 44, 1);
}

function sky(ctx: CanvasRenderingContext2D, x: number, y: number, weather: Weather, t: number) {
  if (weather === "sun") {
    const pulse = Math.floor(t * 2) % 2;
    rect(ctx, RAMP.gold[1], x - 1, y - 1, 12, 12);
    rect(ctx, RAMP.gold[2], x, y, 10, 10);
    rect(ctx, RAMP.gold[3], x + 2, y + 2, 3, 3);
    for (const [dx, dy] of [[4, -4 - pulse], [4, 12 + pulse], [-4 - pulse, 4], [12 + pulse, 4]]) {
      rect(ctx, RAMP.gold[2], x + dx, y + dy, 2, 2);
    }
    return;
  }
  if (!weather) return;
  const c = weather === "rain" ? RAMP.metal[3] : RAMP.chalk[2];
  rect(ctx, c, x - 4, y + 3, 22, 6);
  rect(ctx, c, x, y, 12, 4);
  rect(ctx, weather === "rain" ? RAMP.metal[2] : RAMP.wall[3], x - 4, y + 8, 22, 1);
  if (weather === "rain") {
    for (let k = 0; k < 5; k++) {
      const fall = (t * 30 + k * 9) % 18;
      rect(ctx, RAMP.sky[3], x - 2 + k * 4, y + 10 + fall, 1, 3);
    }
  }
}

/** 본사에서 지사까지의 뱃길. 종목을 가진 지역만 잇는다 — 돈이 오가는 길이 아니라(통화를 바꾸지
 *  않는다) "여기도 내 공장이 있다" 를 보이는 선이다. 점선 위를 배가 오간다. */
const HQ = "seoul";
function dock(id: string): [number, number] {
  const s = SP[id];
  // 각 섬의 물가 쪽 한 점. 건물 기준점에서 아래·옆으로 조금 비킨 자리.
  const at: Record<string, [number, number]> = {
    seoul: [s.bx + 112, s.by + 46], crypto: [s.bx - 32, s.by + 20],
    newyork: [s.bx - 30, s.by + 44], tokyo: [s.bx - 18, s.by + 10],
  };
  return at[id] ?? [s.bx, s.by];
}

function route(ctx: CanvasRenderingContext2D, id: string, k: number, t: number) {
  const [x0, y0] = dock(HQ), [x1, y1] = dock(id);
  const len = Math.hypot(x1 - x0, y1 - y0);
  for (let d = 0; d < len; d += 6) {
    const f = d / len;
    rect(ctx, RAMP.sky[3], x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, 2, 1);
  }
  // 배는 길마다 시차를 두고 오간다.
  const phase = ((t * 10 + k * 37) % (len * 2)) / len;
  const f = phase < 1 ? phase : 2 - phase;
  const right = (phase < 1) === (x1 > x0);
  const bx = Math.round(x0 + (x1 - x0) * f) - 6, by = Math.round(y0 + (y1 - y0) * f + Math.sin(t * 2 + k));
  rect(ctx, RAMP.chalk[2], bx + 4, by - 7, 1, 6);
  rect(ctx, RAMP.chalk[2], right ? bx + 5 : bx + 1, by - 7, 3, 4);
  rect(ctx, PAL.frame, bx, by - 1, 12, 3);
  rect(ctx, RAMP.red[2], bx + 1, by - 1, 10, 2);
}

function boat(ctx: CanvasRenderingContext2D, t: number) {
  const span = 120;
  const phase = (t * 8) % (span * 2);
  const right = phase < span;
  const x = (W === 480 ? 190 : 20) + (right ? phase : span * 2 - phase);
  const y = (W === 480 ? 140 : 178) + Math.round(Math.sin(t * 2));
  rect(ctx, RAMP.chalk[2], x + 4, y - 7, 1, 6);
  rect(ctx, RAMP.chalk[2], right ? x + 5 : x + 1, y - 7, 3, 4);
  rect(ctx, PAL.frame, x, y - 1, 12, 3);
  rect(ctx, RAMP.red[2], x + 1, y - 1, 10, 2);
  rect(ctx, RAMP.sky[3], x - 2 + (right ? -2 : 14), y + 2, 2, 1);
}

/** 지역 건물 — 단계마다 하나씩 더한다. 자리는 각 지역 기본 건물 기준. */
function builds(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, level: number, t: number) {
  if (id === "seoul") {
    if (level >= 1) {        // 공장 2층 — 굴뚝 왼쪽
      rect(ctx, PAL.frame, x - 1, y, 42, 10);
      rect(ctx, RAMP.wall[1], x, y + 1, 40, 9);
      rect(ctx, RAMP.wall[2], x, y + 1, 40, 1);
      for (let k = 0; k < 3; k++) rect(ctx, RAMP.sky[2], x + 4 + k * 13, y + 4, 7, 4);
    }
    if (level >= 2) {        // 물류 창고 — 오른쪽
      rect(ctx, PAL.shadow, x + 68, y + 38, 26, 3);
      rect(ctx, PAL.frame, x + 65, y + 19, 28, 20);
      rect(ctx, RAMP.metal[2], x + 66, y + 20, 26, 18);
      rect(ctx, RAMP.metal[3], x + 66, y + 20, 26, 1);
      for (let k = 0; k < 5; k++) rect(ctx, RAMP.metal[1], x + 70, y + 26 + k * 2, 18, 1);
    }
    if (level >= 3) {        // 본사 빌딩 — 왼쪽 뒤로 높게
      rect(ctx, PAL.shadow, x - 26, y + 38, 20, 3);
      rect(ctx, PAL.frame, x - 29, y - 21, 22, 60);
      rect(ctx, RAMP.metal[3], x - 28, y - 20, 20, 58);
      rect(ctx, RAMP.metal[4], x - 28, y - 20, 1, 58);
      for (let wy = y - 16; wy < y + 34; wy += 5) {
        for (let wx = x - 25; wx < x - 10; wx += 5) {
          rect(ctx, (wx + wy + Math.floor(t / 4)) % 3 ? RAMP.sky[2] : RAMP.gold[3], wx, wy, 3, 3);
        }
      }
    }
  } else if (id === "crypto") {
    if (level >= 1) {        // 채굴기 하나 더 — 왼쪽
      rect(ctx, PAL.frame, x - 21, y - 1, 16, 25);
      rect(ctx, RAMP.metal[1], x - 20, y, 14, 23);
      for (let led = 0; led < 4; led++) {
        const on = Math.floor(t * 4 + led + 5) % 3 !== 0;
        rect(ctx, on ? RAMP.green[3] : RAMP.green[0], x - 17, y + 4 + led * 5, 2, 2);
      }
    }
    if (level >= 2) {        // 태양광 — 앞줄
      for (let k = 0; k < 3; k++) {
        rect(ctx, PAL.frame, x - 2 + k * 14, y + 28, 12, 6);
        rect(ctx, RAMP.sky[0], x - 1 + k * 14, y + 29, 10, 4);
        rect(ctx, RAMP.sky[2], x - 1 + k * 14, y + 29, 10, 1);
      }
    }
    if (level >= 3) {        // 등대 — 불빛이 돈다
      const lx = x + 53, ly = y - 14;
      rect(ctx, PAL.frame, lx - 1, ly, 8, 31);
      for (let k = 0; k < 6; k++) rect(ctx, k % 2 ? RAMP.chalk[2] : RAMP.red[2], lx, ly + 6 + k * 4, 6, 4);
      rect(ctx, RAMP.gold[2], lx + 1, ly + 1, 4, 4);
      const beam = Math.floor(t * 2) % 2 ? 1 : -1;
      rect(ctx, RAMP.gold[3], beam > 0 ? lx + 6 : lx - 10, ly + 2, 10, 1);
    }
  } else if (id === "newyork") {
    const blocks: Array<[number, number, number]> = [[0, 40, 16], [18, 70, 20], [40, 54, 14], [56, 88, 18], [76, 46, 16]];
    if (level >= 1) {        // 옥상 정원
      for (const [dx, h, w] of blocks) {
        rect(ctx, RAMP.green[2], x + dx, y + 100 - h - 3, w, 3);
        rect(ctx, RAMP.green[3], x + dx + 2, y + 100 - h - 4, 3, 1);
      }
    }
    if (level >= 2) {        // 전광판 — 글자 대신 흐르는 띠
      rect(ctx, PAL.frame, x + 2, y + 104, 40, 12);
      rect(ctx, RAMP.chalk[0], x + 3, y + 105, 38, 10);
      for (let k = 0; k < 6; k++) {
        const fx = x + 3 + ((k * 7 + Math.floor(t * 10)) % 38);
        rect(ctx, k % 2 ? RAMP.green[3] : RAMP.gold[2], fx, y + 108 + (k % 3), 3, 2);
      }
    }
    if (level >= 3) {        // 마천루 — 빌딩 숲 왼쪽 끝, 섬 위로 솟는다(오른쪽 위는 날씨 자리)
      rect(ctx, PAL.shadow, x - 13, y + 100, 12, 2);
      rect(ctx, PAL.frame, x - 16, y - 11, 14, 112);
      rect(ctx, RAMP.metal[3], x - 15, y - 10, 12, 110);
      rect(ctx, RAMP.metal[4], x - 15, y - 10, 1, 110);
      for (let wy = y - 6; wy < y + 96; wy += 5) rect(ctx, (wy + Math.floor(t)) % 4 ? RAMP.sky[2] : RAMP.gold[3], x - 12, wy, 6, 2);
      rect(ctx, RAMP.metal[3], x - 10, y - 18, 2, 7);
      rect(ctx, Math.floor(t * 2) % 2 ? RAMP.red[3] : RAMP.red[1], x - 10, y - 19, 2, 1);
    }
  } else if (id === "tokyo") {
    if (level >= 1) {        // 골목 식당 — 왼쪽 집에 붉은 천
      rect(ctx, RAMP.red[2], x - 2, y + 24, 10, 3);
      rect(ctx, RAMP.chalk[2], x + 2, y + 25, 2, 1);
    }
    if (level >= 2) {        // 벚꽃길
      for (const tx of [x - 12, x + 44]) {
        rect(ctx, RAMP.wood[1], tx + 3, y + 26, 2, 7);
        rect(ctx, RAMP.bloom[1], tx, y + 20, 8, 6);
        rect(ctx, RAMP.bloom[2], tx + 1, y + 20, 5, 2);
        rect(ctx, RAMP.bloom[0], tx, y + 25, 8, 1);
      }
      const fall = (t * 6) % 14;
      rect(ctx, RAMP.bloom[2], x - 8 + Math.round(Math.sin(t) * 3), y + 22 + fall, 1, 1);
    }
    if (level >= 3) {        // 고속철 — 섬 아래쪽 선로를 오간다
      rect(ctx, RAMP.metal[1], x - 14, y + 34, 58, 1);
      const run = (t * 12) % 70;
      const tx = x - 14 + (run < 35 ? run : 70 - run);
      rect(ctx, PAL.frame, tx - 1, y + 29, 18, 5);
      rect(ctx, RAMP.chalk[2], tx, y + 30, 16, 3);
      rect(ctx, RAMP.sky[1], tx + 2, y + 30, 12, 1);
    }
  }
}

export function drawMap(ctx: CanvasRenderingContext2D, regions: MapRegion[], t: number, portrait = false) {
  ctx.imageSmoothingEnabled = false;
  ({ W, H } = portrait ? MAP_SIZE.portrait : MAP_SIZE.landscape);
  SP = spotsOf(portrait);
  sea(ctx, t);
  for (const r of regions) {
    const spot = SP[r.id];
    if (spot) land(ctx, spot.land, r.open);
  }
  const linked = regions.filter((r) => r.id !== HQ && r.open && SP[r.id] && (r.count > 0 || r.level > 0));
  if (linked.length) linked.forEach((r, k) => route(ctx, r.id, k, t));
  else boat(ctx, t);   // 아직 지사가 없으면 배 한 척이 그냥 떠다닌다
  for (const r of regions) {
    const spot = SP[r.id];
    if (!spot) continue;
    if (!r.open) { fog(ctx, spot.bx, spot.by, t); continue; }
    if (r.count === 0 && r.level === 0) { construction(ctx, spot.bx, spot.by + 10); continue; }
    if (r.id === "seoul") factory(ctx, spot.bx, spot.by, t);
    else if (r.id === "crypto") rig(ctx, spot.bx, spot.by, t);
    else if (r.id === "newyork") towers(ctx, spot.bx, spot.by - 30, t);
    else if (r.id === "tokyo") tower(ctx, spot.bx, spot.by, t);
    else factory(ctx, spot.bx, spot.by, t);
    builds(ctx, r.id, spot.bx, r.id === "newyork" ? spot.by - 30 : spot.by, r.level, t);
  }
  for (const r of regions) {
    const spot = SP[r.id];
    if (spot && r.open) sky(ctx, spot.bx + (r.id === "newyork" ? 96 : 40), spot.by - 26, r.weather, t);
  }
}

/** 지역 보유분의 그날 변동 — 평가액 가중 평균(%). 명판의 '오늘 %' 는 **내 종목**이다.
 *  날씨는 15단계부터 시장 지수(`outsideOf`)라 "코스피 맑음 · 오늘 −1.2%" 는 이제 맞는 말이다(시장은 올랐고 내 것은 내렸다). */
export function moveOf(changes: Array<{ change: number | null; value: number | null }>): number | null {
  let sum = 0, weight = 0;
  for (const c of changes) {
    if (c.change === null || !c.value || c.value <= 0) continue;   // 값을 모르면 무게도 모른다
    sum += c.change * c.value;
    weight += c.value;
  }
  return weight ? sum / weight : null;
}


/** 창밖은 시장 전체다(15단계) — 이 라인들이 속한 지수 중 **평가액이 제일 큰 쪽**의 날씨.
 *  코스피 종목이 대부분이면 코스피, 코스닥이 더 크면 코스닥. 산 게 없으면 그 시장의 기본 지수.
 *  지수는 서버(`factory/outside.py`)가 고른다 — 상장 시장 표를 화면에 다시 적지 않는다. */
export function outsideOf(
  out: import("../types").FactoryOutside | null,
  lines: Array<{ provider: string; symbol: string; value: number | null }>,
  market: string | null,
): import("../types").OutsideIndex | null {
  if (!out) return null;
  const weight: Record<string, number> = {};
  for (const l of lines) {
    const k = out.items[`${l.provider}:${l.symbol}`]?.index;
    if (k) weight[k] = (weight[k] ?? 0) + (l.value && l.value > 0 ? l.value : 0) + 1e-9;
  }
  const best = Object.entries(weight).sort((a, b) => b[1] - a[1])[0]?.[0] ?? (market ? out.defaults[market] : undefined);
  return best ? out.indexes[best] ?? null : null;
}

