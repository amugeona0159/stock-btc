/** 단면 공장 자리표 — 21단계(docs/FACTORY.md). 좌표의 출처는 여기 한 곳이다(장면·글자 얹기·검사가 같이 쓴다).
 *
 *  앞에서 자른 모습(사용자가 처음 보여 준 그림의 구도): 위 크림 벽(창·시계·가운데 전광판) → 나무 틀 안쪽 →
 *  왼쪽 생산동(타일 바닥, 종목 라인 여러 열 — 열마다 오른쪽 끝 세로 벨트가 아래 벨트로 모아 창고로 보낸다)
 *  → 나무 기둥 → 오른쪽 위 사무실(칠판 둘·책상 셋), 가운데 글판 띠, 아래 창고(유리 진열장 둘). 1px = 화면의 정수 배율 한 칸.
 *
 *  **창 크기에 맞춘다**(사용자: "스크롤 없애고 창별로 … 자동으로 칸이랑 맞출 수 있게, 한 화면에 전부"). 화면이 남는 넓이(W×H, 배율로 나눈 값)를
 *  넘기면 열 수·줄 간격·사무실 폭·창 수가 거기에 맞춰진다. 좁은 창(폰)은 생산동 위·사무실 아래로 세운다(`portrait`).
 *  한 화면에 들어가는 라인 수가 `cap` 이고, 그보다 많으면 1창고·2창고로 나눈다. */

export const FRAME = 6;          // 바깥 나무 틀 두께
export const BAND = 46;          // 위 크림 벽(창·시계·전광판)의 아래 끝 = 안쪽의 위
export const TOP = 52;           // 첫 라인 줄의 위
export const ROW_H = 48;         // 라인 한 줄(최소): 명판 13 + 기계 18 + 벨트 + 틈 — 남으면 줄 간격을 늘린다(60까지)
export const COL_W = 110;
export const CARD = { w: 72, h: 13 };   // 선반(x0+72) 바로 앞까지
export const MACHINE = { w: 28, h: 18 };   // 등 둘 + 배출구가 들어가는 폭(Kenney 그림체 2px 외곽선)
export const BELT_W = 44;
/** 벨트 높이(그림 p_belt) — 윗면이 기계 배출구와 맞물린다. */
export const BELT_H = 9;
/** 창고 더미: 상자(8×6) 3열 × 4단 = 12칸, 원금 = 6칸(2단). 한 칸 = 원금의 1/6. 라인에서 가장 크게 보이는 것(한눈에 '벌었나'). */
export const PILE = { cols: 3, rows: 4, w: 8, h: 6, principal: 6 };
export const TRUNK_W = 10;
/** 첫 열 기계의 왼쪽(넓은 배치). */
export const HALL_X = FRAME + 8;
/** 사무실 최소 폭 — 칠판 둘(84×2)과 진열장 둘(64×2)이 나란히 들어가는 폭. */
export const OFFICE_MIN = 174;
/** 창(그림 p_window) 크기. */
export const WIN = { w: 34, h: 26 };
/** 오늘 시장 게시판(23단계) — 위 벽 전광판 오른쪽 코르크 판. 쪽지 셋(26×28)이 들어가는 폭. */
export const NOTICE = { w: 92, h: 34 };
/** 넓은 배치의 최소 크기 — 라인 한 열 + 사무실. 이보다 좁으면 세운다. */
export const LAND_MIN = { w: FRAME * 2 + 8 + COL_W - 2 + 8 + OFFICE_MIN, h: 212 };   // 낮으면 책상 줄을 뺀다(landscape flat)
/** 세운 배치의 최소 크기 — 라인 한 열·한 줄 + 아래 사무실. */
export const PORT_MIN = { w: FRAME * 2 + 84 * 2 + 4, h: TOP + ROW_H + 26 + 8 + 144 + FRAME };
/** 옛 고정 크기(차트 옆 한 라인 자르기·검사 기본값). */
export const W = 420;
export const MIN_H = 276;

