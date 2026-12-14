/** 단면 공장 자리표 — 21단계(docs/FACTORY.md). 좌표의 출처는 여기 한 곳이다(장면·글자 얹기·검사가 같이 쓴다).
 *
 *  앞에서 자른 모습: 위 띠(바깥 벽·창·간판·시계) → 왼쪽 생산동(종목 라인 2열, 가운데 세로 벨트로 모인다)
 *  → 나무 기둥 → 오른쪽 사무 쪽(위 칠판 둘, 가운데 배당·실현 글판, 아래 금고). 1px = 화면의 정수 배율 한 칸. */

export const BAND = 40;          // 위 띠(바깥 벽 32 + 처마)
export const TOP = 52;           // 첫 라인 줄의 위
export const ROW_H = 60;         // 라인 한 줄: 명판 18 + 기계 28 + 발판 6 + 틈
export const CARD_H = 18;
export const MACHINE = { w: 32, h: 28 };
export const BELT_W = 32;
/** 창고 더미: 상자(12×7) 3열 × 4단 = 12칸, 원금 = 6칸(2단). 한 칸 = 원금의 1/6. 라인에서 가장 크게 보이는 것(한눈에 '벌었나'). */
export const PILE = { cols: 3, rows: 4, w: 12, h: 7, principal: 6 };
const PILE_W = PILE.cols * PILE.w;
export const TRUNK = { x: 108, w: 10 };
export const HALL_W = 226;       // 생산동 폭(기둥 앞까지)
export const PILLAR_X = 226;
export const OFFICE_X = 236;
export const W = 420;
export const MIN_H = 316;

export interface LineBox {
  i: number;
  /** 0 = 왼쪽 열(벨트가 오른쪽으로), 1 = 오른쪽 열(벨트가 왼쪽으로 — 둘 다 가운데 세로 벨트로 모인다). */
  col: 0 | 1;
  /** 기계 왼쪽 위. */
  mx: number; my: number;
  /** 벨트 왼쪽 끝 x 와 벨트 위 y(상자 바닥이 닿는 곳). */
  bx: number; by: number;
  /** 발판 y. */
  wy: number;
  /** 창고 더미 왼쪽 아래(바닥 = 발판 위). 원금선 y = pile.y − 2단. */
  pile: { x: number; y: number };
  /** 명판(DOM) 자리 — 기계 위, 라인 폭. */
  card: { x: number; y: number; w: number };
  /** 누르면 말 거는 영역. */
  hit: { x: number; y: number; w: number; h: number };
}
export interface Plan {
  W: number; H: number;
  lines: LineBox[];
  boards: Array<{ x: number; y: number; w: number; h: number }>;
  banner: { x: number; y: number; w: number; h: number };
  clock: { x: number; y: number };
  windows: Array<{ x: number; y: number }>;
  /** 배당·실현 글판(DOM) 자리. */
  slate: { x: number; y: number; w: number; h: number };
  vault: { x: number; y: number; w: number; h: number };
  office: { x: number; y: number; w: number; h: number };
  /** 세로 벨트 아래 끝(상자가 모이는 곳). */
  chute: { x: number; y: number };
  boss: { x: number; y: number };
  desks: Array<{ x: number; y: number }>;
}

export function planOf(n: number): Plan {
  const rows = Math.max(1, Math.ceil(n / 2));
  const H = Math.max(MIN_H, TOP + rows * ROW_H + 24);
  const lines: LineBox[] = [];
  for (let i = 0; i < Math.max(n, 1); i++) {
    const col = (i % 2) as 0 | 1;
    const y = TOP + Math.floor(i / 2) * ROW_H;
    const my = y + CARD_H;
    // 왼쪽 열: 기계 → 벨트 → 더미 → 세로 벨트. 오른쪽 열: 세로 벨트 ← 더미 ← 벨트 ← 기계(뒤집어 그린다).
    const px = col === 0 ? TRUNK.x - PILE_W : TRUNK.x + TRUNK.w + 2;
    const bx = col === 0 ? px - BELT_W : px + PILE_W;
    const mx = col === 0 ? bx - MACHINE.w : bx + BELT_W;
    const left = col === 0 ? mx : px;
    const w = MACHINE.w + BELT_W + PILE_W;
    lines.push({
      i, col, mx, my, bx, by: my + 18, wy: my + MACHINE.h, pile: { x: px, y: my + MACHINE.h },
      card: { x: left, y, w },
      hit: { x: left, y, w, h: ROW_H - 4 },
    });
  }
  return {
    W, H, lines,
    boards: [{ x: OFFICE_X + 2, y: 46, w: 84, h: 32 }, { x: OFFICE_X + 92, y: 46, w: 84, h: 32 }],
    banner: { x: 53, y: 2, w: 120, h: 36 },
    clock: { x: 198, y: 10 },
    windows: [{ x: 8, y: 6 }, { x: OFFICE_X + 24, y: 6 }, { x: OFFICE_X + 120, y: 6 }],
    slate: { x: OFFICE_X + 2, y: 128, w: 176, h: 60 },
    vault: { x: OFFICE_X + 100, y: H - 66, w: 72, h: 60 },
    office: { x: OFFICE_X, y: BAND, w: W - OFFICE_X, h: 72 },
    chute: { x: TRUNK.x + TRUNK.w / 2, y: H - 12 },
    boss: { x: OFFICE_X + 158, y: 86 },
    desks: [{ x: OFFICE_X + 20, y: 82 }, { x: OFFICE_X + 60, y: 82 }, { x: OFFICE_X + 112, y: 82 }],
  };
}
