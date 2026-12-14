/** 단면 공장 장면(Phaser) — 21단계. 내 실제 토스 보유 한 종목이 라인 하나다. 자리표는 `layout.ts`, 대응표는 `docs/RESEARCH-PLANT.md`.
 *
 *  한 라인 = 기계(모니터) → 벨트 → **창고 더미** → 가운데 세로 벨트(시장으로 나가는 길).
 *  - 더미 높이 = 지금 가치. 노란 **원금선**(6상자)까지가 산 값, 위의 빨간 띠 상자는 번 몫, 아래 파란 점선은 잃은 몫.
 *  - 값이 오른 체결 = 기계가 상자를 만들어 더미로 보낸다. 내린 체결 = 더미에서 상자가 빠져 세로 벨트로 나간다.
 *  색은 한국식 — 오름 빨강, 내림 파랑.
 *
 *  화면(`PlantView`)이 `setPlant(state)` 로 지금 상태를 넘기면 장면이 그린다. 장면은 서버를 모른다.
 *  글자는 캔버스에 쓰지 않는다 — 명판·칠판 글은 화면 DOM 이 `layout` 좌표에 얹는다. */
import Phaser from "phaser";

import { ATLAS } from "../world/atlas.gen";
import { BAND, BELT_W, HALL_W, MACHINE, OFFICE_X, PILE, PILLAR_X, type LineBox, type Plan, TRUNK, planOf } from "./layout";

export type Weather = "sun" | "cloud" | "rain" | null;
export type Phase = "pre" | "open_auction" | "regular" | "close_auction" | "after" | "day" | "closed" | "holiday";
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
  /** 올해 이 종목에서 받은 배당 → 기계 옆 동전 수(0~4). */
  coins?: number;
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
const UP = 0xe05c3c, DOWN = 0x5b8bd0, GOLD = 0xe0b23a;
const SLOTS = PILE.cols * PILE.rows;

/** 지금 가치 ÷ 산 값 → 더미 칸 수(0~12). 원금 = 6칸. 가치가 조금이라도 남아 있으면 한 칸은 남긴다. */
export function pileOf(worth: number | null | undefined): number {
  if (worth == null || !Number.isFinite(worth)) return PILE.principal;
  const n = Math.round(worth * PILE.principal);
  return Math.max(worth > 0 ? 1 : 0, Math.min(SLOTS, n));
}

interface Parcel { img: Phaser.GameObjects.Image; line: number; leg: "belt" | "trunk"; dir: "in" | "out"; x: number; y: number }
interface LineObjs {
  box: LineBox;
  machine: Phaser.GameObjects.Image;
  belts: Phaser.GameObjects.Sprite[];
  screen: Phaser.GameObjects.Graphics;
  beacon: Phaser.GameObjects.Sprite;
  tape: Phaser.GameObjects.Graphics;
  jam: Phaser.GameObjects.Image[];
  slots: Phaser.GameObjects.Image[];
  principal: Phaser.GameObjects.Graphics;
  coins: Phaser.GameObjects.Image[];
  flash: Phaser.GameObjects.Rectangle;
  workers: Array<{ s: Phaser.GameObjects.Sprite; home: number; dir: 1 | -1; wait: number }>;
  state: LineState | null;
  filled: number;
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
  /** 검사용 — 지금까지 더미로 들어간·나간 상자 수. */
  private moved = { in: 0, out: 0 };

  constructor() { super("plant"); }

  preload() {
    for (const [name, a] of Object.entries(ATLAS)) {
      this.load.spritesheet(name, `/sprites/${name}.png`, { frameWidth: a.frameWidth, frameHeight: a.frameHeight });
    }
  }