export interface LineBox {
  i: number;
  col: number;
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
export type Rect = { x: number; y: number; w: number; h: number };
export interface Plan {
  W: number; H: number;
  /** 세운 배치(폰) — 사무실이 생산동 아래. */
  portrait: boolean;
  /** 생산동 열·줄 수와 한 화면에 들어가는 라인 수(= 한 창고). */
  cols: number; rows: number; cap: number;
  /** 생산동 바닥(타일). */
  hall: Rect;
  /** 생산동과 사무 쪽 사이 나무 기둥(넓은 배치는 세로, 세운 배치는 가로 보). */
  pillar: Rect;
  lines: LineBox[];
  /** 라인이 아직 없는 자리(노란 점선 구획) — 새 종목을 사면 라인이 들어설 곳. */
  bays: Rect[];
  trunks: number[];
  /** 세로 벨트가 시작하는 y. */
  trunkTop: number;
  /** 아래 벨트(세로 벨트들이 모여 창고로)의 위 y 와 양 끝 x. */
  floorBelt: number; beltX0: number; beltX1: number;
  boards: Rect[];
  banner: Rect;
  /** 전광판 화면 안쪽 — 장면이 지수 선을 그리는 칸(아래 8px 은 글자 띠). */
  tv: Rect;
  clock: { x: number; y: number };
  /** 가운데(전화 담당) 책상 전화(10×7) — VI·경보 때 울린다. */
  phone: { x: number; y: number };
  windows: Array<{ x: number; y: number }>;
  /** 오늘 시장 게시판(급등·급락·외국인 순매수 쪽지) — 넓은 벽에만, 좁으면 없다. */
  notice: Rect | null;
  office: Rect;
  /** 사무실 바닥(타일)이 시작하는 y — 그 위는 크림 벽. */
  officeFloor: number;
  desks: Array<{ x: number; y: number; who: "a" | "b" | "c"; phone: boolean }>;
  /** 배당·실현 글판 띠(DOM 판 둘). */
  slate: Rect;
  /** 사장실(배당 진열장·내 금고·현금 금고) — 누르면 사장이 말한다. */
  vault: Rect;
  /** 유리 진열장 둘: 0 = 올해 배당(금괴), 1 = 내 금고(전체 가치). */
  cases: Rect[];
  /** 현금 금고(주문 가능 현금, 22단계) — 진열장 오른쪽. */
  safe: Rect;
  /** 아래 벨트 끝 — 나간 상자 더미와 손수레(세운 배치에는 없다). */
  /** 하역 더미 왼끝 x 와 바닥 선 y(26단계 4차 — 낱개 상자 3열×2단) */
  dump: { x: number; y: number } | null;
  /** 사장실 책상(36×14, 위 왼쪽) — 진열장 아래 바닥이 넉넉할 때만. 사장이 앉았다 일어난다. */
  bossDesk: { x: number; y: number } | null;
  /** 하역 문(오른쪽 벽 아래) — 지게차가 드나드는 곳 */
  door: { x: number; y: number } | null;
  /** 꾸밈(뜻 없음 — 화분·서랍장·정수기·휴지통). */
  decor: Array<{ sheet: "p_plant" | "p_cabinet" | "p_cooler" | "p_bin"; x: number; y: number }>;
}

/** 위 크림 벽 — 전광판은 가운데, 시계는 그 왼쪽, 창은 남는 벽에 고르게. */
function band(W: number) {
  const R = W - FRAME;
  const wide = W - 2 * FRAME >= 120 + 44 + 2 * (WIN.w + 12);
  const banner = wide ? { x: Math.round(W / 2 - 60), y: 4, w: 120, h: 36 } : { x: R - 6 - 120, y: 4, w: 120, h: 36 };
  const clock = wide ? { x: banner.x - 44, y: 9 } : { x: FRAME + 6, y: 9 };
  const windows: Array<{ x: number; y: number }> = [];
  const fill = (x0: number, x1: number) => {
    const n = Math.floor((x1 - x0 + 10) / (WIN.w + 10));
    if (n <= 0) return;
    const gap = Math.floor((x1 - x0 - n * WIN.w) / (n + 1));
    for (let k = 0; k < n; k++) windows.push({ x: x0 + gap + k * (WIN.w + gap), y: 9 });
  };
  // 게시판은 전광판 오른쪽 — 그 뒤로도 창이 하나 이상 남을 때만(창 = 날씨라 다 가리지 않는다).
  const notice = wide && R - 4 - (banner.x + banner.w + 10 + NOTICE.w + 4) >= WIN.w + 10
    ? { x: banner.x + banner.w + 10, y: 5, w: NOTICE.w, h: NOTICE.h } : null;
  if (wide) { fill(FRAME + 4, clock.x - 6); fill(notice ? notice.x + notice.w + 4 : banner.x + banner.w + 4, R - 4); }
  else fill(clock.x + 28, banner.x - 4);
  return { banner, tv: { x: banner.x + 6, y: banner.y + 3, w: 108, h: 10 }, clock, windows, notice };
}

/** 생산동 라인 자리 — 열마다 위에서 아래로 먼저 채운다(평가액 순 — 큰 것이 왼쪽 위). 열 길이는 고르게. */
function hallLines(n: number, x0: number, top: number, cols: number, rows: number, rowH: number) {
  const trunks = Array.from({ length: cols }, (_, c) => x0 + c * COL_W + COL_W - 10);   // 선반 오른쪽 바로 옆, 다음 열 명판 앞
  const used = Math.min(rows, Math.max(1, Math.ceil(n / cols)));
  const lines: LineBox[] = [];
  const taken = new Set<string>();
  for (let i = 0; i < Math.max(n, 1); i++) {
    const col = Math.floor(i / used), r = i % used;
    if (n > 0) taken.add(`${col}:${r}`);
    const lx = x0 + col * COL_W, y0 = top + r * rowH;
    const my = y0 + 20;   // 명판(13) 아래 — 작업자 머리가 명판에 안 가린다
    const by = my + 9;    // 벨트 철판 띠(by+3..+6)가 기계 배출구(my+12..15)와 같은 높이
    lines.push({
      i, col, mx: lx, my, bx: lx + MACHINE.w, by, wy: by,
      pile: { x: lx + MACHINE.w + BELT_W + 2, y: by + BELT_H },   // 선반 바닥 = 벨트 바닥
      trunk: trunks[Math.min(col, cols - 1)],
      card: { x: lx, y: y0, w: CARD.w },
      hit: { x: lx - 4, y: y0 - 2, w: COL_W - 8, h: rowH - 2 },
    });
  }
  const bays: Rect[] = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      if (taken.has(`${c}:${r}`)) continue;
      bays.push({ x: x0 + c * COL_W - 2, y: top + r * rowH + 14, w: COL_W - 16, h: 28 });
    }
  }
  return { lines, bays, trunks };
}

