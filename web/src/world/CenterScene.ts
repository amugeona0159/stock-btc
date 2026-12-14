/** 물류센터 장면(Phaser) — 산 종목 하나가 레인 하나. 설계 docs/FACTORY.md 20단계, 크기 docs/WORLD.md.
 *
 *  화면(React, `WorldView`)이 `setWorld(state)` 로 지금 상태를 넘기면 장면이 그걸 그린다. 장면은 서버를 모른다.
 *  - 고정된 것(바닥·벽·마당·사무동)은 레인 수가 바뀔 때만 한 장(RenderTexture)으로 굽는다.
 *  - 움직이는 것(벨트·상자·작업자·지게차·트럭·셔터·경광등·날씨)은 매 프레임.
 *  - 글자는 캔버스에 쓰지 않는다 — 이름표는 화면 DOM(`WorldView`)이 `label` 좌표에 얹는다. */
import Phaser from "phaser";

import { crates } from "../factory/words";
import { ATLAS } from "./atlas.gen";
import { type Grid, PERSON_DOOR, START, type Spot, findPath, spotAt, spotsOf, walkGrid, walkable } from "./boss";
import { type Floor, type LaneBox, ROW, T, floorOf } from "./layout";

export type Weather = "sun" | "cloud" | "rain" | null;
export type Phase = "pre" | "open_auction" | "regular" | "close_auction" | "after" | "day" | "closed" | "holiday";
export interface Tick { at: number; size: 0 | 1 | 2; side: "up" | "down" | "flat" }
export interface LaneState {
  key: string;
  shares: number;
  /** 이 레인이 지금 돈다(정규장이거나, 장 밖 근무에 실제 체결이 있었다 — 서버 `factory/floor.py`). */
  open: boolean;
  /** 그 시장의 근무 단계(`sessions.phase`). */
  phase?: Phase;
  /** 단일가 매매 중 — 모여 있고 벨트는 멈춘다. */
  auction?: boolean;
  /** 작업자 수(거래량 배수, `factory/pulse.py`). 0 이면 아무도 없다. */
  workers: number;
  /** 사는 쪽이 급함 = 입고 · 파는 쪽이 급함 = 출고(추정). */
  flow: "in" | "out" | "even";
  alarm: boolean;
  /** 실제 체결(오래된 것부터) — 하나가 벨트 위 상자 하나. 없으면 거래량으로 짐작해 흘린다. */
  ticks?: Tick[];
  /** 호가 잔량 → 도크 앞에 줄 선 트럭 수(0~4). */
  queue?: { in: number; out: number } | null;
  /** 상한가 근처면 입고 도크 만차, 하한가 근처면 출고 도크 막힘. */
  near?: "upper" | "lower" | null;
  /** VI 발동 — 비상 정지. */
  vi?: boolean;
  /** 유의사항(투자경고·과열…) — 노란 안전 테이프. */
  warned?: boolean;
  /** 운송사 = 투자자(사무동 게시판): 전 거래일 가장 많이 사들인 쪽(입고 트럭)·팔아 치운 쪽(출고 트럭). 모르면 기본 색. */
  carrierIn?: Carrier | null;
  carrierOut?: Carrier | null;
  /** 빈 자리(아직 산 게 없음) — 랙도 비고 문도 닫혀 있다. */
  vacant?: boolean;
}
export type Carrier = "foreigner" | "institution" | "individual";
export interface WorldState {
  lanes: LaneState[];
  weather: Weather;
  /** 휴장일 — 정문에 진입 금지 표지. */
  holiday?: boolean;
  /** 어느 공장인가 — 외벽 간판(₩·$). */
  site?: "kr" | "us";
  /** 바깥이 밤인가(그 시장 현지 시각). */
  night: boolean;
}

const CITY = "k-city", INDOOR = "k-indoor";
const city = (c: number, r: number) => r * 37 + c;
const indoor = (c: number, r: number) => r * 27 + c;
const frame = (sheet: keyof typeof ATLAS, name: string) => (ATLAS[sheet].frames as readonly string[]).indexOf(name);
const SKY: Record<string, number> = { sun: 0xc6dcec, cloud: 0xa9b4bf, rain: 0x7f8b99, none: 0xb8c6d2, night: 0x2a3350 };

interface Walker {
  sprite: Phaser.GameObjects.Sprite;
  path: Array<{ x: number; y: number; carry: boolean }>;
  at: number;
  speed: number;
  kind: "worker" | "guard";
}
interface LaneObjs {
  box: LaneBox;
  rack: Phaser.GameObjects.Image;
  stock: Phaser.GameObjects.Image[];
  inBelt: Phaser.GameObjects.Sprite[];
  outBelt: Phaser.GameObjects.Sprite[];
  inDoor: Phaser.GameObjects.Image;
  outDoor: Phaser.GameObjects.Image;
  inTruck: Phaser.GameObjects.Image;
  outTruck: Phaser.GameObjects.Image;
  beacon: Phaser.GameObjects.Sprite;
  dim: Phaser.GameObjects.Rectangle;
  walkers: Walker[];
  forklift: Phaser.GameObjects.Sprite;
  parcels: Array<{ img: Phaser.GameObjects.Image; dir: 1 | -1 }>;
  spawnIn: number;
  spawnOut: number;
  /** 아직 벨트에 안 올린 실제 체결 — 한꺼번에 와도 간격을 두고 올린다. */
  pending: Tick[];
  seen: number;
  gap: number;
  queueTruck: Phaser.GameObjects.Sprite;
  tape: Phaser.GameObjects.Graphics;
  state: LaneState | null;
  /** 내 트럭이 대 있는 도크 — 그동안 그 자리의 늘 오던 트럭은 빠져 있다. */
  mine: { buy: number; sell: number };
  /** 벨트에 올린 상자 수 — 여섯마다 트럭이 바뀐다. */
  loads: { in: number; out: number };
}

