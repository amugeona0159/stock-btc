/** 물류센터 장면(Phaser) — 산 종목 하나가 레인 하나. 설계 docs/FACTORY.md 20단계, 크기 docs/WORLD.md.
 *
 *  화면(React, `WorldView`)이 `setWorld(state)` 로 지금 상태를 넘기면 장면이 그걸 그린다. 장면은 서버를 모른다.
 *  - 고정된 것(바닥·벽·마당·사무동)은 레인 수가 바뀔 때만 한 장(RenderTexture)으로 굽는다.
 *  - 움직이는 것(벨트·상자·작업자·지게차·트럭·셔터·경광등·날씨)은 매 프레임.
 *  - 글자는 캔버스에 쓰지 않는다 — 이름표는 화면 DOM(`WorldView`)이 `label` 좌표에 얹는다. */
import Phaser from "phaser";

import { crates } from "../factory/scene";
import { ATLAS } from "./atlas.gen";
import { type Floor, type LaneBox, ROW, T, floorOf } from "./layout";

export type Weather = "sun" | "cloud" | "rain" | null;
export interface LaneState {
  key: string;
  shares: number;
  /** 이 종목이 지금 거래되나(정규장·애프터마켓 등 — 서버가 판정). 아니면 셔터가 내려가고 사람이 없다. */
  open: boolean;
  /** 작업자 수(거래량 배수, `factory/pulse.py`). 0 이면 아무도 없다. */
  workers: number;
  /** 사는 쪽이 급함 = 입고 · 파는 쪽이 급함 = 출고(추정). */
  flow: "in" | "out" | "even";
  alarm: boolean;
  /** 빈 자리(아직 산 게 없음) — 랙도 비고 문도 닫혀 있다. */
  vacant?: boolean;
}
export interface WorldState {
  lanes: LaneState[];
  weather: Weather;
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
  state: LaneState | null;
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
    this.anims.create({ key: "fork", frameRate: 1, repeat: -1, frames: [0, 1].map((k) => ({ key: "forklift_h", frame: k })) });

    // 마우스·손가락으로 끌어 옮기기(폰에서 넓은 센터를 본다).
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const cam = this.cameras.main;
      cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
      cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
      this.events.emit("camera");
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
  /** 검사용 — 레인마다 지금 그린 것(셔터·사람·트럭·경광등). */
  snapshot() {
    return this.lanes.map((l) => ({ open: l.inDoor.frame.name === "2" || l.inDoor.frame.name === 2 as unknown,
      workers: l.walkers.length, inTruck: l.inTruck.visible, outTruck: l.outTruck.visible, beacon: l.beacon.visible,
      boxes: l.stock.length, parcels: l.parcels.length, state: l.state }));
  }

  private apply(state: WorldState) {
    const n = Math.max(1, state.lanes.length);
    if (n !== this.built) this.build(n);
    this.lanes.forEach((l, i) => this.setLane(l, state.lanes[i] ?? { key: "vacant", shares: 0, open: false, workers: 0, flow: "even", alarm: false, vacant: true }));
    this.setGuard(state.lanes.every((l) => !l.open));
  }