/** 너비가 다른 칸들을 `x0..x0+w` 에 고르게 — 왼쪽 x 들. */
function spread(x0: number, w: number, widths: number[]): number[] {
  const g = Math.max(2, Math.floor((w - widths.reduce((a, b) => a + b, 0)) / (widths.length + 1)));
  let x = x0 + g;
  return widths.map((ww) => { const at = x; x += ww + g; return at; });
}

/** 줄 수와 줄 간격 — 남는 높이를 줄 사이에 고르게(60까지). */
function rowsOf(avail: number, min = ROW_H) {
  const rows = Math.max(1, Math.floor(avail / min));
  return { rows, rowH: Math.max(min, Math.min(60, Math.floor(avail / rows))) };
}

/** 폰이 낮아 라인이 한 줄뿐일 때만 조이는 값 — 한 줄 그림은 명판부터 선반 바닥까지 38px 라 44 면 줄 사이 6px 가 남는다.
 *  (390×664 아이폰 12 에서 1줄 → 2줄. 2026-12-15) */
const TIGHT = { rowH: 44, below: 12, caseTop: 8 };

/** 이 크기에서 넓은 배치가 들어가나. */
export const fitsLandscape = (w: number, h: number) => w >= LAND_MIN.w && h >= LAND_MIN.h;
export const fitsPortrait = (w: number, h: number) => w >= PORT_MIN.w && h >= PORT_MIN.h;

/** 라인 `n` 개를 `w×h`(배율로 나눈 넓이)에 놓는다. 크기를 안 주면 옛 고정 크기(420 × 줄 수만큼). */
export function planOf(n: number, size?: { w: number; h: number; view?: number }): Plan {
  if (!size) size = { w: W, h: Math.max(MIN_H, TOP + Math.max(1, Math.ceil(n / 2)) * ROW_H + 32) };
  const { w: Wd, h: Hd } = size;
  return fitsLandscape(Wd, Hd) || !fitsPortrait(Wd, Hd) ? landscape(n, Math.max(Wd, LAND_MIN.w), Math.max(Hd, LAND_MIN.h), size.view) : portrait(n, Wd, Hd);
}

