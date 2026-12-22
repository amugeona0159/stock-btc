/** 단면 공장 자리표 — 21단계(docs/FACTORY.md). 좌표의 출처는 여기 한 곳이다(장면·글자 얹기·검사가 같이 쓴다).
 *
 *  앞에서 자른 모습(사용자가 처음 보여 준 그림의 구도): 위 벽돌 벽(국내동·미국동 이름판, 가운데 전광판) → 나무 틀 안쪽 →
 *  왼쪽 생산동(타일 바닥, 종목 라인 여러 열 — 열마다 오른쪽 끝 세로 벨트가 아래 벨트로 모아 창고로 보낸다. ③ 두 시장이 열로 갈리면 경계에 벽기둥)
 *  → 나무 기둥 → 오른쪽 위 사무실(게시판·주문 데스크), 가운데 글판 띠, 아래 금고방. 1px = 화면의 정수 배율 한 칸.
 *  (2026-12-17 실제 장면 교체 ②: 창·벽시계·칠판 둘·데스크 둘을 걷었다 — 합계는 머리줄 맨 위 띠, 장 단계는 동 이름판.)
 *
 *  **창 크기에 맞춘다**(사용자: "스크롤 없애고 창별로 … 자동으로 칸이랑 맞출 수 있게, 한 화면에 전부"). 화면이 남는 넓이(W×H, 배율로 나눈 값)를
 *  넘기면 열 수·줄 간격·사무실 폭·창 수가 거기에 맞춰진다. 좁은 창(폰)은 생산동 위·사무실 아래로 세운다(`portrait`).
 *  넓은 창에서 가진 라인이 다 들어가면 사무실·금고방·하역장을 생산동 아래 한 줄로 놓는다(`strip`, 목업 4판 — 36단계).
 *  한 화면에 들어가는 라인 수가 `cap` 이고, 그보다 많으면 1창고·2창고로 나눈다. */

export const FRAME = 6;          // 바깥 나무 틀 두께
export const BAND = 46;          // 위 벽돌 벽(동 이름판·전광판)의 아래 끝 = 안쪽의 위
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
/** 오늘 시장 게시판(23단계) — 사무실 벽 코르크 판(2026-12-17 위 벽에서 내림). 쪽지 셋(26×28)이 들어가는 폭. */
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
  /** ③ 국내동 | 미국동 경계 x(미국동이 여기서 시작). 두 시장이 한 열에 섞이지 않게 나눌 수 있을 때만 — 아니면 null(한 화면 라인 수를 줄이지 않는다). */
  split: number | null;
  /** 동 사이 환전 통로(목업 4판) — 국내동 끝(split+1)부터 폭 24, 생산동 위끝에서 아래 벨트까지. 남는 폭이 있을 때만(배율·라인 수를 줄이지 않는다) — 없으면 null 이고 경계는 벽기둥. */
  corridor: (Rect & { walk: number }) | null;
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
  /** 동 이름판(2026-12-17 ②, 목업 mock_floor 4판) — 위 벽돌 벽에 건다. 국내동·미국동: 장 단계 등 + 대표 지수. 창(날씨)·시계 자리를 대신한다. */
  signs: Array<{ m: "kr" | "us"; x: number; y: number; w: number; h: number }>;
  banner: Rect;
  /** 전광판 화면 안쪽 — 장면이 지수 선을 그리는 칸(아래 8px 은 글자 띠). */
  tv: Rect;
  /** 주문 데스크 전화(10×7) — VI·경보 때 울린다. 책상 줄이 없는 낮은 창은 현금 금고 위. */
  phone: { x: number; y: number };
  /** 오늘 시장 게시판(급등·급락·외국인 순매수 쪽지) — 사무실 벽. */
  notice: Rect | null;
  office: Rect;
  /** 사무실 바닥(타일)이 시작하는 y — 그 위는 크림 벽. */
  officeFloor: number;
  /** 주문 데스크(하나 — 2026-12-17 ② 국내·미국 데스크는 걷고 장 단계는 동 이름판으로). */
  desks: Array<{ x: number; y: number; who: "a" | "b" | "c"; phone: boolean }>;
  /** 배당·실현 글판 띠(DOM 판 둘). */
  slate: Rect;
  /** 금고방(배당 진열장·내 금고·현금 금고) — 누르면 장부를 말한다. 사장·사장 책상은 2026-12-17 걷었다(사용자 "사장같은거나 굳이 싶잖아"). */
  vault: Rect;
  /** 유리 진열장 둘: 0 = 올해 배당(금괴), 1 = 내 금고(전체 가치). */
  cases: Rect[];
  /** 현금 금고(주문 가능 현금, 22단계) — 진열장 오른쪽. */
  safe: Rect;
  /** 주문 데스크 왼쪽 서류함(40단계, 24×26) — 위 칸 체결 대기 주문 · 아래 칸 조건주문. 데스크가 없거나 옆 자리가 모자라면 null. */
  tray: { x: number; y: number } | null;
  /** 아래 벨트 끝 — 나간 상자 더미와 손수레(세운 배치에는 없다). */
  /** 하역 더미 왼끝 x 와 바닥 선 y(26단계 4차 — 낱개 상자 3열×2단) */
  dump: { x: number; y: number } | null;
  /** 금고방 판벽 아래끝 = 마루가 시작하는 줄. */
  roomFloor: number;
  /** 금고방 벽 「내 계좌」 현황판 — 진열장 위 벽이 넉넉하면 그 위 가로로 길게. 자리가 없으면 null. */
  ledger: Rect | null;
  /** 하역 문(오른쪽 벽 아래) — 지게차가 드나드는 곳 */
  door: { x: number; y: number } | null;
  /** 아래 줄 배치(목업 4판) — 생산동이 위 전체 폭, 가로 보 아래에 사무실 | 금고방 | 하역장. 아니면 false. */
  strip: boolean;
  /** 아래 줄 칸막이 기둥(왼쪽 x, 폭 6) — 아래 줄 배치에만. */
  posts: number[];
  /** 하역장 칸(아래 줄 배치) — 뒷벽 셔터·콘크리트 바닥. */
  dock: Rect | null;
  /** 아래 벨트 끝에서 상자가 세로 벨트로 내려와 닿는 곳(아래 줄 배치). 없으면 미끄럼판. */
  chute: { x: number; y: number } | null;
}

