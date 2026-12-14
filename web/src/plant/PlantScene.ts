/** 단면 공장 장면(Phaser) — 21단계. 내 실제 토스 보유 한 종목이 라인 하나다. 자리표는 `layout.ts`.
 *
 *  화면(`PlantView`)이 `setPlant(state)` 로 지금 상태를 넘기면 장면이 그린다. 장면은 서버를 모른다.
 *  - 고정된 것(벽·창틀·간판·기둥·칠판·금고 틀·발판)은 라인 수가 바뀔 때만 다시 놓는다.
 *  - 움직이는 것(벨트·상자·작업자·경광등·모니터 선·시계 바늘·지게차·하늘)은 매 프레임.
 *  - 글자는 캔버스에 쓰지 않는다 — 명판·칠판 글은 화면 DOM 이 `layout` 좌표에 얹는다. */
import Phaser from "phaser";

import { ATLAS } from "../world/atlas.gen";
import { BAND, BELT_W, HALL_W, MACHINE, OFFICE_X, PILLAR_X, type LineBox, type Plan, TRUNK, planOf } from "./layout";

export type Weather = "sun" | "cloud" | "rain" | null;
export type Phase = "pre" | "open_auction" | "regular" | "close_auction" | "after" | "day" | "closed" | "holiday";
export interface Tick { at: number; price?: number; size: 0 | 1 | 2; side: "up" | "down" | "flat" }
export interface LineState {
  key: string;
  /** 이 라인이 지금 돈다(정규장, 또는 장 밖 근무에 실제 체결이 있었다 — `factory/floor.py`). */
  open: boolean;
  /** 단일가 — 주문만 모이고 벨트는 멈춘다. */
  auction?: boolean;
  /** 작업자 수(최근 거래량 배수, `factory/pulse.py`). */
  workers: number;
  alarm?: boolean;
  vi?: boolean;
  warned?: boolean;
  /** 상·하한가 근처 — 벨트 끝에 상자가 막혀 쌓인다. */
  near?: "upper" | "lower" | null;
  /** 실제 체결(오래된 것부터) — 하나가 벨트 위 상자 하나. */
  ticks?: Tick[];
  /** 모니터에 그릴 최근 값들(체결가, 없으면 1분봉 종가). */
  trace?: number[];
}
export interface PlantState {
  lines: LineState[];
  weather: Weather;
  night: boolean;
  /** 금고 금괴 수(올해 받은 배당, 통화별로 따로) — 화면이 단위를 정해 넘긴다. */
  vault: { krw: number; usd: number };
  /** 전부 닫혔다 — 소등. */
  dark: boolean;
}

const frame = (sheet: keyof typeof ATLAS, name: string) => (ATLAS[sheet].frames as readonly string[]).indexOf(name);
const SKY: Record<string, number> = { sun: 0x63c5cf, cloud: 0xa6a9ae, rain: 0x787a7e, none: 0x9fb4c4, night: 0x2f3b57 };
const BOX_FRAMES = ["s", "m", "l"] as const;

interface Parcel { img: Phaser.GameObjects.Image; line: number; leg: "belt" | "trunk"; x: number; y: number }
interface LineObjs {
  box: LineBox;
  machine: Phaser.GameObjects.Image;
  belts: Phaser.GameObjects.Sprite[];
  screen: Phaser.GameObjects.Graphics;
  beacon: Phaser.GameObjects.Sprite;
  tape: Phaser.GameObjects.Graphics;
  jam: Phaser.GameObjects.Image[];
  workers: Array<{ s: Phaser.GameObjects.Sprite; home: number; dir: 1 | -1; wait: number }>;
  state: LineState | null;
  pending: Tick[];
  seen: number;
  gap: number;
  idle: number;
}

