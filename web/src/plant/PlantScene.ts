/** 단면 공장 장면(Phaser) — 21단계. 내 실제 토스 보유 한 종목이 라인 하나다. 자리표는 `layout.ts`, 대응표는 `docs/RESEARCH-PLANT.md`.
 *
 *  한 라인 = 기계(모니터) → 얇은 벨트(작업자가 뒤에 선다) → **창고 더미** → 열 끝 세로 벨트 → 아래 벨트 → 창고(시장으로 나가는 길).
 *  - 더미 높이 = 지금 가치. 노란 **원금선**(6상자)까지가 산 값, 위의 빨간 띠 상자는 번 몫, 원금선 아래 파란 점선 빈 자리는 잃은 몫.
 *  - 값이 오른 체결 = 기계가 상자를 만들어 더미로 보낸다. 내린 체결 = 더미에서 상자가 빠져 세로 벨트로 나간다.
 *  색은 한국식 — 오름 빨강, 내림 파랑. 모자·기계 띠 색은 라인 이름표일 뿐이라 빨강·파랑을 쓰지 않는다.
 *
 *  그림은 `web/art/gen_plant.py`(사용자가 처음 보여 준 그림의 기법 — 1px 외곽선·바닥 그림자·두 톤 타일·머리 큰 사람).
 *  화면(`PlantView`)이 `setPlant(state)` 로 지금 상태를 넘기면 장면이 그린다. 장면은 서버를 모른다.
 *  글자는 캔버스에 쓰지 않는다 — 명판·칠판 글은 화면 DOM 이 `layout` 좌표에 얹는다. */
import Phaser from "phaser";

import { ATLAS } from "./atlas.gen";
import { BELT_H, BELT_W, FRAME, MACHINE, PILE, TRUNK_W, type LineBox, type Plan, type Rect, planOf } from "./layout";

export type Weather = "sun" | "cloud" | "rain" | null;
export type Phase = "pre" | "open_auction" | "regular" | "close_auction" | "after" | "day" | "closed" | "holiday";
const BASE_SPEED = 20, MAX_SPEED = 60;
const SHADE = 0xda9256;   // 바닥 그림자 = 타일 줄눈색(palette a)
export interface Tick { at: number; price?: number; size: 0 | 1 | 2; side: "up" | "down" | "flat" }
export interface LineState {
  key: string;
  /** 이 라인이 지금 돈다(정규장, 또는 장 밖 근무에 실제 체결이 있었다 — `factory/floor.py`). */
  open: boolean;
  /** 단일가 — 주문만 모이고 벨트는 멈춘다. */
  auction?: boolean;
  /** 작업자 수(최근 거래량 배수, `factory/pulse.py`). 1~3 으로 그린다. */
  workers: number;
  alarm?: boolean;
  vi?: boolean;
  warned?: boolean;
  /** 상·하한가 근처 — 벨트 끝에 상자가 막혀 줄을 선다. */
  near?: "upper" | "lower" | null;
  /** 실제 체결(오래된 것부터) — 하나가 상자 하나. */
  ticks?: Tick[];
  /** 모니터에 그릴 최근 값들(체결가, 없으면 1분봉 종가). */
  trace?: number[];
  /** 오늘 등락률(기계 램프: 오름 빨강·내림 파랑). */
  day?: number | null;
  /** 지금 가치 ÷ 산 값(더미 높이). 모르면 null — 원금선만. */
  worth?: number | null;
  /** 올해 이 종목에서 받은 배당 → 기계 앞 동전 수(0~4). */
  coins?: number;
  /** 내 체결(26단계 8차) — 토스 주문의 체결 수량이 보는 사이 늘었다. 번호가 새로우면 금 테 상자 하나(매수 = 더미로 들어감, 매도 = 더미에서 하역장으로). */
  fills?: Array<{ id: number; side: "buy" | "sell" }>;
  /** 대기 주문(토스 OPEN 주문) — 사는 주문은 기계 앞 빨간 지시서, 파는 주문은 선반 앞 파란 지시서. */
  slips?: { buy: boolean; sell: boolean };
  /** 조건주문 — 선반 위 감시 센서(감시 중 on · 일시중지 off). 없으면 null. */
  sensor?: "on" | "off" | null;
  /** 상장 상태(24단계, 토스 종목 정보) — 거래정지·상장폐지면 벨트에 쇠사슬과 자물쇠(라인이 멈춘다). 정리매매는 거래가 되니 꼬리표만. */
  halt?: "suspended" | "delisted" | "liquidation" | "otc" | "scheduled" | null;
  /** 서킷브레이커 정지 추정(31단계, `factory/breaker.py`) — 그 시장 라인의 전원이 내려간다(벨트·모터·램프 끔, 작업자 없음). 사슬은 걸지 않는다(종목 탓이 아니다). */
  breaker?: boolean;
  /** 가진 게 없다(차트 옆 공장에서 구경만) — 더미·원금선을 그리지 않는다. 없는 손실을 그리면 안 된다. */
  watch?: boolean;
}
export interface PlantState {
  lines: LineState[];
  weather: Weather;
  night: boolean;
  /** 배당 진열장 금괴 수(올해 받은 배당, 통화별로 따로) — 화면이 단위를 정해 넘긴다. */
  vault: { krw: number; usd: number };
  /** 계좌 전체 가치 ÷ 산 값(토스가 낸 전체 수익률 + 1) → 내 금고 진열장의 지폐 묶음. 모르면 null. */
  total?: number | null;
  /** 전부 닫혔다 — 소등. */
  dark: boolean;
  /** 사무실 전광판 = 지금 열린(가장 최근) 시장의 지수 — 최근 일봉 종가들과 오늘 등락. 없으면 빈 화면. */
  tv?: { closes: number[]; change: number | null; open: boolean } | null;
  /** 안 가진 종목에 걸어 둔 매수 주문(종목마다 하나) — 빈 자리에서 라인 공사(앞에서부터, 30단계). 값 = 그 종목 시장이 지금 체결될 수 있는 단계인가
   *  (참이면 작업자가 일하고, 장이 닫혔으면 현장만 남는다). */
  incoming?: boolean[];
  /** 장 단계가 바뀐 횟수(개장·마감 등) — 바뀔 때마다 시계 종이 울린다. 화면이 센다. */
  bell?: number;
  /** 아직 결제 안 된 매매 수(토스 settled=false) — 현금 금고에 결제 대기 봉투. */
  pending?: number;
  /** 보는 사이 새로 계좌를 드나든 돈(입금·출금·환전·이자·수수료·배당) — 번호가 새로우면 기송관 캡슐 하나. dir +1 내려옴(들어옴) · −1 올라감(나감). */
  post?: Array<{ id: number; dir: 1 | -1; cur: "krw" | "usd" }>;
}

const frame = (sheet: keyof typeof ATLAS, name: string) => (ATLAS[sheet].frames as readonly string[]).indexOf(name);
/** 창밖 하늘 세 띠(위·가운데·아래) — 맑음·흐림·비·모름·밤. */
const SKY_BANDS: Record<string, [number, number, number]> = {
  sun: [0x3f9fd1, 0x63c5cf, 0x9ee0e4], cloud: [0x8b9bb4, 0xa6b4c4, 0xc0cbdc], rain: [0x5a6988, 0x787a7e, 0x8b8f96],
  none: [0x8fb0c8, 0x9fbfd0, 0xb6d0da], night: [0x15131b, 0x262b44, 0x2f3b57] };
/** 먼 건물 높이(창 아래에서 위로, 한 칸 = 1px) — 꾸밈. */
const SKYLINE = [3, 3, 5, 5, 5, 2, 2, 7, 7, 7, 7, 4, 4, 2, 6, 6, 6, 3, 3, 3, 8, 8, 8, 2, 4, 4, 5, 5, 2, 2, 6, 6];
const GIFT_SIZE = ["s", "m", "l"] as const;
const UP = 0xe05c3c, DOWN = 0x5b8bd0, GOLD = 0xe0b23a;
const SLOTS = PILE.cols * PILE.rows;
/** 벽시계 그림(p_clock) 크기와 판 가운데 — `gen_plant.py: CLOCK` 과 같다. */
const CLOCK = { w: 28, h: 32, cx: 13, cy: 17 };
/** 창 유리 칸(p_window 안쪽) — 장면이 여기에 하늘을 그린다. */
const GLASS = { x: 4, y: 4, w: 27, h: 17 };
/** 라인 이름표 색(모자·기계 띠) — 빨강·파랑 빼고. */
const HATS = [["yellow", 0xe0b23a], ["green", 0x4ba86d], ["white", 0xf6f6f6], ["orange", 0xda732c]] as const;
/** 라인 i 의 모자 이름(대화창 얼굴·명판 띠가 같은 색을 쓴다). */
export const hatOf = (i: number) => HATS[((i % HATS.length) + HATS.length) % HATS.length][0];
/** 내 금고 진열장: 지폐 묶음 6열 × 8단(유리 높이 전부), 원금 = 4단(노란 선이 가운데 — 맨 위가 두 배). */
const CASH = { cols: 6, rows: 8, principal: 24 };

/** 지금 가치 ÷ 산 값 → 더미 칸 수(0~12). 원금 = 6칸. 가치가 조금이라도 남아 있으면 한 칸은 남긴다. */
export function pileOf(worth: number | null | undefined, principal: number = PILE.principal, slots: number = SLOTS): number {
  if (worth == null || !Number.isFinite(worth)) return principal;
  const n = Math.round(worth * principal);
  return Math.max(worth > 0 ? 1 : 0, Math.min(slots, n));
}

/** 하역장 수치 — 팔레트 셋, 팔레트 하나에 상자 6, 지게차 셋까지, 팔레트 간격 22. */
const DOCK = { pallets: 3, per: 6, fleet: 3, step: 22 };
interface Pallet { c: Phaser.GameObjects.Container; boxes: Phaser.GameObjects.Image[]; wrap: Phaser.GameObjects.Graphics; n: number; res: number; claimed: boolean; home: number; away: boolean }
interface Hand { s: Phaser.GameObjects.Sprite; busy: boolean }
interface Lift { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Rectangle; busy: boolean }
/** 벨트 위 상자. `mine` = 내 체결(금 테) — 매수만 더미로 들어가고, 시장 체결은 색과 상관없이 선반을 지나 세로 벨트 → 하역장으로 간다. */
interface Parcel { img: Phaser.GameObjects.Image; line: number; leg: "belt" | "cross" | "trunk" | "floor"; x: number; y: number; mine?: "buy" | "sell"; side?: string }
interface Boss {
  /** 사장 책상 뒤에 앉은 사장(머리·어깨). */
  sit: Phaser.GameObjects.Image; y: number; blink: number; beat: number;
}
/** 라인 공사 현장(30단계) — parts 는 늘 서 있는 것(뼈대·레일·더미·바리케이드), 사람·불꽃은 장이 체결될 수 있는 단계일 때만. */
interface Site {
  parts: Phaser.GameObjects.Image[]; x: number; y: number;
  welder: Phaser.GameObjects.Sprite; spark: Phaser.GameObjects.Sprite; hammer: Phaser.GameObjects.Sprite; tool: Phaser.GameObjects.Sprite; hit: Phaser.GameObjects.Sprite;
  carrier: Phaser.GameObjects.Sprite; t: number; weld: number; cx: number; to: number; load: boolean; rest: number;
}
interface Worker { s: Phaser.GameObjects.Image; hat: string; home: number; blink: number; dx: number; act: "stand" | "walk" | "look" | "lift"; t: number; to: number }
interface LineObjs {
  box: LineBox;
  machine: Phaser.GameObjects.Image;
  stripe: number;
  belts: Phaser.GameObjects.Sprite[];
  /** 벨트 밑 구동 모터의 불 — 벨트가 돌면 초록, 멈추면 꺼짐(뜻은 벨트와 같다, 새 뜻 없음). */
  motor: Phaser.GameObjects.Rectangle;
  screen: Phaser.GameObjects.Graphics;
  beacon: Phaser.GameObjects.Sprite;
  tape: Phaser.GameObjects.Graphics;
  jam: Phaser.GameObjects.Image[];
  slots: Phaser.GameObjects.Image[];
  principal: Phaser.GameObjects.Graphics;
  coins: Phaser.GameObjects.Image[];
  slipBuy: Phaser.GameObjects.Image;
  slipSell: Phaser.GameObjects.Image;
  sensor: Phaser.GameObjects.Image;
  flash: Phaser.GameObjects.Rectangle;
  chain: Phaser.GameObjects.Graphics;
  workers: Worker[];
  state: LineState | null;
  filled: number;
  pending: Tick[];
  /** 체결 시각 → 화면 시각 차(ms). 받은 체결을 실제 박자대로, 이만큼 늦춰 다시 푼다(23단계 "시장처럼 바쁘게"). */
  lag: number | null;
  /** 이 라인 벨트 속도(px/s) — 최근 체결이 잦을수록 빨라진다(20~60). 벨트 무늬·상자가 같이. */
  speed: number;
  /** 최근 10초 체결 수/초(체결 시각 기준). */
  tps: number;
  seen: number;
  gap: number;
  idle: number;
}