  // ── 고정된 것: 레인 수가 바뀔 때만 ──────────────────────────────────────────
  private build(n: number) {
    this.built = n;
    this.floor = floorOf(n);
    const F = this.floor;
    this.children.removeAll(true);
    this.lanes = [];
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
    // 레인 사이 노란 안전선
    for (const l of F.lanes) for (let r = 1; r < ROW.facade; r++) stamp("floor", frame("floor", "line"), l.x, r * T);
    // 북쪽 벽머리(창 한 줄)
    const g = this.add.graphics();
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
    put(0, 0, 1, 2); put(1, 0, 2, 2); put(2, 0, 3, 2);        // 긴 책상
    put(1, 2, 1, 3); put(1, 2, 2, 3); put(1, 2, 3, 3);        // 의자
    put(16, 0, 5, 1.5); put(17, 0, 0.5, 1.5);                 // 화분
    put(18, 0, 4, 1.25);                                      // 게시판(지수·환율은 화면 글자)
    put(0, 12, 0.5, 6.5); put(5, 12, 1.5, 6.5); put(6, 12, 2.5, 6.5); put(11, 15, 3.5, 6.5); put(11, 16, 3.5, 7.5);  // 휴게실 싱크·커피·냉장고
    put(0, 0, 1, 8.5); put(1, 0, 2, 8.5); put(2, 2, 1, 9.25); put(3, 2, 2.5, 9.25);    // 휴게 탁자
    // 마당: 주차 칸 선·도로 가운데 점선·보도 턱
    g.fillStyle(0xdee2e9);
    for (let c = 0; c <= 4; c++) g.fillRect(c * T + 4, (ROW.yard + 1) * T, 1, 3 * T);
    for (let x = 0; x < F.W; x += 24) g.fillRect(x, (ROW.road + 1.5) * T, 12, 2);
    g.fillStyle(0xa6a9ae).fillRect(0, ROW.road * T - 3, F.W, 3);
    g.fillStyle(0x404040).fillRect(F.gate.x, ROW.road * T - 3, 3 * T, 3);       // 정문(턱이 끊긴 곳)
    rt.draw(g); g.destroy();
    // 사무동 주차(Kenney 세로 승용차 2대) + 경비실
    for (const [cx, c0] of [[0.5, 31], [2.5, 33]] as const) {
      for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) stamp(CITY, city(c0 + dx - (c0 === 33 ? 0 : 0), 18 + dy), (cx + dx) * T, (ROW.yard + 1 + dy) * T);
    }
    const booth = this.add.graphics();
    booth.fillStyle(0x33302e).fillRect(5.5 * T, (ROW.yard + 3) * T, 2 * T, 2 * T);
    booth.fillStyle(0xdee2e9).fillRect(5.5 * T + 1, (ROW.yard + 3) * T + 1, 2 * T - 2, 9);
    booth.fillStyle(0x37aaa5).fillRect(5.5 * T + 3, (ROW.yard + 3) * T + 14, 2 * T - 6, 8);
    booth.fillStyle(0xa6a9ae).fillRect(5.5 * T + 1, (ROW.yard + 3) * T + 24, 2 * T - 2, 7);
    rt.draw(booth); booth.destroy();