/** 서류함 자리 — 데스크 왼쪽 4칸 띄우고, 몸통 바닥을 데스크 몸통 바닥에 맞춘다. 방 왼쪽 벽까지 2칸이 안 남으면 놓지 않는다. */
const trayOf = (desk: { x: number; y: number } | undefined, roomX: number) => (desk && desk.x - 28 >= roomX + 2 ? { x: desk.x - 28, y: desk.y - 13 } : null);

/** 환전 통로가 먹는 폭 — 통로 24 + 미국동 첫 열 앞 여백 4. */
export const FX_GAP = 28;

/** 위 벽돌 벽 — 전광판은 가운데(좁으면 오른쪽), 동 이름판 둘은 양옆(좁으면 왼쪽에 위아래로). */
function band(W: number) {
  const R = W - FRAME;
  const wide = W - 2 * FRAME >= 120 + 2 * (84 + 10);
  const banner = wide ? { x: Math.round(W / 2 - 60), y: 4, w: 120, h: 36 } : { x: R - 6 - 120, y: 4, w: 120, h: 36 };
  let signs: Plan["signs"];
  if (wide) {
    // 놋쇠 이름판 — 벽돌 벽에 걸린 작은 판(글 한 줄). 전광판 양옆에 붙여 건다.
    const lw = Math.min(100, banner.x - 10 - (FRAME + 4)), rw = Math.min(100, R - 4 - (banner.x + banner.w + 10));
    signs = [{ m: "kr", x: banner.x - 10 - lw, y: 13, w: lw, h: 18 }, { m: "us", x: banner.x + banner.w + 10, y: 13, w: rw, h: 18 }];
  } else {
    const w = Math.max(40, Math.min(124, banner.x - 6 - (FRAME + 4)));
    signs = [{ m: "kr", x: FRAME + 4, y: 6, w, h: 15 }, { m: "us", x: FRAME + 4, y: 23, w, h: 15 }];
  }
  return { banner, tv: { x: banner.x + 6, y: banner.y + 3, w: 108, h: 10 }, signs };
}

/** 동 이름판을 그 동의 열 위로 옮긴다(2026-12-18, 사용자: "국내동 되어있는데 미국동이 같이 있고") — 예전엔 전광판 양옆 고정 자리라
 *  국내동 판 아래에 미국 라인이 서 있었다. 열의 주인 = 그 열 맨 위 라인의 시장. 판은 그 동 열 폭 안, 전광판과 안 겹치게 —
 *  둘 다 자리가 나면 한 줄(18), 한 동이라도 자리가 없으면 예전 자리 그대로. 한 열 안에서 시장이 바뀌는 곳은 화면이 작은 팻말을 단다. */