/** `view` = 넓은 공장일 때 한 화면 넓이 — 사무실이 한 화면 안에 들어가게 폭을 그 안으로 줄인다(오른쪽 끝으로 밀면 사무실이 통째로 보인다). */
function landscape(n: number, Wd: number, Hd: number, view?: number): Plan {
  const R = Wd - FRAME, B = Hd - FRAME;
  const inner = Wd - 2 * FRAME;
  // 사무실은 안쪽 폭의 40% 안팎(174~300) — 남는 생산동 자투리도 사무실로 준다.
  const officeGoal = Math.max(OFFICE_MIN, Math.min(300, Math.round(inner * 0.4), view ? view - FRAME - 8 - 4 : 300));
  const cols = Math.max(1, Math.floor((inner - officeGoal - 8 - 6) / COL_W));
  const hallX = FRAME + 8;
  const pillarX = hallX + cols * COL_W - 2;
  const OX = pillarX + 8, OW = R - OX;
  // 줄 수: 보통은 48(바닥 벨트 위 32). 한 줄 더 들어가면 44 로 조인다 — 마지막 줄 선반 바닥(+38)이 바닥 벨트(Hd-20) 2px 위.
  //   큰 창에서 배율을 한 단계 더 키울 수 있게 한다(1920×1080 · 8종목: 3배 5줄 중 3줄만 씀 → 4배 4줄 꽉). 2026-12-15 "단순하지만 가장 세세하게".
  const loose = rowsOf(Hd - 32 - TOP);
  const tight = rowsOf(Hd - 16 - TOP, TIGHT.rowH);
  const { rows, rowH } = tight.rows > loose.rows ? tight : loose;
  const { lines, bays, trunks } = hallLines(n, hallX, TOP, cols, rows, rowH);
  // 사무실 높이 세 단계 — 창이 낮아도 배율(그림 크기)을 한 단계 더 키울 수 있게(2026-12-15 "단순하지만 가장 세세하게").
  //   넉넉(B ≥ 274): 칠판 → 책상 줄 → 글판 → 창고.  조금 낮음(B ≥ 250): 글판·창고·소품을 14px 올려 아래 짐 더미(B-23)가 진열장을 안 가린다.
  //   낮음: 폰처럼 책상 줄을 뺀다(칠판 → 글판 → 창고, 전화는 금고 옆). 짐 더미 위끝(B-23)이 진열장 바닥(vault.y+8+56) 아래.
  const flat = B < 250;
  const officeFloor = flat ? 91 : 96;
  const lift = !flat && B - 180 < 12 + 26 + 56 ? 14 : 0;
  const vy = flat ? officeFloor + 26 : 180 - lift;
  const vault = { x: OX, y: vy, w: OW, h: B - vy };
  // 칠판 둘·진열장 둘은 사무실 폭에 고르게, 책상 셋은 오른쪽 정수기 자리(30)를 남기고 고르게.
  const even = (k: number, w: number, of: number) => { const g = Math.floor((OW - of * w) / (of + 1)); return OX + g + k * (w + g); };
  const step = Math.floor((OW - 6 - 30 - 36) / 2);
  const desks = flat ? [] : (["a", "b", "c"] as const).map((who, k) => ({ x: OX + 6 + k * step, y: officeFloor + 14, who, phone: k === 1 }));
  // 진열장·금고는 사장실 뒷벽에 붙인다(26단계 5차) — 가운데 띄워 두면 방 위아래가 비어 보였다. 남는 바닥에는 사장 책상.
  const caseY = flat ? vault.y + 8 : lift ? vault.y + 4 : vault.y + 12;
  const laneTop = B - 28, feet = caseY + 56 <= laneTop - 9 ? laneTop - 9 : laneTop - 2;
  const deskY = Math.floor((caseY + 56 + 14 + feet - 32) / 2);
  const bossDesk = !flat && feet - 32 >= caseY + 56 + 14 ? { x: OX + Math.round(OW / 2) - 18, y: deskY } : null;
  const vx = flat ? spread(OX, OW - 12, [64, 64, 36]) : spread(OX, OW, [64, 64, 36]);
  const { banner, tv, clock, windows, notice } = band(Wd);
  const slateY = flat ? officeFloor + 2 : 155 - lift;
  return {
    W: Wd, H: Hd, portrait: false, cols, rows, cap: cols * rows,
    hall: { x: FRAME, y: BAND, w: pillarX - FRAME, h: B - BAND },
    pillar: { x: pillarX, y: BAND, w: 8, h: B - BAND },
    lines, bays, trunks, trunkTop: TOP + 18, floorBelt: Hd - 20, beltX0: trunks.length ? Math.min(...trunks) - 6 : hallX, beltX1: OX + 24,
    boards: [0, 1].map((k) => ({ x: even(k, 84, 2), y: 50, w: 84, h: 36 })),
    banner, tv, clock, windows, notice,
    phone: flat ? { x: R - 13, y: vault.y + 2 } : { x: desks[1].x + 5, y: officeFloor + 14 - 6 },   // 가운데 책상 왼쪽(모니터 자리) · 낮으면 금고 옆
    office: { x: OX, y: BAND, w: OW, h: flat ? slateY - 3 - BAND : 106 },
    officeFloor, desks,
    slate: { x: OX + 4, y: slateY, w: OW - 8, h: 22 },
    vault,
    cases: vx.slice(0, 2).map((x) => ({ x, y: caseY, w: 64, h: 56 })),
    safe: { x: vx[2], y: caseY + 14, w: 36, h: 42 },
    dump: { x: OX + 26, y: B }, bossDesk,
    door: { x: R - 26, y: B - 26 },
    // 휴지통은 금고 오른쪽 옆(자리가 있을 때만) — 오른쪽 벽 아래는 하역 문 자리다(예전엔 거기서 지게차가 나와 휴지통을 드나드는 것처럼 보였다)
    decor: flat ? binBy(vx[2] + 38, caseY + 14 + 42 - 15, R) : [
      { sheet: "p_plant", x: R - 14, y: officeFloor + 26 - lift }, // 서랍장은 첫 두 책상 사이 벽 앞(바닥을 책상과 맞춘다) — 예전엔 첫 책상 앞에 반쯤 겹쳐 있었다(25단계)
      { sheet: "p_cabinet", x: Math.round((desks[0].x + 36 + desks[1].x) / 2) - 8, y: officeFloor + 12 },
      { sheet: "p_cooler", x: R - 30, y: officeFloor + 30 - lift }, { sheet: "p_plant", x: R - 14, y: vault.y + 4 },
      ...binBy(vx[2] + 38, caseY + 14 + 42 - 15, R),
    ],
  };
}

