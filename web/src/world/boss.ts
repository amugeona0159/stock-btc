/** 사장 — 플레이어. 누른 곳으로 걸어가고, 닿은 곳에서 말을 건다(사용자 2026-12-14: "사장을 가지고 움직이면서 상호작용").
 *
 *  여기는 **장면과 무관한 계산**만 둔다 — 걸을 수 있는 칸(발 위치 기준, 8px 격자), 길찾기, 말 거는 자리.
 *  좌표는 모두 `layout.ts` 한 벌에서 나온다. 가구·벨트·랙 위로 걷지 않고, 외벽은 사무동 출입문으로만 드나든다.
 *  말 거는 자리는 **자료에 묶인 곳만**(레인·도크·줄 선 트럭·관제실·경비실) — 점수·보상이 생기는 자리는 없다. */
import { type Floor, OFFICE_W, ROW, T } from "./layout";

export const CELL = 8;
type Rect = [number, number, number, number];
const inside = (r: Rect, x: number, y: number) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];

/** 사무동 출입문(외벽) — 사장이 드나드는 유일한 사람 문. */
export const PERSON_DOOR = { x: 5 * T, y: ROW.facade * T };

export interface Grid { cols: number; rows: number; open: Uint8Array }

export function walkGrid(F: Floor): Grid {
  const ox = OFFICE_W * T;
  const yardTop = (ROW.yard + 0.25) * T, yardBottom = ROW.road * T - 4, floorBottom = (ROW.facade - 0.2) * T;
  const allow: Rect[] = [
    [8, 72, ox - 16, 10],                                    // 관제실 — 의자 뒤 통로
    [96, 72, ox - 8 - 96, 40],                               // 관제실 ↔ 휴게실 틈
    [76, 88, ox - 8 - 76, floorBottom - 88],                 // 휴게실(가구 오른쪽)
    [ox - 8, 6 * T, 16, T],                                  // 사무동 ↔ 창고 문
    [ox, (ROW.beltTop - 1) * T, F.W - ox - 4, floorBottom - (ROW.beltTop - 1) * T],   // 창고 바닥(랙 앞 보행로부터 — 랙 뒤는 못 간다)
    [PERSON_DOOR.x, floorBottom - 8, T, yardTop - floorBottom + 16],   // 사무동 출입문
    [0, yardTop, F.W, yardBottom - yardTop],                 // 마당
  ];
  const block: Rect[] = [
    [6, 13 * T - 4, 4 * T, 2 * T + 6],                       // 주차한 승용차
    [6.2 * T - 4, 14.5 * T, 40, 2.75 * T],                   // 경비실(앞 통로 한 줄은 남긴다)
    [F.gate.x, yardBottom - 14, 8, 16],                      // 차단기 기둥(막대는 올라가 있거나 지나갈 수 있는 높이)
  ];
  for (const l of F.lanes) {
    block.push([l.rack.x - 2, 0, 52, (ROW.beltTop - 1) * T]);                       // 랙
    for (const b of [l.inBelt, l.outBelt]) block.push([b.x - 10, b.top - 2, 20, b.bottom - b.top + 8]);  // 벨트
    for (const bay of [l.inBay, l.outBay]) block.push([bay.x - 2, ROW.yard * T, 32, 74]);   // 트럭 대는 자리
  }
  const cols = Math.ceil(F.W / CELL), rows = Math.ceil(F.H / CELL);
  const open = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * CELL + CELL / 2, y = r * CELL + CELL / 2;
    open[r * cols + c] = allow.some((a) => inside(a, x, y)) && !block.some((b) => inside(b, x, y)) ? 1 : 0;
  }
  return { cols, rows, open };
}

export const walkable = (g: Grid, x: number, y: number) => {
  const c = Math.floor(x / CELL), r = Math.floor(y / CELL);
  return c >= 0 && r >= 0 && c < g.cols && r < g.rows && g.open[r * g.cols + c] === 1;
};

/** 가장 가까운 걸을 수 있는 칸(벽을 누르면 벽 앞까지). */
function nearest(g: Grid, x: number, y: number): number | null {
  const c0 = Math.floor(x / CELL), r0 = Math.floor(y / CELL);
  for (let rad = 0; rad < 24; rad++) {
    let best: number | null = null, bd = Infinity;
    for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
      const c = c0 + dc, r = r0 + dr;
      if (c < 0 || r < 0 || c >= g.cols || r >= g.rows || !g.open[r * g.cols + c]) continue;
      const d = dr * dr + dc * dc;
      if (d < bd) { bd = d; best = r * g.cols + c; }
    }
    if (best !== null) return best;
  }
  return null;
}

/** 두 칸 사이가 막힘 없이 이어지나(대각선으로 질러가도 되나). 반 칸씩 걸으며 본다. */
function clear(g: Grid, ax: number, ay: number, bx: number, by: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) / (CELL / 2));
  for (let k = 1; k < n; k++) {
    const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n;
    // 발이 모서리를 깎지 않게 양옆도 본다
    if (!walkable(g, x, y) || !walkable(g, x + 3, y) || !walkable(g, x - 3, y) || !walkable(g, x, y - 3) || !walkable(g, x, y + 2)) return false;
  }
  return true;
}