type Band = ReturnType<typeof band>;
function hang(b: Band, lines: LineBox[], markets?: string[], W?: number, hi?: number): Band {
  if (!markets || !lines.length) return b;
  // 전광판이 동 판 자리를 막으면 전광판을 오른쪽 끝(사무 쪽) → 왼쪽 끝으로 옮겨 다시 본다.
  const tries = [b.banner.x, ...(W ? [W - FRAME - 6 - b.banner.w, FRAME + 6] : [])];
  for (const bx of tries) {
    const banner = { ...b.banner, x: bx }, signs = hangAt(b, banner, lines, markets, hi);
    if (signs) return { banner, tv: { ...b.tv, x: bx + 6 }, signs };
  }
  return b;
}
function hangAt(b: Band, banner: Rect, lines: LineBox[], markets: string[], hi?: number): Plan["signs"] | null {
  const own = new Map<number, string>();
  for (const l of lines) if (!own.has(l.col)) own.set(l.col, markets[l.i] === "us" ? "us" : "kr");
  const range = (m: string) => {
    const xs = lines.filter((l) => own.get(l.col) === m);
    if (!xs.length) return null;
    // 양 끝 동은 생산동 벽까지 판을 걸 수 있다(오른쪽 빈 바닥 위 벽도 그 동 벽이다)
    const a = Math.min(...xs.map((l) => l.hit.x)), z = Math.max(...xs.map((l) => l.hit.x + l.hit.w));
    const left = !lines.some((l) => own.get(l.col) !== m && l.hit.x < a), right = !lines.some((l) => own.get(l.col) !== m && l.hit.x >= z);
    return [left ? Math.min(a, FRAME + 2) : a, right && hi != null ? Math.max(z, hi) : z] as const;
  };
  const bx0 = banner.x - 6, bx1 = banner.x + banner.w + 6;
  const fit = (a: number, z: number) => {
    const w = Math.min(124, z - a - 4);
    if (w < 56) return null;
    const cx = Math.round((a + z - w) / 2);
    if (cx + w <= bx0 || cx >= bx1) return { x: cx, w };
    // 전광판에 걸리면 넓은 쪽으로 비킨다(동 폭 안에서만). 모자라면 그쪽 폭만큼 줄인다.
    const left = bx0 - (a + 2), right = z - 2 - bx1;
    if (left >= right && left >= 56) { const ww = Math.min(w, left); return { x: bx0 - ww, w: ww }; }
    if (right >= 56) { const ww = Math.min(w, right); return { x: bx1, w: ww }; }
    return null;
  };
  const out: Plan["signs"] = [];
  for (const m of ["kr", "us"] as const) {
    const r = range(m);
    if (!r) { if (markets.slice(0, lines.length).some((x) => (x === "us" ? "us" : "kr") === m)) return null; continue; }
    const f = fit(r[0], r[1]);
    if (!f) return null;
    out.push({ m, x: f.x, y: 13, w: f.w, h: 18 });
  }
  // 가진 라인이 한 시장뿐이면 다른 동 판은 예전 자리(장 단계 등은 늘 둘 다 보인다)
  for (const s of b.signs) if (!out.some((o) => o.m === s.m)) {
    const free = out.every((o) => s.x + s.w <= o.x || s.x >= o.x + o.w) && (s.x + s.w <= banner.x - 6 || s.x >= banner.x + banner.w + 6);
    if (!free) return null;
    out.push(s);
  }
  return out;
}

/** 생산동 라인 자리 — 열마다 위에서 아래로 먼저 채운다(평가액 순 — 큰 것이 왼쪽 위). 열 길이는 고르게.
 *  `markets` 를 주면(③) 국내 라인과 미국 라인이 한 열에 섞이지 않게 열을 가른다 — 줄을 늘려서라도 열 수 안에 들어갈 때만(안 되면 예전처럼 섞는다). */