    // ── 움직이는 것 ──
    this.skyGfx = this.add.graphics().setDepth(1);
    for (const box of F.lanes) this.lanes.push(this.makeLane(box));
    this.weatherGfx = this.add.graphics().setDepth(30);
    // 밤은 바깥(외벽부터 마당·도로)만 어둡다 — 안은 레인마다 불이 켜졌는지(`dim`)로 따로 정한다.
    this.nightRect = this.add.rectangle(0, ROW.facade * T, F.W, F.H - ROW.facade * T, 0x0b1026, 0).setOrigin(0, 0).setDepth(29);
    const gw = this.add.sprite(F.W / 2, (ROW.yard + 0.6) * T, "guard", frame("guard", "right0")).setOrigin(0.5, 1).setDepth(12).setVisible(false);
    this.guard = { sprite: gw, kind: "guard", at: 0, speed: 14,
      path: [{ x: 6 * T, y: (ROW.yard + 0.9) * T, carry: false }, { x: F.W - T, y: (ROW.yard + 0.9) * T, carry: false }] };
    this.drops = Array.from({ length: Math.round(F.W / 4) }, () => ({ x: Math.random() * F.W, y: F.yard.y + Math.random() * (F.H - F.yard.y), v: 140 + Math.random() * 60 }));
    this.clouds = Array.from({ length: 4 }, (_, i) => ({ x: (i / 4) * F.W, y: F.yard.y + 20 + (i % 2) * 40, r: 40 + i * 9, v: 4 + i }));
    this.events.emit("built", F);
  }

  private makeLane(box: LaneBox): LaneObjs {
    const rack = this.add.image(box.rack.x, box.rack.y, "rack", 0).setOrigin(0, 0).setDepth(3);
    const belt = (x: number) => Array.from({ length: ROW.facade - ROW.beltTop }, (_, k) =>
      this.add.sprite(x - 8, (ROW.beltTop + k) * T, "conveyor", 0).setOrigin(0, 0).setDepth(2));
    const door = (p: { x: number; y: number }) => this.add.image(p.x, p.y, "dock", 0).setOrigin(0, 0).setDepth(6);
    const truck = (p: { x: number; y: number }, liv: string) =>
      this.add.image(p.x, p.y, "truck_v", frame("truck_v", liv)).setOrigin(0, 0).setDepth(7).setVisible(false);
    const fork = this.add.sprite(box.x + 2 * T, (ROW.beltTop + 1) * T, "forklift_h", 0).setOrigin(0.5, 1).setDepth(11).setVisible(false);
    return {
      box, rack, stock: [],
      inBelt: belt(box.inBelt.x), outBelt: belt(box.outBelt.x),
      inDoor: door(box.inDoor), outDoor: door(box.outDoor),
      inTruck: truck(box.inBay, "in"), outTruck: truck(box.outBay, "out"),
      beacon: this.add.sprite(box.rack.x + 44, box.rack.y - 2, "beacon", 0).setOrigin(0.5, 1).setDepth(5).setVisible(false),
      dim: this.add.rectangle(box.x, T, 6 * T, (ROW.facade - 1) * T, 0x0b1026, 0).setOrigin(0, 0).setDepth(20),
      walkers: [], forklift: fork, parcels: [], spawnIn: 0, spawnOut: 0, state: null,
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
    for (const b of l.inBelt) run ? b.play("belt-up", true) : b.stop();
    for (const b of l.outBelt) run ? b.play("belt-down", true) : b.stop();
    l.inDoor.setFrame(run ? 2 : 0);
    l.outDoor.setFrame(run ? 2 : 0);
    l.inTruck.setVisible(run && s.flow !== "out");
    l.outTruck.setVisible(run && s.flow !== "in");
    l.beacon.setVisible(run && s.alarm);
    if (run && s.alarm) l.beacon.play("beacon", true);
    l.dim.setFillStyle(0x0b1026, run ? 0 : this.world?.night ? 0.5 : 0.28);
    // 작업자 — 거래량만큼. 반은 입고(벨트 위 끝 → 랙), 반은 출고(랙 → 벨트 위 끝).
    const want = run ? Math.max(1, s.workers) : 0;
    while (l.walkers.length > want) l.walkers.pop()!.sprite.destroy();
    while (l.walkers.length < want) {
      const k = l.walkers.length;
      const inbound = k % 2 === 0;
      const belt = inbound ? l.box.inBelt : l.box.outBelt;
      const side = inbound ? 12 : -12;
      const rackFront = { x: l.box.rack.x + 10 + (k % 3) * 14, y: l.box.rack.y + 52 };
      const beltTop = { x: belt.x + side, y: belt.top + 10 + (k >> 1) * 12 };
      const path = inbound
        ? [{ ...beltTop, carry: false }, { ...rackFront, carry: true }]
        : [{ ...rackFront, carry: false }, { ...beltTop, carry: true }];
      const sprite = this.add.sprite(path[0].x, path[0].y, "worker", 0).setOrigin(0.5, 1).setDepth(10);
      l.walkers.push({ sprite, path, at: 0, speed: 16 + (k % 3) * 3, kind: "worker" });
    }
    l.forklift.setVisible(run && s.workers >= 3);
  }

  private setGuard(allClosed: boolean) {
    if (this.guard) this.guard.sprite.setVisible(allClosed);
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
        const span = 3 * T, x0 = l.box.x + 1.5 * T;
        const p = (t * 0.12 + l.box.i * 0.37) % 2;
        const f = p < 1 ? p : 2 - p;
        l.forklift.setPosition(x0 + f * span, (ROW.beltTop + 3.6) * T).setFlipX(p >= 1).setFrame(p < 1 ? 1 : 0);
      }
    }
    if (this.guard?.sprite.visible) this.step(this.guard, dt);
    this.drawWeather(dt);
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
    const speed = 18;
    for (const p of [...l.parcels]) {
      p.img.y += p.dir * speed * dt;
      const belt = p.dir < 0 ? l.box.inBelt : l.box.outBelt;
      if ((p.dir < 0 && p.img.y < belt.top + 6) || (p.dir > 0 && p.img.y > belt.bottom + 2)) {
        p.img.destroy();
        l.parcels.splice(l.parcels.indexOf(p), 1);
      }
    }
    if (!run || !s) return;
    const busy = 0.25 + s.workers * 0.12;
    const rateIn = busy * (s.flow === "in" ? 1.6 : s.flow === "out" ? 0.4 : 1);
    const rateOut = busy * (s.flow === "out" ? 1.6 : s.flow === "in" ? 0.4 : 1);
    l.spawnIn += rateIn * dt;
    l.spawnOut += rateOut * dt;
    const size = () => (Math.random() < 0.2 ? 2 : Math.random() < 0.5 ? 1 : 0);
    if (l.spawnIn >= 1) {
      l.spawnIn -= 1;
      l.parcels.push({ dir: -1, img: this.add.image(l.box.inBelt.x, l.box.inBelt.bottom, "box", size()).setOrigin(0.5, 1).setDepth(3) });
    }
    if (l.spawnOut >= 1) {
      l.spawnOut -= 1;
      l.parcels.push({ dir: 1, img: this.add.image(l.box.outBelt.x, l.box.outBelt.top + 8, "box", size()).setOrigin(0.5, 1).setDepth(3) });
    }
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
  }
}