  create() {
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
    const name = (o: LineObjs) => (ATLAS.f_machine.frames as readonly string[])[Number(o.machine.frame.name)];
    return {
      lines: this.lines.map((o) => ({
        machine: name(o),
        moving: o.belts[0]?.anims.isPlaying ?? false,
        workers: o.workers.filter((w) => w.s.visible).length,
        beacon: o.beacon.visible, tape: o.tape.visible, jam: o.jam.some((j) => j.visible),
        pile: o.filled, coins: o.coins.filter((c) => c.visible).length,
        ghosts: o.slots.filter((s) => s.visible && Number(s.frame.name) === frame("f_crate", "ghost")).length,
        gains: o.slots.filter((s) => s.visible && Number(s.frame.name) === frame("f_crate", "up")).length,
      })),
      parcels: this.parcels.length, moved: { ...this.moved }, gold: this.gold.filter((g) => g.visible).length,
      dark: (this.shade?.alpha ?? 0) > 0.05, W: this.plan.W, H: this.plan.H,
    };
  }

  private apply(s: PlantState) {
    if (this.built !== s.lines.length) this.build(s.lines.length);
    s.lines.forEach((l, i) => this.applyLine(this.lines[i], l));
    this.shade?.setAlpha(s.dark ? (s.night ? 0.5 : 0.35) : 0);
    // 금고: 왼쪽 더미 = 원화 배당, 오른쪽 더미 = 달러 배당(통화를 더하지 않는다).
    this.gold.forEach((g, k) => g.setVisible((k % 18) < Math.min(18, k < 18 ? s.vault.krw : s.vault.usd)));
    this.clerks.forEach((c, k) => c.setFrame(frame("clerk", s.dark ? "empty" : "abc"[k % 3])));
  }

  private applyLine(o: LineObjs, l: LineState) {
    o.state = l;
    const stopped = !l.open || !!l.auction || !!l.vi || !!l.near;
    const lamp = l.vi || l.alarm ? "alarm" : !(l.open || l.auction) ? "off"
      : (l.day ?? 0) > 0 ? "up" : (l.day ?? 0) < 0 ? "down" : "on";
    o.machine.setFrame(frame("f_machine", lamp));
    for (const b of o.belts) {
      if (stopped && b.anims.isPlaying) b.anims.pause();
      else if (!stopped) { if (b.anims.isPaused) b.anims.resume(); else if (!b.anims.isPlaying) b.play("f-belt"); }
    }
    o.beacon.setVisible(!!(l.vi || l.alarm));
    o.tape.setVisible(!!l.warned);
    o.jam.forEach((j) => j.setVisible(!!l.near));
    const want = l.open || l.auction ? Math.max(1, Math.min(3, l.workers || 1)) : 0;
    o.workers.forEach((w, k) => w.s.setVisible(k < want));
    o.coins.forEach((c, k) => c.setVisible(k < (l.coins ?? 0)));
    this.setPile(o, pileOf(l.worth));
    for (const t of l.ticks ?? []) if (t.at > o.seen) { o.pending.push(t); o.seen = t.at; }
    if (o.pending.length > 12) o.pending.splice(0, o.pending.length - 12);
    this.drawScreen(o, l);
  }

  /** 더미를 n 칸으로 — 아래 단부터 왼쪽→오른쪽. 원금(6칸) 안은 그냥 상자, 넘친 칸은 빨간 띠, 원금 아래 빈 칸은 파란 점선. */
  private setPile(o: LineObjs, n: number) {
    if (o.filled !== n && o.filled >= 0) {
      // 더미가 바뀌면 그 칸이 잠깐 번쩍 — 오르면 빨강, 내리면 파랑.
      const k = Math.max(0, Math.min(SLOTS - 1, (n > o.filled ? n : o.filled) - 1));
      const sl = o.slots[k];
      o.flash.setPosition(sl.x - 1, sl.y - 1).setFillStyle(n > o.filled ? UP : DOWN, 0.8).setVisible(true);
      this.time.delayedCall(260, () => o.flash.setVisible(false));
    }
    o.filled = n;
    o.slots.forEach((sl, k) => {
      if (k < n) sl.setFrame(frame("f_crate", k < PILE.principal ? "box" : "up")).setVisible(true);
      else if (k < PILE.principal) sl.setFrame(frame("f_crate", "ghost")).setVisible(true);
      else sl.setVisible(false);
    });
  }