function hallLines(n: number, x0: number, top: number, cols: number, rows: number, rowH: number, markets?: string[], gap = 0) {
  let used = Math.min(rows, Math.max(1, Math.ceil(n / cols)));
  const k = markets ? markets.slice(0, n).filter((m) => m !== "us").length : n, u = n - k;
  let ck = 0;
  if (markets && k > 0 && u > 0 && markets.slice(0, k).every((m) => m !== "us")) {
    for (let r = used; r <= rows; r++) if (Math.ceil(k / r) + Math.ceil(u / r) <= cols) { used = r; ck = Math.ceil(k / r); break; }
  }
  // 환전 통로 — 열로 갈렸을 때만, 미국동 열을 `gap` 만큼 오른쪽으로 민다.
  const g = ck ? gap : 0;
  const cx = (c: number) => x0 + c * COL_W + (ck && c >= ck ? g : 0);
  const trunks = Array.from({ length: cols }, (_, c) => cx(c) + COL_W - 10);   // 선반 오른쪽 바로 옆, 다음 열 명판 앞
  const lines: LineBox[] = [];
  const taken = new Set<string>();
  for (let i = 0; i < Math.max(n, 1); i++) {
    const j = ck && i >= k ? i - k : i;
    const col = (ck && i >= k ? ck : 0) + Math.floor(j / used), r = j % used;
    if (n > 0) taken.add(`${col}:${r}`);
    const lx = cx(col), y0 = top + r * rowH;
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
      bays.push({ x: cx(c) - 2, y: top + r * rowH + 14, w: COL_W - 16, h: 28 });
    }
  }
  return { lines, bays, trunks, split: ck ? x0 + ck * COL_W - 1 : null, gapX: ck && g ? x0 + ck * COL_W : null };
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

/** 줄 수를 고르고(보통 48 · 한 줄 더 들어가면 44) 라인을 놓는다. `room` = 환전 통로에 내줄 수 있는 남는 폭 — FX_GAP 이상이고 두 동이 열로 갈릴 때만 통로를 낸다. */
function linesWithGap(n: number, x0: number, cols: number, availLoose: number, availTight: number, markets: string[] | undefined, room: number) {
  const loose = rowsOf(availLoose), tight = rowsOf(availTight, TIGHT.rowH);
  const { rows, rowH } = tight.rows > loose.rows ? tight : loose;
  let hl = hallLines(n, x0, TOP, cols, rows, rowH, markets);
  if (hl.split != null && room >= FX_GAP) hl = hallLines(n, x0, TOP, cols, rows, rowH, markets, FX_GAP);
  return { ...hl, rows, rowH, x0, cols0: cols };
}

/** 아래 줄 배치에서 쓰지 않는 줄이 남으면 줄 간격을 넓혀(72까지) 생산동 아래까지 편다 — 1366×768 에서 라인이 위 40% 에 몰리고 아래가 빈 바닥이었다(2026-12-18).
 *  쓰는 줄 + 빈 구획 한 줄은 남기고, 라인 + 매수 대기(`extra`)가 다 들어가는 칸 수를 지키며, 라인이 서는 열은 바꾸지 않는다. 라인이 없으면(cap 재기) 그대로. */
function stretch<T extends ReturnType<typeof linesWithGap>>(hl: T, n: number, extra: number, avail: number, markets?: string[]): T {
  if (n <= 0) return hl;
  const used = Math.max(...hl.lines.slice(0, n).map((l) => Math.round((l.card.y - TOP) / hl.rowH))) + 1;
  if (used >= hl.rows) return hl;
  for (let p = 72; p > hl.rowH; p--) {
    const r = Math.floor(avail / p);
    if (r < used + 1 || hl.cols0 * r < n + extra) continue;
    const g = hl.gapX != null ? FX_GAP : 0;
    const h2 = hallLines(n, hl.x0, TOP, hl.cols0, r, p, markets, g);
    if (h2.lines.some((l, i) => l.col !== hl.lines[i].col)) continue;
    return { ...hl, ...h2, rows: r, rowH: p };
  }
  return hl;
}

/** 환전 통로 칸 — 생산동 위끝부터 아래 벨트(벨트는 통로 밑 덮개 아래로 지나간다)까지. `walk` = 두 동을 잇는 건널 길(높이 22)의 위끝, 칸 가운데. */
const corridorOf = (x: number | null, floorBelt: number) =>
  x == null ? null : { x, y: BAND, w: FX_GAP - 4, h: floorBelt - BAND, walk: BAND + Math.floor((floorBelt - BAND - 22) / 2) };

/** 폰이 낮아 라인이 한 줄뿐일 때만 조이는 값 — 한 줄 그림은 명판부터 선반 바닥까지 38px 라 44 면 줄 사이 6px 가 남는다.
 *  (390×664 아이폰 12 에서 1줄 → 2줄. 2026-12-15) */
const TIGHT = { rowH: 44, below: 12, caseTop: 8 };

/** 이 크기에서 넓은 배치가 들어가나. */
export const fitsLandscape = (w: number, h: number) => w >= LAND_MIN.w && h >= LAND_MIN.h;
export const fitsPortrait = (w: number, h: number) => w >= PORT_MIN.w && h >= PORT_MIN.h;