export class PlantScene extends Phaser.Scene {
  private plant: PlantState | null = null;
  private plan: Plan = planOf(0);
  private built = -1;
  private ready = false;
  private lines: LineObjs[] = [];
  private parcels: Parcel[] = [];
  private pile = 0;
  private pileImgs: Phaser.GameObjects.Image[] = [];
  private sky?: Phaser.GameObjects.Graphics;
  private hands?: Phaser.GameObjects.Graphics;
  private trunks: Phaser.GameObjects.Sprite[] = [];
  private shade?: Phaser.GameObjects.Rectangle;
  private gold: Phaser.GameObjects.Image[] = [];
  private fork?: { s: Phaser.GameObjects.Sprite; dir: 1 | -1; wait: number };
  private clerks: Phaser.GameObjects.Image[] = [];
  private fx?: Phaser.GameObjects.Graphics;
  private hover: string | null = null;
  private press: { x: number; y: number; drag: boolean } | null = null;
  private drops: Array<{ x: number; y: number }> = [];

  constructor() { super("plant"); }

  preload() {
    for (const [name, a] of Object.entries(ATLAS)) {
      this.load.spritesheet(name, `/sprites/${name}.png`, { frameWidth: a.frameWidth, frameHeight: a.frameHeight });
    }
  }

