/** 도트 세상(물류센터, `#world`, docs/FACTORY.md 20단계) 검사 R1~R26(R21~R26 = 사장: 누르면 걷고 닿은 자리에서 말을 건다).
 *
 *  서버 응답(지갑·맥박·바닥·창밖·시세)을 **가짜로 끼워** 근무 단계·VI·만차·유의사항·날씨를 하나씩 만들고
 *  장면이 그걸 맞게 그리는지 장면 상태(`window.__world.snapshot()`)로 잰다. 실제 지갑은 건드리지 않는다.
 *  그림은 `screenshots/world-*.png` — 눈으로 볼 것(트럭 ≫ 사람, 문 틈의 바깥 날씨).
 *
 *      cd web; npm run worldcheck      # vite(5173) 가 떠 있어야 한다(서버는 없어도 된다 — 응답을 끼운다)
 */
import { chromium, firefox, webkit } from "playwright";

const BASE = "http://localhost:5173/#factory";   // 공장 = 도트 세상(20단계)
const SHOTS = new URL("../../screenshots/", import.meta.url);
const shot = (name) => new URL(`world-${name}.png`, SHOTS).pathname.slice(1);
const RAW = /Failed to fetch|NetworkError|TypeError|Internal Server Error|ECONNREFUSED|undefined|NaN/;
const NOW = Date.parse("2026-12-14T10:30:00+09:00");

const HELD = [["005930", "삼성전자", 30], ["000660", "SK하이닉스", 4], ["035420", "NAVER", 12]];
const wallet = { cash: { KRW: 10_000_000, USD: 0, JPY: 0 }, holdings: HELD.map(([symbol, name, shares]) => ({ provider: "toss_kr", symbol, name, ticker: symbol,
  currency: "KRW", market: "kr", shares, avg: 100 })) };
const pulse = (open) => ({ pulse: HELD.map(([symbol]) => ({ provider: "toss_kr", symbol, open, workers: open ? 3 : 0,
  flow: "even", alarm: false, nextOpen: NOW + 3600e3, events: [], minutes: [], rvol: open ? 1.8 : null, buyShare: open ? 0.56 : null, change15: open ? 0.4 : null, change60: null, estimate: true, error: null, level: 1 })) });
const tick = (sec, side, size = 1) => ({ at: NOW - 60_000 + sec * 1000, price: 100, size, side });
/** 레인 하나의 바닥 — 기본은 정규장, 체결 셋, 고른 호가. */
const lane = (symbol, over = {}) => ({ provider: "toss_kr", symbol, phase: "regular", active: true, auction: false,
  ticks: [tick(1, "up"), tick(2, "up"), tick(3, "down")], queues: { inQueue: 2, outQueue: 2 },
  limit: { upper: "130000", lower: "70000", near: null }, warnings: [], vi: false, estimate: true, errors: {}, ...over });
const floorOf = (phase, lanes) => ({ lanes, phases: { kr: { phase, until: NOW + 600e3, next: { phase: "close_auction", at: NOW + 600e3 } } }, now: NOW });
const outside = (weather) => ({ items: {}, defaults: { kr: "KOSPI", us: "NASDAQ" },
  indexes: { KOSPI: { key: "KOSPI", name: "코스피", symbol: "KOSPI", change: weather === "rain" ? -1.2 : weather === "sun" ? 1.3 : 0.1,
    weather, day: "2026-12-14", isToday: true, open: true, source: "toss" } } });
const quotes = { quotes: HELD.map(([symbol, name]) => ({ provider: "toss_kr", symbol, name, ticker: symbol, market: "kr",
  currency: "KRW", price: 101, prevClose: 100 })) };

/** 사무동 게시판 — 토스 투자자별 매매·환율을 board.py 가 접은 모양 그대로. */
const boardOf = (url) => ({
  flows: (new URL(url).searchParams.get("items") || "").split(",").filter(Boolean).map((it) => {
    const [provider, symbol] = it.split(":");
    return { provider, symbol, day: { date: "2026-12-11", foreigner: -5813293, institution: -1188282, individual: 6696670 },
             today: { date: "2026-12-14", at: "2026-12-14T13:01:00.000+09:00", foreigner: -3996046, institution: 394000 } };
  }),
  fx: url.includes("fx=true") ? { pair: "USD/KRW", rate: 1321, change: "down", at: "2026-12-14T13:00:51.000+09:00" } : null,
});