/** 라인 `n` 개를 `w×h`(배율로 나눈 넓이)에 놓는다. 크기를 안 주면 옛 고정 크기(420 × 줄 수만큼). */
/** `extra` = 라인 말고 빈 구획이 더 있어야 하는 수(안 가진 종목 매수 대기 = 공사 현장). 아래 줄 배치를 고를 때만 본다. */
export function planOf(n: number, size?: { w: number; h: number; view?: number }, markets?: string[], extra = 0): Plan {
  if (!size) size = { w: W, h: Math.max(MIN_H, TOP + Math.max(1, Math.ceil(n / 2)) * ROW_H + 32) };
  const { w: Wd, h: Hd } = size;
  const base = fitsLandscape(Wd, Hd) || !fitsPortrait(Wd, Hd) ? landscape(n, Math.max(Wd, LAND_MIN.w), Math.max(Hd, LAND_MIN.h), size.view, markets) : portrait(n, Wd, Hd, markets);
  // 아래 줄 배치(목업 4판)는 한 화면 넓이일 때만 — 같은 배율에서 라인이 더 들어가거나, 가진 라인이 다 들어갈 때. 배율(그림 크기)은 줄이지 않는다:
  //   배율은 `fitOf` 가 `planOf(0)` 의 cap(둘 중 큰 쪽)으로 고르고, 그 배율에서 아래 줄이 다 담으면 아래 줄로 그린다.
  if (base.portrait || size.view) return base;
  const s = strip(n, Wd, Hd, markets, extra);
  return s && (s.cap >= base.cap || (n > 0 && s.cap >= n + extra)) ? s : base;
}

/** `view` = 넓은 공장일 때 한 화면 넓이 — 사무실이 한 화면 안에 들어가게 폭을 그 안으로 줄인다(오른쪽 끝으로 밀면 사무실이 통째로 보인다). */
function landscape(n: number, Wd: number, Hd: number, view?: number, markets?: string[]): Plan {
  const R = Wd - FRAME, B = Hd - FRAME;
  const inner = Wd - 2 * FRAME;
  // 사무실은 안쪽 폭의 40% 안팎(174~300) — 남는 생산동 자투리도 사무실로 준다.
  const officeGoal = Math.max(OFFICE_MIN, Math.min(300, Math.round(inner * 0.4), view ? view - FRAME - 8 - 4 : 300));
  const cols = Math.max(1, Math.floor((inner - officeGoal - 8 - 6) / COL_W));
  const hallX = FRAME + 8;
  // 줄 수: 보통은 48(바닥 벨트 위 32). 한 줄 더 들어가면 44 로 조인다 — 마지막 줄 선반 바닥(+38)이 바닥 벨트(Hd-20) 2px 위.
  //   큰 창에서 배율을 한 단계 더 키울 수 있게 한다(1920×1080 · 8종목: 3배 5줄 중 3줄만 씀 → 4배 4줄 꽉). 2026-12-15 "단순하지만 가장 세세하게".
  //   환전 통로는 사무실이 목표 폭(officeGoal) 밑으로 줄지 않을 때만 낸다.
  const hl = linesWithGap(n, hallX, cols, Hd - 32 - TOP, Hd - 16 - TOP, markets, R - (hallX + cols * COL_W + 6) - officeGoal);
  const { lines, bays, trunks, split, gapX, rows } = hl;
  const pillarX = hallX + cols * COL_W - 2 + (gapX != null ? FX_GAP : 0);
  const OX = pillarX + 8, OW = R - OX;
  // 사무실 높이 세 단계 — 창이 낮아도 배율(그림 크기)을 한 단계 더 키울 수 있게(2026-12-15 "단순하지만 가장 세세하게").
  //   넉넉(B ≥ 274): 칠판 → 책상 줄 → 글판 → 창고.  조금 낮음(B ≥ 250): 글판·창고·소품을 14px 올려 아래 짐 더미(B-23)가 진열장을 안 가린다.
  //   낮음: 폰처럼 책상 줄을 뺀다(칠판 → 글판 → 창고, 전화는 금고 옆). 짐 더미 위끝(B-23)이 진열장 바닥(vault.y+8+56) 아래.
  const flat = B < 250;
  const officeFloor = flat ? 91 : 96;
  const lift = !flat && B - 180 < ROOM_MIN_H + 28 + 4 ? 14 : 0;
  const vy = flat ? officeFloor + 26 : 180 - lift;
  const vault = { x: OX, y: vy, w: OW, h: B - vy };
  // 칠판 둘·진열장 둘은 사무실 폭에 고르게, 책상 셋은 오른쪽 정수기 자리(30)를 남기고 고르게.
  // 주문 데스크 하나(46칸 책상 + 큰 모니터 + 사람 + 전화) — 국내·미국 데스크는 2026-12-17 ② 걷음(장 단계는 동 이름판).
  const desks = flat ? [] : [{ x: OX + Math.floor((OW - 46) / 2), y: officeFloor + 24 - lift, who: "b" as const, phone: true }];
  const room = vaultRoom(OX, vault.y, OW, B - 28 - vault.y);
  const { banner, tv, signs } = hang(band(Wd), lines.slice(0, n), markets, Wd, pillarX);
  const notice = { x: OX + Math.floor((OW - NOTICE.w) / 2), y: BAND + Math.max(3, Math.floor((officeFloor - 4 - BAND - NOTICE.h) / 2)), w: NOTICE.w, h: NOTICE.h };
  const slateY = flat ? officeFloor + 2 : 155 - lift;
  return {
    W: Wd, H: Hd, portrait: false, cols, rows, cap: cols * rows,
    hall: { x: FRAME, y: BAND, w: pillarX - FRAME, h: B - BAND }, split, corridor: corridorOf(gapX, Hd - 20),
    pillar: { x: pillarX, y: BAND, w: 8, h: B - BAND },
    lines, bays, trunks, trunkTop: TOP + 18, floorBelt: Hd - 20, beltX0: trunks.length ? Math.min(...trunks) - 6 : hallX, beltX1: OX + 24,
    signs, banner, tv, notice,
    phone: flat ? room.phone : { x: desks[0].x + 3, y: desks[0].y - 4 },   // 주문 데스크 윗면 왼쪽 앞(모니터 밑동 옆) — 사람 앞이면 얼굴·옷을 다 덮었다(2026-12-22 사용자) · 낮으면(책상 줄 없음) 현금 금고 위
    office: { x: OX, y: BAND, w: OW, h: flat ? slateY - 3 - BAND : 106 },
    officeFloor, desks, tray: trayOf(desks[0], OX),
    slate: { x: OX + 4, y: slateY, w: OW - 8, h: 22 },
    vault,
    cases: room.cases, safe: room.safe, roomFloor: room.floor, ledger: room.ledger,
    // 팔레트를 벨트 끝(OX+24)에서 띄운다 — OX+26 이면 미끄럼판이 8칸뿐이라 기다리는 상자 둘째 줄이 벨트 끝 위에 겹쳐
    //   벨트에 놓인 상자처럼 보였고 일손이 벨트 밑에 섰다(가상 토스 1024, 2026-12-21). 문까지는 넉넉하다(지게차 끝 자리 OX+111 < 문 OX+148).
    dump: { x: OX + 34, y: B },
    door: { x: R - 26, y: B - 26 },
    strip: false, posts: [], dock: null, chute: null,
  };
}

