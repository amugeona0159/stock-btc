/** 물류센터 배치 — 좌표는 여기 한 벌(docs/WORLD.md: 1칸 16px ≈ 1.5m).
 *
 *  ┌ 사무동(8칸) ┬ 레인 0(6칸) ┬ 레인 1 … ┐   0행   북쪽 벽머리(창)
 *  │ 사무실       │ 랙(3단)      │           │  1~3   보관 랙 — 상자 = 가진 수량
 *  │              │ 보행로 ─────  │           │  4     랙 앞 가로 통로(사장·작업자가 레인 사이를 건넌다)
 *  │ 휴게실       │ 컨베이어 ↑ ↓ │           │  5~9   입고 벨트(위로)·출고 벨트(아래로), 작업자·지게차
 *  ├ 외벽·문     ┼ 입고문 출고문 ┼           ┤ 10~11  남쪽 외벽 앞면 — 도크 문(열리면 바깥이 보인다)
 *  │ 주차·경비실 │ 댄 트럭       │           │ 12~17  마당(날씨가 내린다)
 *  └ 정문         ┴ 도로 — 줄 선 트럭 ───────┘ 18~20  도로
 */
export const T = 16;
export const LANE_W = 6;
export const OFFICE_W = 8;
export const ROW = { back: 0, rack: 1, beltTop: 5, facade: 10, yard: 12, road: 18, total: 23 } as const;
export const MAX_LANES = 8;

export interface Box { x: number; y: number; w: number; h: number }
export interface LaneBox {
  i: number;
  /** 레인 왼쪽 끝(px). */
  x: number;
  rack: { x: number; y: number };
  /** 입고 벨트(위로 흐름) · 출고 벨트(아래로 흐름) — 벨트 가운데 x 와 위·아래 끝 y. */
  inBelt: { x: number; top: number; bottom: number };
  outBelt: { x: number; top: number; bottom: number };
  inDoor: { x: number; y: number };
  outDoor: { x: number; y: number };
  /** 도크에 댄 트럭 자리(세로 트럭 왼쪽 위). */
  inBay: { x: number; y: number };
  outBay: { x: number; y: number };
  /** 이름표 자리(레인 위 북쪽 벽) — 글자는 화면 DOM 이 쓴다. */
  label: { x: number; y: number };
  /** 레인 안 작업 통로(사람·지게차가 다니는 곳). */
  aisle: Box;
}
export interface Floor {
  W: number; H: number; lanes: LaneBox[];
  office: Box; yard: Box; road: Box;
  /** 정문 — 도로에서 마당으로 들어오는 곳. */
  gate: { x: number; y: number };
}

export function floorOf(count: number): Floor {
  const n = Math.max(1, Math.min(MAX_LANES, count));
  const cols = OFFICE_W + n * LANE_W + 1;
  const W = cols * T, H = ROW.total * T;
  const lanes: LaneBox[] = Array.from({ length: n }, (_, i) => {
    const x = (OFFICE_W + i * LANE_W) * T;
    const inX = x + T, outX = x + 4 * T;                    // 벨트 가운데 = 문 가운데
    return {
      i, x,
      rack: { x: x + T + 8, y: ROW.rack * T + 4 },
      inBelt: { x: inX, top: ROW.beltTop * T, bottom: ROW.facade * T },
      outBelt: { x: outX, top: ROW.beltTop * T, bottom: ROW.facade * T },
      inDoor: { x: x, y: ROW.facade * T },
      outDoor: { x: x + 3 * T, y: ROW.facade * T },
      inBay: { x: x + 2, y: ROW.yard * T },
      outBay: { x: x + 3 * T + 2, y: ROW.yard * T },
      label: { x: x + 3 * T, y: 2 },                           // 북쪽 벽머리 위 — 도크 문(바깥이 보이는 곳)을 가리지 않게
      aisle: { x: x + T + 8, y: ROW.beltTop * T, w: 3 * T - 16, h: (ROW.facade - ROW.beltTop) * T - 8 },
    };
  });
  return {
    W, H, lanes,
    office: { x: 0, y: T, w: OFFICE_W * T, h: (ROW.facade - 1) * T },
    yard: { x: 0, y: ROW.yard * T, w: W, h: (ROW.road - ROW.yard) * T },
    road: { x: 0, y: ROW.road * T, w: W, h: (ROW.total - ROW.road) * T },
    gate: { x: 3 * T, y: ROW.road * T },
  };
}