// 다른 엔진에서도: BROWSER=firefox|webkit npm run worldcheck (옛 gamecheck 의 W1 을 이어받았다)
const browser = await ({ firefox, webkit }[process.env.BROWSER] ?? chromium).launch();
const rows = [];
let dump = null;   // 흐름이 멈췄을 때 도크에 무엇이 떠 있었나
const check = async (id, name, fn) => {
  let ok = false, detail = "";
  try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
  rows.push({ id, name, ok, detail });
};

/** 한 장면을 연다. `floor` 는 바닥 응답, `weather` 는 창밖, `hour` 는 브라우저 벽시계(KST 시). */
async function open({ floor, weather = "sun", hour = 10, open: isOpen = true, viewport = { width: 1400, height: 900 }, counter, trades }) {
  const ctx = await browser.newContext({ viewport, timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("페이지 오류:", String(e.message).slice(0, 300)));
  await page.clock.install({ time: new Date(`2026-12-14T${String(hour).padStart(2, "0")}:30:00+09:00`) });
  await page.route("**/api/**", (route) => {
    const url = route.request().url();
    if (counter) counter.n++;
    if (url.includes("/factory/trade") && trades) {
      const b = route.request().postDataJSON();
      trades.push(b);
      const h = wallet.holdings.find((x) => x.symbol === b.symbol);
      if (h) h.shares += b.side === "buy" ? b.shares : -b.shares;
      else wallet.holdings.push({ provider: b.provider, symbol: b.symbol, name: "카카오", ticker: b.symbol, currency: "KRW", market: "kr", shares: b.shares, avg: 100 });
      return route.fulfill({ json: { trade: { ...b, price: 101, currency: "KRW" }, wallet } });
    }
    if (url.includes("/api/search")) return route.fulfill({ json: { groups: [{ provider: "toss_kr", items: [{ symbol: "035720", label: "카카오 035720" }] }] } });
    const body = url.includes("/factory/wallet") ? wallet : url.includes("/factory/pulse") ? pulse(isOpen)
      : url.includes("/factory/floor") ? floor : url.includes("/factory/phase") ? { phases: floor.phases }
      : url.includes("/factory/board") ? boardOf(url)
      : url.includes("/factory/outside") ? outside(weather)
      : url.includes("/factory/quotes") ? { quotes: [...quotes.quotes, { provider: "toss_kr", symbol: "035720", name: "카카오", ticker: "035720", market: "kr", currency: "KRW", price: 101, prevClose: 100, marketOpen: true }].map((q) => ({ marketOpen: true, ...q })) }
      : {};
    return route.fulfill({ json: body });
  });
  await page.goto(BASE);
  await page.waitForFunction(() => window.__world?.snapshot().lanes.length > 0 && document.querySelectorAll(".world-label b").length > 0, null, { timeout: 20000 });
  await page.waitForTimeout(2500);   // 체결이 벨트에 오르고 사람이 걷기 시작할 시간
  return { page, ctx, snap: () => page.evaluate(() => window.__world.snapshot()) };
}

try {
  // ── 정규장(맑음) ──
  {
    const { page, ctx, snap } = await open({ floor: floorOf("regular", HELD.map(([s]) => lane(s))) });
    const s = await snap();
    await check("R1", "가진 종목 하나 = 레인 하나(이름표 셋)", async () => {
      const labels = await page.$$eval(".world-label b", (els) => els.map((e) => e.textContent));
      return [s.lanes.length === 3 && labels.join() === "삼성전자,SK하이닉스,NAVER", labels.join(", ")];
    });
    await check("R2", "정규장 — 벨트·문 열림·사람·댄 트럭", async () => [
      s.lanes.every((l) => l.belts[0] && l.belts[1] && l.door[0] === 2 && l.workers >= 1 && (l.inTruck || l.outTruck)),
      s.lanes.map((l) => `문${l.door} 사람${l.workers}`).join(" / ")]);
    await check("R3", "실제 체결이 벨트 위 상자로 — 오른 체결은 입고 쪽", async () => [
      s.lanes.every((l) => l.inbound >= 1), s.lanes.map((l) => `입고${l.inbound}·출고${l.outbound}`).join(" / ")]);
    await check("R4", "상자 = 가진 수량(30주 → 10주 상자 3)", async () => [s.lanes[0].boxes === 3, `${s.lanes[0].boxes}개`]);
    await page.waitForTimeout(4000);
    const s2 = await snap();
    await check("R15", "사무동 관제 화면 = 지수 방향(맑음 → 오름) · 정문 차단기 올림 · 아래 차로에 지나가는 트럭", async () => [
      s2.screen === 0 && s2.barrier === 1 && s2.passers >= 1 && s2.staff === 3, `관제 요원 ${s2.staff} · 화면 프레임 ${s2.screen} · 차단기 ${s2.barrier} · 지나가는 트럭 ${s2.passers}`]);
    const flow = await page.textContent('.world-board [data-flow="005930"]').catch(() => "");
    await check("R16", "사무동 게시판(국내) — 확정일과 오늘 잠정을 따로, 들여옴·실어 감", async () => [
      /12\/11 확정: 외국인 581만주 실어 감 · 기관 119만주 실어 감 · 개인 670만주 들여옴/.test(flow) && /오늘 13:01 잠정/.test(flow), flow.trim()]);
    const s3 = await snap();
    await check("R18", "운송사 = 투자자 — 사들인 쪽(개인)이 입고 트럭, 팔아 치운 쪽(외국인)이 출고 트럭 색", async () => [
      s3.lanes.every((l) => l.carriers[0] === 5 && l.carriers[1] === 3), s3.lanes.map((l) => l.carriers.join("/")).join(" · ") + " (5=개인·3=외국인)"]);
    await page.screenshot({ path: shot("regular") });
    await page.click('.world-sites button:has-text("해외공장")');
    await page.waitForSelector(".world-board [data-fx]", { timeout: 15000 }).catch(() => {});
    const fx = await page.textContent(".world-board [data-fx]").catch(() => "");
    const signUs = (await snap()).sign;
    await check("R17", "해외공장 — 사무동 게시판 달러/원 · 외벽 간판 $", async () => [/1,321원 ▼ 내렸다/.test(fx) && signUs === 1 && s.sign === 0,
      `${fx.trim()} · 간판 국내 ${s.sign} → 해외 ${signUs}`]);
    await page.click('.world-sites button:has-text("국내공장")');
    await ctx.close();
  }
  // ── 시가 단일가 ──
  {
    const { page, ctx, snap } = await open({ floor: floorOf("open_auction", HELD.map(([s]) => lane(s, { active: false, auction: true }))), hour: 8 });
    const s = await snap();
    await check("R5", "시가 단일가 — 벨트 멈춤·셔터 반·모여 선 사람 셋", async () => [
      s.lanes.every((l) => !l.belts[0] && !l.belts[1] && l.door[0] === 1 && l.workers === 3),
      s.lanes.map((l) => `문${l.door} 사람${l.workers}`).join(" / ")]);
    const status = await page.textContent(".world-status");
    await check("R6", "근무 단계를 말로", async () => [/시가 단일가/.test(status), status.trim()]);
    await page.screenshot({ path: shot("auction") });
    await ctx.close();
  }
  // ── 애프터마켓(밤): 거래된 레인만 ──
  {
    const lanes = [lane("005930", { phase: "after", active: true }), lane("000660", { phase: "after", active: false, ticks: [] }),
                   lane("035420", { phase: "after", active: false, ticks: [] })];
    const { page, ctx, snap } = await open({ floor: floorOf("after", lanes), hour: 19, open: false });
    const s = await snap();
    await check("R7", "애프터마켓 — 거래가 난 레인만 소수 인원, 나머지는 셔터", async () => [
      s.lanes[0].door[0] === 2 && s.lanes[0].workers >= 1 && s.lanes[0].workers <= 2 && s.lanes[1].door[0] === 0 && s.lanes[1].workers === 0 && s.night,
      s.lanes.map((l) => `문${l.door} 사람${l.workers}`).join(" / ") + ` · 밤 ${s.night}`]);
    await page.screenshot({ path: shot("after") });
    await ctx.close();
  }
  // ── 마감(비, 밤) ──
  {
    const lanes = HELD.map(([s]) => lane(s, { phase: "closed", active: false, ticks: [] }));
    const { page, ctx, snap } = await open({ floor: floorOf("closed", lanes), weather: "rain", hour: 22, open: false });
    const s = await snap();
    await check("R8", "마감 — 전부 셔터, 경비원 순찰, 비, 관제 화면 꺼짐·차단기 내림", async () => [
      s.lanes.every((l) => l.door[0] === 0 && l.workers === 0) && s.guard && s.weather === "rain" && s.screen === 3 && s.barrier === 0 && s.staff === 0,
      `경비 ${s.guard} · 날씨 ${s.weather} · 화면 ${s.screen} · 차단기 ${s.barrier}`]);
    await page.screenshot({ path: shot("closed-rain") });
    await ctx.close();
  }
  // ── 휴장일 ──
  {
    const lanes = HELD.map(([s]) => lane(s, { phase: "holiday", active: false, ticks: [] }));
    const { page, ctx, snap } = await open({ floor: floorOf("holiday", lanes), hour: 11, open: false });
    const s = await snap();
    const status = await page.textContent(".world-status");
    await check("R19", "휴장일 — 정문에 진입 금지 표지, 셔터, 말로 휴장일", async () => [
      s.holiday && s.lanes.every((l) => l.door[0] === 0) && /휴장일/.test(status), `표지 ${s.holiday} · ${status.trim().slice(0, 60)}`]);
    await page.screenshot({ path: shot("holiday") });
    await ctx.close();
  }
  // ── VI · 상한가 근처 · 유의사항 ──
  {
    const lanes = [lane("005930", { vi: true }), lane("000660", { limit: { upper: "1", lower: "0", near: "upper" } }),
                   lane("035420", { warnings: [{ code: "OVERHEATED", name: "단기과열" }] })];
    const { page, ctx, snap } = await open({ floor: floorOf("regular", lanes), weather: "cloud" });
    const s = await snap();
    const notes = await page.$$eval(".world-label", (els) => els.map((e) => e.querySelector("[data-note]")?.textContent ?? ""));
    await check("R9", "VI — 비상 정지(벨트 멈춤·경광등)", async () => [
      !s.lanes[0].belts[0] && !s.lanes[0].belts[1] && s.lanes[0].beacon && /VI/.test(notes[0]), notes[0]]);
    await check("R10", "상한가 근처 — 입고 도크 만차(입고 벨트만 멈춤)", async () => [
      !s.lanes[1].belts[0] && s.lanes[1].belts[1] && s.lanes[1].door[0] === 1 && /만차/.test(notes[1]), notes[1]]);
    await check("R11", "유의사항 — 노란 테이프와 이름", async () => [s.lanes[2].tape && /단기과열/.test(notes[2]), notes[2]]);
    await page.screenshot({ path: shot("alerts") });
    await ctx.close();
  }
  // ── 폰 · 숨긴 탭 · 날것의 오류 ──
  {
    const counter = { n: 0 };
    const { page, ctx } = await open({ floor: floorOf("regular", HELD.map(([s]) => lane(s))), viewport: { width: 390, height: 664 }, counter });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: shot("phone") });
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(300);
    const before = counter.n;
    await page.clock.runFor(10_000);
    await page.waitForTimeout(300);
    const text = await page.textContent("body");
    const hit = text.match(RAW);
    await check("R12", "폰 넘침 0 · 숨긴 동안 요청 0 · 날것 오류 글 없음", async () => [
      over <= 0 && counter.n === before && !hit, `넘침 ${over}px · 숨긴 동안 요청 ${counter.n - before} · ${hit ? hit[0] : "오류 글 없음"}`]);
    await ctx.close();
  }
  // ── 서버가 끊기면: 띠 하나, 날것 오류 글 없음, 다시 이어지면 사라진다 ──
  {
    const { page, ctx } = await open({ floor: floorOf("regular", HELD.map(([s]) => lane(s))) });
    await page.route("**/api/factory/wallet", (r) => r.abort("connectionrefused"));
    await page.clock.runFor(21_000);
    const band = await page.waitForSelector(".world-offline", { timeout: 15000 }).then(() => true, () => false);
    const text = await page.textContent("body");
    const hit = text.match(RAW);
    await page.unroute("**/api/factory/wallet");
    await page.clock.runFor(21_000);
    const gone = await page.waitForSelector(".world-offline", { state: "detached", timeout: 15000 }).then(() => true, () => false);
    await check("R20", "서버가 끊기면 띠 하나 · 날것 오류 글 없음 · 다시 이어지면 사라짐", async () => [
      band && !hit && gone, `띠 ${band} · ${hit ? hit[0] : "오류 글 없음"} · 다시 이음 ${gone}`]);
    await ctx.close();
  }
  // ── 도크: 라인 고르기 → 사기 → 내 트럭 · 찾아서 새 종목 → 레인이 생긴다 ──
  {
    const trades = [];
    const { page, ctx, snap } = await open({ floor: floorOf("regular", HELD.map(([s]) => lane(s))), trades });
    dump = () => page.$eval(".world-dock", (e) => e.innerText.replace(/\s+/g, " ").slice(0, 300)).catch(() => "");
    await page.click('.world-tabs button:has-text("라인")');
    await page.click('.world-lines button[data-symbol="000660"]');
    await page.waitForSelector('.world-trade[data-trade="000660"] button.buy:not([disabled])', { timeout: 10000 });
    await page.click(".world-trade button.buy");
    await page.waitForSelector(".world-note", { timeout: 10000 });
    await page.waitForTimeout(600);
    const s1 = await snap();
    const note = await page.textContent(".world-note");
    await check("R13", "라인에서 사면 체결(게임) — 내 색 트럭이 그 레인 입고 도크로", async () => [
      trades.length === 1 && trades[0].side === "buy" && s1.mine === 1 && /샀다/.test(note), `체결 ${trades.length} · 내 트럭 ${s1.mine} · "${note.trim()}"`]);
    await page.screenshot({ path: shot("mine") });
    await page.click('.world-tabs button:has-text("사기")');
    await page.fill(".world-find input", "카카오");
    await page.click('.world-find button[data-symbol="035720"]', { timeout: 10000 });
    await page.waitForSelector('.world-trade[data-trade="035720"] button.buy:not([disabled])', { timeout: 10000 });
    await page.click(".world-trade button.buy");
    await page.waitForFunction(() => window.__world.snapshot().lanes.length === 4, null, { timeout: 10000 });
    const labels = await page.$$eval(".world-label b", (els) => els.map((e) => e.textContent));
    await check("R14", "새 종목을 사면 레인이 하나 생긴다", async () => [labels.length === 4 && labels.includes("카카오"), labels.join(", ")]);
    wallet.holdings = wallet.holdings.filter((h) => h.symbol !== "035720");
    wallet.holdings.find((h) => h.symbol === "000660").shares = 4;
    await ctx.close();
  }
  // ── 사장: 누르면 걷고, 닿은 자리에서 말을 건다 ──
  {
    const trades = [];
    const { page, ctx, snap } = await open({ floor: floorOf("regular", HELD.map(([s]) => lane(s, { queues: { bid: 120000, ask: 80000, inQueue: 2, outQueue: 2 } }))), trades });
    const toScreen = (w) => page.evaluate(([x, y]) => {
      const sc = window.__world, cm = sc.cameras.main, r = sc.game.canvas.getBoundingClientRect();
      return { x: r.left + (x - cm.worldView.x) * cm.zoom, y: r.top + (y - cm.worldView.y) * cm.zoom };
    }, [w.x, w.y]);
    const tapSpot = async (kind, laneNo) => {
      const w = await page.evaluate(([k, l]) => window.__world.spotCenter(k, l ?? undefined), [kind, laneNo]);
      const p = await toScreen(w);
      await page.mouse.click(p.x, p.y);
    };
    const talkOf = (kind, laneNo) => page.waitForFunction(([k, l]) => {
      const t = window.__world.snapshot().boss?.talking;
      return t && t.kind === k && (l === null || t.lane === l) && document.querySelector(".talk .talk-extra, .talk p") !== null;
    }, [kind, laneNo ?? null], { timeout: 15000 });
    const s0 = await snap();
    const lost = await page.evaluate(() => window.__world.unreachable());
    await check("R21", "사장이 있고(흰 안전모) 말 거는 자리 모두에 걸어서 닿는다", async () => [
      !!s0.boss && lost.length === 0, s0.boss ? `사장 (${s0.boss.x},${s0.boss.y}) · 못 가는 자리 ${lost.length ? lost.join(",") : "없음"}` : "사장 없음"]);
    await tapSpot("lane", 1);
    await talkOf("lane", 1);
    await page.waitForFunction(() => !document.querySelector(".talk-caret"), null, { timeout: 8000 });
    const laneTalk = await page.textContent(".talk");
    await check("R22", "레인을 누르면 사장이 걸어가 반장이 말한다 — 거래량·체결(추정)·수량, 명령형 없음", async () => [
      /반장 · SK하이닉스 레인/.test(laneTalk) && /작업자 3명/.test(laneTalk) && /추정/.test(laneTalk) && /4주/.test(laneTalk) && !/(하세요|사라|팔아라|하라)/.test(laneTalk),
      laneTalk.replace(/\s+/g, " ").trim().slice(0, 140)]);
    await page.screenshot({ path: shot("talk-lane") });
    await tapSpot("in", 0);
    await talkOf("in", 0);
    await page.waitForSelector('.talk .world-trade[data-trade="005930"] button.buy:not([disabled])', { timeout: 10000 });
    const dockTalk = await page.textContent(".talk");
    await page.screenshot({ path: shot("talk-dock") });
    await page.click(".talk .world-trade button.buy");
    await page.waitForSelector(".talk .world-note", { timeout: 10000 });
    await page.waitForTimeout(500);
    const s1 = await snap();
    await check("R23", "입고 도크 — 운송사(개인이 실어 옴)와 그 자리에서 사기 → 내 트럭", async () => [
      /입고 도크 · 삼성전자/.test(dockTalk) && /개인/.test(dockTalk) && trades.length === 1 && trades[0].symbol === "005930" && s1.mine === 1,
      `${dockTalk.replace(/\s+/g, " ").trim().slice(0, 90)} · 체결 ${trades.length} · 내 트럭 ${s1.mine}`]);
    // 빈 바닥 → 그냥 걷는다(대화는 닫힌다) · Esc 로도 닫힌다
    const floorPt = await page.evaluate(() => { const l = window.__world.floorPlan().lanes[2]; return { x: l.x + 40, y: 130 }; });
    await page.mouse.click(...Object.values(await toScreen(floorPt)));
    await page.waitForFunction(() => !window.__world.snapshot().boss.walking, null, { timeout: 10000 });
    await page.waitForTimeout(200);
    const s2 = await snap();
    const closed = !(await page.$(".talk"));
    await check("R24", "빈 바닥을 누르면 그 자리로 걷고 대화가 닫힌다", async () => [
      closed && Math.abs(s2.boss.x - floorPt.x) <= 6 && Math.abs(s2.boss.y - floorPt.y) <= 6 && !s2.boss.talking,
      `사장 (${s2.boss.x},${s2.boss.y}) · 목표 (${floorPt.x},${floorPt.y}) · 대화 ${closed ? "닫힘" : "열림"}`]);
    // 방향키 — 캔버스에 초점이 있을 때만, 벨트·벽을 뚫지 않는다
    await page.focus(".world-canvas");
    await page.keyboard.down("ArrowUp");
    await page.waitForTimeout(1500);
    await page.keyboard.up("ArrowUp");
    const s3 = await snap();
    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(1200);
    await page.keyboard.up("ArrowRight");
    const s4 = await snap();
    await page.focus(".world-find input, .world-tabs button");
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(400);
    const s5 = await snap();
    await check("R25", "방향키로 걷되 랙을 뚫지 않고, 캔버스 밖 초점에서는 안 움직인다", async () => [
      s3.boss.y < s2.boss.y && s3.boss.y >= 62 && s4.boss.x > s3.boss.x && s5.boss.x === s4.boss.x,
      `위로 ${s2.boss.y}→${s3.boss.y} · 오른쪽 ${s3.boss.x}→${s4.boss.x} · 밖 초점 ${s5.boss.x}`]);
    await ctx.close();
  }
  {
    const { page, ctx, snap } = await open({ floor: floorOf("regular", HELD.map(([s]) => lane(s, { queues: { bid: 120000, ask: 80000, inQueue: 3, outQueue: 1 } }))), viewport: { width: 390, height: 664 } });
    const tap = async (kind, l) => {
      const w = await page.evaluate(([k, ln]) => window.__world.spotCenter(k, ln ?? undefined), [kind, l]);
      // 폰은 센터가 다 안 들어간다 — 그 자리가 보이게 장면을 옮겨 둔 뒤 누른다(사람이 끌어 보는 것과 같다).
      await page.evaluate(([x, y]) => { const cm = window.__world.cameras.main; cm.centerOn(x, y); }, [w.x, w.y]);
      await page.waitForTimeout(150);
      const p = await page.evaluate(([x, y]) => {
        const sc = window.__world, cm = sc.cameras.main, r = sc.game.canvas.getBoundingClientRect();
        return { x: r.left + (x - cm.worldView.x) * cm.zoom, y: r.top + (y - cm.worldView.y) * cm.zoom };
      }, [w.x, w.y]);
      await page.mouse.click(p.x, p.y);
    };
    await tap("queue", 0);
    await page.waitForFunction(() => window.__world.snapshot().boss?.talking?.kind === "queue", null, { timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector(".talk-caret"), null, { timeout: 8000 });
    const q = await page.textContent(".talk");
    const box = await page.$eval(".talk", (e) => { const r = e.getBoundingClientRect(), s = e.parentElement.getBoundingClientRect(); return { l: r.left - s.left, r: s.right - r.right, t: e.dataset.place }; });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: shot("talk-phone") });
    await tap("booth");
    await page.waitForFunction(() => window.__world.snapshot().boss?.talking?.kind === "booth", null, { timeout: 15000 });
    const b = await page.textContent(".talk");
    await check("R26", "폰 — 줄 선 트럭 기사(호가 잔량, 체결과 다르다는 말)·경비원(다음 단계), 대화창이 무대 안·넘침 0", async () => [
      /사려는 쪽 12만주 · 팔려는 쪽 8만주/.test(q) && /체결과는 다르다/.test(q) && /경비원/.test(b) && /종가 단일가/.test(b) && box.l >= 0 && box.r >= 0 && box.t === "top" && over <= 0,
      `${q.replace(/\s+/g, " ").trim().slice(0, 60)} · 창 여백 ${Math.round(box.l)}/${Math.round(box.r)} ${box.t} · 넘침 ${over}`]);
    await ctx.close();
  }
} catch (e) {
  rows.push({ id: "—", name: "검사 흐름이 멈춤", ok: false, detail: String(e.message ?? e).split("\n")[0] + (dump ? ` · 도크: ${await dump()}` : "") });
} finally {
  await browser.close();
}
for (const r of rows) console.log(`${r.ok ? "✓" : "✗"} ${r.id} ${r.name} — ${r.detail}`);
const passed = rows.filter((r) => r.ok).length;
console.log(`\n도트 세상 검사 ${passed}/${rows.length}`);
process.exit(passed === rows.length ? 0 : 1);