/** 아래 줄(사무실·금고방·하역장) 높이 — 사무실 벽(게시판 34) 44 + 데스크, 금고방 글판 22 + 진열장 42. */
const STRIP_H = 84;
const STRIP_OFFICE_W = 112;
const STRIP_DOCK_W = 152;
const STRIP_VAULT_MIN = 150;

/** 아래 줄 배치(목업 4판, 사용자 2026-12-17 "너가 해") — 위 벽 → 생산동(전체 폭) → 가로 보 → [사무실 | 금고방 | 하역장].
 *  벨트는 오른쪽으로 흐르므로 하역장은 오른쪽 끝: 아래 벨트 끝에서 세로 벨트로 내려와, 팔레트는 그 왼쪽, 셔터는 하역장 뒷벽. 들어가지 않으면 null. */
function strip(n: number, Wd: number, Hd: number, markets?: string[], extra = 0): Plan | null {
  const R = Wd - FRAME, B = Hd - FRAME, inner = Wd - 2 * FRAME;
  if (inner < STRIP_OFFICE_W + 6 + STRIP_VAULT_MIN + 6 + STRIP_DOCK_W) return null;
  const SY = B - STRIP_H, beamY = SY - 8;
  if (beamY - 12 - TOP < TIGHT.rowH) return null;
  // 마지막 열 세로 벨트가 하역장 세로 벨트(R-14) 왼쪽에 오게 오른쪽 14칸을 남긴다.
  const cols = Math.max(1, Math.floor((inner - 22) / COL_W));
  const slack = inner - 22 - cols * COL_W;
  let hl = linesWithGap(n, FRAME + 8 + Math.floor(slack / 2), cols, beamY - 26 - TOP, beamY - 12 - TOP, markets, 0);
  if (hl.split != null && slack >= FX_GAP) hl = linesWithGap(n, FRAME + 8 + Math.floor((slack - FX_GAP) / 2), cols, beamY - 26 - TOP, beamY - 12 - TOP, markets, FX_GAP);
  const { lines, bays, trunks, split, gapX, rows, x0: hallX } = stretch(hl, n, extra, beamY - 26 - TOP, markets);
  // 금고방은 가구 셋과 이름패가 들어가는 최소 폭만, 남는 폭은 하역장(지게차 길)로 (2026-12-18, 사용자: "배당 손익률 매수 가능 금액을 저렇게 칸을 많이 차지하게 둘 이유가 있나 … 지게차 이동공간 확보가 더 나을 것")
  const OW = STRIP_OFFICE_W, vx = FRAME + OW + 6, vw = STRIP_VAULT_MIN, dx0 = vx + vw + 6;
  const officeFloor = SY + 44;
  const desk = { x: FRAME + Math.floor((OW - 46) / 2), y: officeFloor + 14, who: "b" as const, phone: true };
  const room = vaultRoom(vx, SY + 26, vw, B - 4 - (SY + 26));
  const { banner, tv, signs } = hang(band(Wd), lines.slice(0, n), markets, Wd, R - 2);
  return {
    W: Wd, H: Hd, portrait: false, cols, rows, cap: cols * rows,
    hall: { x: FRAME, y: BAND, w: inner, h: beamY - BAND }, split, corridor: corridorOf(gapX, beamY - 14),
    pillar: { x: FRAME, y: beamY, w: inner, h: 8 },
    lines, bays, trunks, trunkTop: TOP + 18, floorBelt: beamY - 14, beltX0: trunks.length ? Math.min(...trunks) - 6 : hallX, beltX1: R - 4,
    signs, banner, tv,
    notice: { x: FRAME + Math.floor((OW - NOTICE.w) / 2), y: SY + 5, w: NOTICE.w, h: NOTICE.h },
    phone: { x: desk.x + 3, y: desk.y - 4 },   // 데스크 윗면 왼쪽 앞 — 사람을 가리지 않게
    office: { x: FRAME, y: SY, w: OW, h: B - SY },
    officeFloor, desks: [desk], tray: trayOf(desk, FRAME),
    slate: { x: vx + 4, y: SY + 2, w: vw - 8, h: 22 },
    vault: { x: vx, y: SY, w: vw, h: B - SY },
    cases: room.cases, safe: room.safe, roomFloor: room.floor, ledger: room.ledger,
    dump: { x: R - 120, y: B },          // 팔레트 셋 = R-110 · R-88 · R-66
    door: { x: dx0 + 4, y: B - 26 },     // 하역장 뒷벽 셔터(왼쪽) — 지게차가 왼쪽에서 들어와 오른쪽을 보고 팔레트를 뜬다
    strip: true, posts: [FRAME + OW, dx0 - 6],
    dock: { x: dx0, y: SY, w: R - dx0, h: B - SY },
    chute: { x: R - 14, y: B - 6 },
  };
}