export class CenterScene extends Phaser.Scene {
  private world: WorldState | null = null;
  private floor: Floor = floorOf(1);
  private built = -1;
  private lanes: LaneObjs[] = [];
  private skyGfx?: Phaser.GameObjects.Graphics;
  private weatherGfx?: Phaser.GameObjects.Graphics;
  private nightRect?: Phaser.GameObjects.Rectangle;
  private guard?: Walker;
  private drops: Array<{ x: number; y: number; v: number }> = [];
  private clouds: Array<{ x: number; y: number; r: number; v: number }> = [];
  private ready = false;
  private mine: Phaser.GameObjects.Image[] = [];
  /** 사무동 관제 화면(벽 큰 화면 + 책상 셋) — 그 공장 시장 지수의 방향. 다 닫히면 꺼진다. */
  private screens: Phaser.GameObjects.Image[] = [];
  private barrier?: Phaser.GameObjects.Image;
  private staff: Phaser.GameObjects.Sprite[] = [];
  /** 사무동 소등 — 다 닫히면 불을 끈다(밤이면 더 어둡게). */
  private officeDim?: Phaser.GameObjects.Rectangle;
  private sign?: Phaser.GameObjects.Image;
  private noEntry?: Phaser.GameObjects.Image;
  /** 아래 차로를 지나가는 트럭 — 장이 붐빌수록 자주. */
  private passers: Array<{ img: Phaser.GameObjects.Sprite; v: number }> = [];
  private passGap = 2;
  // ── 사장(플레이어, `boss.ts`) — 물류센터 화면에서만 켠다(차트 옆 레인 하나짜리에는 없다) ──
  private bossOn = false;
  private boss?: Phaser.GameObjects.Sprite;
  private bossPath: Array<{ x: number; y: number }> = [];
  private bossSpeed = 80;
  private bossFace: Spot["face"] = "down";
  /** 걸어가는 중인 말 거는 자리 · 지금 말을 걸고 있는 자리. */
  private heading: Spot | null = null;
  private talking: Spot | null = null;
  private hover: Spot | null = null;
  private grid?: Grid;
  private spots: Spot[] = [];
  private marker: { x: number; y: number; t: number } | null = null;
  private keys = { x: 0, y: 0 };
  private door?: Phaser.GameObjects.Image;
  /** 경비실 창 안의 경비원(순찰 나가면 빈다). */
  private sentry?: Phaser.GameObjects.Sprite;
  private fx?: Phaser.GameObjects.Graphics;
  private press: { x: number; y: number; drag: boolean } | null = null;

  constructor() { super("center"); }

  preload() {
    for (const [name, a] of Object.entries(ATLAS)) {
      this.load.spritesheet(name, `/sprites/${name}.png`, { frameWidth: a.frameWidth, frameHeight: a.frameHeight });
    }
    this.load.spritesheet(CITY, "/sprites/kenney/city.png", { frameWidth: 16, frameHeight: 16, spacing: 1 });
    this.load.spritesheet(INDOOR, "/sprites/kenney/indoor.png", { frameWidth: 16, frameHeight: 16, spacing: 1 });
  }