  /** 모니터: 최근 값의 선(오르면 빨강·내리면 파랑, 한국식). 꺼진 라인은 선을 흐리게 남긴다. */
  private drawScreen(o: LineObjs, l: LineState) {
    const g = o.screen;
    g.clear();
    const v = l.trace ?? [];
    if (v.length < 2) return;
    const lo = Math.min(...v), hi = Math.max(...v);
    const x0 = o.box.col === 0 ? o.box.mx + 5 : o.box.mx + MACHINE.w - 5 - 18, y0 = o.box.my + 7, w = 17, h = 9;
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
    this.lines = []; this.parcels = []; this.trunks = []; this.gold = []; this.clerks = [];
    this.plan = planOf(n);
    const P = this.plan;
    const img = (sheet: keyof typeof ATLAS, name: string, x: number, y: number, depth = 0) =>
      this.add.image(x, y, sheet, frame(sheet, name)).setOrigin(0, 0).setDepth(depth);
    // 바깥 벽 → 안벽 → 하늘(창 유리 자리) → 창틀
    for (let y = 0; y < 32; y += 16) for (let x = 0; x < P.W; x += 16) img("f_outer", (x / 16 + y / 16) % 3 === 0 ? "b" : "a", x, y, -1);
    for (let y = 32; y < P.H; y += 16) for (let x = 0; x < P.W; x += 16) img("f_brick", (x * 7 + y * 3) % 5 === 0 ? "b" : "a", x, y, -1);
    this.sky = this.add.graphics().setDepth(0);
    for (const w of P.windows) { img("f_window", "glass", w.x, w.y, 1); img("f_window", "frame", w.x, w.y, 1); }
    img("f_banner", "sign", P.banner.x, P.banner.y, 1);
    img("f_clock", "face", P.clock.x, P.clock.y, 1);
    this.hands = this.add.graphics().setDepth(2);
    for (let y = BAND; y < P.H; y += 16) img("f_pillar", "wood", PILLAR_X, y, 1);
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
    for (const box of P.lines.slice(0, n)) this.lines.push(this.buildLine(box, img));
    this.shade = this.add.rectangle(0, BAND, HALL_W, P.H - BAND, 0x15131b, 0).setOrigin(0, 0).setDepth(20);
    this.fx = this.add.graphics().setDepth(30);
    this.built = n;
    this.events.emit("built", P);
  }

