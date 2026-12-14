/** 단면 공장(`#factory`, docs/FACTORY.md 21단계) 검사 P1~P15.
 *
 *  서버 응답(계좌·바닥·맥박·창밖·근무 단계)을 **가짜로 끼워** 장 단계·VI·상하한가·유의·배당을 하나씩 만들고
 *  장면이 그걸 맞게 그리는지 장면 상태(`window.__plant.snapshot()`)와 DOM 글자로 잰다. 실제 계좌는 부르지 않는다.
 *  그림은 `screenshots/plant-*.png` — 눈으로 볼 것.
 *
 *      cd web; npm run plantcheck      # vite(5173) 가 떠 있어야 한다(서버는 없어도 된다 — 응답을 끼운다)
 *      BROWSER=firefox|webkit 로 다른 엔진.
 */
import { chromium, firefox, webkit } from "playwright";

const BASE = "http://localhost:5173/#factory";
const SHOTS = new URL("../../screenshots/", import.meta.url);
const shot = (name) => new URL(`plant-${name}.png`, SHOTS).pathname.slice(1);
const RAW = /Failed to fetch|NetworkError|TypeError|Internal Server Error|ECONNREFUSED|undefined|NaN|accountNo|accountSeq/;
const NOW = Date.parse("2026-12-14T10:30:00+09:00");

// 계좌 — `factory/account.py: view()` 가 내는 모양 그대로(국장 먼저, 평가액 순).
const ITEMS = [
  ["toss_kr", "005930", "삼성전자", "kr", "KRW", 30, 101000, 90000],
  ["toss_kr", "000660", "SK하이닉스", "kr", "KRW", 4, 180000, 200000],
  ["toss_kr", "035420", "NAVER", "kr", "KRW", 12, 190000, 210000],
  ["toss_us", "AAPL", "애플", "us", "USD", 5, 230, 180],
  ["toss_us", "QQQ", "QQQ", "us", "USD", 2, 520, 480],
];
const item = ([provider, symbol, name, market, currency, quantity, last, avg]) => ({
  provider, symbol, name, market, currency, quantity, last, avg, invested: quantity * avg, value: quantity * last,
  pnl: quantity * (last - avg), pnlRate: last / avg - 1, daily: quantity * last * 0.01, dailyRate: 0.01 });
const accountOf = (over = {}) => ({
  available: true,
  markets: {
    kr: { currency: "KRW", invested: 8_520_000, value: 7_970_000, pnl: -550_000, pnlRate: -0.0646, daily: 79_000 },
    us: { currency: "USD", invested: 1860, value: 2190, pnl: 330, pnlRate: 0.1774, daily: 21.9 },
  },
  all: { pnlRate: -0.0123, dailyRate: 0.01 },
  items: ITEMS.map(item),
  income: { year: 2026, month: 12, dividends: { KRW: 2500, USD: 1.2 }, monthDividends: { KRW: 361 }, realized: { KRW: 120000, USD: -3.5 },
    partial: ["USD"], truncated: false },
  ...over,
});
const tick = (sec, side, size = 1, price = 100) => ({ at: NOW - 60_000 + sec * 1000 + Math.round(Math.random() * 1e6), price, size, side });
const lane = ([provider, symbol], over = {}) => ({ provider, symbol, phase: "regular", active: true, auction: false,
  ticks: [tick(1, "up", 1, 100), tick(2, "up", 2, 101), tick(3, "down", 0, 100.5)], queues: null,
  limit: { upper: "130000", lower: "70000", near: null }, warnings: [], vi: false, estimate: true, errors: {}, ...over });
const floorOf = (phase, lanes) => ({ lanes, phases: {
  kr: { phase, until: NOW + 600e3, next: { phase: "close_auction", at: NOW + 600e3 } },
  us: { phase: "closed", until: NOW + 6e6, next: { phase: "pre", at: NOW + 6e6 } } }, now: NOW });