const binBy = (x: number, y: number, R: number): Plan["decor"] => (x + 11 <= R - 2 ? [{ sheet: "p_bin", x, y }] : []);

/** 세운 배치(폰) — 위 벽 → 생산동(한두 열) → 가로 보 → 사무실(칠판 둘 → 글판 → 진열장 둘). 책상 줄은 뺀다(전화는 진열장 옆). */
function portrait(n: number, Wd: number, Hd: number): Plan {
  const R = Wd - FRAME, B = Hd - FRAME;
  const inner = Wd - 2 * FRAME;
  const cols = Math.max(1, Math.floor((inner - 8 - 6) / COL_W));
  const hallX = FRAME + Math.max(8, Math.floor((inner - cols * COL_W) / 2) + 2);
  // 사무실 = 칠판 44 + 글판 26 + 진열장(위 여백 + 56 + 6). 바닥 벨트 위 여백 26 — 한 줄만 들어가면 TIGHT 로 다시 잰다.
  const layoutOf = (t: { rowH: number; below: number; caseTop: number }) => {
    const officeY = B - (44 + 26 + t.caseTop + 56 + 6), beamY = officeY - 8;
    return { officeY, beamY, caseTop: t.caseTop, ...rowsOf(beamY - t.below - TOP, t.rowH) };
  };
  const loose = layoutOf({ rowH: ROW_H, below: 26, caseTop: 12 });
  const tight = loose.rows < 2 ? layoutOf(TIGHT) : loose;
  const { officeY, beamY, caseTop, rows, rowH } = tight.rows > loose.rows ? tight : loose;
  const { lines, bays, trunks } = hallLines(n, hallX, TOP, cols, rows, rowH);
  const officeFloor = officeY + 44;
  const vault = { x: FRAME, y: officeFloor + 26, w: inner, h: B - officeFloor - 26 };
  const even = (k: number, w: number, of: number) => { const g = Math.floor((inner - of * w) / (of + 1)); return FRAME + g + k * (w + g); };
  const { banner, tv, clock, windows, notice } = band(Wd);
  const vx = spread(FRAME, inner - 12, [64, 64, 36]);
  return {
    W: Wd, H: Hd, portrait: true, cols, rows, cap: cols * rows,
    hall: { x: FRAME, y: BAND, w: inner, h: beamY - BAND },
    pillar: { x: FRAME, y: beamY, w: inner, h: 8 },
    lines, bays, trunks, trunkTop: TOP + 18, floorBelt: beamY - 14, beltX0: trunks.length ? Math.min(...trunks) - 6 : hallX, beltX1: R,
    boards: [0, 1].map((k) => ({ x: even(k, 84, 2), y: officeY + 3, w: 84, h: 36 })),
    banner, tv, clock, windows, notice,
    phone: { x: R - 13, y: vault.y + caseTop - 6 },
    office: { x: FRAME, y: officeY, w: inner, h: 44 },
    officeFloor, desks: [],
    slate: { x: FRAME + 4, y: officeFloor + 2, w: inner - 8, h: 22 },
    vault,
    cases: vx.slice(0, 2).map((x) => ({ x, y: vault.y + caseTop, w: 64, h: 56 })),
    safe: { x: vx[2], y: vault.y + caseTop + 14, w: 36, h: 42 },
    dump: null, door: null, bossDesk: null,
    decor: [],
  };
}