  private buildLine(box: LineBox, img: (s: keyof typeof ATLAS, n: string, x: number, y: number, d?: number) => Phaser.GameObjects.Image): LineObjs {
    const flip = box.col === 1;
    const machine = this.add.image(box.mx, box.my, "f_machine", 0).setOrigin(0, 0).setDepth(3).setFlipX(flip);
    const belts: Phaser.GameObjects.Sprite[] = [];
    for (let x = box.bx; x < box.bx + BELT_W; x += 16) belts.push(this.add.sprite(x, box.by, "f_belt", 0).setOrigin(0, 0).setDepth(3).setFlipX(flip));
    for (let x = box.card.x - 4; x < box.card.x + box.card.w + 4; x += 16) img("f_catwalk", "walk", x, box.wy, 2);
    const screen = this.add.graphics().setDepth(4);
    const beacon = this.add.sprite(flip ? box.mx + 3 : box.mx + MACHINE.w - 11, box.my - 2, "beacon", 0).setOrigin(0, 0).setDepth(5).setVisible(false);
    beacon.play("f-beacon");
    const tape = this.add.graphics().setDepth(5).setVisible(false);
    for (let x = box.card.x; x < box.card.x + box.card.w; x += 4) tape.fillStyle((x / 4) % 2 ? 0x33302e : 0xe0b23a, 1).fillRect(x, box.wy + 1, 4, 2);
    // 벨트 끝(더미 앞) 정체 — 상·하한가 근처
    const endX = flip ? box.bx + 1 : box.bx + BELT_W - 13;
    const jam = [0, 1, 2].map((k) => img("box", "m", endX + (flip ? k * 13 : -k * 13), box.by - 9, 4).setVisible(false));
    // 창고 더미 12칸 + 원금선
    const slots: Phaser.GameObjects.Image[] = [];
    for (let k = 0; k < SLOTS; k++) {
      const c = k % PILE.cols, r = Math.floor(k / PILE.cols);
      slots.push(img("f_crate", "box", box.pile.x + c * PILE.w, box.pile.y - (r + 1) * PILE.h, 4));
    }
    const principal = this.add.graphics().setDepth(5);   // 상자 위에 그린다 — 넘쳐도 선이 보이게
    const ly = box.pile.y - 2 * PILE.h;
    // 원금선 — 노란 줄(아래 먹색 그늘로 벽돌 위에서도 보이게) + 양끝 말뚝
    const pw = PILE.cols * PILE.w;
    principal.fillStyle(0x33302e, 1).fillRect(box.pile.x - 3, ly, pw + 6, 1);
    principal.fillStyle(GOLD, 1).fillRect(box.pile.x - 3, ly - 1, pw + 6, 1);
    principal.fillStyle(0xfff4c9, 1).fillRect(box.pile.x - 3, ly - 2, 1, 3).fillRect(box.pile.x + pw + 2, ly - 2, 1, 3);
    const flash = this.add.rectangle(0, 0, PILE.w + 2, PILE.h + 2, UP, 0.8).setOrigin(0, 0).setDepth(6).setVisible(false);
    // 배당 동전 — 기계 발치
    const coins = [0, 1, 2, 3].map((k) => img("f_coin", "coin", (flip ? box.mx + MACHINE.w - 8 : box.mx + 2) + (flip ? -k * 3 : k * 3), box.wy - 4 - (k % 2) * 2, 5).setVisible(false));
    const workers = [0, 1, 2].map((k) => {
      const home = (flip ? box.bx + 2 : box.mx + 6) + k * 20;   // 기계·벨트 앞 발판에 고르게(더미 앞은 비운다)
      const s = this.add.sprite(home, box.wy - 15, "worker", frame("worker", "down0")).setOrigin(0, 0).setDepth(6).setVisible(false);
      return { s, home, dir: (k % 2 ? -1 : 1) as 1 | -1, wait: Math.random() * 2 };
    });
    return { box, machine, belts, screen, beacon, tape, jam, slots, principal, coins, flash, workers, state: null, filled: -1, pending: [], seen: 0, gap: 0, idle: 1 + Math.random() * 2 };
  }

  update(_: number, dms: number) {
    if (!this.plant || this.built < 0) return;
    const dt = Math.min(0.05, dms / 1000);
    const P = this.plan;
    this.drawSky();
    this.drawClock();
    const any = this.lines.some((o) => o.state?.open && !o.state.auction);
    for (const t of this.trunks) { if (any && !t.anims.isPlaying) t.play("f-trunk"); else if (!any && t.anims.isPlaying) t.anims.stop(); }
    for (const o of this.lines) this.tickLine(o, dt);
    // 상자: 들어오는 것(기계 → 벨트 → 더미), 나가는 것(더미 → 세로 벨트 → 아래로)
    const speed = 22;
    this.parcels = this.parcels.filter((p) => {
      const o = this.lines[p.line];
      const s = o?.state;
      const stopped = !s || !s.open || s.auction || s.vi || s.near;
      if (p.leg === "belt") {
        if (stopped) return true;
        const toward = o.box.col === 0 ? 1 : -1;
        p.x += toward * speed * dt;
        const pileEdge = o.box.col === 0 ? o.box.pile.x - 6 : o.box.pile.x + PILE.cols * PILE.w - 6;
        if ((toward > 0 && p.x >= pileEdge) || (toward < 0 && p.x <= pileEdge)) { p.img.destroy(); this.moved.in++; this.pulse(o, true); return false; }
      } else {
        p.y += speed * 1.4 * dt;
        if (p.y >= P.H - 16) { p.img.destroy(); return false; }
      }
      p.img.setPosition(Math.round(p.x), Math.round(p.y));
      return true;
    });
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
    if (!stopped && o.gap <= 0) {
      const t = o.pending.shift();
      if (t) { this.spawn(o, t); o.gap = 0.7; }
      else if (s.open && !(s.ticks?.length)) {
        // 체결 자료가 없으면(묵힘·실패) 거래량으로 짐작해 띄엄띄엄 흘린다 — 방향 없는 상자.
        o.idle -= dt;
        if (o.idle <= 0) { this.spawn(o, { at: 0, size: 0, side: "flat" }); o.idle = 2.5 + Math.random() * 3 / Math.max(1, s.workers); }
      }
    }
    for (const w of o.workers) {
      if (!w.s.visible) continue;
      if (stopped) { w.s.anims.stop(); w.s.setFrame(frame("worker", "down0")); continue; }
      if (w.wait > 0) { w.wait -= dt; if (w.s.anims.isPlaying) { w.s.anims.stop(); w.s.setFrame(frame("worker", "down0")); } continue; }
      w.s.x += w.dir * 10 * dt;
      w.s.play(`fw-${w.dir > 0 ? "right" : "left"}`, true);
      if (Math.abs(w.s.x - w.home) > 5) { w.dir = (w.dir * -1) as 1 | -1; w.wait = 1 + Math.random() * 2.5; }
    }
  }