const pulseOf = (open) => ({ pulse: ITEMS.map(([provider, symbol]) => ({ provider, symbol, open, workers: open ? 2 : 0, level: 1,
  flow: "even", alarm: false, nextOpen: NOW + 3600e3, events: [], minutes: [], rvol: open ? 1.8 : null, buyShare: null,
  change15: null, change60: null, estimate: true, error: null })) });
const outside = { items: {}, defaults: { kr: "KOSPI", us: "NASDAQ" },
  indexes: { KOSPI: { key: "KOSPI", name: "코스피", symbol: "KOSPI", change: 1.3, weather: "sun", day: "2026-12-14", isToday: true, open: true, source: "toss" } } };
const allLanes = (fn = () => ({})) => ITEMS.map((it, i) => lane(it, fn(i)));

const browser = await ({ firefox, webkit }[process.env.BROWSER] ?? chromium).launch();
const rows = [];
const check = async (id, name, fn) => {
  let ok = false, detail = "";
  try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
  rows.push({ id, name, ok, detail });
};

/** 한 장면을 연다. 응답을 끼우고 장면이 다 지어질 때까지 기다린다. */
async function open({ account = accountOf(), floor = floorOf("regular", allLanes()), open: isOpen = true,
  viewport = { width: 1400, height: 900 }, counter, fail = false, hour = 10 }) {
  const ctx = await browser.newContext({ viewport, timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("페이지 오류:", String(e.message).slice(0, 300)));
  await page.clock.install({ time: new Date(`2026-12-14T${String(hour).padStart(2, "0")}:30:00+09:00`) });
  await page.route("**/api/**", (route) => {
    const url = route.request().url();
    if (counter) counter.n++;
    if (fail) return route.fulfill({ status: 500, body: "Internal Server Error" });
    const body = url.includes("/factory/account") ? account : url.includes("/factory/pulse") ? pulseOf(isOpen)
      : url.includes("/factory/floor") ? floor : url.includes("/factory/phase") ? { phases: floor.phases }
      : url.includes("/factory/outside") ? outside : {};
    return route.fulfill({ json: body });
  });
  await page.goto(BASE);
  if (!fail) await page.waitForFunction(() => window.__plant?.snapshot?.().lines.length >= 0 && document.querySelector(".plant-labels"), null, { timeout: 15000 });
  await page.waitForTimeout(2500);
  return { ctx, page, snap: () => page.evaluate(() => window.__plant.snapshot()) };
}
const text = (page) => page.evaluate(() => document.body.innerText);
/** 장면 좌표 → 화면 좌표로 누른다(정수 배율·카메라 이동을 거친다). */
async function tapWorld(page, x, y) {
  const at = await page.evaluate(([x, y]) => {
    const sc = window.__plant, cm = sc.cameras.main, r = sc.game.canvas.getBoundingClientRect();
    return { x: r.left + (x - cm.worldView.x) * cm.zoom, y: r.top + (y - cm.worldView.y) * cm.zoom };
  }, [x, y]);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(900);
}

// P1·P2·P3 — 정규장: 라인 = 보유, 명판·칠판·간판 글, 벨트·작업자·상자
{
  const { ctx, page, snap } = await open({});
  await page.screenshot({ path: shot("regular") });
  const s = await snap();
  const t = await text(page);
  await check("P1", "라인 하나 = 보유 종목 하나(국장 먼저), 명판에 이름·평가액·수량·손익", async () => {
    const cards = await page.$$eval(".plant-card", (els) => els.map((e) => e.textContent));
    return [s.lines.length === ITEMS.length && cards.length === ITEMS.length && cards[0].includes("삼성전자") && cards[0].includes("₩3,030,000")
      && cards[0].includes("30주") && cards[0].includes("+12.22%") && cards[3].includes("$1,150.00"), `${s.lines.length}줄 · ${cards[0]}`];
  });
  await check("P2", "칠판 = 국장·미장 총 수익률(통화 따로), 간판 = 토스 전체 수익률, 배당·실현 글판", async () => {
    const kr = await page.$eval('.plant-board[data-market="kr"]', (e) => e.textContent);
    const us = await page.$eval('.plant-board[data-market="us"]', (e) => e.textContent);
    const slate = await page.$eval(".plant-slate", (e) => e.textContent);
    return [kr.includes("−6.46%") && kr.includes("₩") && us.includes("+17.74%") && us.includes("$") && t.includes("−1.23%")
      && slate.includes("₩361") && slate.includes("+₩122,500") && slate.includes("(어림)"), `${kr} | ${us} | ${slate}`];
  });
  await page.waitForTimeout(2500);
  const s2 = await snap();
  await check("P3", "정규장: 기계 켜짐·벨트 돎·작업자·체결이 상자가 되어 흐른다", async () =>
    [s2.lines.every((l) => l.machine === "on" && l.moving && l.workers >= 1) && (s2.parcels + s2.pile) > 0 && !s2.dark,
     JSON.stringify({ l: s2.lines[0], parcels: s2.parcels, pile: s2.pile })]);
  await check("P4", "금고 = 올해 배당(₩1,000·$1 에 금괴 하나, 통화 따로) — 2500원→3, $1.2→2", async () => [s.gold === 5, `금괴 ${s.gold}`]);
  await check("P5", "라인을 누르면 반장이 수량·평단·손익을 말하고, 주문은 안 낸다고 밝힌다", async () => {
    const P = await page.evaluate(() => window.__plant.planOf());
    await tapWorld(page, P.lines[0].mx + 10, P.lines[0].my + 10);
    const talk = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
    await page.click(".talk-body").catch(() => {});
    const full = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
    await page.keyboard.press("Escape");
    await tapWorld(page, P.vault.x + 30, P.vault.y + 30);
    const vault = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
    return [talk.includes("삼성전자") && full.includes("30주") && full.includes("주문은 아직") && vault.includes("금고지기") && vault.includes("어림")
      && !/사세요|파세요|하세요/.test(full + vault), `${full.slice(0, 90)} | ${vault.slice(0, 60)}`];
  });
  await check("P6", "날것 오류·계좌번호 글이 화면에 없다", async () => [!RAW.test(t), RAW.exec(t)?.[0] ?? "깨끗"]);
  await ctx.close();
}

// P7 — 장이 닫혔다: 소등, 기계 꺼짐, 벨트 멈춤
{
  const { ctx, page, snap } = await open({ floor: floorOf("closed", allLanes(() => ({ phase: "closed", active: false, ticks: [] }))), open: false, hour: 21 });
  await page.screenshot({ path: shot("closed") });
  const s = await snap();
  await check("P7", "장 닫힘: 소등·기계 꺼짐·벨트 멈춤·작업자 없음", async () =>
    [s.dark && s.lines.every((l) => l.machine === "off" && !l.moving && l.workers === 0), JSON.stringify(s.lines[0])]);
  await ctx.close();
}
// P8 — 애프터마켓: 체결이 난 라인만
{
  const { ctx, snap } = await open({ floor: floorOf("after", allLanes((i) => ({ phase: "after", active: i === 1, ticks: i === 1 ? [tick(1, "up")] : [] }))), open: false });
  const s = await snap();
  await check("P8", "장 밖 근무: 실제 체결이 난 라인만 돈다(목록이 아니라 체결로)", async () =>
    [s.lines[1].moving && s.lines[1].machine === "on" && s.lines.filter((l) => l.moving).length === 1, s.lines.map((l) => (l.moving ? "1" : "0")).join("")]);
  await ctx.close();
}
// P9 — 단일가: 켜져 있되 벨트는 멈춤
{
  const { ctx, snap } = await open({ floor: floorOf("open_auction", allLanes(() => ({ phase: "open_auction", active: false, auction: true }))), open: false });
  const s = await snap();
  await check("P9", "단일가: 기계는 켜지고 벨트는 멈춘다", async () => [s.lines.every((l) => l.machine === "on" && !l.moving), JSON.stringify(s.lines[0])]);
  await ctx.close();
}
// P10·P11·P12 — VI·상한가 근처·유의사항
{
  const { ctx, page, snap } = await open({ floor: floorOf("regular", allLanes((i) => (i === 0 ? { vi: true } : i === 1 ? { limit: { upper: "1", lower: "0", near: "upper" } }
    : i === 2 ? { warnings: [{ code: "OVERHEATED", name: "단기과열" }] } : {}))) });
  await page.screenshot({ path: shot("alarms") });
  const s = await snap();
  await check("P10", "VI: 경보등·경광등, 벨트 멈춤, 명판에 ! 표시", async () =>
    [s.lines[0].machine === "alarm" && s.lines[0].beacon && !s.lines[0].moving && !!(await page.$('.plant-card[data-line="0"] .plant-flag')), JSON.stringify(s.lines[0])]);
  await check("P11", "상한가 근처: 벨트 끝에 상자가 막혀 쌓이고 벨트가 선다", async () => [s.lines[1].jam && !s.lines[1].moving, JSON.stringify(s.lines[1])]);
  await check("P12", "유의사항: 발판에 노란 테이프(라인은 계속 돈다)", async () => [s.lines[2].tape && s.lines[2].moving, JSON.stringify(s.lines[2])]);
  await ctx.close();
}
// P13 — 계좌를 못 읽었다: 사람 말 한 줄, 라인 없음
{
  const { ctx, page, snap } = await open({ account: { available: false, reason: "지금은 토스 계좌에 닿지 않는다 — 잠시 뒤 다시 읽는다." } });
  const s = await snap();
  const t = await text(page);
  await check("P13", "계좌를 못 읽으면 사유 한 줄, 라인 0, 날것 오류 없음", async () =>
    [s.lines.length === 0 && t.includes("토스 계좌에 닿지 않는다") && !RAW.test(t), `${s.lines.length}줄`]);
  await ctx.close();
}
// P14 — 끊김·숨김
{
  const { ctx, page } = await open({ fail: true });
  await page.waitForTimeout(1500);
  const t = await text(page);
  await check("P14", "서버가 죽으면 끊김 띠 하나, 날것 오류 없음", async () => [!!(await page.$(".offline")) && !RAW.test(t), RAW.exec(t)?.[0] ?? "띠만"]);
  await ctx.close();
  const counter = { n: 0 };
  const o = await open({ counter });
  await o.page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await o.page.waitForTimeout(500);
  const before = counter.n;
  await o.page.clock.runFor(30_000);
  await o.page.waitForTimeout(800);
  await check("P15a", "탭이 숨으면 묻지 않는다(30초 동안 요청 0)", async () => [counter.n === before, `${counter.n - before}건`]);
  await o.ctx.close();
}
// P15 — 폰(아이폰 12): 가로 넘침 0, 라인을 누르면 대화
{
  const { ctx, page } = await open({ viewport: { width: 390, height: 664 } });
  await page.screenshot({ path: shot("phone") });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const P = await page.evaluate(() => window.__plant.planOf());
  await tapWorld(page, P.lines[0].mx + 10, P.lines[0].my + 10);
  const talk = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
  await page.screenshot({ path: shot("phone-talk") });
  await check("P15", "폰: 가로 넘침 0, 라인을 누르면 대화가 뜬다", async () => [over <= 0 && talk.includes("삼성전자"), `넘침 ${over}px`]);
  await ctx.close();
}

await browser.close();
let pass = 0;
for (const r of rows) { console.log(`${r.ok ? "✔" : "✘"} ${r.id} ${r.name} — ${r.detail}`); if (r.ok) pass++; }
console.log(`\n${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