/** A*(4방향) → 질러갈 수 있는 곳은 곧게 편다. 못 가면 null. 마지막 점은 정확히 `to`(걸을 수 있으면). */
export function findPath(g: Grid, from: { x: number; y: number }, to: { x: number; y: number }): Array<{ x: number; y: number }> | null {
  const s = nearest(g, from.x, from.y), e = nearest(g, to.x, to.y);
  if (s === null || e === null) return null;
  const N = g.cols * g.rows;
  const gs = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const ec = e % g.cols, er = Math.floor(e / g.cols);
  const h = (i: number) => Math.abs((i % g.cols) - ec) + Math.abs(Math.floor(i / g.cols) - er);
  // 작은 이진 힙
  const heap: Array<[number, number]> = [];
  const push = (f: number, i: number) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const a = 2 * k + 1, b = a + 1;
        let m = k;
        if (a < heap.length && heap[a][0] < heap[m][0]) m = a;
        if (b < heap.length && heap[b][0] < heap[m][0]) m = b;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  gs[s] = 0; push(h(s), s);
  while (heap.length) {
    const [, i] = pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === e) break;
    const c = i % g.cols, r = Math.floor(i / g.cols);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
      const j = nr * g.cols + nc;
      if (!g.open[j] || done[j]) continue;
      const v = gs[i] + 1;
      if (v < gs[j]) { gs[j] = v; prev[j] = i; push(v + h(j), j); }
    }
  }
  if (s !== e && prev[e] < 0) return null;
  const cells: number[] = [];
  for (let i = e; i !== -1; i = prev[i]) { cells.push(i); if (i === s) break; }
  cells.reverse();
  const pts = cells.map((i) => ({ x: (i % g.cols) * CELL + CELL / 2, y: Math.floor(i / g.cols) * CELL + CELL / 2 }));
  if (walkable(g, to.x, to.y)) pts[pts.length - 1] = { x: to.x, y: to.y };
  // 곧게 펴기 — 보이는 가장 먼 점으로 건너뛴다.
  const out = [{ x: from.x, y: from.y }];
  let k = 0;
  while (k < pts.length - 1) {
    let far = k + 1;
    const a = out[out.length - 1];
    for (let j = pts.length - 1; j > k + 1; j--) if (clear(g, a.x, a.y, pts[j].x, pts[j].y)) { far = j; break; }
    out.push(pts[far]);
    k = far;
  }
  if (out.length === 1 && pts.length) out.push(pts[pts.length - 1]);
  return out.slice(1);
}

export type SpotKind = "lane" | "in" | "out" | "queue" | "office" | "booth";
export interface Spot {
  kind: SpotKind;
  /** 레인 번호(레인·도크·줄 선 트럭). */
  lane?: number;
  /** 누르면 그곳으로 가는 범위(여러 조각일 수 있다). */
  rects: Rect[];
  /** 서서 말을 거는 자리(발)와 바라보는 쪽. */
  stand: { x: number; y: number };
  face: "up" | "down" | "left" | "right";
}

export function spotsOf(F: Floor): Spot[] {
  const ox = OFFICE_W * T;
  const out: Spot[] = [
    { kind: "office", rects: [[0, T, ox - 8, 3.75 * T]], stand: { x: 3.5 * T, y: 77 }, face: "up" },
    { kind: "booth", rects: [[6.2 * T, 14.8 * T, 32, 40]], stand: { x: 5.5 * T, y: 16 * T }, face: "right" },
  ];
  for (const l of F.lanes) {
    const lane = l.i;
    out.push(
      { kind: "in", lane, rects: [[l.inDoor.x, ROW.facade * T, 32, 2 * T], [l.inBay.x, ROW.yard * T, 30, 72]], stand: { x: l.x + 30, y: 9.4 * T }, face: "down" },
      { kind: "out", lane, rects: [[l.outDoor.x, ROW.facade * T, 32, 2 * T], [l.outBay.x, ROW.yard * T, 30, 72]], stand: { x: l.x + 50, y: 9.4 * T }, face: "down" },
      { kind: "queue", lane, rects: [[l.x + 4, (ROW.road + 0.1) * T, 88, 40]], stand: { x: l.x + 40, y: ROW.road * T - 10 }, face: "down" },
      // 레인 = 랙과 두 벨트(물건). 그 사이 바닥을 누르면 그냥 그 자리로 걷는다.
      { kind: "lane", lane, rects: [[l.rack.x, l.rack.y, 48, 44],
        ...[l.inBelt, l.outBelt].map((b): Rect => [b.x - 8, b.top, 16, b.bottom - b.top])],
        stand: { x: l.x + 40, y: ROW.beltTop * T - 4 }, face: "up" },
    );
  }
  return out;
}

/** 누른 점이 어느 자리인가 — 줄 선 트럭은 지금 서 있을 때만(`queueVisible`). */
export function spotAt(spots: Spot[], x: number, y: number, queueVisible: (lane: number) => boolean): Spot | null {
  for (const s of spots) {
    if (s.kind === "queue" && !queueVisible(s.lane!)) continue;
    if (s.rects.some((r) => inside(r, x, y))) return s;
  }
  return null;
}

/** 사장이 처음 서는 자리 — 관제실에서 창고로 나가는 문 앞. */
export const START = { x: OFFICE_W * T - 16, y: 100 };