  /** 체결 하나 → 상자 하나. 오른 체결(과 방향 없는 것)은 기계에서 나와 더미로, 내린 체결은 더미에서 빠져 세로 벨트로 나간다. */
  private spawn(o: LineObjs, t: Tick) {
    if (t.side === "down") {
      const k = Math.max(0, Math.min(SLOTS - 1, o.filled - 1));
      const sl = o.slots[k];
      const img = this.add.image(sl.x, sl.y, "f_crate", frame("f_crate", "down")).setOrigin(0, 0).setDepth(7);
      const x = TRUNK.x + 1;
      this.tweens.add({ targets: img, x, y: sl.y - 4, duration: 420, ease: "Sine.easeOut",
        onComplete: () => { if (img.active) this.parcels.push({ img, line: o.box.i, leg: "trunk", dir: "out", x, y: sl.y - 4 }); } });
      this.moved.out++;
      this.pulse(o, false);
    } else {
      const x = o.box.col === 0 ? o.box.bx + 1 : o.box.bx + BELT_W - 13;
      const y = o.box.by - 9;
      const img = this.add.image(x, y, "box", frame("box", BOX_FRAMES[t.size])).setOrigin(0, 0).setDepth(4);
      if (t.side === "up") img.setTint(0xffffff, 0xffffff, UP, UP);   // 아래쪽에 빨간 기운 — 오른 체결
      this.parcels.push({ img, line: o.box.i, leg: "belt", dir: "in", x, y });
    }
    if (this.parcels.length > 60) { this.parcels[0].img.destroy(); this.parcels.shift(); }
  }

  private drawSky() {
    const g = this.sky!;
    const s = this.plant!;
    g.clear();
    g.fillStyle(SKY[s.night ? "night" : s.weather ?? "none"], 1);
    for (const w of this.plan.windows) g.fillRect(w.x + 1, w.y + 1, 30, 18);
    if (s.night) { g.fillStyle(0xfff4c9, 1); for (const w of this.plan.windows) { g.fillRect(w.x + 22, w.y + 4, 1, 1); g.fillRect(w.x + 7, w.y + 12, 1, 1); } }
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
    const hand = (turn: number, len: number) => {
      const a = turn * Math.PI * 2 - Math.PI / 2;
      g.fillStyle(0x33302e, 1);
      for (let r = 0; r <= len; r += 0.5) g.fillRect(Math.round(cx + Math.cos(a) * r - 0.5), Math.round(cy + Math.sin(a) * r - 0.5), 1, 1);
    };
    g.clear();
    hand((now.getHours() % 12 + now.getMinutes() / 60) / 12, 3.5);
    hand(now.getMinutes() / 60, 5.5);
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