export class PlantScene extends Phaser.Scene {
  private plant: PlantState | null = null;
  private plan: Plan = planOf(0);
  private built = -1;
  /** 화면이 정한 넓이(배율로 나눈 값) — 없으면 옛 고정 크기. */
  private size: { w: number; h: number; view?: number } | null = null;
  private ready = false;
  private lines: LineObjs[] = [];
  private parcels: Parcel[] = [];
  private sky?: Phaser.GameObjects.Graphics;
  private hands?: Phaser.GameObjects.Graphics;
  private moving: Phaser.GameObjects.Sprite[] = [];
  /** 세로 벨트 칸 → 열 번호(아래 벨트는 -1). 세로 벨트는 그 열 라인 중 가장 바쁜 속도, 아래 벨트는 전체에서 가장 바쁜 속도로 돈다(23단계). */
  private beltCol = new Map<Phaser.GameObjects.Sprite, number>();
  /** 대량 체결 지게차(23단계) — 창고 바닥에서 더미 ↔ 오른쪽 벽. 일은 줄 세워 하나씩(3개까지). */
  private shade?: Phaser.GameObjects.Rectangle;
  private gold: Phaser.GameObjects.Image[] = [];
  private cash: Phaser.GameObjects.Image[] = [];
  /** 라인 공사 현장(30단계) — 빈 자리마다 하나. 안 가진 종목에 건 매수 주문이 체결되기 전까지 선다. */
  private sites: Site[] = [];
  private cashFill?: Phaser.GameObjects.Graphics;
  /** 사장(플레이어) — 사장실을 오간다. */
  private boss: Boss | null = null;
  private staff: Array<{ who: Phaser.GameObjects.Image; screen: Phaser.GameObjects.Image | null; y: number; beat: number }> = [];
  private fx?: Phaser.GameObjects.Graphics;
  private tvG?: Phaser.GameObjects.Graphics;
  private clockImg?: Phaser.GameObjects.Image;
  private phone?: Phaser.GameObjects.Image;
  private rings?: Phaser.GameObjects.Graphics;
  /** 종이 울리는 중이면 끝나는 시각(ms). */
  private bellUntil = 0;
  private bellSeen = -1;
  /** 검사용 — 종이 울린 횟수. */
  private rung = 0;
  private lastVault: { krw: number; usd: number } | null = null;
  private hover: string | null = null;
  private press: { x: number; y: number; drag: boolean; sx: number; sy: number } | null = null;
  /** 검사용 — 지금까지 더미로 들어간·나간 상자 수. */
  /** 검사용 — 시장 체결이 하역장에 닿은 수(빨강·파랑·골판지), 내 체결이 더미에 들어간·나간 수. */
  private moved = { up: 0, down: 0, flat: 0, mineIn: 0, mineOut: 0 };
  /** 라인마다 이미 낸 내 체결 번호(같은 체결을 두 번 내지 않게). */
  private fillSeen = new Map<string, number>();
  /** 하역장 — 팔레트(상자 쌓임) · 지게차들 · 실어 간 팔레트 수 · 최근 상자 도착 시각(몰림 재기). */
  private dock: { pallets: Pallet[]; lifts: Lift[]; base: number; hauled: number; recent: number[]; hands: Hand[]; chute: { x: number; y: number };
    queue: Phaser.GameObjects.Image[] } | null = null;
  /** 기송관(24단계) — 은행 ↔ 현금 금고. 관이 없으면(자리 모자람) 캡슐도 없다. */
  private tube: { x: number; top: number; bend: number; end: number; cap: Phaser.GameObjects.Image; pipe: Phaser.GameObjects.Graphics[]; busy: boolean; jobs: Array<{ dir: 1 | -1; cur: "krw" | "usd" }> } | null = null;
  private envelope: Phaser.GameObjects.Image | null = null;
  private posted = 0;
  private postTrips = { in: 0, out: 0 };

  /** 빈 라인 자리 구획선 — 라인 하나만 잘라 보는 곳(LineStage)은 끈다(잘린 칸 아래에 걸린다). */
  props = true;
  constructor() { super("plant"); }

  preload() {
    for (const [name, a] of Object.entries(ATLAS)) {
      this.load.spritesheet(name, `/sprites/${name}.png`, { frameWidth: a.frameWidth, frameHeight: a.frameHeight });
    }
  }

