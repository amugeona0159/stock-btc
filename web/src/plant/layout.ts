/** 단면 공장 자리표 — 21단계(docs/FACTORY.md). 좌표의 출처는 여기 한 곳이다(장면·글자 얹기·검사가 같이 쓴다).
 *
 *  앞에서 자른 모습(사용자가 처음 보여 준 그림의 구도): 위 크림 벽(창·시계·가운데 전광판) → 나무 틀 안쪽 →
 *  왼쪽 생산동(타일 바닥, 종목 라인 2열 — 열마다 오른쪽 끝 세로 벨트가 아래 벨트로 모아 창고로 보낸다)
 *  → 나무 기둥 → 오른쪽 위 사무실(칠판 둘·책상 셋), 가운데 글판 띠, 아래 창고(유리 진열장 둘). 1px = 화면의 정수 배율 한 칸. */

export const FRAME = 6;          // 바깥 나무 틀 두께
export const BAND = 46;          // 위 크림 벽(창·시계·전광판)의 아래 끝 = 안쪽의 위
export const TOP = 52;           // 첫 라인 줄의 위
export const ROW_H = 48;         // 라인 한 줄: 명판 13 + 기계 18 + 벨트 + 틈
export const COL_W = 110;
export const CARD = { w: 72, h: 13 };   // 선반(x0+72) 바로 앞까지
export const MACHINE = { w: 28, h: 18 };   // 등 둘 + 배출구가 들어가는 폭(Kenney 그림체 2px 외곽선)
export const BELT_W = 44;
/** 벨트 높이(그림 p_belt) — 윗면이 기계 배출구와 맞물린다. */
export const BELT_H = 9;
/** 창고 더미: 상자(8×6) 3열 × 4단 = 12칸, 원금 = 6칸(2단). 한 칸 = 원금의 1/6. 라인에서 가장 크게 보이는 것(한눈에 '벌었나'). */
export const PILE = { cols: 3, rows: 4, w: 8, h: 6, principal: 6 };
export const TRUNK_W = 10;
export const HALL_X = 14;        // 첫 열 기계의 왼쪽
export const PILLAR_X = 232;     // 생산동과 사무 쪽 사이 나무 기둥(8)
export const OFFICE_X = 240;
export const W = 420;
export const MIN_H = 276;

export interface LineBox {
  i: number;
  col: 0 | 1;
  /** 기계 왼쪽 위. */
  mx: number; my: number;
  /** 벨트 왼쪽 끝 x 와 벨트 윗면 y(상자 바닥이 닿는 곳). */
  bx: number; by: number;
  /** 작업자 발 y(벨트 윗면 — 벨트 뒤에 선다). */
  wy: number;
  /** 창고 더미 왼쪽 아래. 원금선 y = pile.y − 2단. */
  pile: { x: number; y: number };
  /** 이 열의 세로 벨트 x. */
  trunk: number;
  /** 명판(DOM) 자리. */
  card: { x: number; y: number; w: number };
  hit: { x: number; y: number; w: number; h: number };
}
type Rect = { x: number; y: number; w: number; h: number };
export interface Plan {
  W: number; H: number;
  lines: LineBox[];
  trunks: number[];
  /** 아래 벨트(세로 벨트 둘이 모여 창고로)의 위 y. */
  floorBelt: number;
  boards: Rect[];
  banner: Rect;
  /** 전광판 화면 안쪽 — 장면이 지수 선을 그리는 칸(아래 8px 은 글자 띠). */
  tv: Rect;
  /** 벽시계(24×24, 중심 = x+11, y+11). */
  clock: { x: number; y: number };
  /** 사장 책상 전화(10×7) — VI·경보 때 울린다. */
  phone: { x: number; y: number };
  windows: Array<{ x: number; y: number }>;
  office: Rect;
  /** 사무실 바닥(타일)이 시작하는 y — 그 위는 크림 벽. */
  officeFloor: number;
  desks: Array<{ x: number; y: number; who: "a" | "c" | "boss" }>;
  /** 배당·실현 글판 띠(DOM 판 둘). */
  slate: Rect;
  /** 창고 칸 — 누르면 금고지기. */
  vault: Rect;
  /** 유리 진열장 둘: 0 = 올해 배당(금괴), 1 = 내 금고(전체 가치). */
  cases: Rect[];
}

export function planOf(n: number): Plan {
  const rows = Math.max(1, Math.ceil(n / 2));
  const H = Math.max(MIN_H, TOP + rows * ROW_H + 32);
  const lines: LineBox[] = [];
  const trunks = [HALL_X + COL_W - 10, HALL_X + 2 * COL_W - 10];   // 선반 오른쪽(x0+99) 바로 옆, 다음 열 명판(x0+110) 앞
  for (let i = 0; i < Math.max(n, 1); i++) {
    // 왼쪽 열을 위에서 아래로 먼저 채운다(평가액 순 — 큰 것이 왼쪽 위).
    const col = (i < rows ? 0 : 1) as 0 | 1;
    const r = col === 0 ? i : i - rows;
    const x0 = HALL_X + col * COL_W, y0 = TOP + r * ROW_H;
    const my = y0 + 20;   // 명판(13) 아래 — 작업자 머리가 명판에 안 가린다
    const by = my + 9;    // 벨트 철판 띠(by+3..+6)가 기계 배출구(my+12..15)와 같은 높이
    lines.push({
      i, col, mx: x0, my, bx: x0 + MACHINE.w, by, wy: by,
      pile: { x: x0 + MACHINE.w + BELT_W + 2, y: by + BELT_H },   // 선반 바닥 = 벨트 바닥
      trunk: trunks[col],
      card: { x: x0, y: y0, w: CARD.w },
      hit: { x: x0 - 4, y: y0 - 2, w: COL_W - 8, h: ROW_H - 2 },
    });
  }
  const officeFloor = 96;
  const vault = { x: OFFICE_X, y: 180, w: W - FRAME - OFFICE_X, h: H - FRAME - 180 };
  return {
    W, H, lines, trunks, floorBelt: H - 20,
    boards: [{ x: OFFICE_X + 3, y: 50, w: 84, h: 36 }, { x: OFFICE_X + 89, y: 50, w: 84, h: 36 }],
    banner: { x: 150, y: 4, w: 120, h: 36 },
    tv: { x: 156, y: 7, w: 108, h: 10 },
    clock: { x: 106, y: 11 },
    phone: { x: OFFICE_X + 62 + 5, y: officeFloor + 14 - 6 },   // 사장 책상 왼쪽(모니터 자리)
    windows: [{ x: 24, y: 12 }, { x: 64, y: 12 }, { x: 302, y: 12 }, { x: 342, y: 12 }],
    office: { x: OFFICE_X, y: BAND, w: W - FRAME - OFFICE_X, h: 106 },
    officeFloor,
    desks: [{ x: OFFICE_X + 6, y: officeFloor + 14, who: "a" }, { x: OFFICE_X + 62, y: officeFloor + 14, who: "boss" }, { x: OFFICE_X + 118, y: officeFloor + 14, who: "c" }],
    slate: { x: OFFICE_X + 4, y: 155, w: W - FRAME - OFFICE_X - 8, h: 22 },
    vault,
    cases: [{ x: OFFICE_X + 12, y: 192, w: 64, h: 56 }, { x: OFFICE_X + 88, y: 192, w: 64, h: 56 }],
  };
}
