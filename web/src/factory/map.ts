/** 세계 지도 — 시장이 곧 지역이다(`game.REGIONS`). 지역마다 그날 성적을 날씨로 그린다.
 *  색은 `RAMP` 에서만, 빛은 왼쪽 위(`docs/FACTORY.md` 디자인 규칙). 글자는 DOM 이 얹는다. */
import { PAL, RAMP } from "./sprites";

export type Weather = "sun" | "cloud" | "rain" | null;

export interface MapRegion {
  id: string;
  open: boolean;
  weather: Weather;
  /** 보유 종목 수. 0 이면 빈 땅(공사 표지). */
  count: number;
}

/** 지역 자리. 서버 표에 없는 id 는 그리지 않는다 — 새 지역은 여기 자리를 먼저 만든다. */
export const SPOTS: Record<string, { land: Array<[number, number, number, number]>;
  bx: number; by: number; label: [number, number] }> = {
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

const W = 480, H = 270;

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

function boat(ctx: CanvasRenderingContext2D, t: number) {
  const span = 120;
  const phase = (t * 8) % (span * 2);
  const right = phase < span;
  const x = 190 + (right ? phase : span * 2 - phase);
  const y = 140 + Math.round(Math.sin(t * 2));
  rect(ctx, RAMP.chalk[2], x + 4, y - 7, 1, 6);
  rect(ctx, RAMP.chalk[2], right ? x + 5 : x + 1, y - 7, 3, 4);
  rect(ctx, PAL.frame, x, y - 1, 12, 3);
  rect(ctx, RAMP.red[2], x + 1, y - 1, 10, 2);
  rect(ctx, RAMP.sky[3], x - 2 + (right ? -2 : 14), y + 2, 2, 1);
}

export function drawMap(ctx: CanvasRenderingContext2D, regions: MapRegion[], t: number) {
  ctx.imageSmoothingEnabled = false;
  sea(ctx, t);
  for (const r of regions) {
    const spot = SPOTS[r.id];
    if (spot) land(ctx, spot.land, r.open);
  }
  boat(ctx, t);
  for (const r of regions) {
    const spot = SPOTS[r.id];
    if (!spot) continue;
    if (!r.open) { fog(ctx, spot.bx, spot.by, t); continue; }
    if (r.count === 0) { construction(ctx, spot.bx, spot.by + 10); continue; }
    if (r.id === "seoul") factory(ctx, spot.bx, spot.by, t);
    else if (r.id === "crypto") rig(ctx, spot.bx, spot.by, t);
    else if (r.id === "newyork") towers(ctx, spot.bx, spot.by - 30, t);
    else if (r.id === "tokyo") tower(ctx, spot.bx, spot.by, t);
    else factory(ctx, spot.bx, spot.by, t);
  }
  for (const r of regions) {
    const spot = SPOTS[r.id];
    if (spot && r.open && r.count > 0) sky(ctx, spot.bx + (r.id === "newyork" ? 96 : 40), spot.by - 26, r.weather, t);
  }
}

/** 그날 지역 보유분의 평가액 가중 평균 변동 → 날씨. 문턱은 ±0.5%. */
export function weatherOf(changes: Array<{ change: number | null; value: number | null }>): Weather {
  let sum = 0, weight = 0;
  for (const c of changes) {
    if (c.change === null) continue;
    const w = c.value && c.value > 0 ? c.value : 1;
    sum += c.change * w;
    weight += w;
  }
  if (!weight) return null;
  const avg = sum / weight;
  return avg > 0.5 ? "sun" : avg < -0.5 ? "rain" : "cloud";
}