/** 금고방 높이 최소 — 이름표 11 + 진열장 42. */
const ROOM_MIN_H = 53;

/** 금고방 — 판벽 앞 바닥선에 나란히: 배당 진열장(40) · 내 금고(44) · 현금 금고(30). (사장 책상은 2026-12-17 걷었다)
 *  `h` = 방 높이(출하 통로 위까지). 진열장 위 이름표 자리 11칸은 남기고, 방이 높으면 바닥선을 남는 높이의 3/4 만큼 내린다(판벽이 길고 마루는 양탄자 깔 만큼). */
function vaultRoom(x0: number, y0: number, w: number, h: number) {
  const base = y0 + ROOM_MIN_H + Math.max(0, Math.floor((h - ROOM_MIN_H - 12) * 0.75));
  const [tx, vx, sx] = spread(x0, w, [40, 44, 30]);
  // 현황판 — 진열장 이름표(위 10칸) 위 벽이 15칸 넘게 남으면 그 띠에 가로로. 모자라면 없다(4단계에 맨 위 띠로 올린다).
  const tabs = base - 42 - 15;   // 가구 이름패(두 줄, 12칸) 위
  let ledger: Rect | null = null;
  if (tabs - (y0 + 4) >= 15) {
    const lw = Math.min(150, w - 12), lh = Math.min(40, tabs - (y0 + 4));
    ledger = { x: x0 + Math.floor((w - lw) / 2), y: tabs - lh, w: lw, h: lh };
  }
  return {
    ledger,
    cases: [{ x: tx, y: base - 42, w: 40, h: 42 }, { x: vx, y: base - 42, w: 44, h: 42 }],
    safe: { x: sx, y: base - 34, w: 30, h: 34 },
    floor: base - 7,
    phone: { x: sx + 10, y: base - 34 - 7 },   // 현금 금고 위 — 책상 줄이 없는 배치(낮은 창·폰)의 비상 전화
  };
}