  create() {
    const walk = (sheet: "worker" | "guard", pre: string, dir: string) =>
      this.anims.create({ key: `${sheet}-${pre}${dir}`, frameRate: 6, repeat: -1,
        frames: [1, 0, 2, 0].map((k) => ({ key: sheet, frame: frame(sheet, `${pre}${dir}${k}`) })) });
    for (const dir of ["down", "up", "right", "left"]) {
      walk("worker", "", dir); walk("guard", "", dir);
      if (dir !== "up") walk("worker", "carry_", dir);
    }
    // 벨트: 프레임이 늘면 줄이 아래로 간다 — 출고(아래로)는 그대로, 입고(위로)는 거꾸로.
    this.anims.create({ key: "belt-down", frameRate: 8, repeat: -1, frames: [0, 1, 2, 3].map((k) => ({ key: "conveyor", frame: k })) });
    this.anims.create({ key: "belt-up", frameRate: 8, repeat: -1, frames: [3, 2, 1, 0].map((k) => ({ key: "conveyor", frame: k })) });
    this.anims.create({ key: "beacon", frameRate: 8, repeat: -1, frames: [0, 1, 2, 3].map((k) => ({ key: "beacon", frame: k })) });
    for (const k of ["in", "out", "mine"]) {
      this.anims.create({ key: `drive-${k}`, frameRate: 6, repeat: -1,
        frames: [0, 1].map((n) => ({ key: "truck_h", frame: frame("truck_h", `${k}${n}`) })) });
    }
    for (const dir of ["down", "up", "right", "left"]) {
      this.anims.create({ key: `boss-${dir}`, frameRate: 9, repeat: -1,
        frames: [1, 0, 2, 0].map((k) => ({ key: "boss", frame: frame("boss", `${dir}${k}`) })) });
    }
    this.anims.create({ key: "fork", frameRate: 1, repeat: -1, frames: [0, 1].map((k) => ({ key: "forklift_h", frame: k })) });

    // 마우스·손가락: 끌면 화면을 옮기고(폰에서 넓은 센터를 본다), 짧게 누르면 사장이 그곳으로 걸어간다.
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => { this.press = { x: p.x, y: p.y, drag: false }; });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!p.isDown) { this.hoverAt(p.worldX, p.worldY); return; }
      if (this.press && !this.press.drag && Math.hypot(p.x - this.press.x, p.y - this.press.y) < 6) return;
      if (this.press) this.press.drag = true;
      const cam = this.cameras.main;
      cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
      cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
      this.events.emit("camera");
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      const tap = this.press && !this.press.drag;
      this.press = null;
      if (tap && this.bossOn) this.tapAt(p.worldX, p.worldY);
    });
    this.ready = true;
    if (this.world) this.apply(this.world);
  }

  /** 화면이 부른다. 장면이 아직 안 떴으면 들고 있다가 뜨면 그린다. */
  setWorld(state: WorldState) {
    this.world = state;
    if (this.ready) this.apply(state);
  }

  floorPlan(): Floor { return this.floor; }

  /** 내 게임 체결 — 내 색 트럭이 도로에서 후진해 그 레인 도크에 대고(사면 입고, 팔면 출고), 잠시 뒤 떠난다. */
  myTruck(index: number, side: "buy" | "sell") {
    const l = this.lanes[index];
    if (!l) return;
    const bay = side === "buy" ? l.box.inBay : l.box.outBay;
    const t = this.add.image(bay.x, this.floor.H + 4, "truck_v", frame("truck_v", "mine")).setOrigin(0, 0).setDepth(9);
    this.mine.push(t);
    l.mine[side]++;
    if (l.state) this.setLane(l, l.state);
    this.tweens.chain({ targets: t, tweens: [
      { y: bay.y, duration: 1600, ease: "Sine.easeOut" },
      { y: bay.y, duration: 2200 },
      { y: this.floor.H + 4, duration: 1400, ease: "Sine.easeIn" },
    ], onComplete: () => {
      t.destroy();
      this.mine = this.mine.filter((x) => x !== t);
      l.mine[side] = Math.max(0, l.mine[side] - 1);
      if (l.state && this.lanes.includes(l)) this.setLane(l, l.state);
    } });
  }
  /** 고른 레인이 보이게 카메라를 옮긴다(폰). */
  focus(index: number) {
    const l = this.lanes[index];
    if (!l) return;
    const cm = this.cameras.main;
    cm.pan(l.box.x + 3 * T, cm.midPoint.y, 400, "Sine.easeInOut");
  }
  /** 물류센터 화면이 켠다 — 사장이 나타나고 누르면 걷는다. */
  enableBoss() {
    this.bossOn = true;
    if (this.built >= 0 && !this.boss) this.spawnBoss();
  }
  /** 누른 곳(월드 좌표) — 말 거는 자리면 그 앞에 서서 말을 걸고, 아니면 그 자리까지 걷는다. */
  tapAt(x: number, y: number) {
    if (!this.boss || !this.grid) return;
    const spot = spotAt(this.spots, x, y, (i) => !!this.lanes[i]?.queueTruck.visible);
    this.hush();
    if (spot) this.walk(spot.stand, spot);
    else this.walk({ x, y }, null);
  }
  /** 이름으로 가기(검사·도크 목록) — 레인 번호와 자리 종류. */
  goTo(kind: Spot["kind"], lane?: number) {
    const spot = this.spots.find((s) => s.kind === kind && (lane === undefined || s.lane === lane));
    if (!spot || !this.boss) return false;
    this.hush();
    return this.walk(spot.stand, spot);
  }
  /** 방향키(화면이 캔버스 초점일 때만 넘긴다). */
  setKeys(x: number, y: number) {
    this.keys = { x, y };
    if (x || y) { this.bossPath = []; this.heading = null; this.marker = null; this.hush(); }
  }
  /** Enter — 바로 앞(24px 안)의 말 거는 자리에서 말을 건다. */
  interactNearest() {
    const b = this.boss;
    if (!b) return false;
    const near = this.spots
      .filter((s) => s.kind !== "queue" || this.lanes[s.lane!]?.queueTruck.visible)
      .map((s) => ({ s, d: Math.hypot(s.stand.x - b.x, s.stand.y - b.y) }))
      .sort((a, c) => a.d - c.d)[0];
    if (!near || near.d > 24) return false;
    this.hush();
    return this.walk(near.s.stand, near.s);
  }
  /** 말을 끝낸다(화면의 ✕·Esc, 또는 다시 걸을 때). */
  hush() {
    if (this.talking) { this.talking = null; this.events.emit("hush"); }
  }

  /** 검사용 — 말 거는 자리 가운데(누를 곳)와, 지금 자리에서 못 가는 자리 목록(있으면 안 된다). */
  spotCenter(kind: Spot["kind"], lane?: number) {
    const sp = this.spots.find((x) => x.kind === kind && (lane === undefined || x.lane === lane));
    if (!sp) return null;
    const [x, y, w, h] = sp.rects[0];
    return { x: x + w / 2, y: y + h / 2 };
  }
  unreachable(): string[] {
    const b = this.boss;
    if (!b || !this.grid) return ["사장 없음"];
    return this.spots.filter((sp) => !walkable(this.grid!, sp.stand.x, sp.stand.y) || !findPath(this.grid!, { x: b.x, y: b.y }, sp.stand))
      .map((sp) => `${sp.kind}${sp.lane ?? ""}`);
  }

  private spawnBoss() {
    const at = this.boss ? { x: this.boss.x, y: this.boss.y } : START;
    const ok = this.grid && walkable(this.grid, at.x, at.y) ? at : START;
    this.boss = this.add.sprite(ok.x, ok.y, "boss", frame("boss", "down0")).setOrigin(0.5, 1).setDepth(10.5);
    this.fx = this.add.graphics().setDepth(31);
  }
  private walk(to: { x: number; y: number }, spot: Spot | null): boolean {
    const b = this.boss!;
    const path = findPath(this.grid!, { x: b.x, y: b.y }, to);
    if (!path) return false;
    this.bossPath = path;
    this.heading = spot;
    this.marker = spot ? null : { x: path.length ? path[path.length - 1].x : b.x, y: path.length ? path[path.length - 1].y : b.y, t: 0 };
    // 멀면 빨리 — 어디든 3~4초 안에 닿게(걷기가 목적이 되지 않게).
    let len = 0, px = b.x, py = b.y;
    for (const q of path) { len += Math.hypot(q.x - px, q.y - py); px = q.x; py = q.y; }
    this.bossSpeed = Math.max(70, Math.min(160, len / 3.5));
    if (!path.length) this.arrive();
    return true;
  }
  private arrive() {
    const b = this.boss!;
    b.anims.stop();
    const spot = this.heading;
    this.heading = null;
    this.marker = null;
    if (spot) {
      this.bossFace = spot.face;
      this.talking = spot;
      this.events.emit("talk", { kind: spot.kind, lane: spot.lane ?? null, y: b.y });
    }
    b.setFrame(frame("boss", `${this.bossFace}0`));
  }
  private hoverAt(x: number, y: number) {
    if (!this.bossOn) return;
    const s = spotAt(this.spots, x, y, (i) => !!this.lanes[i]?.queueTruck.visible);
    this.hover = s;
    this.game.canvas.style.cursor = s ? "pointer" : "";
  }
  private moveBoss(dt: number) {
    const b = this.boss;
    if (!b || !this.grid) return;
    let dx = 0, dy = 0, moving = false;
    if (this.keys.x || this.keys.y) {
      const v = 80 * dt, n = Math.hypot(this.keys.x, this.keys.y);
      const nx = b.x + (this.keys.x / n) * v, ny = b.y + (this.keys.y / n) * v;
      if (walkable(this.grid, nx, b.y)) { dx = nx - b.x; b.x = nx; }
      if (walkable(this.grid, b.x, ny)) { dy = ny - b.y; b.y = ny; }
      dx = this.keys.x; dy = this.keys.y;
      moving = true;
    } else if (this.bossPath.length) {
      const q = this.bossPath[0];
      const ddx = q.x - b.x, ddy = q.y - b.y, d = Math.hypot(ddx, ddy);
      const v = this.bossSpeed * dt;
      if (d <= v) { b.setPosition(q.x, q.y); this.bossPath.shift(); }
      else b.setPosition(b.x + (ddx / d) * v, b.y + (ddy / d) * v);
      dx = ddx; dy = ddy; moving = true;
      if (!this.bossPath.length) { this.arrive(); moving = false; }
    }
    if (moving) {
      this.bossFace = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      b.play(`boss-${this.bossFace}`, true);
      b.anims.timeScale = this.keys.x || this.keys.y ? 1 : this.bossSpeed / 80;
      this.follow(b);
    } else if (b.anims.isPlaying) {
      b.anims.stop();
      b.setFrame(frame("boss", `${this.bossFace}0`));
    }
    // 사무동 출입문 — 사장이 지날 때만 열린다.
    const near = Math.abs(b.x - (PERSON_DOOR.x + 8)) < 14 && b.y > PERSON_DOOR.y - 14 && b.y < PERSON_DOOR.y + 2 * T + 14;
    this.door?.setFrame(frame("pdoor", near ? "open" : "shut"));
  }
  /** 폰처럼 센터가 다 안 들어가면 걷는 사장을 따라 화면을 민다(끄는 중이면 안 민다). */
  private follow(b: Phaser.GameObjects.Sprite) {
    if (this.press?.drag) return;
    const cm = this.cameras.main, v = cm.worldView;
    const mx = v.width * 0.22, my = v.height * 0.22;
    if (b.x < v.x + mx) cm.scrollX -= Math.min(4, (v.x + mx - b.x) * 0.12);
    else if (b.x > v.right - mx) cm.scrollX += Math.min(4, (b.x - (v.right - mx)) * 0.12);
    if (b.y - 8 < v.y + my) cm.scrollY -= Math.min(4, (v.y + my - b.y + 8) * 0.12);
    else if (b.y > v.bottom - my) cm.scrollY += Math.min(4, (b.y - (v.bottom - my)) * 0.12);
  }
  /** 캔버스 위 표시(밤 그늘 위) — 사장 머리 위 ▼, 누른 자리 표식, 말 거는 자리 모서리. */
  private drawFx(t: number) {
    const g = this.fx, b = this.boss;
    if (!g || !b) return;
    g.clear();
    const px = (x: number, y: number, w: number, h: number, c: number, a = 1) => g.fillStyle(c, a).fillRect(Math.round(x), Math.round(y), w, h);
    // ▼ 머리 위(살짝 오르내린다) — 작업자 사이에서 사장을 바로 찾게
    const bob = Math.floor(t * 2.5) % 2;
    const hx = Math.round(b.x) - 3, hy = Math.round(b.y) - 21 - bob;
    px(hx - 1, hy - 1, 9, 5, 0x33302e);
    px(hx, hy, 7, 1, 0xe0b23a); px(hx + 1, hy + 1, 5, 1, 0xe0b23a); px(hx + 2, hy + 2, 3, 1, 0xe0b23a); px(hx + 3, hy + 3, 1, 1, 0xe0b23a);
    px(hx, hy, 3, 1, 0xfff4c9);
    // 누른 자리 — 작은 마름모가 줄어든다
    if (this.marker) {
      this.marker.t += 1 / 60;
      const k = Math.max(0, 3 - Math.floor(this.marker.t * 8) % 4);
      const mx = Math.round(this.marker.x), my = Math.round(this.marker.y);
      px(mx - k - 2, my, 2, 1, 0xfff4c9); px(mx + k + 1, my, 2, 1, 0xfff4c9);
      px(mx, my - Math.ceil(k / 2) - 1, 1, 1, 0xfff4c9); px(mx, my + Math.ceil(k / 2) + 1, 1, 1, 0xfff4c9);
    }
    // 말 거는 자리 — 모서리 넷(가리키는 중·걸어가는 중·말하는 중)
    const spot = this.talking ?? this.heading ?? this.hover;
    if (spot) {
      const [x, y, w, h] = spot.rects[0];
      const blink = this.talking ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(t * 4));
      const c = 0xfff4c9, L = 5;
      for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w - 1, y, -1, 1], [x, y + h - 1, 1, -1], [x + w - 1, y + h - 1, -1, -1]] as const) {
        px(sx > 0 ? cx : cx - L + 1, cy, L, 1, c, blink);
        px(cx, sy > 0 ? cy : cy - L + 1, 1, L, c, blink);
      }
    }
  }

  /** 검사용 — 레인마다 지금 그린 것(셔터·사람·트럭·경광등). */
  snapshot() {
    const b = this.boss;
    return { boss: b ? { x: Math.round(b.x), y: Math.round(b.y), walking: this.bossPath.length > 0, face: this.bossFace,
                         talking: this.talking ? { kind: this.talking.kind, lane: this.talking.lane ?? null } : null,
                         door: this.door?.frame.name } : null,
             guard: !!this.guard?.sprite.visible, mine: this.mine.length, passers: this.passers.length,
             screen: this.screens[0]?.frame.name, staff: this.staff.filter((p) => String(p.frame.name) !== String(frame("clerk", "empty"))).length, barrier: this.barrier?.frame.name, sign: this.sign?.frame.name, holiday: !!this.noEntry?.visible, weather: this.world?.weather ?? null, night: !!this.world?.night,
             lanes: this.lanes.map((l) => ({ open: l.inDoor.frame.name === "2" || l.inDoor.frame.name === 2 as unknown,
      workers: l.walkers.length, inTruck: l.inTruck.visible, outTruck: l.outTruck.visible,
      carriers: [l.inTruck.frame.name, l.outTruck.frame.name], beacon: l.beacon.visible,
      boxes: l.stock.length, parcels: l.parcels.length, door: [l.inDoor.frame.name, l.outDoor.frame.name],
      queueTruck: l.queueTruck.visible, night: !!this.world?.night, tape: l.tape.visible, belts: [l.inBelt[0].anims.isPlaying, l.outBelt[0].anims.isPlaying],
      inbound: l.parcels.filter((p) => p.dir < 0).length, outbound: l.parcels.filter((p) => p.dir > 0).length,
      state: l.state })) };
  }

  private apply(state: WorldState) {
    const n = Math.max(1, state.lanes.length);
    if (n !== this.built) this.build(n);
    this.lanes.forEach((l, i) => this.setLane(l, state.lanes[i] ?? { key: "vacant", shares: 0, open: false, workers: 0, flow: "even", alarm: false, vacant: true }));
    const quiet = state.lanes.every((l) => !l.open && !l.auction);
    this.setGuard(quiet);
    const mood = quiet ? "off" : state.weather === "sun" ? "up" : state.weather === "rain" ? "down" : "flat";
    for (const s of this.screens) s.setFrame(frame("desk_pc", mood));
    this.barrier?.setFrame(frame("barrier", quiet ? "down" : "up"));
    this.staff.forEach((p, k) => p.setFrame(frame("clerk", quiet ? "empty" : "abc"[k])));
    this.sign?.setFrame(state.site === "us" ? 1 : 0);
    this.noEntry?.setVisible(!!state.holiday);
    this.officeDim?.setFillStyle(0x0b1026, quiet ? (state.night ? 0.5 : 0.28) : 0);
  }

  // ── 고정된 것: 레인 수가 바뀔 때만 ──────────────────────────────────────────
  private build(n: number) {
    this.built = n;
    this.floor = floorOf(n);
    const F = this.floor;
    this.children.removeAll(true);
    this.lanes = [];
    this.mine = [];
    this.cameras.main.setBounds(0, 0, F.W, F.H);

    const rt = this.add.renderTexture(0, 0, F.W, F.H).setOrigin(0, 0).setDepth(0);
    const stamp = (key: string, f: number, x: number, y: number) => rt.drawFrame(key, f, x, y);
    const cols = F.W / T;
    // 마당·도로 — Kenney 아스팔트
    for (let r = ROW.yard; r < ROW.total; r++) for (let c = 0; c < cols; c++) stamp(CITY, city(11, 19), c * T, r * T);
    // 창고 바닥 — 2×2칸 판, 줄눈
    for (let r = 1; r < ROW.facade; r++) for (let c = 0; c < cols; c++) {
      const kind = c % 2 && r % 2 ? "rb" : c % 2 ? "r" : r % 2 ? "b" : "plain";
      stamp("floor", frame("floor", kind), c * T, r * T);
    }
    // 레인 사이 노란 안전선(랙 앞 보행로는 건너뛴다)
    for (const l of F.lanes) for (let r = 1; r < ROW.facade; r++) if (r !== ROW.beltTop - 1) stamp("floor", frame("floor", "line"), l.x, r * T);
    // 북쪽 벽머리(창 한 줄)
    const g = this.add.graphics();
    // 랙 앞 보행로 — 초록 테두리 + 흰 발자국 점선(사람이 다니는 길). 레인 사이를 건너는 유일한 가로 길이다.
    {
      const y0 = (ROW.beltTop - 1) * T, x0 = F.office.w;
      g.fillStyle(0x307e4d).fillRect(x0, y0 + 1, F.W - x0, 2).fillRect(x0, y0 + T - 3, F.W - x0, 2);
      g.fillStyle(0xdee2e9, 0.55);
      for (let x = x0 + 6; x < F.W - 4; x += 12) g.fillRect(x, y0 + 7, 4, 2);
      rt.draw(g); g.clear();
    }
    g.fillStyle(0x4f4f4f).fillRect(0, 0, F.W, 4);
    rt.draw(g); g.clear();
    for (let c = 0; c < cols; c++) stamp("backwall", 0, c * T, 4);
    // 남쪽 외벽 앞면(문 자리는 화면이 문을 얹는다)
    for (let c = 0; c < cols; c++) stamp("wall", frame("wall", c === 2 ? "sign" : "panel"), c * T, ROW.facade * T);
    // 사무동 — 칸막이벽(문 하나), 사무실·휴게실 가구(Kenney 실내)
    const ox = F.office.w;
    g.fillStyle(0x4f4f4f).fillRect(ox - 4, T, 4, 5 * T).fillRect(ox - 4, 7 * T, 4, 3 * T);   // 6행에 문
    g.fillStyle(0x4f4f4f).fillRect(0, 5 * T + 4, ox - 4 - 2 * T, 4);                          // 사무실 | 휴게실
    rt.draw(g); g.clear();
    const put = (c: number, r: number, x: number, y: number) => stamp(INDOOR, indoor(c, r), x * T, y * T);
    // 관제실: 벽 큰 화면·책상 셋·요원 의자는 움직이는 것(지수 방향·퇴근)이라 아래에서 따로 얹는다. 여기는 화분만.
    put(16, 0, 6.6, 1.2); put(17, 0, 0.2, 1.2);               // 화분
    stamp("breakroom", 0, 0, 5 * T + 8);                       // 휴게실(조리대·냉장고·탁자·자판기·정수기) — 직접 그린 한 장
    // 마당: 주차 칸 선·도로 가운데 점선·보도 턱
    g.fillStyle(0xdee2e9);
    for (let c = 0; c <= 4; c++) g.fillRect(c * T + 4, (ROW.yard + 1) * T, 1, 3 * T);
    for (let x = 0; x < F.W; x += 24) g.fillRect(x, (ROW.road + 2.5) * T - 1, 12, 2);   // 가운데 점선 — 위 차로 = 대기, 아래 = 지나가는 차
    g.fillStyle(0xa6a9ae).fillRect(0, ROW.road * T - 3, F.W, 3);
    g.fillStyle(0x404040).fillRect(F.gate.x, ROW.road * T - 3, 3 * T, 3);       // 정문(턱이 끊긴 곳)
    rt.draw(g); g.destroy();
    // 사무동 주차(Kenney 세로 승용차 2대) + 경비실
    for (const [cx, c0] of [[0.5, 31], [2.5, 33]] as const) {
      for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) stamp(CITY, city(c0 + dx - (c0 === 33 ? 0 : 0), 18 + dy), (cx + dx) * T, (ROW.yard + 1 + dy) * T);
    }
    stamp("booth", 0, 6.2 * T, (ROW.yard + 2.8) * T);         // 경비실(사람이 들어가는 크기)
    this.grid = walkGrid(F);
    this.spots = spotsOf(F);

    // ── 움직이는 것 ──
    this.skyGfx = this.add.graphics().setDepth(1);
    this.screens = [
      this.add.image(2 * T, 1.05 * T, "wallscreen", 3).setOrigin(0, 0).setDepth(2),
      ...[0.75, 3, 5.25].map((x) => this.add.image(x * T, 2.3 * T, "desk_pc", 3).setOrigin(0, 0).setDepth(2)),
    ];
    // 관제 요원 — 사무용 의자에 앉아 화면을 본다(뒷모습, 셔츠 차림). 장이 다 닫히면 퇴근해 빈 의자만.
    this.staff = [1.25, 3.5, 5.75].map((x) => this.add.sprite(x * T + 8, 4.7 * T, "clerk", frame("clerk", "empty")).setOrigin(0.5, 1).setDepth(3));
    this.sign = this.add.image(1.5 * T, ROW.facade * T + 8, "sign", 0).setOrigin(0, 0).setDepth(5);
    this.noEntry = this.add.image(F.gate.x + 1.5 * T, ROW.road * T - 6, "noentry", 0).setOrigin(0.5, 1).setDepth(12).setVisible(false);
    this.officeDim = this.add.rectangle(0, T, F.office.w, (ROW.facade - 1) * T, 0x0b1026, 0).setOrigin(0, 0).setDepth(20);
    this.barrier = this.add.image(F.gate.x, ROW.road * T - 15, "barrier", 0).setOrigin(0, 0).setDepth(5);
    this.door = this.add.image(PERSON_DOOR.x, PERSON_DOOR.y, "pdoor", 0).setOrigin(0, 0).setDepth(5);
    // 경비실 창(경비실 그림의 (6,15)~(16,22)) 안에 경비원 머리만 — 순찰 중이면 빈다.
    this.sentry = this.add.sprite(6.2 * T + 6 - 3, (ROW.yard + 2.8) * T + 15 - 1, "guard", frame("guard", "down0"))
      .setOrigin(0, 0).setCrop(3, 1, 10, 7).setDepth(1);
    this.passers = [];
    this.passGap = 2;
    for (const box of F.lanes) this.lanes.push(this.makeLane(box));
    this.weatherGfx = this.add.graphics().setDepth(30);
    // 밤은 바깥(외벽부터 마당·도로)만 어둡다 — 안은 레인마다 불이 켜졌는지(`dim`)로 따로 정한다.
    this.nightRect = this.add.rectangle(0, ROW.facade * T, F.W, F.H - ROW.facade * T, 0x0b1026, 0).setOrigin(0, 0).setDepth(29);
    const gw = this.add.sprite(F.W / 2, (ROW.yard + 0.6) * T, "guard", frame("guard", "right0")).setOrigin(0.5, 1).setDepth(12).setVisible(false);
    this.guard = { sprite: gw, kind: "guard", at: 0, speed: 14,
      path: [{ x: 6 * T, y: (ROW.yard + 0.9) * T, carry: false }, { x: F.W - T, y: (ROW.yard + 0.9) * T, carry: false }] };
    this.drops = Array.from({ length: Math.round(F.W / 4) }, () => ({ x: Math.random() * F.W, y: F.yard.y + Math.random() * (F.H - F.yard.y), v: 140 + Math.random() * 60 }));
    this.clouds = Array.from({ length: 4 }, (_, i) => ({ x: (i / 4) * F.W, y: F.yard.y + 20 + (i % 2) * 40, r: 40 + i * 9, v: 4 + i }));
    const old = this.boss;
    this.boss = undefined;
    if (this.bossOn) {
      this.spawnBoss();
      if (old) this.boss!.setPosition(old.x, old.y);
      if (!walkable(this.grid, this.boss!.x, this.boss!.y)) this.boss!.setPosition(START.x, START.y);
    }
    this.bossPath = []; this.heading = null; this.hover = null; this.marker = null;
    if (this.talking) this.hush();
    this.events.emit("built", F);
  }

  private makeLane(box: LaneBox): LaneObjs {
    const rack = this.add.image(box.rack.x, box.rack.y, "rack", 0).setOrigin(0, 0).setDepth(3);
    const belt = (x: number) => Array.from({ length: ROW.facade - ROW.beltTop }, (_, k) =>
      this.add.sprite(x - 8, (ROW.beltTop + k) * T, "conveyor", 0).setOrigin(0, 0).setDepth(2));
    const door = (p: { x: number; y: number }) => this.add.image(p.x, p.y, "dock", 0).setOrigin(0, 0).setDepth(6);
    const truck = (p: { x: number; y: number }, liv: string) =>
      this.add.image(p.x, p.y, "truck_v", frame("truck_v", liv)).setOrigin(0, 0).setDepth(7).setVisible(false);
    // 지게차는 레인 오른쪽 통로(출고 벨트와 다음 레인 사이)를 세로로 오간다 — 벨트를 넘어 다니지 않게.
    const fork = this.add.sprite(box.x + 5.5 * T, (ROW.beltTop + 2) * T, "forklift_v", 0).setOrigin(0.5, 1).setDepth(11).setVisible(false);
    return {
      box, rack, stock: [],
      inBelt: belt(box.inBelt.x), outBelt: belt(box.outBelt.x),
      inDoor: door(box.inDoor), outDoor: door(box.outDoor),
      inTruck: truck(box.inBay, "in"), outTruck: truck(box.outBay, "out"),
      beacon: this.add.sprite(box.rack.x + 44, box.rack.y - 2, "beacon", 0).setOrigin(0.5, 1).setDepth(5).setVisible(false),
      dim: this.add.rectangle(box.x, T, 6 * T, (ROW.facade - 1) * T, 0x0b1026, 0).setOrigin(0, 0).setDepth(20),
      walkers: [], forklift: fork, parcels: [], spawnIn: 0, spawnOut: 0, pending: [], seen: 0, gap: 0,
      queueTruck: this.add.sprite(box.x + 4, (ROW.road + 0.1) * T, "truck_h", 0).setOrigin(0, 0).setDepth(8).setVisible(false),
      tape: this.tapeOf(box),
      state: null, mine: { buy: 0, sell: 0 }, loads: { in: 0, out: 0 },
    };
  }

  private setLane(l: LaneObjs, s: LaneState) {
    const prev = l.state;
    l.state = s;
    // 랙의 상자 — 그림과 문장이 같은 단위(`crates`): 꽉 찬 상자 + 덜 찬 상자 하나(작은 상자).
    if (!prev || prev.shares !== s.shares) {
      l.stock.forEach((b) => b.destroy());
      l.stock = [];
      const { full, part } = crates(s.shares);
      const slots: Array<{ x: number; y: number }> = [];
      for (const beam of [40, 26, 12]) for (const sx of [3, 12, 26, 35]) slots.push({ x: l.box.rack.x + sx, y: l.box.rack.y + beam });
      for (let k = 0; k < full && k < slots.length; k++) l.stock.push(this.add.image(slots[k].x, slots[k].y, "box", 1).setOrigin(0.25, 1).setDepth(4));
      if (part > 0 && full < slots.length) l.stock.push(this.add.image(slots[full].x, slots[full].y, "box", 0).setOrigin(0.25, 1).setDepth(4));
    }
    const run = s.open && !s.vacant;
    const auction = !!s.auction && !s.vacant;
    // 벨트: 돌면 흐른다. 단일가·VI·만차 쪽은 멈춘다(주문은 쌓이는데 체결이 안 되는 것과 같은 모습).
    const inMove = run && !auction && !s.vi && s.near !== "upper";
    const outMove = run && !auction && !s.vi && s.near !== "lower";
    for (const b of l.inBelt) inMove ? b.play("belt-up", true) : b.stop();
    for (const b of l.outBelt) outMove ? b.play("belt-down", true) : b.stop();
    // 셔터: 돌면 열림, 단일가면 반, 만차·막힘 쪽도 반, 닫히면 닫힘.
    const door = (moving: boolean) => (moving ? 2 : (run || auction) ? 1 : 0);
    l.inDoor.setFrame(door(inMove));
    l.outDoor.setFrame(door(outMove));
    // 댄 트럭: 입고 쪽은 사는 쪽이 급하거나 고른 때, 출고 쪽은 파는 쪽이 급하거나 고른 때. 만차면 입고 트럭이 대기.
    l.inTruck.setFrame(frame("truck_v", s.carrierIn ?? "in"));
    l.outTruck.setFrame(frame("truck_v", s.carrierOut ?? "out"));
    this.park(l.inTruck, !l.mine.buy && (run || auction) && (s.flow !== "out" || s.near === "upper"), l.box.inBay.y);
    this.park(l.outTruck, !l.mine.sell && (run || auction) && (s.flow !== "in" || s.near === "lower"), l.box.outBay.y);
    // 도로에 줄 선 트럭 — 호가 잔량이 두터운 쪽(2대 이상일 때 한 대를 세운다).
    const q = s.queue;
    const waitIn = !!q && (run || auction) && q.in >= 2 && q.in >= q.out;
    const waitOut = !!q && (run || auction) && q.out >= 2 && q.out > q.in;
    l.queueTruck.setVisible(waitIn || waitOut);
    if (waitIn || waitOut) l.queueTruck.setFrame(frame("truck_h", waitIn ? "in0" : "out0"));
    const alarm = (run && s.alarm) || !!s.vi;
    l.beacon.setVisible(alarm);
    if (alarm) l.beacon.play("beacon", true);
    l.tape.setVisible(!!s.warned);
    l.dim.setFillStyle(0x0b1026, run || auction ? 0 : this.world?.night ? 0.5 : 0.28);
    // 새 체결을 대기열로(처음 받은 묶음은 마지막 몇 개만 — 지난 체결을 한꺼번에 쏟지 않게).
    const fresh = (s.ticks ?? []).filter((t) => t.at > l.seen);
    if (fresh.length) {
      l.pending.push(...(l.seen === 0 ? fresh.slice(-4) : fresh));
      l.seen = fresh[fresh.length - 1].at;
      if (l.pending.length > 12) l.pending.splice(0, l.pending.length - 12);
    }
    // 사람: 정규장은 거래량만큼, 장 밖 근무는 소수(최대 2), 단일가는 모여 선다(조회·마감 종).
    const extended = s.phase === "pre" || s.phase === "after" || s.phase === "day";
    const want = auction ? 3 : run ? (extended ? Math.min(2, Math.max(1, s.workers)) : Math.max(1, s.workers)) : 0;
    const mode = auction ? "assembly" : "work";
    if (l.walkers.length && (l.walkers[0] as Walker & { mode?: string }).mode !== mode) {
      l.walkers.forEach((w) => w.sprite.destroy());
      l.walkers = [];
    }
    while (l.walkers.length > want) l.walkers.pop()!.sprite.destroy();
    while (l.walkers.length < want) {
      const k = l.walkers.length;
      let path: Walker["path"];
      if (auction) {
        // 조회: 랙 앞에 한 줄로 서서 제자리(경로 = 그 자리 두 점, 아주 조금 움직인다)
        const at = { x: l.box.rack.x + 8 + k * 14, y: l.box.rack.y + 56, carry: false };
        path = [at, { ...at, x: at.x + 1 }];
      } else {
        const inbound = k % 2 === 0;
        const belt = inbound ? l.box.inBelt : l.box.outBelt;
        const side = inbound ? 12 : -12;
        const rackFront = { x: l.box.rack.x + 10 + (k % 3) * 14, y: l.box.rack.y + 52 };
        const beltTop = { x: belt.x + side, y: belt.top + 10 + (k >> 1) * 12 };
        path = inbound
          ? [{ ...beltTop, carry: false }, { ...rackFront, carry: true }]
          : [{ ...rackFront, carry: false }, { ...beltTop, carry: true }];
      }
      const sprite = this.add.sprite(path[0].x, path[0].y, "worker", 0).setOrigin(0.5, 1).setDepth(10);
      const w: Walker & { mode?: string } = { sprite, path, at: 0, speed: auction ? 2 : 16 + (k % 3) * 3, kind: "worker" };
      w.mode = mode;
      l.walkers.push(w);
    }
    l.forklift.setVisible(run && !auction && !extended && s.workers >= 3);
  }

  /** 댄 트럭 — 나타나고 사라지는 대신 도로에서 후진해 들어오고, 떠날 때는 도로로 빠진다. */
  private park(img: Phaser.GameObjects.Image, want: boolean, bayY: number) {
    if (img.getData("want") === want) return;
    img.setData("want", want);
    this.tweens.killTweensOf(img);
    const away = this.floor.H + 4;
    if (want) {
      if (!img.visible) img.setY(away).setVisible(true);
      this.tweens.add({ targets: img, y: bayY, duration: 1500 * Math.max(0.2, (img.y - bayY) / (away - bayY)), ease: "Sine.easeOut" });
    } else if (img.visible) {
      this.tweens.add({ targets: img, y: away, duration: 1300, ease: "Sine.easeIn", onComplete: () => img.setVisible(false) });
    }
  }
  /** 짐을 다 부렸으면(상자 여섯) 그 트럭은 떠나고 다음 트럭이 들어온다. */
  private swapTruck(img: Phaser.GameObjects.Image, bayY: number) {
    if (!img.visible || !img.getData("want") || this.tweens.isTweening(img)) return;
    const away = this.floor.H + 4;
    this.tweens.chain({ targets: img, tweens: [
      { y: away, duration: 1300, ease: "Sine.easeIn" },
      { y: bayY, duration: 1500, ease: "Sine.easeOut", delay: 400 },
    ] });
  }

  /** 유의사항 테이프 — 레인 입구 바닥에 노랑·검정 사선. */
  private tapeOf(box: LaneBox): Phaser.GameObjects.Graphics {
    const g = this.add.graphics().setDepth(2).setVisible(false);
    const y = (ROW.facade - 1) * T + 10, x0 = box.x + 4, w = 6 * T - 8;
    g.fillStyle(0xe0b23a).fillRect(x0, y, w, 4);
    g.fillStyle(0x33302e);
    for (let x = x0; x < x0 + w; x += 6) g.fillRect(x, y, 3, 4);
    return g;
  }

  private setGuard(allClosed: boolean) {
    if (this.guard) this.guard.sprite.setVisible(allClosed);
    this.sentry?.setVisible(!allClosed);
  }

  private lastView = "";
  update(_time: number, deltaMs: number) {
    // 카메라가 움직였으면(끌기·맞추기) 화면 이름표가 따라오게 알린다 — worldView 는 그린 뒤에야 맞는 값이 된다.
    const v = this.cameras.main.worldView;
    const sig = `${Math.round(v.x)},${Math.round(v.y)},${this.cameras.main.zoom}`;
    if (sig !== this.lastView) { this.lastView = sig; this.events.emit("camera"); }
    if (!this.world || this.built < 0) return;
    const dt = Math.min(0.1, deltaMs / 1000);
    const t = this.time.now / 1000;
    for (const l of this.lanes) {
      for (const w of l.walkers) this.step(w, dt);
      this.parcels(l, dt);
      if (l.forklift.visible) {
        // 내려갈 때(포크가 앞) 짐을 들고 도크 쪽으로, 올라올 때는 빈 포크로 후진. 끝에서 잠깐 멈춘다.
        const top = (ROW.beltTop + 2.2) * T, bottom = (ROW.facade - 0.3) * T;
        const p = (t * 0.1 + l.box.i * 0.37) % 2;
        const ease = (u: number) => Math.min(1, Math.max(0, (u - 0.1) / 0.8));
        const f = p < 1 ? ease(p) : 1 - ease(p - 1);
        l.forklift.setPosition(l.box.x + 5.5 * T, Math.round(top + f * (bottom - top))).setFrame(p < 1 ? 1 : 0);
      }
    }
    if (this.guard?.sprite.visible) this.step(this.guard, dt);
    this.traffic(dt);
    this.drawWeather(dt);
    this.moveBoss(dt);
    this.drawFx(t);
  }

  /** 아래 차로를 지나가는 트럭. 돌고 있는 레인의 작업자 수만큼 잦아지고, 다 닫히면 가끔 한 대. */
  private traffic(dt: number) {
    const F = this.floor;
    for (const p of [...this.passers]) {
      p.img.x += p.v * dt;
      if (p.img.x > F.W + 4) { p.img.destroy(); this.passers.splice(this.passers.indexOf(p), 1); }
    }
    const busy = this.lanes.reduce((n, l) => n + (l.state?.open && !l.state.vacant ? Math.max(1, l.state.workers) : 0), 0);
    this.passGap -= dt * (0.15 + busy * 0.12);
    if (this.passGap > 0) return;
    this.passGap = 1 + Math.random();
    const last = this.passers[this.passers.length - 1];
    if (last && last.img.x < 40) return;                       // 앞차와 붙지 않게
    const kind = Math.random() < 0.5 ? "in" : "out";
    const img = this.add.sprite(-90, (ROW.road + 2.55) * T, "truck_h", frame("truck_h", `${kind}0`)).setOrigin(0, 0).setDepth(8);
    img.play(`drive-${kind}`);
    this.passers.push({ img, v: 38 + Math.random() * 10 });
  }

  /** 사람 한 명을 다음 점으로. 닿으면 다음 점(왕복). 방향에 맞는 걷기 그림. */
  private step(w: Walker, dt: number) {
    const next = w.path[(w.at + 1) % w.path.length];
    const s = w.sprite;
    const dx = next.x - s.x, dy = next.y - s.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) { w.at = (w.at + 1) % w.path.length; return; }
    const v = Math.min(d, w.speed * dt);
    s.setPosition(s.x + (dx / d) * v, s.y + (dy / d) * v);
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    const carry = w.kind === "worker" && next.carry && dir !== "up" ? "carry_" : "";
    s.play(`${w.kind}-${carry}${dir}`, true);
  }

  /** 벨트 위 상자 — 입고는 아래(문)에서 위(랙)로, 출고는 위에서 아래(문)로. 흐름 쪽이 더 자주. */
  private parcels(l: LaneObjs, dt: number) {
    const s = l.state;
    const run = !!s && s.open && !s.vacant;
    const speed = 22;
    for (const p of [...l.parcels]) {
      p.img.y += p.dir * speed * dt;
      const belt = p.dir < 0 ? l.box.inBelt : l.box.outBelt;
      if ((p.dir < 0 && p.img.y < belt.top + 6) || (p.dir > 0 && p.img.y > belt.bottom + 2)) {
        p.img.destroy();
        l.parcels.splice(l.parcels.indexOf(p), 1);
      }
    }
    if (!run || !s || s.auction || s.vi) return;
    const put = (dir: 1 | -1, size: number) => {
      if ((dir < 0 && s.near === "upper") || (dir > 0 && s.near === "lower")) return;     // 만차·막힌 쪽은 안 흐른다
      const belt = dir < 0 ? l.box.inBelt : l.box.outBelt;
      l.parcels.push({ dir, img: this.add.image(belt.x, dir < 0 ? belt.bottom : belt.top + 8, "box", size).setOrigin(0.5, 1).setDepth(3) });
      if (++l.loads[dir < 0 ? "in" : "out"] % 6 === 0) {
        if (dir < 0) this.swapTruck(l.inTruck, l.box.inBay.y); else this.swapTruck(l.outTruck, l.box.outBay.y);
      }
    };
    // 실제 체결이 있으면 그것만 흘린다 — 오름 체결은 입고, 내림 체결은 출고(추정), 같은 값은 번갈아.
    if (s.ticks && s.ticks.length) {
      l.gap -= dt;
      if (l.gap <= 0 && l.pending.length) {
        const t = l.pending.shift()!;
        put(t.side === "up" ? -1 : t.side === "down" ? 1 : (l.spawnIn++ % 2 ? 1 : -1), t.size);
        l.gap = 0.45;
      }
      return;
    }
    // 체결을 못 받았으면 거래량(작업자)과 입출고 쏠림으로 짐작해 흘린다.
    const busy = 0.25 + s.workers * 0.12;
    l.spawnIn += busy * (s.flow === "in" ? 1.6 : s.flow === "out" ? 0.4 : 1) * dt;
    l.spawnOut += busy * (s.flow === "out" ? 1.6 : s.flow === "in" ? 0.4 : 1) * dt;
    const size = () => (Math.random() < 0.2 ? 2 : Math.random() < 0.5 ? 1 : 0);
    if (l.spawnIn >= 1) { l.spawnIn -= 1; put(-1, size()); }
    if (l.spawnOut >= 1) { l.spawnOut -= 1; put(1, size()); }
  }

  /** 날씨 = 시장 지수(바깥). 마당·도로에만 내린다(지붕 아래는 안 젖는다). 열린 도크 문 틈으로 바깥 빛이 든다. */
  private drawWeather(dt: number) {
    const F = this.floor;
    const w = this.world!;
    const sky = w.night ? SKY.night : SKY[w.weather ?? "none"];
    const sg = this.skyGfx!;
    sg.clear();
    sg.fillStyle(sky);
    for (const l of this.lanes) {
      for (const door of [l.box.inDoor, l.box.outDoor]) sg.fillRect(door.x + 4, door.y + 6, 24, 23);
    }
    const g = this.weatherGfx!;
    g.clear();
    const top = F.yard.y;
    if (w.weather === "cloud" || w.weather === "rain") {
      g.fillStyle(0x1b2230, w.weather === "rain" ? 0.22 : 0.1).fillRect(0, top, F.W, F.H - top);
      for (const c of this.clouds) {
        c.x += c.v * dt;
        if (c.x - c.r > F.W) c.x = -c.r;
        g.fillStyle(0x1b2230, 0.1).fillEllipse(c.x, c.y + 30, c.r * 2, c.r);
      }
    }
    if (w.weather === "rain") {
      g.lineStyle(1, 0xc6dcec, 0.55);
      for (const d of this.drops) {
        d.y += d.v * dt; d.x -= d.v * dt * 0.15;
        if (d.y > F.H) { d.y = top; d.x = Math.random() * F.W; }
        if (d.x < 0) d.x += F.W;
        g.lineBetween(d.x, d.y, d.x + 1, d.y - 4);
      }
    }
    if (w.weather === "sun" && !w.night) {
      g.fillStyle(0xfff4c9, 0.06).fillRect(0, top, F.W, F.H - top);
    }
    this.nightRect!.setFillStyle(0x0b1026, w.night ? 0.42 : 0);
    if (w.night) {
      // 밤: 돌고 있는 레인의 열린 도크 문에서 마당으로 불빛이 샌다. 경비원은 손전등을 비춘다.
      for (const l of this.lanes) {
        if (!l.state?.open || l.state.vacant) continue;
        for (const door of [l.box.inDoor, l.box.outDoor]) {
          g.fillStyle(0xffd27a, 0.13).fillEllipse(door.x + 16, door.y + 44, 52, 34);
          g.fillStyle(0xffd27a, 0.1).fillEllipse(door.x + 16, door.y + 40, 30, 18);
        }
      }
      const gd = this.guard?.sprite;
      if (gd?.visible) {
        const dir = gd.anims.currentAnim?.key.endsWith("left") ? -1 : 1;
        g.fillStyle(0xfff4c9, 0.22).fillTriangle(gd.x + dir * 4, gd.y - 6, gd.x + dir * 40, gd.y - 18, gd.x + dir * 40, gd.y + 6);
      }
    }
  }
}