  create() {
    this.anims.create({ key: "p-belt", frameRate: 10, repeat: -1, frames: [0, 1, 2, 3].map((k) => ({ key: "p_belt", frame: k })) });
    for (const w of ["walk", "cwalk"]) if (!this.anims.exists(`dock-${w}`))
      this.anims.create({ key: `dock-${w}`, frameRate: 6, repeat: -1, frames: [0, 1].map((k) => ({ key: "p_worker", frame: frame("p_worker", `orange_${w}${k}`) })) });
    this.anims.create({ key: "p-trunk", frameRate: 10, repeat: -1, frames: [0, 1, 2, 3].map((k) => ({ key: "p_trunk", frame: k })) });
    this.anims.create({ key: "p-beacon", frameRate: 8, repeat: -1, frames: [0, 1, 2, 3].map((k) => ({ key: "beacon", frame: k })) });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      const cam = this.cameras.main, v = cam.useBounds ? { x: cam.scrollX, y: cam.scrollY } : this.view();
      this.press = { x: p.x, y: p.y, drag: false, sx: v.x, sy: v.y };
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!p.isDown) { this.hover = this.spotAt(p.worldX, p.worldY); return; }
      if (this.press && !this.press.drag && Math.hypot(p.x - this.press.x, p.y - this.press.y) < 6) return;
      if (!this.press) return;
      this.press.drag = true;
      // 끌기는 그림 1칸 단위로만 — 소수 칸에 서면 DOM 글자(명판·칠판)가 반 픽셀에 놓여 번진다(26단계). 끈 거리는 누른 곳에서 재서 잃지 않는다.
      const cam = this.cameras.main, z = cam.zoom, x = this.press.sx - (p.x - this.press.x) / z, y = this.press.sy - (p.y - this.press.y) / z;
      // 차트 옆 공장(LineStage)은 자른 칸(setBounds)에 가둔 옛 카메라 그대로 — 큰 공장만 왼쪽 위 기준(lookAt)
      if (cam.useBounds) { cam.scrollX = Math.round(x); cam.scrollY = Math.round(y); this.events.emit("camera"); } else this.lookAt(x, y);
    });
    // 휠(트랙패드 옆 밀기 포함) — 그림이 창보다 넓을 때만 옆으로. 1칸 단위.
    this.input.on("wheel", (_p: Phaser.Input.Pointer, _o: unknown, dx: number, dy: number) => {
      const cam = this.cameras.main;
      if (this.plan.W * cam.zoom <= cam.width + 1) return;
      this.panTo(this.view().x + (Math.abs(dx) > Math.abs(dy) ? dx : dy) / cam.zoom);
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      const tap = this.press && !this.press.drag;
      this.press = null;
      if (!tap) return;
      const spot = this.spotAt(p.worldX, p.worldY);
      if (spot) this.events.emit("talk", spot);
    });
    this.ready = true;
    if (this.plant) this.apply(this.plant);
  }

  setPlant(state: PlantState) {
    this.plant = state;
    if (this.ready) this.apply(state);
  }
  planOf(): Plan { return this.plan; }
  /** 화면 넓이가 바뀌었다 — 자리표를 다시 짜고 다시 짓는다. */
  setSize(w: number, h: number, view?: number) {
    if (this.size && this.size.w === w && this.size.h === h && this.size.view === view) return;
    this.size = { w, h, view };
    if (this.ready && this.plant) { this.built = -1; this.apply(this.plant); }
  }
  /** 카메라를 x(그림 칸)로 — 넓은 공장의 화살 단추. 1칸 단위(DOM 글자가 반 픽셀에 서지 않게). */
  panTo(x: number) { this.lookAt(x, this.view().y); }
  /** 화면 왼쪽 위 끝이 보는 그림 칸. 카메라 기준점을 왼쪽 위(0,0)로 두어 scrollX 가 곧 왼쪽 끝이다 — Phaser 기본(가운데 기준)은
   *  배율 2·폭 386 에서 scrollX 0 이 그림 97칸부터 보였고, 홀수 폭이면 반 칸 어긋나 글판(DOM)과 그림이 1px 갈라졌다. */
  view(): { x: number; y: number } {
    const cam = this.cameras.main;
    return { x: cam.scrollX, y: cam.scrollY };
  }
  /** 왼쪽 위 끝을 (x, y) 로 — 그림 안으로 가두고(그림이 더 작으면 가운데) 1칸 단위(DOM 글자가 반 픽셀에 서지 않게). Phaser 의 setBounds 는
   *  가운데 기준점을 가정해 가두므로 쓰지 않고 여기서 가둔다. */
  lookAt(x: number, y: number) {
    const cam = this.cameras.main, vw = cam.width / cam.zoom, vh = cam.height / cam.zoom;
    const cx = (lo: number, room: number) => (room <= 0 ? Math.round(room / 2) : Math.round(Math.max(0, Math.min(room, lo))));
    cam.setOrigin(0, 0);
    cam.scrollX = cx(x, this.plan.W - vw);
    cam.scrollY = cx(y, this.plan.H - vh);
    this.events.emit("camera");
  }
  /** 이 넓이에 라인이 몇 개 들어가나(창고 하나). */
  capOf(w: number, h: number): number { return planOf(0, { w, h }).cap; }

  /** 누른 자리 → 말 거는 곳: "line:3" · "office" · "vault". 없으면 null. */
  spotAt(x: number, y: number): string | null {
    const inside = (r: { x: number; y: number; w: number; h: number }) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    const n = this.plant?.lines.length ?? 0;
    for (const l of this.plan.lines) if (l.i < n && inside(l.hit)) return `line:${l.i}`;
    if (inside(this.plan.vault)) return "vault";
    if (inside(this.plan.office)) return "office";
    return null;
  }

  /** 검사(`plantcheck`)가 읽는 지금 상태. */
  snapshot() {
    const name = (o: LineObjs) => (ATLAS.p_machine.frames as readonly string[])[Number(o.machine.frame.name)];
    return {
      tube: !!this.tube, post: { ...this.postTrips }, envelope: !!this.envelope?.visible,
      boss: this.boss ? { shown: this.boss.sit.visible, x: this.boss.sit.x, y: this.boss.sit.y, desk: { ...this.plan.bossDesk },
        inVault: this.boss.sit.x >= this.plan.vault.x && this.boss.sit.x + 16 <= this.plan.vault.x + this.plan.vault.w } : null,
      lift: { hauled: this.dock?.hauled ?? 0, out: this.dock?.lifts.filter((l) => l.busy).length ?? 0, fleet: this.dock?.lifts.length ?? 0,
        boxes: this.dock?.pallets.map((p) => p.n) ?? [], speeds: this.lines.map((o) => Math.round(o.speed)) },
      lines: this.lines.map((o) => ({
        machine: name(o),
        moving: o.belts[0]?.anims.isPlaying ?? false,
        workers: o.workers.filter((w) => w.s.visible).length,
        beacon: o.beacon.visible, tape: o.tape.visible, chain: o.chain.visible, jam: o.jam.some((j) => j.visible),
        pile: o.filled, coins: o.coins.filter((c) => c.visible).length,
        ghosts: o.slots.filter((s) => s.visible && Number(s.frame.name) === frame("p_crate", "ghost")).length,
        gains: o.slots.filter((s) => s.visible && Number(s.frame.name) === frame("p_crate", "up")).length,
        slips: { buy: o.slipBuy.visible, sell: o.slipSell.visible }, sensor: o.sensor.visible ? (Number(o.sensor.frame.name) === frame("p_sensor", "off") ? "off" : "on") : null,
      })),
      parcels: this.parcels.length, moved: { ...this.moved }, gold: this.gold.filter((g) => g.visible).length,
      cash: this.cash.filter((c) => c.visible && String(c.frame.name) !== String(frame("p_cash", "ghost"))).length, cashGhosts: this.cash.filter((c) => c.visible && String(c.frame.name) === String(frame("p_cash", "ghost"))).length, sites: this.sites.filter((t) => t.parts[0].visible).length, siteCrew: this.sites.filter((t) => t.parts[0].visible && t.hammer.visible).length, safe: !!this.plan.safe,
      ringing: this.ringing(), bells: this.rung, tv: this.plant?.tv?.closes.length ?? 0,
      dark: (this.shade?.alpha ?? 0) > 0.05, W: this.plan.W, H: this.plan.H,
    };
  }

  private apply(s: PlantState) {
    if (this.built !== s.lines.length) this.build(s.lines.length);
    s.lines.forEach((l, i) => this.applyLine(this.lines[i], l));
    this.shade?.setAlpha(s.dark ? (s.night ? 0.5 : 0.35) : 0);
    // 배당 진열장: 왼쪽 세 줄 = 원화 배당, 오른쪽 세 줄 = 달러 배당(통화를 더하지 않는다).
    this.gold.forEach((g, k) => g.setVisible((k % 18) < Math.min(18, k < 18 ? s.vault.krw : s.vault.usd)));
    // 보는 사이 배당이 들어왔다 — 동전이 배당 진열장으로 떨어진다(받은 돈이 들어오는 그림일 뿐, 축하·보상은 없다).
    if (this.lastVault && (s.vault.krw > this.lastVault.krw || s.vault.usd > this.lastVault.usd)) this.dropCoin();
    this.lastVault = { ...s.vault };
    this.envelope?.setVisible((s.pending ?? 0) > 0);
    for (const p of s.post ?? []) {
      if (p.id <= this.posted) continue;
      this.posted = p.id;
      if (this.tube && this.tube.jobs.length < 4) { this.tube.jobs.push({ dir: p.dir, cur: p.cur }); this.runTube(); }
    }
    this.sites.forEach((t, k) => {
      const on = k < (s.incoming?.length ?? 0), busy = on && !!s.incoming?.[k];
      for (const o of t.parts) o.setVisible(on);
      for (const o of [t.hammer, t.welder, t.carrier]) o.setVisible(busy);
      if (!busy) for (const o of [t.tool, t.hit, t.spark]) o.setVisible(false);
    });
    if (s.bell != null && s.bell !== this.bellSeen) {
      if (this.bellSeen >= 0) this.ringBell();
      this.bellSeen = s.bell;
    }
    this.drawTv();
    // 내 금고 — 한 단씩 채운다(남은 가치가 조금이라도 있으면 한 단). 묶음 뒤 초록 물 = 채운 높이.
    // 가진 종목이 없으면(키 없음·빈 계좌) 비운다 — 수익률을 모르는 몫을 원금 높이로 그리는 건 라인 더미의 어림이지, 없는 돈을 그리는 게 아니다.
    const n = s.lines.length === 0 ? 0 : pileOf(s.total, CASH.principal, CASH.cols * CASH.rows);
    const rows = n === 0 ? 0 : Math.max(1, Math.round(n / CASH.cols));
    // 산 값 아래 모자란 단은 파란 점선 빈 묶음(잃은 몫), 산 값 위 단은 빨간 띠 묶음(번 몫) — 라인 선반과 같은 말(26단계 4차).
    const base = CASH.principal / CASH.cols;
    this.cash.forEach((c, k) => {
      const r = Math.floor(k / CASH.cols);
      if (r < rows) c.setFrame(frame("p_cash", r >= base ? "gain" : "stack")).setVisible(true);
      else if (rows && r < base) c.setFrame(frame("p_cash", "ghost")).setVisible(true);
      else c.setVisible(false);
    });
    const cc = this.plan.cases[1], fg = this.cashFill!;
    fg.clear();
    if (rows) {
      fg.fillStyle(0x307e4d, 0.6).fillRect(cc.x + 3, cc.y + 35 - rows * 3, 38, rows * 3);
      fg.fillStyle(0x57b57a, 1).fillRect(cc.x + 3, cc.y + 35 - rows * 3, 38, 1);
    }
    // 장이 다 닫히면 직원은 퇴근 — 사장(플레이어)은 사장실에 남는다.
    this.staff.forEach((st) => { st.who.setVisible(!s.dark); st.screen?.setFrame(frame("p_bigmon", s.dark ? "off" : "on")); });
  }

  private applyLine(o: LineObjs, l: LineState) {
    o.state = l;
    for (const f of l.fills ?? []) {
      const seen = this.fillSeen.get(l.key) ?? 0;
      if (f.id <= seen) continue;
      this.fillSeen.set(l.key, f.id);
      if (!l.watch) this.spawnMine(o, f.side);
    }
    const locked = l.halt === "suspended" || l.halt === "delisted";
    const stopped = !l.open || !!l.auction || !!l.vi || !!l.near || locked || !!l.breaker;
    o.chain.setVisible(locked);
    const lamp = l.breaker ? "off" : l.vi || l.alarm ? "alarm" : !(l.open || l.auction) ? "off"
      : (l.day ?? 0) > 0 ? "up" : (l.day ?? 0) < 0 ? "down" : "on";
    o.machine.setFrame(frame("p_machine", lamp));
    o.motor.setFillStyle(stopped ? 0x262b44 : 0x57b57a);
    for (const b of o.belts) {
      if (stopped && b.anims.isPlaying) b.anims.pause();
      else if (!stopped) { if (b.anims.isPaused) b.anims.resume(); else if (!b.anims.isPlaying) b.play("p-belt"); }
      b.anims.timeScale = o.speed / BASE_SPEED;
    }
    o.beacon.setVisible(!!(l.vi || l.alarm));
    o.tape.setVisible(!!l.warned);
    o.jam.forEach((j) => j.setVisible(!!l.near));
    const want = locked || l.breaker ? 0 : l.open || l.auction ? Math.max(1, Math.min(3, l.workers || 1)) : 0;
    o.workers.forEach((w, k) => w.s.setVisible(k < want));
    o.coins.forEach((c, k) => c.setVisible(k < (l.coins ?? 0)));
    o.slipBuy.setVisible(!!l.slips?.buy);
    o.slipSell.setVisible(!!l.slips?.sell);
    o.sensor.setVisible(!!l.sensor).setFrame(frame("p_sensor", l.sensor === "off" ? "off" : "on"));
    this.setPile(o, l.watch ? 0 : pileOf(l.worth));
    if (l.watch) o.slots.forEach((sl) => sl.setVisible(false));
    o.principal.setVisible(!l.watch);
    for (const t of l.ticks ?? []) if (t.at > o.seen) { o.pending.push(t); o.seen = t.at; }
    if (o.pending.length > 60) o.pending.splice(0, o.pending.length - 60);
    const tk = l.ticks ?? [];
    if (tk.length) { const newest = tk[tk.length - 1].at; o.tps = tk.filter((t) => t.at >= newest - 10_000).length / 10; }
    this.drawScreen(o, l);
  }

  /** 더미를 n 칸으로 — 아래 단부터 왼쪽→오른쪽. 원금(6칸) 안은 그냥 상자, 넘친 칸은 빨간 띠, 원금 아래 빈 칸은 파란 점선 빈 자리. */
  private setPile(o: LineObjs, n: number) {
    if (o.filled !== n && o.filled >= 0) {
      const k = Math.max(0, Math.min(SLOTS - 1, (n > o.filled ? n : o.filled) - 1));
      const sl = o.slots[k];
      o.flash.setPosition(sl.x - 1, sl.y - 1).setFillStyle(n > o.filled ? UP : DOWN, 0.8).setVisible(true);
      this.time.delayedCall(260, () => o.flash.setVisible(false));
    }
    o.filled = n;
    o.slots.forEach((sl, k) => {
      if (k < n) sl.setFrame(frame("p_crate", k < PILE.principal ? "box" : "up")).setVisible(true);
      else if (k < PILE.principal) sl.setFrame(frame("p_crate", "ghost")).setVisible(true);
      else sl.setVisible(false);
    });
  }

  /** 모니터: 최근 값의 선(오르면 빨강·내리면 파랑, 한국식). 꺼진 라인은 선을 흐리게 남기고, 전원 차단(서킷브레이커 추정)이면 화면을 끈다. */
  private drawScreen(o: LineObjs, l: LineState) {
    const g = o.screen;
    g.clear();
    // 라인 색 띠(기계 위) — 꺼지면 어둡게
    g.fillStyle(o.stripe, 1).fillRect(o.box.mx + 2, o.box.my + 2, MACHINE.w - 4, 3);
    if (!(l.open || l.auction) || l.breaker) g.fillStyle(0x3f2631, l.breaker ? 0.6 : 0.4).fillRect(o.box.mx + 2, o.box.my + 2, MACHINE.w - 4, 3);
    // 서킷브레이커 추정 = 전원 차단 — 화면이 꺼진다(선을 안 그린다). 장 닫힘과 달리 흐린 선도 남기지 않는다.
    if (l.breaker) return;
    // 화면은 10칸 폭 — 점이 그보다 많으면 고르게 솎는다(안 솎으면 세로 줄이 몰려 얼룩이 된다).
    const raw = l.trace ?? [];
    const v = raw.length > 10 ? Array.from({ length: 10 }, (_, k) => raw[Math.round((k / 9) * (raw.length - 1))]) : raw;
    if (v.length < 2) return;
    const lo = Math.min(...v), hi = Math.max(...v);
    const x0 = o.box.mx + 4, y0 = o.box.my + 9, w = 9, h = 3;
    g.lineStyle(1, v[v.length - 1] >= v[0] ? UP : DOWN, l.open ? 1 : 0.35);
    g.beginPath();
    v.forEach((p, k) => {
      const x = x0 + Math.round((k / (v.length - 1)) * w) + 0.5;
      const y = y0 + Math.round(hi === lo ? h / 2 : (1 - (p - lo) / (hi - lo)) * h) + 0.5;
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    });
    g.strokePath();
  }

  private build(n: number) {
    this.children.removeAll(true);
    this.tube = null; this.envelope = null;
    this.lines = []; this.parcels = []; this.moving = []; this.beltCol = new Map(); this.dock = null; this.gold = []; this.cash = []; this.sites = []; this.staff = []; this.lastVault = null; this.boss = null;
    this.plan = planOf(n, this.size ?? undefined);
    const P = this.plan;
    const img = (sheet: keyof typeof ATLAS, name: string, x: number, y: number, depth = 0) =>
      this.add.image(x, y, sheet, frame(sheet, name)).setOrigin(0, 0).setDepth(depth);
    const R = P.W - FRAME, B = P.H - FRAME;
    const O = P.office, OR = O.x + O.w, BAND = P.hall.y;
    // 바닥 타일(생산동·사무실·창고) — 넘친 가장자리는 벽·틀이 덮는다
    const tile = (x0: number, y0: number, x1: number, y1: number) => {
      for (let y = y0; y < y1; y += 16) for (let x = x0; x < x1; x += 16) img("p_tile", ((x * 7 + y * 3) >> 4) % 5 === 0 ? "b" : "a", x, y, -3);
    };
    tile(P.hall.x, P.hall.y, P.hall.x + P.hall.w, P.hall.y + P.hall.h);
    // 사무실은 카펫 타일(32단계) — 생산동과 같은 주황 타일이면 두 방이 한 방으로 읽혔다. 결이 칸마다 엇갈린다(진짜 카펫 타일 깔기).
    if (P.slate.y - 3 > P.officeFloor)
      for (let y = P.officeFloor; y < P.slate.y; y += 16) for (let x = O.x; x < OR; x += 16)
        img("p_carpet", (((x - O.x) >> 4) + ((y - P.officeFloor) >> 4)) % 2 ? "v" : "h", x, y, -3);
    // 사장실(26단계 5차, 사용자: "사장실 다시 만들고") — 위는 호두나무 판벽(판 사이 홈·허리 몰딩·걸레받이), 아래는 나무 마루.
    //   가구는 판벽과 마루가 만나는 줄 바로 아래에 나란히 선다. 아래 출하 통로가 마루 끝을 덮는다.
    {
      const wg = this.add.graphics().setDepth(-3), y0 = P.vault.y, fl = P.roomFloor;
      wg.fillStyle(0x6b3f2c, 1).fillRect(O.x, y0, O.w, fl - y0);                               // 판벽
      wg.fillStyle(0x4a2c25, 1).fillRect(O.x, y0, O.w, 2);                                     // 위 몰딩 그늘
      wg.fillStyle(0x8f5a3a, 1).fillRect(O.x, y0 + 2, O.w, 1);
      const rail = y0 + Math.max(6, Math.floor((fl - y0) * 0.35));                            // 허리 몰딩
      for (let x = O.x + 9 + ((O.w * 7) % 5); x < OR - 2; x += 22) {                           // 판 사이 홈(왼쪽 빛·오른쪽 그늘)
        wg.fillStyle(0x4a2c25, 1).fillRect(x, y0 + 3, 1, fl - y0 - 3);
        wg.fillStyle(0x8f5a3a, 1).fillRect(x + 1, y0 + 3, 1, fl - y0 - 3);
      }
      wg.fillStyle(0x4a2c25, 1).fillRect(O.x, rail, O.w, 1);
      wg.fillStyle(0x8f5a3a, 1).fillRect(O.x, rail + 1, O.w, 1);
      wg.fillStyle(0x4a2c25, 1).fillRect(O.x, fl - 3, O.w, 3);                                 // 걸레받이
      wg.fillStyle(0x6b3f2c, 1).fillRect(O.x, fl - 2, O.w, 1);
      wg.fillStyle(0xb48355, 1).fillRect(O.x, fl, O.w, B - fl);                                // 마루 — 널 3칸, 이음매 엇갈리게
      for (let y = fl, r = 0; y < B; y += 3, r++) {
        wg.fillStyle(0xc8a480, 1).fillRect(O.x, y, O.w, 1);
        if (y + 2 < B) wg.fillStyle(0x8f673f, 1).fillRect(O.x, y + 2, O.w, 1);
        const len = [37, 29, 43, 33][r % 4];
        for (let x = O.x + ((r * 17) % len); x < OR; x += len) wg.fillStyle(0x8f673f, 1).fillRect(x, y, 1, 2);
      }
      wg.fillStyle(0x8f673f, 1).fillRect(O.x, fl, O.w, 1);                                     // 벽 밑 그늘 한 줄
    }
    // 벽·틀(그래픽 한 장)
    const g = this.add.graphics().setDepth(-1);
    g.fillStyle(0xf4e6c8, 1).fillRect(FRAME, FRAME, P.W - 2 * FRAME, BAND - FRAME);                 // 위 크림 벽
    g.fillStyle(0xf4e6c8, 1).fillRect(O.x, O.y, O.w, P.officeFloor - O.y);                          // 사무실 벽
    g.fillStyle(0x8f673f, 1).fillRect(O.x, P.officeFloor - 4, O.w, 4);                              // 걸레받이
    g.fillStyle(0xb48355, 1).fillRect(O.x, P.officeFloor - 4, O.w, 1);
    g.fillStyle(0x3f2631, 1).fillRect(O.x, P.officeFloor - 1, O.w, 1);
    const sl = P.slate;                                                                                // 글판 띠(크림 칸막이)
    g.fillStyle(0xdcc7a0, 1).fillRect(O.x, sl.y - 3, O.w, P.vault.y - sl.y + 3);
    g.fillStyle(0x3f2631, 1).fillRect(O.x, sl.y - 3, O.w, 1).fillRect(O.x, P.vault.y - 1, O.w, 1);
    g.fillStyle(0xf4e6c8, 1).fillRect(O.x, sl.y - 2, O.w, 1);
    // 처마(위 벽과 안쪽 사이 나무 보)
    g.fillStyle(0x8f673f, 1).fillRect(FRAME, BAND - 4, P.W - 2 * FRAME, 4);
    g.fillStyle(0xc8a480, 1).fillRect(FRAME, BAND - 4, P.W - 2 * FRAME, 1);
    g.fillStyle(0x3f2631, 1).fillRect(FRAME, BAND, P.W - 2 * FRAME, 1);
    // 생산동과 사무 쪽 사이 나무 기둥(세운 배치는 가로 보)
    const pi = P.pillar;
    g.fillStyle(0x3f2631, 1).fillRect(pi.x, pi.y, pi.w, pi.h);
    if (P.portrait) {
      g.fillStyle(0x8f673f, 1).fillRect(pi.x, pi.y + 1, pi.w, pi.h - 2);
      g.fillStyle(0xc8a480, 1).fillRect(pi.x, pi.y + 1, pi.w, 1);
      for (let x = pi.x + 12; x < pi.x + pi.w; x += 16) g.fillStyle(0x725839, 1).fillRect(x, pi.y + 1, 1, pi.h - 2);
    } else {
      g.fillStyle(0x8f673f, 1).fillRect(pi.x + 1, pi.y, pi.w - 2, pi.h);
      g.fillStyle(0xc8a480, 1).fillRect(pi.x + 1, pi.y, 1, pi.h);
      for (let y = pi.y + 12; y < pi.y + pi.h; y += 16) g.fillStyle(0x725839, 1).fillRect(pi.x + 1, y, pi.w - 2, 1);
    }
    // 바깥 나무 틀
    g.fillStyle(0x8f673f, 1).fillRect(0, 0, P.W, FRAME).fillRect(0, B, P.W, FRAME).fillRect(0, 0, FRAME, P.H).fillRect(R, 0, FRAME, P.H);
    g.fillStyle(0xc8a480, 1).fillRect(0, 1, P.W, 1);
    g.fillStyle(0x3f2631, 1).fillRect(FRAME - 1, FRAME - 1, R - FRAME + 2, 1).fillRect(FRAME - 1, B, R - FRAME + 2, 1)
      .fillRect(FRAME - 1, FRAME - 1, 1, B - FRAME + 2).fillRect(R, FRAME - 1, 1, B - FRAME + 2);
    // 하늘(창 유리 자리) → 창틀·전광판·시계
    this.sky = this.add.graphics().setDepth(0);
    for (const w of P.windows) img("p_window", "frame", w.x, w.y, 1);
    img("p_banner", "sign", P.banner.x, P.banner.y, 1);
    if (P.notice) {   // 오늘 시장 게시판 — 나무 테(2px 자두 외곽선 + 밝은 윗줄) 안 코르크. 쪽지는 DOM 이 붙인다.
      const n = P.notice, cg = this.add.graphics().setDepth(1);
      cg.fillStyle(0xc9a27a, 1).fillRect(n.x + 2, n.y + n.h, n.w - 2, 2);                                   // 벽 그늘
      cg.fillStyle(0x3f2631, 1).fillRect(n.x, n.y, n.w, n.h);
      cg.fillStyle(0x8f673f, 1).fillRect(n.x + 2, n.y + 2, n.w - 4, n.h - 4);
      cg.fillStyle(0xc8a480, 1).fillRect(n.x + 2, n.y + 2, n.w - 4, 1);
      cg.fillStyle(0x3f2631, 1).fillRect(n.x + 4, n.y + 4, n.w - 8, n.h - 8);
      cg.fillStyle(0xc98f55, 1).fillRect(n.x + 5, n.y + 5, n.w - 10, n.h - 10);
      cg.fillStyle(0xa8703f, 1);
      for (let y = n.y + 6; y < n.y + n.h - 5; y += 3) for (let x = n.x + 6 + ((y * 5) % 4); x < n.x + n.w - 5; x += 5) cg.fillRect(x, y, 1, 1);
    }
    this.tvG = this.add.graphics().setDepth(2);
    // 시계는 판 가운데를 축으로 — 종이 울리면 좌우로 흔든다
    this.clockImg = this.add.image(P.clock.x + CLOCK.cx + 0.5, P.clock.y + CLOCK.cy + 0.5, "p_clock", 0)
      .setOrigin((CLOCK.cx + 0.5) / CLOCK.w, (CLOCK.cy + 0.5) / CLOCK.h).setDepth(1);
    this.hands = this.add.graphics().setDepth(2);
    // 사무실: 칠판 둘, 직원 책상 셋(가운데는 전화 담당 — VI·경보 때 울린다). 사장은 아래 사장실에 있다.
    for (const b of P.boards) img("p_board", "board", b.x, b.y, 1);
    this.phone = img("p_phone", "phone", P.phone.x, P.phone.y, 5);
    this.rings = this.add.graphics().setDepth(6);
    for (const d of P.desks) {
      // 데스크: 큰 모니터(왼쪽, 글은 DOM) + 사람(오른쪽). 주문 데스크는 사람 앞에 전화(layout.phone).
      const who = img("p_seated", d.who, d.x + 30, d.y - 11, 2);
      const screen = img("p_bigmon", "on", d.x + 1, d.y - 18, 3);
      img("p_odesk", "desk", d.x, d.y, 4);
      this.staff.push({ who, screen, y: who.y, beat: Math.random() });
    }
    const DECOR = { p_plant: "pot", p_cabinet: "cab", p_cooler: "cool", p_bin: "bin" } as const;
    for (const d of P.decor) img(d.sheet, DECOR[d.sheet], d.x, d.y, 4);
    const decoShade = this.add.graphics().setDepth(-2).fillStyle(SHADE, 1);   // 서랍장도 책상처럼 바닥 그림자(오른쪽 아래로 2px)
    for (const d of P.decor) if (d.sheet === "p_cabinet") decoShade.fillRect(d.x + 2, d.y + 16, 15, 2).fillRect(d.x + 16, d.y + 2, 1, 14);
    // 사장실 가구(26단계 5차 다시): 배당 진열장(호두나무, 왼쪽 ₩ · 오른쪽 $ — 통화를 더하지 않는다) · 내 금고(쇠 유리장) · 현금 금고 · 사장 책상
    const [gc, cc] = P.cases;
    const standShade = (r: { x: number; y: number; w: number; h: number }) => this.add.graphics().setDepth(-2).fillStyle(0x8f673f, 1).fillRect(r.x + 2, r.y + r.h - 1, r.w - 1, 2);
    img("p_trophy", "case", gc.x, gc.y, 2); standShade(gc);
    img("p_vault", "case", cc.x, cc.y, 2); standShade(cc);
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k < 18; k++) {   // 한쪽 18개 = 2열 × 9단, 바닥 선반(y+35)부터
        const c = k % 2, r = Math.floor(k / 2);
        this.gold.push(img("p_gold", "bar", gc.x + 3 + side * 18 + c * 8, gc.y + 35 - 3 * (r + 1), 3).setVisible(false));
      }
    }
    this.cashFill = this.add.graphics().setDepth(3);
    for (let k = 0; k < CASH.cols * CASH.rows; k++) {
      const c = k % CASH.cols, r = Math.floor(k / CASH.cols);
      this.cash.push(img("p_cash", "stack", cc.x + 4 + c * 6, cc.y + 35 - 3 * (r + 1), 4).setVisible(false));
    }
    const pl = this.add.graphics().setDepth(5);   // 내 금고 원금선(4단 = 가운데)
    const ly = cc.y + 35 - (CASH.principal / CASH.cols) * 3 - 1;
    pl.fillStyle(GOLD, 1).fillRect(cc.x + 3, ly, 38, 1);
    pl.fillStyle(0x3e4e6e, 1).fillRect(cc.x + 2, ly, 1, 1).fillRect(cc.x + 41, ly, 1, 1);
    // 「내 계좌」 현황판 — 호두나무 테 + 짙은 초록 글판(글은 DOM). 테는 짙은 호두 1칸, 빛은 위·왼쪽.
    if (P.ledger) {
      const L = P.ledger, lg = this.add.graphics().setDepth(-2);
      lg.fillStyle(0x4a2c25, 1).fillRect(L.x, L.y, L.w, L.h);
      lg.fillStyle(0x8f5a3a, 1).fillRect(L.x + 1, L.y + 1, L.w - 2, 2).fillRect(L.x + 1, L.y + 1, 2, L.h - 2);
      lg.fillStyle(0x6b3f2c, 1).fillRect(L.x + 3, L.y + L.h - 3, L.w - 4, 2).fillRect(L.x + L.w - 3, L.y + 3, 2, L.h - 4);
      lg.fillStyle(0x4a2c25, 1).fillRect(L.x + 3, L.y + 3, L.w - 6, L.h - 6);
      lg.fillStyle(0x1f2c27, 1).fillRect(L.x + 4, L.y + 4, L.w - 8, L.h - 8);
      lg.fillStyle(0x2a3a33, 1).fillRect(L.x + 4, L.y + 4, L.w - 8, 1);
      lg.fillStyle(0x3a2420, 1).fillRect(L.x + 2, L.y + L.h, L.w - 1, 1);   // 벽 그늘
    }
    // 사장 책상 — 사장(플레이어)이 늘 앉아 있다(사용자: "사장 그냥 책상 하나 만들고 거기 앉게 해"). 앞에 붉은 양탄자.
    {
      const d = P.bossDesk, rg = this.add.graphics().setDepth(-2.8);
      const ry = d.y + 22, rh = Math.min(10, P.H - FRAME - ry);
      if (rh >= 4) {
        rg.fillStyle(0x6b2a22, 1).fillRect(d.x - 4, ry, 52, rh);
        rg.fillStyle(0x8a3b2b, 1).fillRect(d.x - 3, ry + 1, 50, rh - 2);
        rg.fillStyle(0xe0b23a, 1).fillRect(d.x - 1, ry + 2, 46, 1).fillRect(d.x - 1, ry + rh - 3, 46, 1);
      }
      const sit = img("p_seated", "boss", d.x + 16, d.y + 1, 3.5);
      img("p_bdesk", "desk", d.x, d.y, 4);
      this.boss = { sit, y: d.y + 1, blink: 2, beat: 0 };
    }
    img("p_strongbox", "box", P.safe.x, P.safe.y, 2); standShade(P.safe);   // 현금 금고(주문 가능 현금) — 액수는 DOM 글이 잔고 창에
    // 기송관(24단계) — 금고방 천장(은행 쪽)에서 내려와 현금 금고 왼쪽 옆구리로 들어가는 유리관. 입금·이자·환전으로 들어온 돈은 캡슐이 내려오고,
    // 출금·수수료·환전으로 나간 돈은 올라간다. 진열장과 금고 사이 틈이 좁으면 관을 놓지 않는다(겹치게 그리지 않기).
    const gapL = P.cases[1].x + P.cases[1].w, gap = P.safe.x - gapL;
    if (gap >= 9) {
      const tx = gapL + Math.floor((gap - 7) / 2), top = P.vault.y + 1, bend = P.safe.y + 20, end = P.safe.x + 2;
      // 26단계 4차: 관은 돈이 드나들 때만 보인다(사용자: "현금 왼쪽 굴뚝 같은 건 뭐야") — 평소엔 뜻 없이 서 있는 굴뚝으로 읽혔다.
      const g = this.add.graphics().setDepth(1.5).setVisible(false);
      g.fillStyle(0x3f2631, 1).fillRect(tx, top, 7, bend - top + 7).fillRect(tx, bend, end - tx, 7);          // 외곽선
      g.fillStyle(0xc0cbdc, 1).fillRect(tx + 1, top, 5, bend - top + 5).fillRect(tx + 1, bend + 1, end - tx - 1, 5);   // 유리
      g.fillStyle(0xebf3f6, 1).fillRect(tx + 2, top, 1, bend - top + 1).fillRect(tx + 2, bend + 2, end - tx - 2, 1);   // 빛
      g.fillStyle(0x8b9bb4, 1).fillRect(tx + 5, top, 1, bend - top + 5);
      for (let y = top + 6; y < bend - 2; y += 10) g.fillStyle(0x3f2631, 1).fillRect(tx - 1, y, 9, 3).fillStyle(0x5a6988, 1).fillRect(tx, y + 1, 7, 1);   // 죔쇠
      g.fillStyle(0x3f2631, 1).fillRect(tx - 2, top - 1, 11, 4).fillStyle(0x5a6988, 1).fillRect(tx - 1, top, 9, 2);    // 천장 구멍 테
      const sh = this.add.graphics().setDepth(-2).setVisible(false).fillStyle(SHADE, 1);
      sh.fillRect(tx + 7, top + 2, 2, bend - top + 5);
      // 캡슐은 관 안에서만 보인다(천장 위·금고 속은 가린다) — 가운데 기준으로 움직이고, 굽이에서 눕는다.
      const cap = this.add.image(0, 0, "p_capsule", frame("p_capsule", "krw")).setOrigin(0.5, 0.5).setDepth(1.6).setVisible(false);
      const m = this.make.graphics({}, false).fillStyle(0xffffff, 1).fillRect(tx + 1, top + 3, 5, bend - top + 3).fillRect(tx + 1, bend + 1, end - tx - 1, 5);
      cap.setMask(m.createGeometryMask());
      this.tube = { x: tx + 3.5, top: top - 5, bend: bend + 3.5, end: end + 5, cap, pipe: [g, sh], busy: false, jobs: [] };
    }
    // 결제 대기 봉투 — 금고 문 손잡이 아래 틈에 꽂는다(다이얼·잔고 창을 가리지 않게).
    this.envelope = img("p_envelope", "env", P.safe.x + 17, P.safe.y + 24, 3).setVisible(false);
    if (P.dump) {
      const base = P.dump.y;
      // 출하 통로(26단계 5차, 사용자: "금고랑 있는게 안어울리잖아, 현실성은 갖춰야지") — 하역 더미·지게차·셔터가 금고 방 바닥에 그냥 놓여 있었다.
      // 사무실 아래 띠를 콘크리트 통로로 깔고, 위끝에 노랑·먹 안전 띠 + 쇠 난간을 둘러 금고 방과 가른다. 금고 쪽이 낮아 난간 자리가 없으면 띠만.
      {
        const lx = P.vault.x, lw = P.W - FRAME - lx, top = base - 28;
        const lg = this.add.graphics().setDepth(-2.5);
        lg.fillStyle(0xb9b4ac, 1).fillRect(lx, top, lw, base - top);                            // 콘크리트
        lg.fillStyle(0xa39d94, 1);
        for (let x = lx + 15; x < lx + lw; x += 16) lg.fillRect(x, top + 3, 1, base - top - 3);  // 줄눈(16칸)
        for (const [x, y] of [[7, 9], [23, 17], [41, 12], [58, 21], [77, 8], [96, 15], [113, 22], [131, 11]]) if (lx + x < lx + lw - 2) lg.fillRect(lx + x, top + y, 2, 1);   // 얼룩 — 고르지 않게
        for (let x = lx; x < lx + lw; x += 8) {                                                    // 안전 띠 2칸
          lg.fillStyle(0xe0b23a, 1).fillRect(x, top, Math.min(4, lx + lw - x), 2);
          lg.fillStyle(0x33302e, 1).fillRect(x + 4, top, Math.max(0, Math.min(4, lx + lw - x - 4)), 2);
        }
        const roomBottom = Math.max(P.safe.y + P.safe.h, ...P.cases.map((c) => c.y + c.h));
        if (roomBottom <= top - 9) {                                                               // 난간 — 기둥 20칸마다, 가로대 둘
          const rg = this.add.graphics().setDepth(-1.5);
          rg.fillStyle(0x3f2631, 1).fillRect(lx, top - 7, lw, 1).fillRect(lx, top - 4, lw, 1);
          rg.fillStyle(0xc0cbdc, 1).fillRect(lx, top - 8, lw, 1);
          for (let x = lx + 2; x < lx + lw - 1; x += 20) rg.fillStyle(0x3f2631, 1).fillRect(x, top - 8, 2, 8).fillStyle(0x8b9bb4, 1).fillRect(x, top - 8, 1, 7);
        }
      }
      // 하역장(26단계 5차, 사용자: "택배 내려와서 쌓이는 곳 … 진짜 쌓이는것처럼", "물량 많이 쌓이면 지게차 여러대") —
      // 아래 벨트 끝에서 내린 체결 상자가 미끄럼판을 타고 나무 팔레트에 실제로 쌓인다(팔레트 하나 = 2열 × 3단 = 상자 6).
      // 팔레트가 차면 셔터 쪽에서 지게차가 와서 통째로 싣고 나간다. 쌓이는 속도가 빠르면(체결이 몰리면) 지게차가 둘·셋 같이 온다 —
      // 그림이 말하는 것은 '지금 이 종목들이 시장에서 많이 팔려 나간다(체결이 몰린다)' 이지 내 잔고가 아니다(잔고는 라인 더미).
      const dx = P.dump.x;
      const pg = this.add.graphics().setDepth(2.6);                     // 미끄럼판 — 벨트 끝에서 첫 팔레트 앞까지 비스듬히
      const sx0 = P.beltX1 - 2, sy0 = P.floorBelt + BELT_H - 1;
      const len = Math.max(8, dx + 8 - sx0);
      for (let k = 0; k <= len; k++) {
        const x = sx0 + k, y = sy0 + Math.round(k * ((base - 6 - sy0) / len));
        pg.fillStyle(0x3f2631, 1).fillRect(x, y - 1, 1, 3);
        pg.fillStyle(0x8b9bb4, 1).fillRect(x, y, 1, 1);
      }
      // 하역 작업자 — 미끄럼판 끝에서 상자를 집어 채우는 팔레트에 얹는다(상자가 혼자 날아가 붙지 않게)
      this.dock = { pallets: [], lifts: [], base, hauled: 0, recent: [], hands: [], chute: { x: sx0 + len, y: base - 6 }, queue: [] };
      this.dock.hands.push(this.newHand(0), this.newHand(1));
      for (let k = 0; k < DOCK.pallets; k++) this.dock.pallets.push(this.newPallet(dx + 10 + k * DOCK.step, base));
      if (P.door) img("p_dock", "door", P.door.x, P.door.y, 3);
    }
    // 세로 벨트(열마다) → 아래 벨트 → 창고
    for (const tx of P.trunks) {
      for (let y = P.trunkTop; y < P.floorBelt; y += 16) {
        const t = this.add.sprite(tx, y, "p_trunk", 0).setOrigin(0, 0).setDepth(2);
        t.setCrop(0, 0, TRUNK_W, Math.min(16, P.floorBelt - y));
        this.moving.push(t);
        this.beltCol.set(t, P.trunks.indexOf(tx));
      }
    }
    // 세로 벨트 고정 쇠(32px 마다, 벨트를 양쪽에서 잡는 띠) · 아래 벨트 받침다리(24px 마다)
    const rig = this.add.graphics().setDepth(2.5);
    const floorShade = this.add.graphics().setDepth(-2).fillStyle(SHADE, 1);
    for (const tx of P.trunks) floorShade.fillRect(tx + TRUNK_W, P.trunkTop + 2, 2, P.floorBelt - P.trunkTop);
    floorShade.fillRect(P.beltX0 + 2, P.floorBelt + BELT_H, P.beltX1 - P.beltX0, 1);
    for (const tx of P.trunks) {
      for (let y = P.trunkTop + 12; y < P.floorBelt - 8; y += 32) {
        rig.fillStyle(0x3f2631, 1).fillRect(tx - 1, y, TRUNK_W + 2, 3);
        rig.fillStyle(0x8b9bb4, 1).fillRect(tx, y + 1, TRUNK_W, 1);
        rig.fillStyle(0xc0cbdc, 1).fillRect(tx, y + 1, 1, 1).fillRect(tx + TRUNK_W - 1, y + 1, 1, 1);   // 볼트
      }
    }
    // 아래 벨트 왼끝 롤러 마개 — 첫 세로 벨트 밑에서 시작한다(그 왼쪽은 상자가 지나지 않는 빈 벨트였다)
    rig.fillStyle(0x3f2631, 1).fillRect(P.beltX0 - 3, P.floorBelt - 1, 4, BELT_H + 2);
    rig.fillStyle(0x8b9bb4, 1).fillRect(P.beltX0 - 2, P.floorBelt, 2, BELT_H);
    rig.fillStyle(0xc0cbdc, 1).fillRect(P.beltX0 - 2, P.floorBelt, 1, BELT_H - 2);
    rig.fillStyle(0x5a6988, 1).fillRect(P.beltX0 - 2, P.floorBelt + Math.floor(BELT_H / 2) - 1, 2, 2);
    // 세로 벨트 위 덮개(먼지막이) — 벨트가 천장 밑에서 칼로 자른 듯 끝나지 않게
    for (const tx of P.trunks) {
      const y = P.trunkTop - 4;
      rig.fillStyle(0x3f2631, 1).fillRect(tx - 2, y, TRUNK_W + 4, 6);
      rig.fillStyle(0x8b9bb4, 1).fillRect(tx - 1, y + 1, TRUNK_W + 2, 3);
      rig.fillStyle(0xc0cbdc, 1).fillRect(tx - 1, y + 1, TRUNK_W + 2, 1);
      rig.fillStyle(0x5a6988, 1).fillRect(tx - 1, y + 4, TRUNK_W + 2, 1);
    }
    const legY = P.floorBelt + BELT_H, room = Math.min(4, P.H - FRAME - legY);
    if (room >= 2) {
      for (let x = P.beltX0 + 8; x < P.beltX1 - 4; x += 24) {
        rig.fillStyle(0x3f2631, 1).fillRect(x, legY, 4, room).fillRect(x - 1, legY + room - 1, 6, 1);
        rig.fillStyle(0x8b9bb4, 1).fillRect(x + 1, legY, 2, room - 1);
      }
    }
    for (let x = P.beltX0; x < P.beltX1; x += 16) {
      const b = this.add.sprite(x, P.floorBelt, "p_belt", 0).setOrigin(0, 0).setDepth(3);
      if (x + 16 > P.beltX1) b.setCrop(0, 0, P.beltX1 - x, BELT_H);
      this.moving.push(b);
    }
    for (const box of P.lines.slice(0, n)) this.lines.push(this.buildLine(box, img));
    // 라인이 없는 자리(25단계 다시 그림) — 실제 공장의 예약 구역처럼: 한 톤 어두운 기초판 + 노란 페인트 테두리(안쪽 그림자 1px)
    //   + 기계가 앉을 자리의 앵커 볼트 넷 + 벨트 다리 받침 둘. 흐린 점선은 '비어 있는 바닥'으로만 읽혀 화면이 휑해 보였다. 움직이지 않는다.
    const bay = this.add.graphics().setDepth(-2);
    const bolt = (bx: number, by: number) => {
      bay.fillStyle(0x3f2631, 1).fillRect(bx, by, 3, 3);
      bay.fillStyle(0x8b9bb4, 1).fillRect(bx, by, 2, 2);
      bay.fillStyle(0xc0cbdc, 1).fillRect(bx, by, 1, 1);
    };
    for (const { x, y, w, h } of this.props ? P.bays : []) {
      bay.fillStyle(SHADE, 0.55).fillRect(x + 1, y + 1, w - 2, h - 2);                         // 기초판
      bay.fillStyle(0xe0b23a, 1).fillRect(x, y, w, 1).fillRect(x, y + h - 1, w, 1).fillRect(x, y, 1, h).fillRect(x + w - 1, y, 1, h);
      bay.fillStyle(0xc98f55, 1).fillRect(x + 1, y + 1, w - 2, 1).fillRect(x + 1, y + 1, 1, h - 2);   // 페인트 안쪽 그림자
      for (const [bx, by] of [[x + 5, y + 7], [x + 24, y + 7], [x + 5, y + h - 8], [x + 24, y + h - 8]]) bolt(bx, by);   // 기계 자리
      for (const lx of [x + 40, x + 64]) {                                                       // 벨트 다리 받침
        bay.fillStyle(0x3f2631, 1).fillRect(lx, y + h - 7, 6, 3);
        bay.fillStyle(0x8b9bb4, 1).fillRect(lx, y + h - 7, 6, 2);
      }
    }
    // 라인 공사 현장(30단계) — 안 가진 종목에 건 매수 주문(빈 자리 앞에서부터). 뼈대·레일은 실제 라인의 기계·벨트 자리 그대로라 체결되면 그 자리에 라인이 선다.
    for (const b of this.props ? P.bays : []) this.sites.push(this.buildSite(b, img));
    this.shade = this.add.rectangle(P.hall.x, P.hall.y, P.hall.w, P.hall.h, 0x15131b, 0).setOrigin(0, 0).setDepth(20);
    this.fx = this.add.graphics().setDepth(30);
    this.built = n;
    this.events.emit("built", P);
  }

  private buildSite(b: Rect, img: (s: keyof typeof ATLAS, n: string, x: number, y: number, d?: number) => Phaser.GameObjects.Image): Site {
    const at = (sheet: keyof typeof ATLAS, n: string, x: number, y: number, d: number) => img(sheet, n, b.x + x, b.y + y, d).setVisible(false);
    const spr = (sheet: keyof typeof ATLAS, n: string, x: number, y: number, d: number) =>
      this.add.sprite(b.x + x, b.y + y, sheet, frame(sheet, n)).setOrigin(0, 0).setDepth(d).setVisible(false);
    const parts = [
      at("p_site", "frame", 2, 6, 2),            // 기계 자리의 철골 뼈대
      at("p_rail", "rail", 30, 15, 3),           // 벨트 자리의 깔다 만 레일(그림 34칸 → 30~64)
      // 철골 더미는 구획 안쪽 뒤편 — 앞줄에 두면 구획 폭(94)을 넘어 노란 테를 덮었다
      at("p_sitebits", "pile", 77, 4, 1.5),
      // 바리케이드는 레일이 끝난 자리부터(레일을 가리지 않게), 고깔은 하나만(그림 왼쪽 8칸)
      at("p_sitebits", "barrier", 64, 16, 3.5), at("p_sitebits", "cone", 80, 17, 3.5).setCrop(0, 0, 8, 10),
    ];
    return {
      parts, x: b.x, y: b.y,
      welder: spr("p_worker", "orange_visor", 36, 2, 2),          // 레일 뒤에서 용접(가면)
      spark: spr("p_tool", "spark0", 42, 9, 3.1),
      hammer: spr("p_worker", "orange_idle", 30, 9, 3.2).setFlipX(true),    // 뼈대 오른쪽 기둥을 망치로(발이 구획 아래 테를 넘지 않게 y 9)
      tool: spr("p_tool", "hdown", 25, 17, 3.3).setFlipX(true),
      hit: spr("p_tool", "hit", 22, 13, 3.4),
      carrier: spr("p_worker", "orange_beam", 66, 2, 2.05),      // 더미 ↔ 레일 끝, 철골을 나른다
      t: Math.random() * 2, weld: Math.random() * 1.5, cx: 66, to: 52, load: true, rest: 0.4,
    };
  }

  /** 공사 현장 — 망치질(들기 → 내려치기 + 불꽃), 용접(켰다 쉬었다, 불꽃 깜빡임), 운반(더미에서 철골을 들고 레일 끝으로, 내려놓고 빈손으로 돌아감). */
  private tickSite(t: Site, dt: number) {
    if (!t.hammer.visible) return;
    t.t = (t.t + dt) % 0.7;
    const down = t.t >= 0.4;
    t.hammer.setFrame(frame("p_worker", down ? "orange_idle" : "orange_hup"));
    t.hammer.y = t.y + 9 + (down && t.t < 0.5 ? 1 : 0);
    t.tool.setVisible(down);
    t.hit.setVisible(down && t.t < 0.52);
    t.weld = (t.weld + dt) % 1.8;
    const lit = t.weld < 1.2;
    t.spark.setVisible(lit);
    if (lit) t.spark.setFrame(frame("p_tool", `spark${Math.floor(t.weld / 0.08) % 3}`));
    if (t.rest > 0) {
      t.rest -= dt;
      t.carrier.setFrame(frame("p_worker", t.load ? "orange_beam" : "orange_idle"));
      return;
    }
    const step = Math.sign(t.to - t.cx) * 12 * dt;
    t.cx = Math.abs(t.to - t.cx) <= Math.abs(step) ? t.to : t.cx + step;
    const beat = Math.floor(t.cx / 3) % 2;
    t.carrier.setFrame(frame("p_worker", t.load ? `orange_bwalk${beat}` : `orange_walk${beat}`));
    t.carrier.x = t.x + Math.round(t.cx);
    if (t.cx === t.to) { t.load = !t.load; t.to = t.load ? 52 : 66; t.rest = 0.6; }
  }

  private buildLine(box: LineBox, img: (s: keyof typeof ATLAS, n: string, x: number, y: number, d?: number) => Phaser.GameObjects.Image): LineObjs {
    const [hat, stripe] = HATS[box.i % HATS.length];
    const machine = img("p_machine", "on", box.mx, box.my, 3);
    const belts: Phaser.GameObjects.Sprite[] = [];
    for (let x = box.bx; x < box.bx + BELT_W; x += 16) {
      const b = this.add.sprite(x, box.by, "p_belt", 0).setOrigin(0, 0).setDepth(3);
      if (x + 16 > box.bx + BELT_W) b.setCrop(0, 0, box.bx + BELT_W - x, BELT_H);   // 선반 기둥에서 끝난다
      belts.push(b);
    }
    // 컨베이어 받침(2026-12-15 사용자 "레일 주변에 현실 장비를 달아 깔끔하게") — 다리 둘 + 발판, 가운데 아래 구동 모터.
    //   Kenney 철판 색 + 자두 외곽선. 뜻은 새로 만들지 않는다(모터 불 = 벨트가 도는지, 벨트와 같은 말).
    // 바닥 그림자(23단계 "이쁘게") — 빛은 왼쪽 위, 그림자는 오른쪽·아래 2px. 색은 바닥 줄눈색(장식 아님, 바닥에 붙어 보이게).
    const shade = this.add.graphics().setDepth(-2).fillStyle(SHADE, 1);
    shade.fillRect(box.mx + 2, box.my + MACHINE.h, MACHINE.w, 2).fillRect(box.mx + MACHINE.w, box.my + 2, 2, MACHINE.h);
    shade.fillRect(box.pile.x, box.pile.y + 2, 28, 2).fillRect(box.pile.x + 26, box.pile.y - 24, 2, 28);
    const kit = this.add.graphics().setDepth(2);
    const yb = box.by + BELT_H;                       // 벨트 밑면
    for (const lx of [box.bx + 5, box.bx + BELT_W - 9]) {
      kit.fillStyle(0x3f2631, 1).fillRect(lx, yb, 4, 4).fillRect(lx - 1, yb + 3, 6, 2);   // 다리 외곽 + 발판
      kit.fillStyle(0x8b9bb4, 1).fillRect(lx + 1, yb, 2, 3);
      kit.fillStyle(0xc0cbdc, 1).fillRect(lx, yb + 3, 4, 1);
    }
    const mx0 = box.bx + Math.floor(BELT_W / 2) - 5;  // 구동 모터 10×5 — 벨트 밑에 매달림
    kit.fillStyle(0x3f2631, 1).fillRect(mx0, yb, 10, 5);
    kit.fillStyle(0x5a6988, 1).fillRect(mx0 + 1, yb, 8, 4);
    kit.fillStyle(0x8b9bb4, 1).fillRect(mx0 + 1, yb, 8, 1);
    kit.fillStyle(0x3e4e6e, 1).fillRect(mx0 + 2, yb + 2, 1, 1).fillRect(mx0 + 4, yb + 2, 1, 1);   // 냉각 핀
    const motor = this.add.rectangle(mx0 + 7, yb + 2, 1, 1, 0x57b57a).setOrigin(0, 0).setDepth(2);
    // 창고 선반 — 벨트가 왼쪽 기둥에 닿아 끝난다(상자가 선반으로 들어가는 모습)
    img("p_rack", "rack", box.pile.x - 2, box.pile.y - 26, 3);
    const screen = this.add.graphics().setDepth(4);
    const beacon = this.add.sprite(box.mx + MACHINE.w - 9, box.my - 7, "beacon", 0).setOrigin(0, 0).setDepth(5).setVisible(false);
    beacon.play("p-beacon");
    const tape = this.add.graphics().setDepth(5).setVisible(false);
    const tx0 = box.mx - 2, tx1 = box.pile.x + PILE.cols * PILE.w + 2;
    for (let x = tx0; x < tx1; x += 3) tape.fillStyle(((x - tx0) / 3) % 2 ? 0x3f2631 : 0xe0b23a, 1).fillRect(x, box.by + BELT_H + 2, 3, 2);
    // 거래정지·상장폐지 — 벨트 위를 가로지르는 쇠사슬 + 가운데 자물쇠(노랑·검정 줄무늬는 유의 테이프 뜻이라 안 쓴다)
    const chain = this.add.graphics().setDepth(6).setVisible(false);
    for (let x = box.bx - 2, k = 0; x < box.bx + BELT_W; x += 3, k++) {
      chain.fillStyle(0x3f2631, 1).fillRect(x, box.by + 1 + (k % 2), 3, 3);
      chain.fillStyle(k % 2 ? 0x8b9bb4 : 0xc0cbdc, 1).fillRect(x + 1, box.by + 2 + (k % 2), 1, 1);
    }
    const lk = box.bx + Math.floor(BELT_W / 2) - 3;
    chain.fillStyle(0x3f2631, 1).fillRect(lk + 1, box.by - 4, 5, 4).fillRect(lk, box.by - 1, 7, 7);
    chain.fillStyle(0x8b9bb4, 1).fillRect(lk + 2, box.by - 3, 3, 3);
    chain.fillStyle(0x3f2631, 1).fillRect(lk + 3, box.by - 2, 1, 2);
    chain.fillStyle(0xfdbe53, 1).fillRect(lk + 1, box.by, 5, 5).fillStyle(0xfff4c9, 1).fillRect(lk + 1, box.by, 5, 1);
    chain.fillStyle(0x3f2631, 1).fillRect(lk + 3, box.by + 2, 1, 2);
    // 벨트 끝(더미 앞) 정체 — 상·하한가 근처
    const endX = box.bx + BELT_W - 9;
    const jam = [0, 1, 2].map((k) => img("p_gift", "flat_m", endX - k * 9, box.by - 2, 5).setVisible(false));
    // 창고 더미 12칸 + 원금선
    const slots: Phaser.GameObjects.Image[] = [];
    for (let k = 0; k < SLOTS; k++) {
      const c = k % PILE.cols, r = Math.floor(k / PILE.cols);
      slots.push(img("p_crate", "box", box.pile.x + c * PILE.w, box.pile.y - (r + 1) * PILE.h, 4));
    }
    const principal = this.add.graphics().setDepth(5);   // 상자 위에 그린다 — 넘쳐도 선이 보이게
    const ly = box.pile.y - 2 * PILE.h;
    const pw = PILE.cols * PILE.w;
    principal.fillStyle(0x3f2631, 1).fillRect(box.pile.x - 2, ly, pw + 4, 1);
    principal.fillStyle(GOLD, 1).fillRect(box.pile.x - 2, ly - 1, pw + 4, 1);
    principal.fillStyle(0x3f2631, 1).fillRect(box.pile.x - 2, ly - 2, 1, 4).fillRect(box.pile.x + pw + 1, ly - 2, 1, 4);
    const flash = this.add.rectangle(0, 0, PILE.w + 2, PILE.h + 2, UP, 0.8).setOrigin(0, 0).setDepth(6).setVisible(false);
    // 배당 동전 — 기계 발치
    // 배당 동전은 기계 발치 바닥에(26단계 4차) — 예전엔 기계 왼쪽 아래 모서리 테 위에 걸쳐 테가 지저분해 보였다.
    // 배당 동전은 기계 앞 받침 위에 한 줄로 쌓는다(바닥에 흩어 두면 떨어진 부스러기로 읽혔다, 26단계 5차)
    const coins = [0, 1, 2, 3].map((k) => img("p_coin", "coin", box.mx + 2, box.my + MACHINE.h - 1 - k * 2, 5 + k * 0.01).setVisible(false));
    // 대기 주문 지시서 — 사는 주문은 기계 왼쪽 위에 꽂고, 파는 주문은 선반 왼쪽 기둥에 건다. 조건주문 센서는 선반 지붕 위.
    const slipBuy = img("p_slip", "buy", box.mx + 1, box.my - 6, 6).setVisible(false);
    const slipSell = img("p_slip", "sell", box.pile.x - 5, box.pile.y - 20, 6).setVisible(false);
    const sensor = img("p_sensor", "on", box.pile.x + 8, box.pile.y - 32, 6).setVisible(false);
    // 작업자 — 벨트 뒤에 선다(다리는 벨트에 가린다)
    const workers = [0, 1, 2].map((k) => {
      const home = box.bx + 2 + k * 13;
      const s = img("p_worker", `${hat}_idle`, home, box.wy - 13, 2).setVisible(false);
      return { s, hat, home, blink: 1 + Math.random() * 3, dx: 0, act: "stand" as const, t: 1 + Math.random() * 3, to: 0 };
    });
    return { box, machine, stripe, belts, motor, screen, beacon, tape, jam, slots, principal, coins, slipBuy, slipSell, sensor, flash, chain, workers, state: null, filled: -1, pending: [], lag: null, speed: BASE_SPEED, tps: 0, seen: 0, gap: 0, idle: 1 + Math.random() * 2 };
  }

  update(_: number, dms: number) {
    if (!this.plant || this.built < 0) return;
    const dt = Math.min(0.05, dms / 1000);
    const P = this.plan;
    this.drawSky();
    this.drawClock();
    const any = this.lines.some((o) => o.state?.open && !o.state.auction);
    for (const t of this.moving) {
      const key = t.texture.key === "p_trunk" ? "p-trunk" : "p-belt";
      if (any && !t.anims.isPlaying) t.play(key); else if (!any && t.anims.isPlaying) t.anims.stop();
    }
    for (const o of this.lines) this.tickLine(o, dt);
    for (const t of this.sites) this.tickSite(t, dt);
    this.tickBoss(dt, any);
    // 사무실 — 도는 라인이 있으면 직원이 자판을 두드린다(1px 까딱). 빠르기 = 전체 체결 속도(초당 건수), 사장은 가만히.
    const tps = this.lines.reduce((n, o) => n + (o.state?.open && !o.state.auction ? o.tps : 0), 0);
    for (const st of this.staff) {
      if (!any || !st.screen) { st.who.y = st.y; continue; }
      st.beat += dt * Math.min(6, 1.5 + tps * 0.5);
      st.who.y = st.y + (Math.floor(st.beat * 2) % 2);
    }
    // 상자: 들어오는 것(기계 → 벨트 → 더미), 나가는 것(더미 → 세로 벨트 → 아래 벨트 → 창고)
    const colSpeed = (c: number) => Math.max(BASE_SPEED, ...this.lines.filter((o) => c < 0 || o.box.col === c).map((o) => (o.state?.open ? o.speed : BASE_SPEED)));
    const floorV = colSpeed(-1);
    for (const t of this.moving) t.anims.timeScale = colSpeed(this.beltCol.get(t) ?? -1) / BASE_SPEED;
    this.parcels = this.parcels.filter((p) => {
      const o = this.lines[p.line];
      const s = o?.state;
      const stopped = !s || !s.open || s.auction || s.vi || s.near;
      if (p.leg === "belt") {
        if (stopped) return true;
        p.x += o.speed * dt;
        if (p.x >= o.box.pile.x - 7) {
          if (p.mine === "buy") { p.img.destroy(); this.moved.mineIn++; this.pulse(o, true); return false; }   // 내 매수 체결 = 내 더미로 들어간다
          // 시장 체결은 내 것이 아니다 — 선반 뒤를 지나 세로 벨트로(사는 쪽·파는 쪽 둘 다, 체결 하나엔 늘 산 사람과 판 사람이 같이 있다)
          p.leg = "cross"; p.img.setDepth(2.5);
        }
      } else if (p.leg === "cross") {
        if (stopped) return true;
        p.x += o.speed * dt;
        if (p.x >= o.box.trunk + 1) { p.x = o.box.trunk + 1; p.leg = "trunk"; p.img.setDepth(2.2); }
      } else if (p.leg === "trunk") {
        p.y += colSpeed(o?.box.col ?? -1) * 1.4 * dt;
        if (p.y >= P.floorBelt - 5) { p.y = P.floorBelt - 5; p.leg = "floor"; p.img.setDepth(3.2); }
      } else {
        p.x += floorV * 1.4 * dt;
        if (p.x >= P.beltX1 - 8) {
          if (p.mine === "sell") this.moved.mineOut++;
          else this.moved[(p.side ?? "flat") as "up" | "down" | "flat"]++;
          this.toDock(p.img); return false;
        }
      }
      p.img.setPosition(Math.round(p.x), Math.round(p.y));
      return true;
    });
    this.drawRings();
    this.drawFx();
  }

  /** 사장 — 책상에 앉아 있다. 가끔 눈을 깜빡이고, 도는 라인이 있으면 직원처럼 1px 까딱(일하는 중). */
  private tickBoss(dt: number, busy: boolean) {
    const b = this.boss;
    if (!b) return;
    b.blink -= dt;
    if (b.blink <= 0) {
      b.blink = 2.5 + Math.random() * 3;
      b.sit.setFrame(frame("p_seated", "boss_blink"));
      this.time.delayedCall(150, () => { if (b.sit.active) b.sit.setFrame(frame("p_seated", "boss")); });
    }
    b.beat += dt * 1.2;
    b.sit.y = b.y + (busy ? Math.floor(b.beat * 2) % 2 : 0);
  }

  /** VI·경보가 하나라도 있으면 가운데 책상 전화가 울린다(비상 연락). */
  private ringing(): boolean {
    return !!this.plant?.lines.some((l) => l.vi || l.alarm);
  }

  /** 종이 울리는 동안 시계가 좌우로 한 칸씩 — 그림과 바늘이 같은 시각으로 같은 값을 쓴다. */
  private shakeOf(t: number) {
    return t < this.bellUntil ? (Math.floor(t / 70) % 2 ? 1 : -1) : 0;
  }

  /** 전화 떨림·울림 줄, 시계 종 떨림. */
  private drawRings() {
    const g = this.rings!;
    g.clear();
    const t = this.time.now;
    const P = this.plan;
    if (this.phone) {
      const on = this.ringing() && Math.floor(t / 120) % 6 < 4;   // 따르릉 — 짧게 넷, 쉬고
      this.phone.x = P.phone.x + (on ? (Math.floor(t / 60) % 2 ? 1 : -1) : 0);
      if (on) {
        g.fillStyle(0xe0b23a, 1);
        g.fillRect(P.phone.x - 3, P.phone.y - 2, 1, 2).fillRect(P.phone.x - 5, P.phone.y - 4, 1, 3);
        g.fillRect(P.phone.x + 12, P.phone.y - 2, 1, 2).fillRect(P.phone.x + 14, P.phone.y - 4, 1, 3);
      }
    }
    if (this.clockImg) {
      const ring = t < this.bellUntil;
      // 흔들기는 한 칸 좌우로 — 그림을 돌리면(±6°) 픽셀이 다시 찍혀 뭉개진다. 전화 떨림과 같은 방식.
      this.clockImg.x = this.plan.clock.x + CLOCK.cx + 0.5 + this.shakeOf(t);
      if (ring) {
        // 테 양옆으로 울림 줄(장 단계가 바뀌면 3초)
        const c = this.plan.clock;
        g.fillStyle(0xe0b23a, 1);
        for (const [dx, dy, h] of [[-2, CLOCK.cy - 2, 5], [-4, CLOCK.cy - 4, 9], [CLOCK.w + 1, CLOCK.cy - 2, 5], [CLOCK.w + 3, CLOCK.cy - 4, 9]]) g.fillRect(c.x + dx, c.y + dy, 1, h);
      }
    }
  }

  /** 장 단계가 바뀌었다(개장·마감) — 시계 종이 3초 울린다. */
  private ringBell() { this.bellUntil = this.time.now + 3000; this.rung++; }

  /** 큰 체결 — 기계가 쿵 하고 흔들리고 먼지가 인다. */
  private thump(o: LineObjs) {
    const x0 = o.box.mx;
    this.tweens.add({ targets: o.machine, x: x0 + 1, duration: 50, yoyo: true, repeat: 3, onComplete: () => o.machine.setX(x0) });
    for (let k = 0; k < 4; k++) {
      const d = this.add.rectangle(o.box.mx + 4 + k * 5, o.box.my + MACHINE.h - 1, 2, 2, 0xdcc7a0, 1).setOrigin(0, 0).setDepth(6);
      this.tweens.add({ targets: d, y: d.y - 4 - (k % 2) * 2, x: d.x + (k - 1.5) * 2, alpha: 0, duration: 520, onComplete: () => d.destroy() });
    }
  }

  /** 기송관 캡슐 한 번 — 들어옴: 천장 → 굽이 → 금고 속, 나감: 금고 속 → 굽이 → 천장. 한 번에 하나, 나머지는 줄을 선다. */
  private runTube() {
    const T = this.tube;
    if (!T || T.busy || !T.jobs.length) return;
    const job = T.jobs.shift()!;
    T.busy = true;
    this.postTrips[job.dir > 0 ? "in" : "out"]++;
    const cap = T.cap.setFrame(frame("p_capsule", job.cur)).setAngle(0);
    const down = (Math.max(1, T.bend - T.top)) * 18, side = Math.max(1, T.end - T.x) * 30;
    T.pipe.forEach((o) => o.setVisible(true));
    const done = () => {
      cap.setVisible(false); T.busy = false;
      if (T.jobs.length) { this.runTube(); return; }
      this.time.delayedCall(600, () => { if (!T.busy) T.pipe.forEach((o) => o.setVisible(false)); });   // 다 보낸 뒤 관을 걷는다
    };
    const lie = () => cap.setAngle(90), stand = () => cap.setAngle(0);
    if (job.dir > 0) {
      cap.setPosition(T.x, T.top).setVisible(true);
      this.tweens.chain({ targets: cap, tweens: [
        { y: T.bend, duration: down, ease: "Sine.easeIn", onComplete: lie },
        { x: T.end, duration: side, ease: "Sine.easeOut" },
      ], onComplete: done });
    } else {
      cap.setPosition(T.end, T.bend).setAngle(90).setVisible(true);
      this.tweens.chain({ targets: cap, tweens: [
        { x: T.x, duration: side, ease: "Sine.easeIn", onComplete: stand },
        { y: T.top, duration: down, ease: "Sine.easeOut" },
      ], onComplete: done });
    }
  }

  /** 빈 나무 팔레트 하나(18×4, 판 + 받침 셋) — 상자 6칸이 그 위에 2열 × 3단으로 쌓인다. 컨테이너째 지게차가 들고 간다.
   *  상자는 벨트로 내려온 그 상자 그림 그대로(크기·색) — 라인에서 나온 상자가 하역장에서 다른 상자로 바뀌지 않는다. */
  private newPallet(x: number, base: number): Pallet {
    const g = this.add.graphics();
    g.fillStyle(0x3f2631, 1).fillRect(0, -4, 18, 4);
    g.fillStyle(0xc8a480, 1).fillRect(1, -4, 16, 1);
    g.fillStyle(0xb48355, 1).fillRect(1, -3, 16, 1);
    for (const lx of [1, 8, 15]) g.fillStyle(0x8f673f, 1).fillRect(lx, -2, 2, 2);
    // 포장 상자 3열 × 2단 — 테를 이웃과 한 칸 겹쳐(5칸 간격) 틈 없이 맞물린다. 아랫단 바닥 = 팔레트 윗면(-4). 26단계 5차: 예전엔 6칸 상자를 8칸 간격에 놓아 틈이 벌어져 떠 보였다.
    const boxes = [0, 1].flatMap((r) => [0, 1, 2].map((c) => this.add.image(1 + c * 5, -10 - r * 5, "p_carton", 0).setOrigin(0, 0).setVisible(false)));
    // 다 차면 비닐 랩을 감는다(실제 출고 팔레트처럼) — 반투명 흰 막 + 가로 줄 + 양옆 빛
    const wrap = this.add.graphics().setVisible(false);
    wrap.fillStyle(0xffffff, 0.2).fillRect(0, -16, 18, 12);
    wrap.fillStyle(0xffffff, 0.5);
    for (let k = 0; k < 3; k++) wrap.fillRect(0, -14 + k * 4, 18, 1);
    wrap.fillRect(0, -16, 1, 12).fillRect(17, -16, 1, 12);
    const c = this.add.container(x, base, [g, ...boxes, wrap]).setDepth(4);
    return { c, boxes, wrap, n: 0, res: 0, claimed: false, home: x, away: false };
  }

  /** 벨트 끝에 닿은 상자 → 미끄럼판을 타고 내려와 끝에서 기다린다(몰리면 줄을 선다, 열까지 — 넘친 건 벨트 끝에서 사라진다). */
  private toDock(img: Phaser.GameObjects.Image) {
    const D = this.dock;
    if (!D || D.queue.length >= 10) { img.destroy(); return; }
    // 미끄럼판 끝에서 같은 크기 포장 상자로 — 색(빨강·파랑·골판지)은 벨트 위 그대로
    const name = (ATLAS.p_gift.frames as readonly string[])[Number(img.frame.name)] ?? "flat_m";
    img.setTexture("p_carton", frame("p_carton", name.split("_")[0]));
    D.recent.push(this.time.now);
    D.queue.push(img);
    this.lineUp();
    this.work();
  }

  /** 미끄럼판 끝 — 기다리는 상자를 두 줄로 틈 없이 쌓는다(테 한 칸 겹침). */
  private lineUp() {
    const D = this.dock!;
    D.queue.forEach((b, i) => {
      const x = D.chute.x - 6 - (i % 2) * 5, y = D.base - 6 - Math.floor(i / 2) * 5;   // 미끄럼판 끝 바닥에 — 벨트 위에 뜨지 않게
      if (b.getData("q") === i) return;
      b.setData("q", i).setDepth(4.2 + i * 0.001);
      this.tweens.add({ targets: b, x, y, duration: b.getData("q") === 0 && i === 0 ? 320 : 200, ease: "Linear" });
    });
  }

  /** 하역 작업자들 — 놀고 있는 사람마다 줄 맨 앞 상자를 맡는다: 미끄럼판 끝으로 걸어가 집고, 상자를 품에 든 채 걸어 팔레트 옆에 서서 제 칸에 얹는다.
   *  일손은 둘, 줄이 길면(여섯 넘게) 셋째가 나온다. 칸은 집을 때 미리 잡아 둔다(두 사람이 같은 칸에 얹지 않게). */
  private work() {
    const D = this.dock;
    if (!D) return;
    if (D.queue.length > 6 && D.hands.length < 3) D.hands.push(this.newHand(D.hands.length));
    for (const h of D.hands) {
      if (h.busy || !D.queue.length) continue;
      const p = D.pallets.find((q) => !q.claimed && !q.away && q.res < DOCK.per);
      if (!p) return;
      const img = D.queue.shift()!;
      this.lineUp();
      const k = p.res++;
      h.busy = true;
      this.carry(h, img, p, k);
    }
  }

  private newHand(i: number): Hand {
    const D = this.dock!;
    const s = this.add.sprite(D.chute.x - 20 - i * 6, D.base - 16, "p_worker", frame("p_worker", "orange_idle")).setOrigin(0, 0).setDepth(4.5 + i * 0.01);
    return { s, busy: false };
  }

  private carry(h: Hand, img: Phaser.GameObjects.Image, p: Pallet, k: number) {
    const D = this.dock!, H = h.s;
    const walk = (to: number, box: Phaser.GameObjects.Image | null, done: () => void) => {
      const d = to - H.x;
      if (Math.abs(d) < 1) { done(); return; }
      H.setFlipX(d < 0).play("dock-walk");
      const targets: Phaser.GameObjects.GameObject[] = box ? [H, box] : [H];
      this.tweens.add({ targets, x: `+=${d}`, duration: Math.abs(d) * 45, ease: "Linear", onComplete: () => { H.stop(); done(); } });
    };
    walk(D.chute.x - 14 - D.hands.indexOf(h) * 2, null, () => {
      // 집는다 — 허리 숙였다(들기) 펴며 상자를 가슴 앞으로. 상자는 벨트에서 온 그 그림 그대로 품에 있다.
      H.setFlipX(false).setFrame(frame("p_worker", "orange_idle"));
      img.setDepth(4.6);
      this.tweens.add({ targets: img, x: H.x + 4, y: H.y + 6, duration: 160, ease: "Quad.easeOut", onComplete: () => {
        const t = p.boxes[k], stand = p.c.x - 12;
        walk(stand, img, () => {
          H.setFlipX(false).setFrame(frame("p_worker", "orange_idle"));
          const tx = p.c.x + t.x, ty = p.c.y + t.y;
          // 위 칸이면 머리 위로 들어 올렸다가 내려놓는다
          this.tweens.add({ targets: img, x: tx, y: Math.min(ty, H.y + 4) - 3, duration: 170, ease: "Quad.easeOut", onComplete: () => {
            this.tweens.add({ targets: img, y: ty, duration: 120, ease: "Quad.easeIn", onComplete: () => {
              t.setFrame(img.frame.name).setVisible(true);
              img.destroy();
              this.tweens.add({ targets: t, y: t.y + 1, duration: 60, yoyo: true });
              p.n++;
              if (p.n >= DOCK.per) { p.claimed = true; this.time.delayedCall(300, () => { p.wrap.setVisible(true); this.haul(p); }); }
              this.time.delayedCall(150, () => { h.busy = false; this.work(); });
            } });
          } });
        });
      } });
    });
  }

  /** 다 찬 팔레트를 지게차가 실어 간다 → 셔터 밖에서 빈 팔레트를 들고 돌아와 그 자리에 내려놓고 나간다(빈 판이 저절로 생기지 않게).
   *  놀고 있는 차가 없으면 새 차를 부른다(셋까지) — 최근 20초에 상자가 몰렸으면 차가 둘·셋이 된다. */
  private haul(p: Pallet) {
    const D = this.dock, P = this.plan;
    if (!D) return;
    const now = this.time.now;
    D.recent = D.recent.filter((t) => now - t < 20_000);
    const want = Math.min(DOCK.fleet, 1 + Math.floor(D.recent.length / (DOCK.per * 2)));
    let L = D.lifts.find((l) => !l.busy);
    if (!L && D.lifts.length < want) {
      const fy = P.H - FRAME - 20;   // 지게차 30×20 — 포크 윗면 y 16
      L = { img: this.add.image(0, fy, "p_lift", frame("p_lift", "w0")).setOrigin(0, 0).setDepth(6 + D.lifts.length * 0.1).setVisible(false),
        shadow: this.add.rectangle(0, fy + 18, 26, 2, 0x33302e, 0.3).setOrigin(0, 0).setDepth(5.9).setVisible(false), busy: false };
      D.lifts.push(L);
    }
    if (!L) { this.time.delayedCall(800, () => this.haul(p)); return; }   // 다 나가 있다 — 돌아오면 싣는다
    L.busy = true;
    const lift = L, door = (P.door?.x ?? P.W - FRAME - 30) - 2, stop = p.home + 9, back = stop + 14;
    const top = () => 6.05 + D.lifts.indexOf(lift) * 0.1;
    // 차 놓기 — 왼쪽을 볼 때 포크(x..x+7)가 팔레트 가운데 밑(팔레트 왼끝 = x − 9), 오른쪽을 볼 때 팔레트 왼끝 = x + 17.
    // 바퀴는 간 거리로 돈다(2칸에 한 프레임) — 시간으로 돌리면 미끄러져 보인다. 그림자는 차 밑에 붙어 같이 간다.
    const sit = (x: number, left: boolean, load: boolean) => {
      const rx = Math.round(x);
      lift.img.setPosition(rx, lift.img.y).setFlipX(left).setFrame(frame("p_lift", `w${(((rx >> 1) % 4) + 4) % 4}`));
      lift.shadow.setPosition(rx + 2, lift.shadow.y);
      if (load) p.c.setX(left ? rx - 9 : rx + 17);
    };
    const drive = (from: number, to: number, left: boolean, load: boolean, done: () => void, ease = "Sine.easeInOut") => {
      const st = { x: from };
      this.tweens.add({ targets: st, x: to, duration: 300 + Math.abs(to - from) * 16, ease, onUpdate: () => sit(st.x, left, load), onComplete: done });
    };
    // 돌기 — 몸 길이만큼 물러난 자리에서, 한 박자 짐이 차 몸 뒤(가운데)에 겹쳐 보이다가 반대쪽으로
    const turn = (x: number, toLeft: boolean, load: boolean, done: () => void) => {
      if (load) p.c.setDepth(5.95).setX(Math.round(x) + 4);
      this.time.delayedCall(150, () => { lift.img.setFlipX(toLeft); if (load) p.c.setDepth(top()); sit(x, toLeft, load); done(); });
    };
    const show = (on: boolean, withLoad: boolean, done: () => void) => {
      const ts: Phaser.GameObjects.GameObject[] = withLoad ? [lift.img, p.c] : [lift.img];
      if (on) { lift.img.setVisible(true).setAlpha(0); lift.shadow.setVisible(true).setAlpha(0); if (withLoad) p.c.setAlpha(0); }
      this.tweens.add({ targets: ts, alpha: on ? 1 : 0, duration: 200 });
      this.tweens.add({ targets: lift.shadow, alpha: on ? 0.3 : 0, duration: 200, onComplete: done });
    };
    // ① 들어와 포크를 넣고 두 칸 들어 올린다 → ② 물러나 돌아 → ③ 앞을 보고 셔터 밖으로
    sit(door, true, false);
    show(true, false, () => drive(door, stop, true, false, () => {
      this.tweens.add({ targets: p.c, y: D.base - 2, duration: 240, onComplete: () => {
        p.c.setDepth(top());
        drive(stop, back, true, true, () => turn(back, false, true, () => drive(back, door, false, true, () => show(false, true, () => {
          // ④ 셔터 밖 — 실은 짐을 내리고 빈 팔레트를 포크에 얹어 돌아온다
          p.away = false; D.hauled++;   // 실어 낸 것으로 센다(빈 판 가져오기 전)
          p.boxes.forEach((b) => b.setVisible(false)); p.wrap.setVisible(false); p.n = 0; p.res = 0;
          p.c.setY(D.base - 2).setDepth(top());
          sit(door, true, true);
          show(true, true, () => drive(door, stop, true, true, () => {
            // ⑤ 제자리에 내려놓고(두 칸 내림) 포크를 빼 물러나 돌아 나간다
            this.tweens.add({ targets: p.c, y: D.base, duration: 220, onComplete: () => {
              p.c.setDepth(4); p.claimed = false; this.work();
              drive(stop, back, true, false, () => turn(back, false, false, () => drive(back, door, false, false, () => show(false, false, () => {
                lift.img.setVisible(false).setAlpha(1); lift.shadow.setVisible(false).setAlpha(0.3); lift.busy = false;
              }), "Sine.easeIn")));
            } });
          }));
        }), "Sine.easeIn")));
      } });
    }));
    p.away = true;
  }

  /** 검사용 — 하역장 팔레트에 상자 n 개를 바로 얹는다(작업자 걸음을 기다리지 않고 팔레트·지게차만 본다). */
  dropToDock(n: number) {
    const D = this.dock;
    if (!D) return;
    for (let k = 0; k < n; k++) {
      const p = D.pallets.find((q) => !q.claimed && !q.away && q.res < DOCK.per);
      if (!p) break;
      D.recent.push(this.time.now);
      p.res++;
      p.boxes[p.n++].setFrame(frame("p_carton", "down")).setVisible(true);
      if (p.n >= DOCK.per) { p.claimed = true; p.wrap.setVisible(true); this.time.delayedCall(200 + k * 40, () => this.haul(p)); }
    }
  }


  /** 배당 동전 — 배당 진열장 위에서 금괴 쪽으로 떨어진다. */
  private dropCoin() {
    const c = this.plan.cases[0];
    const coin = this.add.image(c.x + 7, c.y - 8, "p_coin", 0).setOrigin(0, 0).setDepth(6);
    this.tweens.add({ targets: coin, y: c.y + 30, duration: 700, ease: "Bounce.easeOut", onComplete: () => this.time.delayedCall(500, () => coin.destroy()) });
  }

  /** 전광판 — 지금 열린 시장 지수의 최근 종가 선(오늘 오르면 빨강·내리면 파랑). 끝점은 밝은 점. */
  private drawTv() {
    const g = this.tvG!;
    g.clear();
    const tv = this.plant?.tv;
    const v = tv?.closes ?? [];
    if (v.length < 2) return;
    const r = this.plan.tv;
    const lo = Math.min(...v), hi = Math.max(...v);
    const col = (tv!.change ?? 0) >= 0 ? UP : DOWN;
    const pt = (k: number, p: number) => [r.x + Math.round((k / (v.length - 1)) * (r.w - 1)), r.y + Math.round(hi === lo ? r.h / 2 : (1 - (p - lo) / (hi - lo)) * (r.h - 1))];
    // 선 아래를 옅게 채워 산 모양으로
    g.fillStyle(col, 0.18);
    for (let k = 0; k < v.length - 1; k++) {
      const [x1, y1] = pt(k, v[k]), [x2, y2] = pt(k + 1, v[k + 1]);
      for (let x = x1; x < x2; x++) { const y = Math.round(y1 + ((y2 - y1) * (x - x1)) / Math.max(1, x2 - x1)); g.fillRect(x, y + 1, 1, r.y + r.h - y - 1); }
    }
    g.lineStyle(1, col, 1).beginPath();
    v.forEach((p, k) => { const [x, y] = pt(k, p); if (k === 0) g.moveTo(x + 0.5, y + 0.5); else g.lineTo(x + 0.5, y + 0.5); });
    g.strokePath();
    const [lx, ly] = pt(v.length - 1, v[v.length - 1]);
    g.fillStyle(0xfff4c9, 1).fillRect(lx - 1, ly - 1, 3, 3);
  }

  /** 더미 맨 위 칸이 잠깐 번쩍 — 들어오면 빨강, 나가면 파랑. 높이(가치)는 계좌 값으로만 바뀐다. */
  private pulse(o: LineObjs, up: boolean) {
    const k = Math.max(0, Math.min(SLOTS - 1, o.filled - 1));
    const sl = o.slots[k];
    o.flash.setPosition(sl.x - 1, sl.y - 1).setFillStyle(up ? UP : DOWN, 0.55).setVisible(true);
    this.time.delayedCall(180, () => o.flash.setVisible(false));
  }

  private tickLine(o: LineObjs, dt: number) {
    const s = o.state;
    if (!s) return;
    const stopped = !s.open || s.auction || s.vi || s.near;
    o.gap -= dt;
    // 벨트 속도 — 최근 체결이 잦으면 빨라진다(초당 1건마다 +10, 20~60). 확 바뀌지 않게 따라간다.
    const target = stopped ? BASE_SPEED : Math.max(BASE_SPEED, Math.min(MAX_SPEED, BASE_SPEED + 10 * o.tps));
    o.speed += (target - o.speed) * Math.min(1, dt * 2);
    for (const b of o.belts) b.anims.timeScale = o.speed / BASE_SPEED;
    if (!stopped && o.gap <= 0) {
      // 실제 박자 — 체결 시각 + lag 가 지금이 되면 낸다. 너무 밀리거나(8초) 너무 앞서면 박자를 다시 맞춘다.
      const now = Date.now();
      const head = o.pending[0];
      if (head && (o.lag == null || now - (head.at + o.lag) > 8000 || head.at + o.lag - now > 8000)) o.lag = now - head.at + 500;
      if (head && head.at + (o.lag ?? 0) <= now) {
        o.pending.shift();
        this.spawn(o, head);
        o.gap = 9 / o.speed;            // 상자(8px)가 벨트 위에서 겹치지 않을 만큼
      } else if (!head && s.open && !(s.ticks?.length)) {
        // 체결 자료가 없으면(묵힘·실패) 거래량으로 짐작해 띄엄띄엄 흘린다 — 방향 없는 상자.
        o.idle -= dt;
        if (o.idle <= 0) { this.spawn(o, { at: 0, size: 0, side: "flat" }); o.idle = 2.5 + Math.random() * 3 / Math.max(1, s.workers); }
      }
    }
    for (const w of o.workers) {
      if (!w.s.visible) continue;
      const F = (pose: string) => frame("p_worker", `${w.hat}_${pose}`);
      // 눈 깜빡임(서 있을 때만)
      w.blink -= dt;
      if (w.act === "stand" && w.blink <= 0 && Number(w.s.frame.name) === F("idle")) {
        w.blink = 2 + Math.random() * 3;
        w.s.setFrame(F("blink"));
        this.time.delayedCall(140, () => { if (w.s.active && w.act === "stand") w.s.setFrame(F("idle")); });
      }
      // 일하는 몸짓(26단계 5차, 사용자: "생산라인도 보면 눈만 깜빡이잖아") — 가동 중인 라인에서만:
      // 걷기(몇 칸 옮기며 발을 번갈아), 돌아보기(선반 쪽), 들기(벨트 위 상자를 집어 올렸다 내림). 멈춘 라인은 제자리에 선다.
      if (stopped) { if (w.act !== "stand") { w.act = "stand"; w.s.setFrame(F("idle")).setFlipX(false); } w.dx = 0; w.s.x = w.home; continue; }
      w.t -= dt;
      if (w.act === "walk") {
        const d = w.to - w.dx, v = Math.sign(d) * Math.min(Math.abs(d), dt * 10);
        w.dx += v;
        w.s.setFlipX(d < 0).setFrame(F(Math.floor(this.time.now / 170) % 2 ? "walk0" : "walk1"));
        if (Math.abs(w.to - w.dx) < 0.1) { w.dx = w.to; w.act = "stand"; w.t = 1.5 + Math.random() * 3; w.s.setFrame(F("idle")).setFlipX(false); }
      } else if (w.t <= 0) {
        if (w.act !== "stand") { w.act = "stand"; w.t = 1 + Math.random() * 3; w.s.setFrame(F("idle")).setFlipX(false); }
        else {
          const r = Math.random();
          if (r < 0.45) { w.act = "walk"; w.to = Math.round((Math.random() * 2 - 1) * 4); }
          else if (r < 0.7) { w.act = "look"; w.t = 0.9 + Math.random(); w.s.setFlipX(true); }
          else { w.act = "lift"; w.t = 0.6; w.s.setFrame(F("carry")); }
        }
      }
      w.s.x = Math.round(w.home + w.dx);
    }
  }

  /** 체결 하나 → 상자 하나(시장 체결 — 내 계좌와 무관). 색 = 방향(추정), 크기 = 체결량. 기계 → 벨트 → 선반 뒤 → 세로 벨트 → 아래 벨트 → 하역장.
   *  예전엔 오른 체결은 더미로 들어가 사라지고 내린 체결만 더미에서 하역장으로 나가, 시장 체결이 내 주식을 늘리고 줄이는 것처럼 읽혔다
   *  (사용자: "빨간 상자는 왜 하역장을 안 내려와? 매수라서 그런건가?"). 더미를 드나드는 건 내 체결(`spawnMine`)뿐이다. */
  private spawn(o: LineObjs, t: Tick) {
    // 맨 앞 작업자가 잠깐 상자를 들어 벨트에 올린다(들기 자세)
    const w = o.workers.find((k) => k.s.visible);
    if (w) {
      w.s.setFrame(frame("p_worker", `${w.hat}_carry`));
      this.time.delayedCall(450, () => { if (w.s.active) w.s.setFrame(frame("p_worker", `${w.hat}_idle`)); });
    }
    if (t.size === 2) this.thump(o);
    const x = o.box.bx + 1, y = o.box.by - 2;   // 벨트 철판 위에 얹힌다
    const img = this.add.image(x, y, "p_gift", frame("p_gift", `${t.side}_${GIFT_SIZE[t.size]}`)).setOrigin(0, 0).setDepth(5);
    this.parcels.push({ img, line: o.box.i, leg: "belt", x, y, side: t.side });
    if (this.parcels.length > 60) { this.parcels[0].img.destroy(); this.parcels.shift(); }
  }

  /** 내 체결 하나(26단계 8차) — 금 테 상자. 매수: 기계에서 나와 벨트를 타고 내 더미로 들어간다. 매도: 내 더미에서 빠져 세로 벨트 → 하역장.
   *  높이(가치)는 여전히 계좌 값으로만 바뀐다 — 상자는 '내 체결이 났다' 는 흐름만 보인다. */
  private spawnMine(o: LineObjs, side: "buy" | "sell") {
    if (side === "buy") {
      const x = o.box.bx + 1, y = o.box.by - 2;
      const img = this.add.image(x, y, "p_gift", frame("p_gift", "mbuy_l")).setOrigin(0, 0).setDepth(5.5);
      this.parcels.push({ img, line: o.box.i, leg: "belt", x, y, mine: "buy" });
      return;
    }
    const k = Math.max(0, Math.min(SLOTS - 1, o.filled - 1));
    const sl = o.slots[k];
    const img = this.add.image(sl.x, sl.y - 2, "p_gift", frame("p_gift", "msell_l")).setOrigin(0, 0).setDepth(7);
    const x = o.box.trunk + 1;
    this.pulse(o, false);
    this.tweens.add({ targets: img, x, y: sl.y - 3, duration: 380, ease: "Sine.easeOut",
      onComplete: () => { if (img.active) { img.setDepth(2.2); this.parcels.push({ img, line: o.box.i, leg: "trunk", x, y: sl.y - 3, mine: "sell" }); } } });
  }

  /** 창밖 — 하늘색(시장 지수 날씨·밤), 해·달·별, 구름, 비, 먼 건물 윤곽(밤엔 불 켜진 창). 창마다 같은 하늘을 다른 자리에서 본다. */
  private drawSky() {
    const g = this.sky!;
    const s = this.plant!;
    const t = this.time.now / 1000;
    g.clear();
    const night = s.night, wx = night ? "night" : s.weather ?? "none";
    this.plan.windows.forEach((w, k) => {
      const x0 = w.x + GLASS.x, y0 = w.y + GLASS.y, W = GLASS.w, H = GLASS.h;
      const off = k * 23;   // 창마다 하늘의 다른 자리
      // 하늘 — 위가 짙고 아래가 옅은 세 띠
      const [top, mid, low] = SKY_BANDS[wx];
      g.fillStyle(top, 1).fillRect(x0, y0, W, 6);
      g.fillStyle(mid, 1).fillRect(x0, y0 + 6, W, 6);
      g.fillStyle(low, 1).fillRect(x0, y0 + 12, W, H - 12);
      const clip = (x: number, y: number, ww: number, hh: number, col: number) => {
        const ax = Math.max(x0, x), ay = Math.max(y0, y), bx = Math.min(x0 + W, x + ww), by = Math.min(y0 + H, y + hh);
        if (bx > ax && by > ay) g.fillStyle(col, 1).fillRect(ax, ay, bx - ax, by - ay);
      };
      if (wx === "sun" && k === 0) {   // 해는 첫 창에만
        clip(x0 + 18, y0 + 2, 5, 5, 0xfdbe53); clip(x0 + 19, y0 + 1, 3, 7, 0xfdbe53); clip(x0 + 17, y0 + 3, 7, 3, 0xfdbe53);
        clip(x0 + 19, y0 + 3, 2, 2, 0xfff4c9);
      }
      if (night) {
        if (k === 0) { clip(x0 + 19, y0 + 2, 4, 4, 0xfff4c9); clip(x0 + 21, y0 + 2, 2, 3, SKY_BANDS.night[0]); }   // 초승달
        for (const [sx, sy] of [[3, 2], [11, 5], [24, 7], [7, 9], [15, 1]]) {
          if ((Math.floor(t * 0.7 + sx + k) % 5) !== 0) clip(x0 + ((sx + off) % W), y0 + sy, 1, 1, 0xdee2e9);
        }
      }
      // 구름 — 흐린 날·맑은 날 천천히 흐른다(날씨가 지수라 흐르는 것 말고 다른 뜻은 없다)
      if (wx === "sun" || wx === "cloud" || wx === "rain") {
        const n = wx === "sun" ? 1 : 2;
        const col = wx === "rain" ? 0x9a9ca2 : 0xf6f6f6, sh = wx === "rain" ? 0x6c6f75 : 0xc0cbdc;
        for (let c = 0; c < n; c++) {
          const span = W + 14;
          const cx = x0 - 10 + ((Math.floor(t * 2 + off + c * 17) % span) + span) % span, cy = y0 + 2 + c * 5;
          clip(cx + 2, cy, 5, 1, col); clip(cx, cy + 1, 10, 2, col); clip(cx + 1, cy + 3, 9, 1, sh);
        }
      }
      // 먼 건물 윤곽 — 창 아래쪽
      const sil = night ? 0x1d2335 : wx === "rain" ? 0x5d6066 : wx === "cloud" ? 0x7d8794 : 0x4f8fa3;
      for (let x = 0; x < W; x++) {
        const hgt = SKYLINE[(x + off) % SKYLINE.length];
        clip(x0 + x, y0 + H - hgt, 1, hgt, sil);
        if (night && hgt > 3 && (x + off) % 3 === 1 && ((x + off) * 7) % 5 < 2) clip(x0 + x, y0 + H - hgt + 2, 1, 1, 0xfdbe53);
      }
      if (wx === "rain" && !night) {
        g.fillStyle(0xdee2e9, 1);
        for (let d = 0; d < 7; d++) {
          const dx = (d * 4 + off) % W, dy = Math.floor((t * 22 + d * 5) % (H + 3)) - 3;
          clip(x0 + dx, y0 + dy, 1, 3, 0xdee2e9);
        }
      }
    });
  }

  /** 시계 바늘 — 이 PC 의 지금 시각(실시간). 바늘은 판 가운데 칸에서 끝점까지 브레즌햄 한 줄(1px, 칸이 겹치지 않는 깨끗한 계단) —
   *  점을 반 칸씩 찍어 반올림하면 같은 칸이 두 번 찍히며 바늘이 울퉁불퉁해진다. 시침은 짧고 짙게, 분침은 길게, 초는 판 가장자리를 도는 빨간 한 점. */
  private drawClock() {
    const g = this.hands!;
    const c = this.plan.clock;
    const now = new Date();
    const cx = c.x + CLOCK.cx + this.shakeOf(this.time.now), cy = c.y + CLOCK.cy;
    const tip = (turn: number, len: number) => {
      const a = turn * Math.PI * 2;
      return [Math.round(Math.sin(a) * len), Math.round(-Math.cos(a) * len)];
    };
    // thick: 시침은 두 칸 굵기 — 주된 축과 직각으로 한 칸 옆에 같은 줄을 한 번 더(1px 바늘 둘은 분침과 구별이 안 됐다)
    const line = (turn: number, len: number, col: number, thick = false) => {
      const [ex, ey] = tip(turn, len);
      g.fillStyle(col, 1);
      const ox = thick && Math.abs(ey) >= Math.abs(ex) ? 1 : 0, oy = thick && Math.abs(ey) < Math.abs(ex) ? 1 : 0;
      let x = 0, y = 0;
      const dx = Math.abs(ex), dy = -Math.abs(ey), sx = ex > 0 ? 1 : -1, sy = ey > 0 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        g.fillRect(cx + x, cy + y, 1 + ox, 1 + oy);
        if (x === ex && y === ey) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x += sx; }
        if (e2 <= dx) { err += dx; y += sy; }
      }
    };
    g.clear();
    const h = now.getHours() % 12, m = now.getMinutes(), sec = now.getSeconds();
    line((h + m / 60) / 12, 4, 0x3f2631, true);          // 시침 — 짧고 굵게
    line((m + sec / 60) / 60, 7, 0x3f2631);              // 분침 — 눈금 고리까지
    line(sec / 60, 7, 0xe05c3c);                         // 초침 — 빨간 선(사무실 시계)
    g.fillStyle(0xb2412c, 1).fillRect(cx, cy, 1, 1);     // 가운데 축
  }

  /** 누를 수 있는 곳에 마우스를 올리면 모서리 꺾쇠. */
  private drawFx() {
    const g = this.fx!;
    g.clear();
    if (!this.hover) return;
    const P = this.plan;
    const r = this.hover === "vault" ? P.vault : this.hover === "office" ? P.office : P.lines[Number(this.hover.split(":")[1])]?.hit;
    if (!r) return;
    g.fillStyle(Math.floor(this.time.now / 400) % 2 === 0 ? 0xfff4c9 : 0xe0b23a, 1);
    for (const [x, y, dx, dy] of [[r.x, r.y, 1, 1], [r.x + r.w - 1, r.y, -1, 1], [r.x, r.y + r.h - 1, 1, -1], [r.x + r.w - 1, r.y + r.h - 1, -1, -1]]) {
      g.fillRect(dx > 0 ? x : x - 3, y, 4, 1);
      g.fillRect(x, dy > 0 ? y : y - 3, 1, 4);
    }
  }
}