/** 세운 배치(폰) — 위 벽 → 생산동(한두 열) → 가로 보 → 사무실(칠판 둘 → 글판 → 진열장 둘). 책상 줄은 뺀다(전화는 진열장 옆). */
function portrait(n: number, Wd: number, Hd: number, markets?: string[]): Plan {
  const R = Wd - FRAME, B = Hd - FRAME;
  const inner = Wd - 2 * FRAME;
  const cols = Math.max(1, Math.floor((inner - 8 - 6) / COL_W));
  const centre = (g: number) => FRAME + Math.max(8, Math.floor((inner - cols * COL_W - g) / 2) + 2);
  // 사무실 = 칠판 44 + 글판 26 + 진열장(위 여백 + 56 + 6). 바닥 벨트 위 여백 26 — 한 줄만 들어가면 TIGHT 로 다시 잰다.
  const layoutOf = (t: { rowH: number; below: number; caseTop: number }) => {
    const officeY = B - (44 + 26 + t.caseTop + 56 + 6), beamY = officeY - 8;
    return { officeY, beamY, caseTop: t.caseTop, ...rowsOf(beamY - t.below - TOP, t.rowH) };
  };
  const loose = layoutOf({ rowH: ROW_H, below: 26, caseTop: 12 });
  const tight = loose.rows < 2 ? layoutOf(TIGHT) : loose;
  const { officeY, beamY, rows, rowH } = tight.rows > loose.rows ? tight : loose;
  let hl = hallLines(n, centre(0), TOP, cols, rows, rowH, markets);
  if (hl.split != null && inner - cols * COL_W - FX_GAP >= 16) hl = hallLines(n, centre(FX_GAP), TOP, cols, rows, rowH, markets, FX_GAP);
  const { lines, bays, trunks, split, gapX } = hl, hallX = centre(gapX != null ? FX_GAP : 0);
  const officeFloor = officeY + 44;
  const vault = { x: FRAME, y: officeFloor + 26, w: inner, h: B - officeFloor - 26 };
  const { banner, tv, signs } = hang(band(Wd), lines.slice(0, n), markets, Wd, R - 2);
  const notice = inner >= NOTICE.w + 8 ? { x: FRAME + Math.floor((inner - NOTICE.w) / 2), y: officeY + 5, w: NOTICE.w, h: NOTICE.h } : null;
  const room = vaultRoom(FRAME, vault.y, inner, vault.h);
  return {
    W: Wd, H: Hd, portrait: true, cols, rows, cap: cols * rows,
    hall: { x: FRAME, y: BAND, w: inner, h: beamY - BAND }, split, corridor: corridorOf(gapX, beamY - 14),
    pillar: { x: FRAME, y: beamY, w: inner, h: 8 },
    lines, bays, trunks, trunkTop: TOP + 18, floorBelt: beamY - 14, beltX0: trunks.length ? Math.min(...trunks) - 6 : hallX, beltX1: R,
    signs, banner, tv, notice,
    phone: room.phone,
    office: { x: FRAME, y: officeY, w: inner, h: 44 },
    officeFloor, desks: [], tray: null,
    slate: { x: FRAME + 4, y: officeFloor + 2, w: inner - 8, h: 22 },
    vault,
    cases: room.cases, safe: room.safe, roomFloor: room.floor, ledger: room.ledger,
    dump: null, door: null,
    strip: false, posts: [], dock: null, chute: null,
  };
}

/** 업종 구역(목업 4판, 보기 설정 「라인 배치」) — 같은 열에서 위아래로 이어지는 같은 업종 라인들의 묶음 [첫 i, 끝 다음 j).
 *  업종을 모르는 라인은 구역이 없다. 장면(바닥 점선 칸)과 글판(구역 머리에만 업종 딱지)이 같은 묶음을 쓰도록 여기 한 곳에서 잰다. */
export function sectorRuns(boxes: LineBox[], sectors: Array<string | null | undefined>): Array<{ i: number; j: number; sector: string }> {
  const out: Array<{ i: number; j: number; sector: string }> = [];
  for (let i = 0; i < boxes.length;) {
    const sec = sectors[i];
    let j = i + 1;
    while (sec && j < boxes.length && boxes[j].col === boxes[i].col && sectors[j] === sec && boxes[j].hit.y > boxes[j - 1].hit.y) j++;
    if (sec) out.push({ i, j, sector: sec });
    i = j;
  }
  return out;
}