  create() {
    // 벨트: 프레임이 늘면 무늬가 오른쪽으로 간다. 오른쪽 열은 뒤집어 그려 왼쪽(가운데)으로 흐른다.
    this.anims.create({ key: "f-belt", frameRate: 10, repeat: -1, frames: [0, 1, 2, 3].map((k) => ({ key: "f_belt", frame: k })) });
    this.anims.create({ key: "f-trunk", frameRate: 10, repeat: -1, frames: [0, 1, 2, 3].map((k) => ({ key: "f_trunk", frame: k })) });
    this.anims.create({ key: "f-beacon", frameRate: 8, repeat: -1, frames: [0, 1, 2, 3].map((k) => ({ key: "beacon", frame: k })) });
    for (const dir of ["right", "left"]) {
      this.anims.create({ key: `fw-${dir}`, frameRate: 6, repeat: -1,
        frames: [1, 0, 2, 0].map((k) => ({ key: "worker", frame: frame("worker", `${dir}${k}`) })) });
    }
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => { this.press = { x: p.x, y: p.y, drag: false }; });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!p.isDown) { this.hover = this.spotAt(p.worldX, p.worldY); return; }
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
    return {
      lines: this.lines.map((o) => ({
        machine: String(o.machine.frame.name) === String(frame("f_machine", "on")) ? "on"
          : String(o.machine.frame.name) === String(frame("f_machine", "alarm")) ? "alarm" : "off",
        moving: o.belts[0]?.anims.isPlaying ?? false,
        workers: o.workers.filter((w) => w.s.visible).length,
        beacon: o.beacon.visible, tape: o.tape.visible, jam: o.jam.some((j) => j.visible),
      })),
      parcels: this.parcels.length, pile: this.pile, gold: this.gold.filter((g) => g.visible).length,
      dark: (this.shade?.alpha ?? 0) > 0.05, W: this.plan.W, H: this.plan.H,
    };
  }

  private apply(s: PlantState) {
    if (this.built !== s.lines.length) this.build(s.lines.length);
    s.lines.forEach((l, i) => this.applyLine(this.lines[i], l));
    this.shade?.setAlpha(s.dark ? (s.night ? 0.5 : 0.35) : 0);
    // 금고: 왼쪽 더미 = 원화 배당, 오른쪽 더미 = 달러 배당(통화를 더하지 않는다).
    this.gold.forEach((g, k) => {
      const side = k < 18 ? s.vault.krw : s.vault.usd;
      g.setVisible((k % 18) < Math.min(18, side));
    });
    this.clerks.forEach((c) => c.setFrame(frame("clerk", s.dark ? "empty" : "abc"[this.clerks.indexOf(c) % 3])));
  }

  private applyLine(o: LineObjs, l: LineState) {
    o.state = l;
    const stopped = !l.open || !!l.auction || !!l.vi || !!l.near;
    o.machine.setFrame(frame("f_machine", l.vi || l.alarm ? "alarm" : l.open || l.auction ? "on" : "off"));
    for (const b of o.belts) {
      if (stopped && b.anims.isPlaying) b.anims.pause();
      else if (!stopped) { if (b.anims.isPaused) b.anims.resume(); else if (!b.anims.isPlaying) b.play("f-belt"); }
    }
    o.beacon.setVisible(!!(l.vi || l.alarm));
    o.tape.setVisible(!!l.warned);
    o.jam.forEach((j) => j.setVisible(!!l.near));
    const want = l.open || l.auction ? Math.max(1, Math.min(2, l.workers || 1)) : 0;
    o.workers.forEach((w, k) => w.s.setVisible(k < want));
    // 새 체결만 줄에 세운다(이미 본 시각 뒤).
    for (const t of l.ticks ?? []) if (t.at > o.seen) { o.pending.push(t); o.seen = t.at; }
    if (o.pending.length > 12) o.pending.splice(0, o.pending.length - 12);
    this.drawScreen(o, l);
  }

  /** 모니터: 최근 값의 선(오르면 초록·내리면 빨강). 꺼진 라인은 화면도 꺼진다 — 선은 흐리게 남긴다. */
  private drawScreen(o: LineObjs, l: LineState) {
    const g = o.screen;
    g.clear();
    const v = l.trace ?? [];
    if (v.length < 2) return;
    const lo = Math.min(...v), hi = Math.max(...v);
    const sx = o.box.col === 0 ? o.box.mx + 5 : o.box.mx + MACHINE.w - 5 - 18;
    const x0 = sx, y0 = o.box.my + 7, w = 17, h = 9;
    const up = v[v.length - 1] >= v[0];
    g.lineStyle(1, up ? 0x4ba86d : 0xe05c3c, l.open ? 1 : 0.35);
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
    this.lines = []; this.parcels = []; this.pileImgs = []; this.trunks = []; this.gold = []; this.clerks = []; this.pile = 0;
    this.plan = planOf(n);
    const P = this.plan;
    const img = (sheet: keyof typeof ATLAS, name: string, x: number, y: number, depth = 0) =>
      this.add.image(x, y, sheet, frame(sheet, name)).setOrigin(0, 0).setDepth(depth);
    // 하늘(창 뒤) → 바깥 벽 → 안벽
    this.sky = this.add.graphics().setDepth(0);       // 벽 위, 창틀 아래 — 창 유리 자리에만 칠한다
    for (let y = 0; y < 32; y += 16) for (let x = 0; x < P.W; x += 16) img("f_outer", (x / 16 + y / 16) % 3 === 0 ? "b" : "a", x, y, -1);
    for (let y = 32; y < P.H; y += 16) for (let x = 0; x < P.W; x += 16) img("f_brick", (x * 7 + y * 3) % 5 === 0 ? "b" : "a", x, y, -1);
    for (const w of P.windows) { img("f_window", "glass", w.x, w.y, 1); img("f_window", "frame", w.x, w.y, 1); }
    img("f_banner", "sign", P.banner.x, P.banner.y, 1);
    img("f_clock", "face", P.clock.x, P.clock.y, 1);
    this.hands = this.add.graphics().setDepth(2);
    for (let y = BAND; y < P.H; y += 16) img("f_pillar", "wood", PILLAR_X, y, 1);
    // 세로 벨트 + 아래 모이는 곳
    for (let y = BAND; y < P.H - 8; y += 16) {
      const t = this.add.sprite(TRUNK.x, y, "f_trunk", 0).setOrigin(0, 0).setDepth(2);
      t.play("f-trunk"); this.trunks.push(t);
    }
    for (let x = 0; x < HALL_W; x += 16) img("f_catwalk", "walk", x, P.H - 6, 3);
    // 사무 쪽: 칠판 둘, 그 앞에 등 돌린 직원, 사장, 금고, 지게차
    for (const b of P.boards) img("f_board", "board", b.x, b.y, 1);
    for (const d of P.desks) this.clerks.push(img("clerk", "a", d.x, d.y, 3));
    this.add.image(P.boss.x, P.boss.y, "boss", frame("boss", "down0")).setOrigin(0, 0).setDepth(3);
    for (let x = OFFICE_X; x < P.W; x += 16) { img("f_catwalk", "walk", x, P.boss.y + 16, 2); img("f_catwalk", "walk", x, P.H - 6, 3); }
    img("f_case", "case", P.vault.x, P.vault.y, 2);
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k < 18; k++) {
        const col = k % 3, row = Math.floor(k / 3);
        this.gold.push(img("f_gold", "bar", P.vault.x + 8 + side * 30 + col * 9, P.vault.y + 44 - row * 5, 3).setVisible(false));
      }
    }
    this.fork = { s: this.add.sprite(OFFICE_X + 8, P.H - 30, "forklift_h", 0).setOrigin(0, 0).setDepth(4), dir: 1, wait: 1 };
    img("pallet", "wood", OFFICE_X + 8, P.H - 14, 2);
    // 라인들
    for (const box of P.lines.slice(0, n)) {
      const flip = box.col === 1;
      const machine = this.add.image(box.mx, box.my, "f_machine", 0).setOrigin(0, 0).setDepth(3).setFlipX(flip);
      const belts: Phaser.GameObjects.Sprite[] = [];
      for (let x = box.bx; x < box.bx + BELT_W; x += 16) {
        belts.push(this.add.sprite(x, box.by, "f_belt", 0).setOrigin(0, 0).setDepth(3).setFlipX(flip));
      }
      for (let x = box.card.x - 4; x < box.card.x + box.card.w + 4; x += 16) img("f_catwalk", "walk", x, box.wy, 2);
      const screen = this.add.graphics().setDepth(4);
      const beacon = this.add.sprite(flip ? box.mx + 3 : box.mx + MACHINE.w - 11, box.my - 2, "beacon", 0)   // 기계 지붕 위(명판 바로 아래)
        .setOrigin(0, 0).setDepth(5).setVisible(false);
      beacon.play("f-beacon");
      const tape = this.add.graphics().setDepth(5).setVisible(false);
      for (let x = box.card.x; x < box.card.x + box.card.w; x += 4) {
        tape.fillStyle((x / 4) % 2 ? 0x33302e : 0xe0b23a, 1).fillRect(x, box.wy + 1, 4, 2);
      }
      const endX = flip ? box.bx : box.bx + BELT_W - 12;
      const jam = [0, 1, 2].map((k) => img("box", "m", endX + (flip ? k * 6 : -k * 6), box.by - 10 - (k === 1 ? 9 : 0), 4).setVisible(false));
      const workers = [0, 1].map((k) => {
        const home = box.bx + 6 + k * 36;
        const s = this.add.sprite(home, box.wy - 15, "worker", frame("worker", "down0")).setOrigin(0, 0).setDepth(6).setVisible(false);
        return { s, home, dir: (k ? -1 : 1) as 1 | -1, wait: Math.random() * 2 };
      });
      this.lines.push({ box, machine, belts, screen, beacon, tape, jam, workers, state: null, pending: [], seen: 0, gap: 0, idle: 1 + Math.random() * 2 });
    }
    this.shade = this.add.rectangle(0, BAND, HALL_W, P.H - BAND, 0x15131b, 0).setOrigin(0, 0).setDepth(20);
    this.fx = this.add.graphics().setDepth(30);
    this.built = n;
    this.events.emit("built", P);
  }

  update(_: number, dms: number) {
    if (!this.plant || this.built < 0) return;
    const dt = Math.min(0.05, dms / 1000);
    const P = this.plan;
    this.drawSky();
    this.drawClock();
    for (const t of this.trunks) {
      const any = this.lines.some((o) => o.state?.open && !o.state.auction);
      if (any && !t.anims.isPlaying) t.play("f-trunk"); else if (!any && t.anims.isPlaying) t.anims.stop();
    }
    for (const o of this.lines) this.tickLine(o, dt);
    // 상자: 벨트 → 세로 벨트 → 아래 더미
    const speed = 22;
    this.parcels = this.parcels.filter((p) => {
      const o = this.lines[p.line];
      const s = o?.state;
      const stopped = !s || !s.open || s.auction || s.vi || s.near;
      if (p.leg === "belt") {
        if (stopped) return true;
        const target = TRUNK.x + 1;
        p.x += (o.box.col === 0 ? 1 : -1) * speed * dt;
        if ((o.box.col === 0 && p.x >= target) || (o.box.col === 1 && p.x <= target)) { p.x = target; p.leg = "trunk"; }
      } else {
        p.y += speed * 1.4 * dt;
        if (p.y >= P.chute.y - 10) { p.img.destroy(); this.addPile(); return false; }
      }
      p.img.setPosition(Math.round(p.x), Math.round(p.y));
      return true;
    });
    // 지게차: 사무 쪽 바닥을 오가며 팔레트를 금고 앞으로 나른다.
    const f = this.fork;
    if (f) {
      if (f.wait > 0) f.wait -= dt;
      else {
        f.s.x += f.dir * 18 * dt;
        f.s.setFlipX(f.dir < 0);
        if (f.s.x > P.vault.x - 36 || f.s.x < OFFICE_X + 4) { f.dir = (f.dir * -1) as 1 | -1; f.wait = 1.5; f.s.setFrame(f.dir > 0 ? 1 : 0); }
      }
    }
    this.drawFx();
  }

  private tickLine(o: LineObjs, dt: number) {
    const s = o.state;
    if (!s) return;
    const stopped = !s.open || s.auction || s.vi || s.near;
    o.gap -= dt;
    if (!stopped && o.gap <= 0) {
      const t = o.pending.shift();
      if (t) { this.spawn(o, t.size); o.gap = 0.7; }
      else if (s.open && !(s.ticks?.length)) {
        // 체결 자료가 없으면(장 밖 묵힘·실패) 거래량으로 짐작해 띄엄띄엄 흘린다.
        o.idle -= dt;
        if (o.idle <= 0) { this.spawn(o, 0); o.idle = 2.5 + Math.random() * 3 / Math.max(1, s.workers); }
      }
    }
    // 작업자: 발판 위를 조금씩 오간다. 단일가면 기계 앞에 모여 선다.
    for (const w of o.workers) {
      if (!w.s.visible) continue;
      if (s.auction || stopped) { w.s.anims.stop(); w.s.setFrame(frame("worker", "down0")); continue; }
      if (w.wait > 0) { w.wait -= dt; if (w.s.anims.isPlaying) { w.s.anims.stop(); w.s.setFrame(frame("worker", "down0")); } continue; }
      w.s.x += w.dir * 10 * dt;
      w.s.play(`fw-${w.dir > 0 ? "right" : "left"}`, true);
      if (Math.abs(w.s.x - w.home) > 7) { w.dir = (w.dir * -1) as 1 | -1; w.wait = 1 + Math.random() * 2.5; }
    }
  }

  private spawn(o: LineObjs, size: 0 | 1 | 2) {
    const x = o.box.col === 0 ? o.box.bx + 1 : o.box.bx + BELT_W - 13;
    const y = o.box.by - 9;
    const img = this.add.image(x, y, "box", frame("box", BOX_FRAMES[size])).setOrigin(0, 0).setDepth(4);
    this.parcels.push({ img, line: o.box.i, leg: "belt", x, y });
    if (this.parcels.length > 60) { this.parcels[0].img.destroy(); this.parcels.shift(); }
  }

  /** 아래 모이는 곳 — 상자가 쌓이다 여덟이 되면 지게차 쪽으로 치운 셈 치고 비운다. */
  private addPile() {
    const P = this.plan;
    this.pile = (this.pile + 1) % 9;
    if (this.pile === 0) { this.pileImgs.forEach((i) => i.destroy()); this.pileImgs = []; return; }
    const k = this.pile - 1;
    const x = P.chute.x + 7 + (k % 4) * 12 - (k >= 4 ? -6 : 0);
    const y = P.chute.y - 4 - (k >= 4 ? 9 : 0);
    this.pileImgs.push(this.add.image(x, y, "box", frame("box", "m")).setOrigin(0, 1).setDepth(4));
  }

  private drawSky() {
    const g = this.sky!;
    const s = this.plant!;
    g.clear();
    g.fillStyle(SKY[s.night ? "night" : s.weather ?? "none"], 1);
    for (const w of this.plan.windows) g.fillRect(w.x + 1, w.y + 1, 30, 18);
    if (s.night) { g.fillStyle(0xfff4c9, 1); g.fillRect(this.plan.windows[0].x + 22, this.plan.windows[0].y + 4, 1, 1); }
    if (s.weather === "rain" && !s.night) {
      if (this.drops.length < 12) for (let k = 0; k < 12; k++) this.drops.push({ x: Math.random() * 30, y: Math.random() * 18 });
      g.fillStyle(0xdee2e9, 1);
      for (const d of this.drops) {
        d.y += 1.2; if (d.y > 18) { d.y = 0; d.x = Math.random() * 30; }
        for (const w of this.plan.windows) g.fillRect(w.x + 1 + Math.floor(d.x), w.y + 1 + Math.floor(d.y), 1, 2);
      }
    }
  }

  /** 시계 바늘 — 이 PC 의 지금 시각. */
  private drawClock() {
    const g = this.hands!;
    const c = this.plan.clock;
    const now = new Date();
    const cx = c.x + 7.5, cy = c.y + 7.5;
    const hand = (turn: number, len: number, color: number) => {
      const a = turn * Math.PI * 2 - Math.PI / 2;
      g.fillStyle(color, 1);
      for (let r = 0; r <= len; r += 0.5) g.fillRect(Math.round(cx + Math.cos(a) * r - 0.5), Math.round(cy + Math.sin(a) * r - 0.5), 1, 1);
    };
    g.clear();
    hand((now.getHours() % 12 + now.getMinutes() / 60) / 12, 3.5, 0x33302e);
    hand(now.getMinutes() / 60, 5.5, 0x33302e);
  }

  /** 누를 수 있는 곳에 마우스를 올리면 모서리 꺾쇠 — 도트 게임의 '고를 수 있다' 표시. */
  private drawFx() {
    const g = this.fx!;
    g.clear();
    if (!this.hover) return;
    const P = this.plan;
    const r = this.hover === "vault" ? P.vault : this.hover === "office" ? P.office
      : P.lines[Number(this.hover.split(":")[1])]?.hit;
    if (!r) return;
    const on = Math.floor(this.time.now / 400) % 2 === 0;
    g.fillStyle(on ? 0xfff4c9 : 0xe0b23a, 1);
    for (const [x, y, dx, dy] of [[r.x, r.y, 1, 1], [r.x + r.w - 1, r.y, -1, 1], [r.x, r.y + r.h - 1, 1, -1], [r.x + r.w - 1, r.y + r.h - 1, -1, -1]]) {
      g.fillRect(dx > 0 ? x : x - 3, y, 4, 1);
      g.fillRect(x, dy > 0 ? y : y - 3, 1, 4);
    }
  }
}
