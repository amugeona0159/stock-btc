/** 단면 공장(`#factory`, docs/FACTORY.md 21단계) 검사 P1~P32. 대응표는 docs/RESEARCH-PLANT.md 4장.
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
  ["toss_us", "SPY", "SPY", "us", "USD", 2, 520, 480],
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
  activity: { "005930": { bought: 3, sold: 0, lastTrade: "2026-12-10", dividends: { KRW: 2500 } }, AAPL: { bought: 0, sold: 1, lastTrade: "2026-12-02", dividends: {} } },
  ...over,
});
let clock = 0;   // 체결 시각은 늘 앞으로 — 장면은 본 시각 뒤의 체결만 새로 친다(토스 체결도 오래된 것부터 온다)
const tick = (_sec, side, size = 1, price = 100) => ({ at: NOW - 60_000 + (++clock) * 10, price, size, side });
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
  indexes: {
    KOSPI: { key: "KOSPI", name: "코스피", symbol: "KOSPI", change: 1.3, weather: "sun", day: "2026-12-14", isToday: true, open: true, source: "toss",
      last: 2650.5, closes: [2580, 2600, 2590, 2610, 2620, 2616.5, 2650.5] },
    KOSDAQ: { key: "KOSDAQ", name: "코스닥", symbol: "KOSDAQ", change: -0.4, weather: "cloud", day: "2026-12-14", isToday: true, open: true, source: "toss",
      last: 850.2, closes: [860, 853.6, 850.2] } } };
const allLanes = (fn = () => ({})) => ITEMS.map((it, i) => lane(it, fn(i)));
const CANDLE_URLS = [];   // 생산 일지가 부른 봉 길이를 본다(P54)
// ⑤ 라인 상세의 생산 일지 — 지어낸 일봉 25개(88,000~103,000 사이를 오가며 끝은 101,000). 시각은 초, 하루씩.
const CANDLES = Array.from({ length: 25 }, (_, i) => {
  const c = 95000 + Math.round(Math.sin(i / 3) * 5000) + i * 200, o = c + (i % 3 === 0 ? 1200 : -900);
  const close = i === 24 ? 101000 : c;
  return { time: 1765670400 - (24 - i) * 86400, open: o, high: Math.max(o, close) + 800, low: Math.min(o, close) - 700 - (i === 5 ? 6000 : 0), close, volume: 1000 + (i * 37) % 400, closed: i < 24 };
});
// 22단계 — 시장 소식(`factory/news.py`)과 라인 상세(`/factory/stock`)의 모양 그대로.
const NEWS0 = { ranks: {}, sectors: {}, investors: {}, fx: null };
const NEWS = { ranks: { kr: { "005930": 3 }, us: {} },
  sectors: { kr: [{ name: "반도체", change: 0.031 }, { name: "조선", change: 0.024 }, { name: "2차전지", change: 0.012 }], us: [] },
  investors: { KOSPI: { date: "2026-12-14", at: "2026-12-14T10:20:00+09:00", foreigner: -1.2e12, institution: 4.2e11, individual: 7.8e11 } },
  fx: { pair: "USD/KRW", rate: 1330.15, change: "down", at: null },
  // 23단계 오늘 시장 게시판 — 국장 급등·급락 + 외국인 순매수(미장은 비어 있다)
  movers: { kr: { at: "2026-12-14T10:15:00+09:00", up: [{ symbol: "290270", name: "휴네시온", change: 0.3 }], down: [{ symbol: "322510", name: "제이엘케이", change: -0.1494 }] } },
  hot: { kr: [{ symbol: "005930", name: "삼성전자", change: 0.012 }, { symbol: "000660", name: "SK하이닉스", change: -0.005 }] },
  foreign: { at: "2026-12-14T10:15:00+09:00", top: [{ symbol: "000660", name: "SK하이닉스", amount: 242805869500 }] } };
// 23단계 내 종목의 업종(`factory/sectors.py` 모양) — 삼성전자 = 반도체(오늘 +3.1%), 애플(ETF 아님)도 업종 있음, 나머지는 아직 없다.
const SECTORS = { ready: true, sectors: { "005930": { name: "반도체", change: 0.031 }, AAPL: { name: "하드웨어", change: -0.004 } } };
// 24단계 호가 잔량(`floor.books`)·돈 길(`account.flows`) 모양 — 삼성은 사려는 쪽이 세 배, 하이닉스는 팔려는 쪽이 많다. 삼성 매수 하나가 결제 대기.
const BOOK = { books: {
  "005930": { bid: 7500, ask: 2500, bidTop: { price: 99900, volume: 1200 }, askTop: { price: 100000, volume: 300 }, bids: [1200, 2000, 1500, 1800, 1000], asks: [300, 500, 600, 400, 700], spread: 100,
    bidPx: [99900, 99800, 99700, 99600, 99500], askPx: [100000, 100100, 100200, 100300, 100400] },
  "000660": { bid: 1000, ask: 4000, bidTop: { price: 134900, volume: 100 }, askTop: { price: 135000, volume: 900 }, bids: [100, 200, 300, 200, 200], asks: [900, 800, 700, 800, 800], spread: 100 } } };
const FLOWS = { flows: { unsettled: [{ side: "buy", symbol: "005930", quantity: 3, amount: 300000, currency: "KRW", date: "2026-12-16" }],
  recent: { KRW: { deposit: 500000, commission: 45, tax: 0 } },
  last: [{ id: "DEPOSIT|2026-12-12", kind: "deposit", dir: 1, amount: 500000, currency: "KRW", symbol: null, quantity: null, at: "2026-12-12T10:00:00+09:00" }] } };
const STANDING = { standing: { "000660": { kind: "suspended", delistDate: null } } };
const STOCK = { sellable: 27, trends: { flows: { day: { date: "2026-12-13", foreigner: -120000, institution: 50000, individual: 70000 }, today: null },
  short: { date: "2026-12-13", rate: 0.0123 }, program: { date: "2026-12-14", net: 30000 }, credit: { date: "2026-12-12", rate: 0.0028 },
  lending: { date: "2026-12-13", balance: 1000000 } } };
// 대기 주문·조건주문·현금·수수료(`factory/desk.py` 모양) — 삼성 매수 대기, 애플 매도 대기, 안 가진 카카오 매수 대기, 하이닉스 조건주문.
const order = (symbol, side, quantity, price, currency = "KRW", name = null) => ({ symbol, name, side, kind: "limit", price, quantity, filled: 0, amount: null,
  currency, status: "PENDING", at: "2026-12-14T09:10:00+09:00" });
const PAPERS = {
  orders: [{ ...order("005930", "buy", 3, 99000), ref: "r-samsung" }, order("AAPL", "sell", 1, 240, "USD"), { ...order("035720", "buy", 5, 41000, "KRW", "카카오"), ref: "r-kakao" }],
  conditional: [{ symbol: "000660", name: "SK하이닉스", market: "kr", type: "SINGLE", status: "WATCHING", quantity: 4, expire: "2027-03-31", ref: "c-hynix",
    legs: [{ kind: "price", side: "sell", trigger: 160000, rate: null, price: null, status: "WATCHING" }] }],
  cash: { KRW: 1234567, USD: 12.5 }, fees: { kr: 0.00015, us: 0.001 } };

// 주문 확인표·결과(`factory/order.py` 모양) — 검사는 서버의 주문 길에 닿지 않는다.
const ORDER_SHEET = { ok: true, ticket: "T-plant", ttl: 120, highValue: false, problems: [], notes: ["끼운 확인표"],
  summary: { what: "삼성전자 1주 지정가 101,000원 매수", symbol: "005930", name: "삼성전자", currency: "KRW", side: "buy", kind: "limit",
    estimate: { price: 101000, gross: 101000, fee: 15, feeRate: 0.00015, total: 101015, won: null }, cash: 1234567 } };
const ORDER_DONE = { ok: true, message: "토스에 주문을 넣었어요 — 삼성전자 1주 지정가 101,000원 매수(끼운 응답)", ref: "r-new" };
const ORDERS_SENT = [];
const COND_SHEET = { ok: true, ticket: "T-cond", ttl: 120, highValue: false, problems: [], notes: ["국내 조건주문은 KRX 정규장에서만 발동해요"],
  summary: { what: "삼성전자 30주 조건주문 — 익절·손절(둘 중 하나) · 만료 2027-01-14", symbol: "005930", name: "삼성전자", currency: "KRW",
    type: "OCO", typeWord: "익절·손절(둘 중 하나)", quantity: 30, expire: "2027-01-14", last: 101000,
    legs: ["₩111,100에 닿으면 ₩111,100 지정가 매도", "또는 ₩96,000에 닿으면 ₩96,000 지정가 매도"], estimate: { gross: 3333000, won: null } } };
// 통합 검색(`/api/search`) 모양 — 카카오는 토스 국내, 같은 이름의 코인 거래쌍은 토스 밖이라 안 나와야 한다.
const SEARCH = { groups: [{ provider: "toss_kr", items: [{ symbol: "035720", label: "카카오 035720", name: "카카오", market: "kr", kind: "stock" }] },
  { provider: "upbit", items: [{ symbol: "KRW-KAKAO", label: "카카오 코인", name: "카카오 코인", market: "crypto", kind: "crypto" }] }], sources: {} };
const browser = await ({ firefox, webkit }[process.env.BROWSER] ?? chromium).launch();
// 보기 설정(`plant/view.ts`) — 예전 검사들은 토스 순서·하루 기록 꼬리표 전부를 전제로 짰다. 그래서 새 창마다 그 설정을 미리 적어 둔다.
//   기본값(업종 구역 → 평가금액, 꼬리표 둘)은 P56 이 RAW_VIEW 로 이 끼움을 끄고 따로 잰다.
let RAW_VIEW = false;
// 처음 한 줄 안내(지시 20-2)는 P63 만 본다 — 나머지 장면 그림이 안내에 덮이지 않게 미리 「본 것」으로 적는다.
let FIRST_HINT = false;
const newContext0 = browser.newContext.bind(browser);
browser.newContext = async (o) => {
  const c = await newContext0(o);
  if (!RAW_VIEW) await c.addInitScript(() => { if (!localStorage.getItem("plant.view")) localStorage.setItem("plant.view",
    JSON.stringify({ order: "toss", days: ["투자자별", "외국인 보유", "프로그램", "공매도", "신용", "대차"], motion: "normal" })); });
  if (!FIRST_HINT) await c.addInitScript(() => localStorage.setItem("plant-first-seen", "1"));
  return c;
};
const rows = [];
const check = async (id, name, fn) => {
  let ok = false, detail = "";
  try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
  rows.push({ id, name, ok, detail });
};

/** 한 장면을 연다. 응답을 끼우고 장면이 다 지어질 때까지 기다린다. */
async function open({ account = accountOf(), floor = floorOf("regular", allLanes()), open: isOpen = true,
  viewport = { width: 1400, height: 900 }, counter, fail = false, hour = 10, news = null, standing = { standing: {} }, setup = null,
  breaker = { breaker: {} }, outsideView = outside, corp = { available: true, ready: true, events: {} }, sectors = SECTORS }) {
  const ctx = await browser.newContext({ viewport, timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("페이지 오류:", String(e.message).slice(0, 300)));
  await page.clock.install({ time: new Date(`2026-12-14T${String(hour).padStart(2, "0")}:30:00+09:00`) });
  await page.route("**/api/**", (route) => {
    const url = route.request().url();
    if (counter) counter.n++;
    if (fail) return route.fulfill({ status: 500, body: "Internal Server Error" });
    // 출입증(25단계) — 실제 서버의 키·.env 를 절대 건드리지 않게 늘 끼운다
    if (url.includes("/api/setup/")) return route.fulfill({ json: setup ? setup(url, route.request()) : { ok: true, problem: null, accounts: 1, chosen: 0 } });
    // 주문(27단계) — 실제 토스로 절대 안 나가게 늘 끼운다. 보낸 몸통은 ORDERS_SENT 에 남는다.
    if (url.includes("/factory/order/")) {
      ORDERS_SENT.push({ url, body: route.request().postDataJSON?.() ?? null });
      return route.fulfill({ json: url.includes("/confirm") ? ORDER_DONE : url.includes("/conditional/") ? COND_SHEET : ORDER_SHEET });
    }
    if (url.includes("/api/search")) return route.fulfill({ json: SEARCH });
    if (url.includes("/api/candles")) { CANDLE_URLS.push(url); return route.fulfill({ json: { candles: CANDLES } }); }
    const body = url.includes("/factory/quotes") ? { quotes: [{ provider: "toss_kr", symbol: "035720", name: "카카오", price: 41000 }] }
      : url.includes("/factory/account") ? (typeof account === "function" ? account() : account) : url.includes("/factory/pulse") ? pulseOf(isOpen)
      : url.includes("/factory/floor") ? floor : url.includes("/factory/phase") ? { phases: floor.phases }
      : url.includes("/factory/breaker") ? breaker : url.includes("/factory/corp-events") ? corp
      : url.includes("/factory/outside") ? outsideView : url.includes("/factory/market") ? (news ?? NEWS0)
      : url.includes("/factory/stock") ? STOCK : url.includes("/factory/sectors") ? (typeof sectors === "function" ? sectors() : sectors)
      : url.includes("/factory/book") ? BOOK : url.includes("/factory/flows") ? FLOWS : url.includes("/factory/standing") ? standing : {};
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
  // 라인 상세(⑤)로 다가가 있으면 밖을 한 번 눌러 물러나는 것과 같다 — 먼저 닫고 누른다.
  if (await page.$('.talk[data-place="side"]')) await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".plant-stage[data-zoom]"), null, { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(60);
  const at = await page.evaluate(([x, y]) => {
    const sc = window.__plant, cm = sc.cameras.main, r = sc.game.canvas.getBoundingClientRect();
    return { x: r.left + (x - window.__plant.view().x) * cm.zoom, y: r.top + (y - window.__plant.view().y) * cm.zoom };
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
    // 명판은 짧게(₩ 만 단위·소수 한 자리), 자세한 값은 title 과 반장 말에.
    const cards = await page.$$eval(".plant-card", (els) => els.map((e) => `${e.textContent}|${e.getAttribute("title")}`));
    return [s.lines.length === ITEMS.length && cards.length === ITEMS.length && cards[0].includes("삼성전자") && cards[0].includes("₩303만")
      && cards[0].includes("30주") && cards[0].includes("+12.2%") && cards[0].includes("₩3,030,000") && cards[3].includes("$1,150.00"), `${s.lines.length}줄 · ${cards[0]}`];
  });
  await check("P2", "맨 위 띠 = 국장·미장 총 수익률(통화 따로), 내 금고 = 토스 전체 수익률, 배당·실현 글판", async () => {
    const kr = await page.$eval('.psum[data-market="kr"]', (e) => e.textContent);
    const us = await page.$eval('.psum[data-market="us"]', (e) => e.textContent);
    const slate = await page.$eval(".plant-slate", (e) => e.textContent);
    return [kr.includes("−6.46%") && kr.includes("₩") && us.includes("+17.74%") && us.includes("$") && t.includes("−1.23%")
      && slate.includes("₩361") && slate.includes("+₩122,500") && slate.includes("일부 제외"), `${kr} | ${us} | ${slate}`];
  });
  await page.waitForTimeout(2500);
  const s2 = await snap();
  await check("P3", "정규장: 기계 켜짐·벨트 돎·작업자·체결이 상자가 되어 흐른다", async () =>
    [s2.lines.every((l) => l.machine !== "off" && l.moving && l.workers >= 1) && (s2.parcels + s2.moved.up + s2.moved.down + s2.moved.flat) > 0 && !s2.dark,
     JSON.stringify({ l: s2.lines[0], parcels: s2.parcels, moved: s2.moved })]);
  await check("P4", "금고 = 올해 배당(₩1,000·$1 에 금괴 하나, 통화 따로) — 2500원→3, $1.2→2", async () => [s.gold === 5, `금괴 ${s.gold}`]);
  await check("P5", "라인을 누르면 반장이 수량·평단·손익을 말해요(군말 없이)", async () => {
    const P = await page.evaluate(() => window.__plant.planOf());
    await tapWorld(page, P.lines[0].mx + 10, P.lines[0].my + 10);
    const talk = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
    await page.click(".talk-body").catch(() => {});
    const full = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
    await page.keyboard.press("Escape");
    await tapWorld(page, P.safe.x + 15, P.safe.y + 18);   // 현금 금고 몸통(글판·이름패 DOM 을 피해서)
    const vault = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
    return [talk.includes("삼성전자") && full.includes("30주") && !full.includes("주문은 아직") && vault.includes("수익 · 입출금") && vault.includes("매매차익에서 제외") && !vault.includes("사장")
      && !/사세요|파세요|하세요/.test(full + vault), `${full.slice(0, 90)} | ${vault.slice(0, 60)}`];
  });
  await check("P6", "날것 오류·계좌번호 글이 화면에 없어요", async () => [!RAW.test(t), RAW.exec(t)?.[0] ?? "깨끗"]);
  await ctx.close();
}

// P45 — 내 토스 주문이 체결되면(체결 수량이 늘면) 금 테 상자: 매수는 내 더미로 들어가고 매도는 더미에서 하역장으로. 처음 읽은 것은 지난 일이라 안 움직인다.
{
  const acc = accountOf({ ...JSON.parse(JSON.stringify(PAPERS)), items: ITEMS.map(item) });
  const { ctx, page, snap } = await open({ account: acc, floor: floorOf("regular", allLanes(() => ({ ticks: [] }))) });
  const s0 = await snap();
  acc.orders[0].filled = 2; acc.orders[0].status = "PARTIAL_FILLED";   // 삼성 매수 3주 중 2주 체결
  acc.orders[1].filled = 1; acc.orders[1].status = "FILLED";           // 애플 매도 1주 체결
  await page.clock.runFor(21_000);
  await page.waitForTimeout(9000);
  const s1 = await snap();
  // 열린 장인데 시장 체결 자료가 비어 있다 — 시장 상자는 하나도 흐르지 않는다(체결을 지어내지 않는다).
  await check("P45", "내 체결 = 금 테 상자 — 매수 체결은 더미로 들어가고 매도 체결은 더미에서 하역장으로(처음 읽은 체결은 안 움직임) · 체결 자료가 비면 시장 상자 0", async () =>
    [s0.moved.mineIn === 0 && s0.moved.mineOut === 0 && s1.moved.mineIn >= 1 && s1.moved.mineOut >= 1 && s1.moved.up + s1.moved.down + s1.moved.flat === 0,
     JSON.stringify({ before: s0.moved, after: s1.moved })]);
  await ctx.close();
}

// P16~P21 — 대응 관계: 더미 = 가치, 체결 = 들어오고 나감, 한국식 색, 딱지·동전, 그림 범례, 지난번 본 뒤로
{
  const { ctx, page, snap } = await open({ standing: STANDING, floor: floorOf("regular", allLanes((i) => (i === 0
    ? { ticks: [tick(1, "up", 1, 100), tick(2, "up", 2, 101), tick(3, "down", 0, 100.5), tick(4, "down", 0, 100.2)] } : { ticks: [] }))) });
  const s = await snap();
  await check("P16", "창고 더미 = 지금 가치 ÷ 산 값(원금 6상자): 삼성 +12%→7(빨간 띠 1), 하이닉스 −10%→5(빈 자리 1), 애플 +28%→8", async () =>
    [s.lines[0].pile === 7 && s.lines[0].gains === 1 && s.lines[1].pile === 5 && s.lines[1].ghosts === 1 && s.lines[3].pile === 8 && s.lines[3].gains === 2,
     s.lines.map((l) => `${l.pile}(+${l.gains}/-${l.ghosts})`).join(" ")]);
  // 시장 체결은 하역장까지 가야 센다(기계 → 벨트 → 선반 뒤 → 세로 벨트 → 바닥 → 하역장) — 더미에서 세던 옛날보다 길이 길다.
  await page.waitForFunction(() => { const m = window.__plant.snapshot().moved; return m.up >= 2 && m.down >= 2; }, null, { timeout: 25000 }).catch(() => {});
  const s2 = await snap();
  await check("P17", "시장 체결은 색과 상관없이(오름 빨강·내림 파랑) 기계 → 벨트 → 하역장으로 내려가고, 내 더미에는 안 들어가요(내 체결이 아니에요)", async () =>
    [s2.moved.up >= 2 && s2.moved.down >= 2 && s2.moved.mineIn === 0 && s2.moved.mineOut === 0, JSON.stringify(s2.moved)]);
  // 하역장 — 아래 벨트 끝 상자가 팔레트에 쌓이고(2열×3단), 찬 팔레트를 지게차가 싣고 나간다. 몰리면 지게차가 둘 이상.
  await page.evaluate(() => window.__plant.dropToDock(14));
  await page.waitForTimeout(1500);
  const dk1 = (await snap()).lift;   // 열린 장이라 하역 일손 둘이 나와 있다(닫힌 장은 P7 이 0 을 잰다)
  await page.waitForTimeout(7000);
  const dk2 = (await snap()).lift;
  await check("P35", "시장처럼 바쁘게 — 체결 있는 라인은 벨트가 빨라지고(없는 라인은 그대로), 내려온 상자는 팔레트에 쌓여 차면 지게차가 실어 가며 몰리면 여러 대가 와요", async () =>
    [s2.lift.speeds[0] > 20 && s2.lift.speeds[1] === 20 && dk1.boxes.reduce((a, b) => a + b, 0) >= 6 && dk1.hands >= 2 && dk2.hauled >= 2 && dk2.fleet >= 2,
     JSON.stringify({ speeds: s2.lift.speeds, dk1, dk2 })]);
  // 24단계 — 주식의 나머지 과정: 호가(잔량 막대), 결제(D+2 봉투), 계좌를 드나드는 돈(기송관 캡슐)
  const bars = await page.$$eval(".plant-card .pc-book", (els) => els.map((e) => {
    const u = parseFloat(getComputedStyle(e).getPropertyValue("--u")), cells = e.getBoundingClientRect().width / u;
    return [e.closest(".plant-card").dataset.line, +(Number(e.style.getPropertyValue("--bidu")) / cells).toFixed(3), cells];
  }));
  await check("P36", "호가 잔량 막대 — 명판 아래 빨강(사려는)·파랑(팔려는) 비율을 그림 칸으로: 삼성 75%, 하이닉스 20%(1칸 안), 호가 없는 종목엔 없어요", async () =>
    [bars.length === 2 && bars.every(([, , c]) => Number.isInteger(Math.round(c * 1000) / 1000))
      && bars.some(([l, v, c]) => l === "0" && Math.abs(v - 0.75) <= 1 / c) && bars.some(([l, v, c]) => l === "1" && Math.abs(v - 0.2) <= 1 / c), JSON.stringify(bars)]);
  const settle = await page.$eval(".pc-settle", (e) => e.textContent).catch(() => "");
  await page.evaluate(() => { const sc = window.__plant; sc.setPlant({ ...sc.plant, post: [{ id: 1, dir: 1, cur: "krw" }, { id: 2, dir: -1, cur: "usd" }] }); });
  await page.waitForTimeout(4000);
  const s3 = await snap();
  await check("P37", "결제 대기 = 현금 금고 봉투 + 「결제 대기 1」, 새 입출금 = 기송관 캡슐(들어옴 내려옴 1 · 나감 올라감 1, 처음 읽은 내역은 안 보냄)", async () =>
    [s.envelope && settle.includes("결제 대기 1") && s.tube && s.post.in === 0 && s3.post.in === 1 && s3.post.out === 1, `봉투 ${s.envelope} · ${settle} · 관 ${s.tube} · 처음 ${JSON.stringify(s.post)} → ${JSON.stringify(s3.post)}`]);
  const halt = await page.$$eval(".pc-halt", (els) => els.map((e) => [e.closest(".plant-card").dataset.line, e.textContent]));
  await check("P38", "거래정지 = 그 라인 벨트에 쇠사슬·자물쇠, 벨트 멈춤·작업자 없음, 명판 아래 「거래정지」(다른 라인은 그대로)", async () =>
    [s.lines[1].chain && !s.lines[1].moving && s.lines[1].workers === 0 && !s.lines[0].chain && s.lines[0].moving && JSON.stringify(halt) === '[["1","거래정지"]]',
     `사슬 ${s.lines.map((l) => l.chain).join(",")} · 벨트 ${s.lines[1].moving} · 작업자 ${s.lines[1].workers} · ${JSON.stringify(halt)}`]);
  await page.screenshot({ path: shot("flows") });   // 24단계 — 호가 막대·거래정지 사슬·기송관·결제 봉투를 한 장에
  await check("P18", "기계 램프 = 오늘 방향(오늘 +1% → 빨강 램프)", async () => [s.lines[0].machine === "up", s.lines[0].machine]);
  const colors = await page.evaluate(() => {
    const up = document.querySelector(".plant-card .up"), down = document.querySelector('.plant-card[data-line="1"] .down');
    return [up && getComputedStyle(up).color, down && getComputedStyle(down).color];
  });
  await check("P19", "한국식 색 — 오름 빨강, 내림 파랑", async () => {
    const red = /rgb\((\d+), (\d+), (\d+)\)/.exec(colors[0] ?? ""), blue = /rgb\((\d+), (\d+), (\d+)\)/.exec(colors[1] ?? "");
    return [!!red && +red[1] > +red[3] && !!blue && +blue[3] > +blue[1], colors.join(" / ")];
  });
  const tags = await page.$$eval(".plant-tag", (els) => els.map((e) => e.textContent));
  await check("P20", "최근 30일 매매 = 명판 딱지(+3주 매수 · −1주 매도), 종목 배당 = 기계 옆 동전(₩2,500 → 3개)", async () =>
    [tags.some((t) => t.includes("+3주 매수")) && tags.some((t) => t.includes("−1주 매도")) && s.lines[0].coins === 3, `${tags.join(", ")} · 동전 ${s.lines[0].coins}`]);
  // 범례는 「?」 를 눌러야 뜬다(평소엔 공장만). Esc 로 닫힌다.
  const hidden = !(await page.$(".plant-key"));
  await page.click(".plant-help");
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("legend") });
  const key = await page.$eval(".plant-key", (e) => e.textContent).catch(() => "");
  const sprites = await page.$$eval(".plant-key .plant-sprite", (els) => els.length);
  // 내려 둔 채 화면이 다시 그려져도(게시판 넘김 5초·자료 갱신) 맨 위로 튀지 않는다 — 초점을 그릴 때마다 다시 주던 버그(26단계 5차)
  const sc0 = await page.$eval(".plant-modal", (e) => { e.scrollTop = 300; return e.scrollTop; });
  await page.waitForTimeout(6000);
  const sc1 = await page.$eval(".plant-modal", (e) => e.scrollTop);
  await check("P43", "「그림 읽는 법」을 내려 두면 다시 그려져도(5초 넘김) 그 자리에 있어요", async () => [sc0 > 0 && sc1 === sc0, `${sc0} → ${sc1}`]);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const closed = !(await page.$(".plant-key"));
  await check("P21", "그림 범례 — 「?」 로 열고 Esc 로 닫는 창, 그림 조각과 한 줄 뜻(더미·원금선·체결·경광등·테이프·시장 이름판·맨 위 띠·전광판·전화)", async () =>
    [hidden && closed && sprites >= 12 && ["원금선", "사는 쪽 체결", "파는 쪽 체결", "빨간 상자", "파란 상자", "경광등", "테이프", "시장 이름판", "맨 위 띠", "전광판", "전화"].every((w) => key.includes(w)),
      `처음 숨김 ${hidden} · 그림 ${sprites}개 · 닫힘 ${closed}`]);
  // 사장은 걷었다(2026-12-17, 사용자 "사장같은거나 굳이 싶잖아") — 아래는 금고방(가구 셋), 비상 전화는 주문 데스크(넓은 창) 또는 현금 금고 위(낮은 창).
  const s44 = await snap(), P44 = await page.evaluate(() => window.__plant.planOf());
  const ph = s44.phone, d1 = P44.desks.find((d) => d.phone), sf = P44.safe;
  const phoneAt = d1 ? (ph.x >= d1.x && ph.x + 10 <= d1.x + 46) : (ph.x >= sf.x && ph.x + 10 <= sf.x + sf.w && ph.y + 7 <= sf.y);
  const bossLeft = await page.evaluate(() => !!document.querySelector(".plant-boss-sign") || /사장/.test(document.querySelector(".plant")?.textContent ?? ""));
  await check("P44", "사장 걷음 — 사장·사장 책상·문패 없음, 금고방 가구 셋, 비상 전화는 주문 데스크 또는 현금 금고 위", async () =>
    [!("boss" in s44) && !bossLeft && P44.cases.length === 2 && !!sf && !("bossDesk" in P44) && phoneAt, `전화 ${JSON.stringify(ph)} 문패·글 ${bossLeft}`]);
  // 전광판 = 지금 도는 시장(국장 정규장)의 지수 — 선은 장면이, 수준·등락은 글로. 맨 위 띠엔 오늘 변화까지.
  const tv = await page.$eval(".plant-banner", (e) => e.textContent).catch(() => "");
  const sTv = await snap();
  const krBoard = await page.$eval('.psum[data-market="kr"]', (e) => e.textContent);
  await check("P23", "전광판 = 국장 시간엔 코스피·코스닥(수준·등락·최근 선), 맨 위 띠에 오늘 변화", async () =>
    [tv.includes("코스피") && tv.includes("2,650.5") && tv.includes("+1.30%") && tv.includes("코스닥") && tv.includes("정규장") && sTv.tv === 7
      && krBoard.includes("오늘") && krBoard.includes("+₩79,000"), `${tv} · 선 ${sTv.tv}점 · ${krBoard}`]);
  await ctx.close();
}
{
  // 지난번 본 뒤로 — 이 브라우저에 1시간 전 모습을 적어 두고 연다.
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, timezoneId: "Asia/Seoul" });
  await ctx.addInitScript((seen) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("plant.seen", JSON.stringify(seen)); sessionStorage.setItem("seeded", "1"); } }, {
    at: Date.now() - 3600e3,
    lines: { "toss_kr:005930": { name: "삼성전자", pile: 6 }, "toss_kr:000660": { name: "SK하이닉스", pile: 5 }, "toss_us:TSLA": { name: "테슬라", pile: 6 } },
    markets: { kr: { value: 7_900_000, currency: "KRW" }, us: { value: 2190, currency: "USD" } }, div: { KRW: 2139 },
  });
  const page = await ctx.newPage();
  await page.route("**/api/**", (route) => {
    const url = route.request().url();
    return route.fulfill({ json: url.includes("/factory/account") ? accountOf() : url.includes("/factory/floor") ? floorOf("regular", allLanes())
      : url.includes("/factory/phase") ? { phases: floorOf("regular", []).phases } : url.includes("/factory/outside") ? outside : url.includes("/factory/pulse") ? pulseOf(true) : {} });
  });
  await page.goto(BASE);
  await page.waitForSelector(".plant-away", { timeout: 15000 }).catch(() => {});
  const away = await page.$eval(".plant-away", (e) => e.textContent).catch(() => "");
  await page.screenshot({ path: shot("away") });
  await check("P22", "지난번 본 뒤로 — 시장별 평가 변화·더미 변화·새/걷어낸 라인·새 배당(보상 없이 보고만)", async () =>
    [away.includes("국내 평가 +₩70,000") && away.includes("평가금액 증가: 삼성전자") && away.includes("신규 매수: NAVER") && away.includes("전량 매도: 테슬라")
      && away.includes("배당 입금 ₩361 · $1.20") && !/축하|보상|하세요/.test(away), away.slice(0, 160)]);
  await ctx.close();
}

// P7 — 장이 닫혔다: 소등, 기계 꺼짐, 벨트 멈춤
{
  const { ctx, page, snap } = await open({ floor: floorOf("closed", allLanes(() => ({ phase: "closed", active: false, ticks: [] }))), open: false, hour: 21 });
  await page.screenshot({ path: shot("closed") });
  const s = await snap();
  await check("P7", "장 닫힘: 소등·기계 꺼짐·벨트 멈춤·작업자 없음(하역 일손도)", async () =>
    [s.dark && s.lines.every((l) => l.machine === "off" && !l.moving && l.workers === 0) && s.lift.hands === 0, `하역 일손 ${s.lift.hands} · ${JSON.stringify(s.lines[0])}`]);
  await ctx.close();
}
// P8 — 애프터마켓: 체결이 난 라인만
{
  const { ctx, snap } = await open({ floor: floorOf("after", allLanes((i) => ({ phase: "after", active: i === 1, ticks: i === 1 ? [tick(1, "up")] : [] }))), open: false });
  const s = await snap();
  await check("P8", "장 밖 근무: 실제 체결이 난 라인만 돈다(목록이 아니라 체결로)", async () =>
    [s.lines[1].moving && s.lines[1].machine !== "off" && s.lines.filter((l) => l.moving).length === 1, s.lines.map((l) => (l.moving ? "1" : "0")).join("")]);
  await ctx.close();
}
// P9 — 단일가: 켜져 있되 벨트는 멈춤
{
  const { ctx, snap } = await open({ floor: floorOf("open_auction", allLanes(() => ({ phase: "open_auction", active: false, auction: true }))), open: false });
  const s = await snap();
  await check("P9", "단일가: 기계는 켜지고 벨트는 멈춰요", async () => [s.lines.every((l) => l.machine !== "off" && !l.moving), JSON.stringify(s.lines[0])]);
  await ctx.close();
}
// P10·P11·P12 — VI·상한가 근처·유의사항
{
  const { ctx, page, snap } = await open({ floor: floorOf("regular", allLanes((i) => (i === 0 ? { vi: true } : i === 1 ? { limit: { upper: "1", lower: "0", near: "upper" } }
    : i === 2 ? { warnings: [{ code: "OVERHEATED", name: "단기과열" }] } : {}))) });
  await page.screenshot({ path: shot("alarms") });
  const s = await snap();
  await check("P10", "VI: 경보등·경광등, 벨트 멈춤, 명판에 ! 표시, 비상 전화가 울려요", async () =>
    [s.lines[0].machine === "alarm" && s.lines[0].beacon && !s.lines[0].moving && s.ringing && !!(await page.$('.plant-card[data-line="0"] .plant-flag')), `${JSON.stringify(s.lines[0])} 전화 ${s.ringing}`]);
  const full = await page.$$eval(".plant-full", (els) => els.map((e) => e.textContent));
  await check("P11", "상한가 근처: 벨트 끝 정체, 벨트가 서고 더미 위에 '만차'", async () => [s.lines[1].jam && !s.lines[1].moving && full.includes("만차"), `${JSON.stringify(s.lines[1])} ${full}`]);
  await check("P12", "유의사항: 발판에 노란 테이프(라인은 계속 돈다)", async () => [s.lines[2].tape && s.lines[2].moving, JSON.stringify(s.lines[2])]);
  await ctx.close();
}
// P13 — 계좌를 못 읽었다: 사람 말 한 줄, 라인 없음
{
  const { ctx, page, snap } = await open({ account: { available: false, reason: "토스에 연결되지 않음 — 잠시 뒤 다시 시도해요." } });
  const s = await snap();
  const t = await text(page);
  await check("P13", "계좌를 못 읽으면 사유 한 줄, 라인 0, 날것 오류 없음", async () =>
    [s.lines.length === 0 && t.includes("토스에 연결되지 않음") && !RAW.test(t), `${s.lines.length}줄`]);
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
  await check("P15a", "탭이 숨으면 묻지 않아요(30초 동안 요청 0)", async () => [counter.n === before, `${counter.n - before}건`]);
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

// P24 — 한 화면에 다 들어가는 가장 큰 배율을 고르고, 2배로도 안 들어가면 탭으로 나누지 않고 생산동을 옆으로 늘려 밀어 본다(26단계 5차)
{
  const many = Array.from({ length: 11 }, (_, k) => item(["toss_kr", `9000${String(k).padStart(2, "0")}`, `종목${k + 1}`, "kr", "KRW", 10, 10000 + k * 100, 10000]));
  const lanesMany = many.map((it) => lane([it.provider, it.symbol]));
  const big = await open({ account: accountOf({ items: many }), floor: floorOf("regular", lanesMany) });
  const bigTabs = await big.page.$$eval(".plant-pages button", (els) => els.length);
  const bigLines = (await big.snap()).lines.length;
  await big.ctx.close();
  const { ctx, page, snap } = await open({ account: accountOf({ items: many }), floor: floorOf("regular", lanesMany), viewport: { width: 1000, height: 600 } });
  const tabs = await page.$$eval(".plant-pages button", (els) => els.length);
  const lines = (await snap()).lines.length;
  const wide = await page.evaluate(() => { const s = window.__plant, cm = s.cameras.main; return { W: s.planOf().W, view: Math.round(cm.width / cm.zoom), x: s.view().x }; });
  const canvas = await page.$eval(".plant-canvas canvas", (c) => Math.round(c.getBoundingClientRect().right));
  // 손가락처럼 오른쪽에서 왼쪽으로 끌면 옆으로 넘어가고, 글판(DOM)이 그림과 같이 움직인다
  const r = await (await page.$(".plant-canvas canvas")).boundingBox();
  await page.mouse.move(r.x + r.width - 20, r.y + r.height / 2); await page.mouse.down();
  await page.mouse.move(r.x + 40, r.y + r.height / 2, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(300);
  const moved = await page.evaluate(() => ({ x: window.__plant.view().x, z: window.__plant.cameras.main.zoom, t: document.querySelector(".plant-labels").style.transform }));
  const more = await page.$$eval(".plant-more", (els) => els.map((e) => e.dataset.side));
  await page.screenshot({ path: shot("store2") });
  await check("P24", "11종목 — 1400×900 은 한 화면에 다(탭 없음), 1000×600 은 탭 없이 생산동을 옆으로 늘려 끌어서 넘긴다(글판이 그림과 같이)", async () =>
    [bigTabs === 0 && bigLines === 11 && tabs === 0 && lines === 11 && wide.W > wide.view && wide.x === 0 && canvas <= 1000
      && moved.x > 0 && moved.t === `translate(${-moved.x * moved.z}px, 0px)` && more.includes("left"),
      `큰 창 탭 ${bigTabs}·라인 ${bigLines} · 작은 창 탭 ${tabs}·라인 ${lines} · 그림 ${wide.W}칸 / 한 화면 ${wide.view}칸 · 끈 뒤 ${moved.x}칸 ${moved.t} · 화살 ${more}`]);
  await ctx.close();
}
// P50 — 구획이 꽉 찬 계좌에서도 공사 현장이 선다(32단계, 실계좌 확인 2026-12-17: 가진 종목 8개가 8칸을 다 채우자 안 가진 종목 매수 주문의 공사 현장이 말없이 빠졌다).
//   배율·넓이를 고를 때 공사 현장 수까지 센다 — 라인 8개는 그대로, 현장 1.
{
  const eight = Array.from({ length: 8 }, (_, k) => item(["toss_kr", `9100${String(k).padStart(2, "0")}`, `종목${k + 1}`, "kr", "KRW", 10, 10000 + k * 100, 10000]));
  const lanes8 = eight.map((it) => lane([it.provider, it.symbol]));
  const only = await open({ account: accountOf({ items: eight }), floor: floorOf("regular", lanes8) });
  const bays8 = await only.page.evaluate(() => window.__plant.planOf().bays.length);
  await only.ctx.close();
  const { ctx, page, snap } = await open({ account: accountOf({ items: eight, orders: [{ ...order("035720", "buy", 1, 41000, "KRW", "카카오"), ref: "r-kakao" }] }), floor: floorOf("regular", lanes8) });
  const s = await snap();
  const card = await page.$eval(".plant-incoming", (e) => e.textContent).catch(() => "");
  await check("P50", "가진 종목이 구획을 꽉 채워도(1400×900 에서 8개) 안 가진 종목 매수 주문의 공사 현장이 서요 — 라인 8 그대로, 현장 1", async () =>
    [bays8 === 0 && s.lines.length === 8 && s.sites === 1 && card.includes("카카오"), `주문 없을 때 빈 구획 ${bays8} · 라인 ${s.lines.length} · 현장 ${s.sites} · ${card}`]);
  await ctx.close();
}
// P51 — 한 화면이 기본, 15개를 넘으면 옆으로(사용자 2026-12-17 "한 창에 들어가는 게 기본이고, 15칸 초과하면 좌우로"):
//   1536×864 에 9종목 = 한 화면(옆으로 안 늘림), 30종목 = 첫 화면에 15개 넘게 보이는 배율로 두고 나머지는 옆으로(아래 줄 배치가 30개를 한 화면에 다 담으면 그대로).
{
  const many = (n) => Array.from({ length: n }, (_, k) => item(["toss_kr", `9200${String(k).padStart(2, "0")}`, `종목${k + 1}`, "kr", "KRW", 10, 10000, 10000]));
  const look = async (n) => {
    const its = many(n);
    const { ctx, page } = await open({ account: accountOf({ items: its }), floor: floorOf("regular", its.map((it) => lane([it.provider, it.symbol]))), viewport: { width: 1536, height: 864 } });
    const r = await page.evaluate(() => { const s = window.__plant, p = s.planOf(), z = s.cameras.main.zoom, view = Math.floor(innerWidth / z);
      return { z, W: p.W, view, lines: p.lines.length, firstScreen: p.lines.filter((l) => l.mx + 110 <= view).length }; });
    await ctx.close();
    return r;
  };
  const r9 = await look(9), r30 = await look(30);
  await check("P51", "한 화면이 기본 — 9종목은 한 화면(옆으로 안 늘림), 30종목은 첫 화면에 15개 이상 + 나머지는 옆으로", async () =>
    [r9.W <= r9.view + 1 && r9.firstScreen === 9 && r30.lines === 30 && r30.firstScreen >= 15 && (r30.W > r30.view || r30.firstScreen === 30), JSON.stringify({ r9, r30 })]);
}
// P52 — 기업 행사 팻말(34단계, DART 공시 — 응답 모양은 `factory/corp_events.py: of()` 그대로): 명판 위 공시 종이 팻말 = 행사 이름·날짜, 누르면 DART 원문.
{
  const ev = (kind, date, extra = {}) => ({ kind, date, title: `주요사항보고서(${kind}결정)`, fix: false, withdrawn: false, url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${date.replaceAll("-", "")}000001`, ...extra });
  const corp = { available: true, ready: true, events: { "005930": [ev("유상증자", "2026-12-09"), ev("감자", "2026-10-01")], "035420": [ev("합병", "2026-11-20", { withdrawn: true })] } };
  const { ctx, page } = await open({ corp });
  const signs = await page.$$eval('.pc-chips a[data-chip="corp"]', (els) => els.map((e) => [e.closest(".plant-card").dataset.line, e.textContent.trim(), e.href, e.target, e.title]));
  await page.screenshot({ path: shot("corp") });
  const P = await page.evaluate(() => window.__plant.planOf());
  await tapWorld(page, P.lines[0].mx + 10, P.lines[0].my + 10);
  await page.click(".talk-body").catch(() => {});
  const talk = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
  await page.keyboard.press("Escape");
  await check("P52b", "라인을 누르면 반장 말 「기업 행사」에 최근 90일 공시 전부(유상증자 12/09 · 감자 10/01)", async () =>
    [talk.includes("기업 행사") && talk.includes("유상증자 12/09") && talk.includes("감자 10/01"), talk.slice(talk.indexOf("기업 행사"), talk.indexOf("기업 행사") + 120)]);
  await check("P52", "기업 행사 팻말 — 국내 종목 명판 위 「유상증자 12/09」(가장 최근 하나, 누르면 DART 원문 새 창), 철회 공시는 「철회」, 행사 없는 라인·미국 종목엔 없어요", async () =>
    [signs.length === 2 && signs[0][0] === "0" && signs[0][1] === "유상증자 12/09" && signs[0][2].includes("rcpNo=20261209") && signs[0][3] === "_blank"
      && signs[0][4].includes("2건") && signs[1][0] === "2" && signs[1][1] === "합병 철회 11/20" && !/사세요|파세요|하세요/.test(signs.map((x) => x[4]).join(" ")),
     JSON.stringify(signs.map((x) => x.slice(0, 2)))]);
  await ctx.close();
}
// P28~P31 — 토스 계좌의 나머지(22단계): 대기 주문 지시서·조건주문 센서·입고 대기·현금 금고·수수료·전광판 넘김·라인 상세
// P39 — 장외 종목(24단계): 상장폐지 뒤 장외로 옮겨 거래되는 종목은 토스에서 ACTIVE + US_ETC, 현재가 0 으로 온다(실제 계좌에서 확인).
{
  const OTC = ["toss_us", "OTCX", "장외 예시", "us", "USD", 100, 0, 0.8];
  const { ctx, page, snap } = await open({ account: accountOf({ ...PAPERS, items: [...ITEMS, OTC].map(item) }), news: NEWS,
    standing: { standing: { OTCX: { kind: "otc", delistDate: null, market: "US_ETC" } } } });
  {
    const so = await snap();
    const card = await page.$eval('.plant-card[data-line="5"]', (e) => e.textContent).catch(() => "");
    const board = await page.$eval('.psum[data-market="us"] .pb-otc', (e) => e.textContent).catch(() => "");
    await check("P39", "장외 종목(토스 ACTIVE + US_ETC, 현재가 0) — 명판 「시세 없음·장외」(−100% 아님), 더미에 손실 빈자리 없음, 맨 위 띠 미장 「시세 없음 1종목」", async () =>
      [card.includes("시세 없음") && card.includes("장외") && !card.includes("−100") && so.lines[5]?.ghosts === 0 && board.includes("시세 없음 1"),
       `${card} · 빈자리 ${so.lines[5]?.ghosts} · ${board}`]);
  }
  const s = await snap();
  const chips = await page.$$eval(".pc-chips, .pc-under", (els) => els.map((e) => e.textContent).join(" | "));
  const incoming = await page.$eval(".plant-incoming", (e) => e.textContent).catch(() => "");
  await page.screenshot({ path: shot("papers") });
  const notes = await page.$$eval(".pn-note", (els) => els.map((e) => [e.dataset.kind, e.textContent, getComputedStyle(e.querySelector("em")).color]));
  const secChips = await page.$$eval(".plant-card .pc-sector", (els) => els.map((e) => [(e.querySelector("b")?.textContent ?? "") + (e.querySelector(".mq-run > span")?.textContent ?? ""), e.querySelector("b")?.className, e.title]));
  await check("P34", "업종 명찰 — 토스 업종 이름 + 오늘 업종 방향 화살표(한국식 색, % 는 마우스), 업종을 모르는 종목엔 없어요", async () =>
    [secChips.length === 2 && secChips.some(([t, c, ti]) => t === "▲반도체" && c === "up" && ti.includes("+3.1%"))
      && secChips.some(([t, c]) => t === "▼하드웨어" && c === "down"), JSON.stringify(secChips)]);
  await check("P33", "오늘 시장 게시판 — 쪽지 셋(급등 빨강·급락 파랑·외국인 순매수), 이름과 숫자", async () =>
    [notes.length === 3 && notes[0][0] === "up" && notes[0][1].includes("휴네시온") && notes[0][1].includes("+30.0%") && notes[0][2] === "rgb(208, 52, 44)"
      && notes[1][0] === "down" && notes[1][1].includes("−14.9%") && notes[1][2] === "rgb(47, 98, 200)" && notes[2][1].includes("SK하이닉스"),
      JSON.stringify(notes)]);
  await page.click('.pn-note[data-kind="down"]'); await page.waitForTimeout(300);
  const rk1 = await page.$eval(".rk", (e) => ({ tab: e.querySelector('.rk-tabs [aria-selected="true"]')?.textContent, rows: e.querySelectorAll(".rk-list li").length,
    first: e.querySelector(".rk-list li")?.textContent, heads: [...document.querySelectorAll(".pn-note small")].map((x) => x.textContent) })).catch(() => null);
  await page.click('.rk-tabs button:has-text("급등")').catch(() => {}); await page.waitForTimeout(200);
  const rk2 = await page.$eval(".rk", (e) => e.querySelector(".rk-list li")?.textContent).catch(() => "");
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  const gone = await page.$(".rk") === null;
  await check("P42", "게시판 쪽지를 누르면 순위 창(급등·급락·거래대금·외인 순매수 탭) — 누른 쪽지의 탭으로 열리고, 쪽지 제목은 같은 꼴(「오늘」 없이)", async () =>
    [rk1 && rk1.tab === "급락" && rk1.rows >= 1 && rk1.first.includes("−14.9%") && rk2.includes("+30.0%") && gone
      && rk1.heads.every((h) => !h.startsWith("오늘") && h.endsWith("1위")), JSON.stringify({ rk1, rk2, gone })]);
  await check("P28", "대기 주문 = 지시서(삼성 매수 빨강·애플 매도 파랑), 조건주문 = 선반 위 센서(하이닉스), 명판 위 딱지, 안 가진 카카오 = 빈 자리 라인 공사(장이 체결될 수 있으면 작업자, 닫혔으면 현장만)", async () =>
    [s.lines[0].slips.buy && !s.lines[0].slips.sell && s.lines[3].slips.sell && s.lines[1].sensor === "on" && !s.lines[2].sensor
      && chips.includes("매수 대기 3주") && chips.includes("거래대금 3위") && chips.includes("감시 1") && s.sites === 1 && incoming.includes("카카오")
      && (incoming.includes("장 닫힘") ? s.siteCrew === 0 : incoming.includes("매수 대기") && s.siteCrew === 1),
      `${JSON.stringify(s.lines.map((l) => [l.slips, l.sensor]))} · ${chips} · 공사 ${s.sites}(작업 ${s.siteCrew}) · ${incoming}`]);
  const cash = await page.$eval(".plant-cash", (e) => e.textContent);
  const P = await page.evaluate(() => window.__plant.planOf());
  await tapWorld(page, P.office.x + 20, P.office.y + 8);
  const office = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
  await check("P29", "현금 금고 = 주문 가능 현금(₩·$ 따로), 사무실이 현금·대기 주문·조건주문·수수료율·환율을 말해요", async () =>
    [cash.includes("₩123.5만") && cash.includes("$12.50") && office.includes("₩1,234,567") && office.includes("수수료율") && office.includes("0.015%")
      && office.includes("대기 주문 3건") && office.includes("1330.15") === false && office.includes("1,330.15"), `${cash} · ${office.slice(0, 260)}`]);
  // P47 — 사무실에서 안 가진 종목 새로 사기: 찾기(토스 종목만) → 고르기 → 주문판 → 확인표. 라인이 없는 입고 대기 주문도 여기서 정정·취소.
  ORDERS_SENT.length = 0;
  const officePending = await page.$$eval(".plant-order .ord-po-what", (es) => es.map((e) => e.textContent)).catch(() => []);
  await page.fill(".plant-order .ord-new-find input", "카카오").catch(() => {});
  await page.waitForSelector(".plant-order .ord-hits button", { timeout: 4000 }).catch(() => {});
  const hitsText = await page.$$eval(".plant-order .ord-hits button", (es) => es.map((e) => e.textContent)).catch(() => []);
  await page.click(".plant-order .ord-hits button").catch(() => {});
  await page.waitForSelector(".plant-order .ord-new .ord", { timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(600);
  const newHead = await page.$eval(".plant-order .ord-new-head", (e) => e.textContent).catch(() => "");
  const newPrice = await page.$eval(".plant-order .ord-new .ord-field input", (e) => e.value).catch(() => "");
  await page.click(".plant-order .ord-new .ord-ask").catch(() => {});
  await page.waitForSelector(".plant-order .ord-new .ord-sheet", { timeout: 3000 }).catch(() => {});
  await page.screenshot({ path: shot("office-newbuy") });
  const pv = ORDERS_SENT.find((x) => x.url.includes("/preview"));
  await check("P47", "사무실 「새 종목 사기」 — 찾기(토스 종목만) → 고르기 → 주문판(지금 값) → 확인표만, 입고 대기 주문도 정정·취소", async () =>
    [hitsText.length === 1 && hitsText[0].includes("카카오") && newHead.includes("카카오") && newPrice === "41000"
      && pv && pv.body.symbol === "035720" && pv.body.provider === "toss_kr" && pv.body.side === "buy" && !ORDERS_SENT.some((x) => x.url.includes("/confirm"))
      && officePending.some((t) => t.includes("카카오")) && officePending.filter((t) => /^(매수|매도)/.test(t)).length === 2 && officePending.some((t) => t.startsWith("한 조건")),
      JSON.stringify({ hitsText, newHead, newPrice, pv: pv?.body, officePending })]);
  await page.keyboard.press("Escape");
  const tapeAt = () => page.$eval(".pb-run", (e) => [e.textContent, new DOMMatrix(getComputedStyle(e).transform).m41]);
  const [tape, x0] = await tapeAt(); await page.waitForTimeout(1500); const [, x1] = await tapeAt();
  await check("P30", "전광판 아랫줄 = 흐르는 시세 띠 — 다른 지수 → 거래대금 위(▲▼) → 오늘 오른 업종 → 코스피 투자자별 순매수 → 환율", async () =>
    [tape.includes("코스닥") && tape.includes("거래대금 위") && tape.includes("삼성전자") && tape.includes("반도체") && tape.includes("−1.20조") && tape.includes("1,330.15원")
      && x1 < x0, `흐름 ${Math.round(x0)}→${Math.round(x1)}px · ${tape.slice(0, 200)}`]);
  await page.mouse.click(5, 5);
  await tapWorld(page, P.lines[0].mx + 10, P.lines[0].my + 10);
  await page.waitForTimeout(800);
  const line = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
  await page.screenshot({ path: shot("papers-talk") });
  await check("P31", "라인을 누르면 그 종목 정보만 표로(내 몫·오늘·주문) — 체결 대기·거래대금 순위·판매 가능 수량·하루 단위 동향(토스 낱말), 그림 뜻풀이(더미·지시서·센서·벨트) 없음", async () =>
    [line.includes("보유:") && line.includes("오늘:") && line.includes("주문:") && !/더미|지시서|센서|벨트|동전|테이프/.test(line)
      && /체결 대기[^,]* 매수 지정가 3주/.test(line) && line.includes("거래대금 국내 3위") && line.includes("판매 가능 수량 27주") && line.includes("외국인 −120,000주")
      && line.includes("매수 평균가") && line.includes("평가금액") && line.includes("매입금액")   // 토스 낱말 그대로(26단계 7차, docs/TOSS-MAP.md)
      && line.includes("공매도 비중 1.23%") && line.includes("신용 잔고율"), line.slice(0, 400)]);
  // P46 — 라인 창의 주문: 첫 누름은 확인표만(토스로 안 나감), 둘째 누름에 확인표 번호만 보낸다. 대기 주문은 정정·취소가 붙는다.
  ORDERS_SENT.length = 0;
  const hasPanel = await page.$(".plant-order .ord") != null;
  const pendingBtns = await page.$$eval(".plant-order .ord-po-act button", (es) => es.map((e) => e.textContent)).catch(() => []);
  await page.click(".plant-order .ord-ask").catch(() => {});
  await page.waitForSelector(".plant-order .ord-sheet", { timeout: 3000 }).catch(() => {});
  const afterAsk = ORDERS_SENT.map((x) => x.url.split("/order/")[1]);
  const sheetText = await page.$eval(".plant-order .ord-sheet", (e) => e.textContent).catch(() => "");
  await page.screenshot({ path: shot("order-sheet") });
  await page.click(".plant-order .ord-sheet .ord-go").catch(() => {});
  await page.waitForSelector(".plant-order .ord-result", { timeout: 3000 }).catch(() => {});
  const conf = ORDERS_SENT.find((x) => x.url.includes("/confirm"));
  const resultText = await page.$eval(".plant-order .ord-result", (e) => e.textContent).catch(() => "");
  await check("P46", "라인 창의 주문 — 첫 누름은 확인표만(토스로 안 나감), 둘째 누름에 확인표 번호만 보냄, 결과는 맨 위 한 줄, 대기 주문엔 정정·취소", async () =>
    [hasPanel && JSON.stringify(afterAsk) === '["preview"]' && sheetText.includes("토스에 주문 넣기") && sheetText.includes("수수료")
      && conf && JSON.stringify(Object.keys(conf.body).sort()) === '["highValue","ticket"]' && conf.body.ticket === "T-plant"
      && resultText.includes("토스에 주문을 넣었어요") && pendingBtns.includes("정정") && pendingBtns.includes("취소")
      && !/accountNo|accountSeq|orderId/.test(sheetText + resultText),
      JSON.stringify({ hasPanel, afterAsk, conf: conf?.body, pendingBtns, sheet: sheetText.slice(0, 120), resultText })]);
  // P48 — 조건주문: [조건주문] → 익절·손절(OCO) → 확인표만 → 확인 때 번호만. 걸어 둔 조건주문은 그 라인에서 고치기·취소(표지로만).
  ORDERS_SENT.length = 0;
  await page.click(".plant-order .ord-mode button:nth-child(2)").catch(() => {});
  await page.waitForSelector(".plant-order .ord-cond", { timeout: 3000 }).catch(() => {});
  await page.click(".plant-order .ord-cond .ord-seg button:nth-child(2)").catch(() => {});   // 익절·손절
  const legsShown = await page.$$eval(".plant-order .ord-leg legend", (es) => es.map((e) => e.textContent)).catch(() => []);
  const trig = await page.$$eval(".plant-order .ord-leg input", (es) => es.map((e) => e.value)).catch(() => []);
  await page.click(".plant-order .ord-cond .ord-ask").catch(() => {});
  await page.waitForSelector(".plant-order .ord-sheet", { timeout: 3000 }).catch(() => {});
  const condSheet = await page.$eval(".plant-order .ord-sheet", (e) => e.textContent).catch(() => "");
  await page.screenshot({ path: shot("cond-sheet") });
  await page.click(".plant-order .ord-sheet .ord-go").catch(() => {});
  await page.waitForTimeout(500);
  const cpv = ORDERS_SENT.find((x) => x.url.includes("/conditional/preview"));
  const cconf = ORDERS_SENT.find((x) => x.url.includes("/confirm"));
  await page.keyboard.press("Escape");
  await tapWorld(page, P.lines[1].mx + 10, P.lines[1].my + 10);
  await page.waitForTimeout(800);
  const condList = await page.$$eval(".plant-order .ord-pending .ord-po-what", (es) => es.map((e) => e.textContent)).catch(() => []);
  await page.screenshot({ path: shot("cond-list") });
  ORDERS_SENT.length = 0;
  const condBtns = await page.$$(".plant-order .ord-pending .ord-po-act button");
  if (condBtns[1]) await condBtns[1].click();
  await page.waitForTimeout(500);
  const ccancel = ORDERS_SENT.find((x) => x.url.includes("/conditional/cancel"));
  await check("P48", "조건주문 — 라인 창 [조건주문] 익절·손절: 두 조건(매도) → 확인표만 → 확인 때 번호만, 걸어 둔 조건주문은 그 라인에서 고치기·취소(표지로만)", async () =>
    [JSON.stringify(legsShown) === '["익절","손절"]' && Number(trig[0]) > 101000 && Number(trig[2]) < 101000
      && cpv && cpv.body.type === "OCO" && cpv.body.first.side === "sell" && cpv.body.second.side === "sell" && cpv.body.symbol === "005930"
      && condSheet.includes("토스에 조건주문 걸기") && condSheet.includes("둘째 조건")
      && cconf && JSON.stringify(Object.keys(cconf.body).sort()) === '["highValue","ticket"]' && cconf.body.ticket === "T-cond"
      && condList.some((t) => t.includes("한 조건") && t.includes("₩160,000")) && ccancel && JSON.stringify(ccancel.body) === '{"ref":"c-hynix"}',
      JSON.stringify({ legsShown, trig, cpv: cpv?.body, conf: cconf?.body, condList, ccancel: ccancel?.body, sheet: condSheet.slice(0, 100) })]);
  await page.keyboard.press("Escape");
  const cards = () => page.$$eval(".plant-card .pc-r strong", (es) => es.map((e) => e.textContent));
  const own = await cards();
  await page.click(".plant-cur"); await page.waitForTimeout(200);
  const krw = await cards();
  await page.click(".plant-cur"); await page.waitForTimeout(200);
  const usd = await cards();
  await page.click(".plant-cur"); await page.waitForTimeout(200);
  const back = await cards();
  await check("P41", "출입 허가 옆 ₩·$ 단추 — 각자 → 모두 원화(토스 환율) → 모두 달러 → 각자, 더하지 않아요", async () =>
    [own.some((t) => t.includes("$")) && own.some((t) => t.includes("₩")) && krw.every((t) => !t.includes("$") && !t.includes("≈"))
      && usd.every((t) => !t.includes("₩") && !t.includes("≈")) && JSON.stringify(back) === JSON.stringify(own), JSON.stringify({ own, krw, usd })]);
  await ctx.close();
}
// P32 — 스크롤 없이 한 화면: 여러 창 크기에서 페이지가 창보다 크지 않고, 공장 그림 전체가 창 안
for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 720], [1024, 700], [390, 664], [360, 740], [320, 568]]) {   // 360·320 — 2배 세운 배치(368)보다 좁은 폰도 1배로 떨어지지 않는다(2026-12-21)
  const { ctx, page } = await open({ viewport: { width: w, height: h } });
  const m = await page.evaluate(() => {
    const r = document.querySelector(".plant-canvas canvas").getBoundingClientRect();
    return { sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth, bottom: Math.round(r.bottom), right: Math.round(r.right),
      lines: window.__plant.snapshot().lines.length, tabs: document.querySelectorAll(".plant-pages button").length, zoom: window.__plant.cameras.main.zoom };
  });
  await page.screenshot({ path: shot(`fit-${w}`) });
  await check(`P32·${w}`, `${w}×${h}: 스크롤 없음·그림이 창 안·2배 이상${w >= 1000 ? "·5종목 한 화면" : "·5종목 다(넓은 공장은 끌어서 넘김)"}`, async () =>
    [m.sh <= h && m.sw <= w && m.bottom <= h && m.right <= w && m.lines === 5 && m.tabs === 0 && m.zoom >= 2, JSON.stringify(m)]);
  await ctx.close();
}
// P53 — ③ 국내동 | 미국동(2026-12-17, 목업 4판): 두 시장이 한 열에 섞이지 않게 열을 가르고, 경계 기둥에 환전 판,
//   미국 라인이 다 쉬면 미국동 바닥만 밤 줄기, 같은 열에서 이어지는 같은 업종 둘 이상은 업종 칸 하나로.
{
  const { ctx, page, snap } = await open({ news: NEWS, floor: floorOf("regular", allLanes((i) => ({ active: ITEMS[i][3] !== "us" }))),
    sectors: { ready: true, sectors: { "005930": { name: "반도체", change: 0.031 }, "000660": { name: "반도체", change: -0.01 }, AAPL: { name: "하드웨어", change: -0.004 } } } });
  await page.waitForTimeout(1500);
  const s = await snap(), P = await page.evaluate(() => window.__plant.planOf());
  const side = s.markets.map((m, i) => [m, P.lines[i].mx < (s.split ?? -1)]);
  const fx = await page.$eval(".plant-fx", (e) => e.textContent).catch(() => "");
  const secTags = await page.$$eval(".plant-card", (es) => es.map((e) => e.querySelector(".pc-sector")?.textContent ?? "").join("|"));
  await page.screenshot({ path: shot("halls") });
  await check("P53", "국내동 | 미국동 — 시장마다 열이 갈리고(국내 왼쪽), 경계 기둥에 환전 판, 미국 라인이 다 쉬면 미국동만 밤, 업종마다 구역 칸(이어진 같은 업종은 하나·업종 딱지는 구역 머리에만)", async () =>
    [s.split != null && side.every(([m, left]) => (m === "us") !== left) && fx.includes("1,330") && s.night.us === true && s.night.kr === false && s.sectorBays === 2
      && secTags.startsWith("▲반도체반도체||") && secTags.includes("하드웨어"),
     JSON.stringify({ split: s.split, side, fx, night: s.night, bays: s.sectorBays, secTags })]);
  await ctx.close();
}
// P54 — ⑤ 라인 상세(목업 4판): 넓은 창에서 라인을 누르면 카메라가 그 라인으로 2배 다가가고(금색 귀), 상세는 오른쪽에 세로로 붙는다.
//   맨 위 생산 일지 = 그 종목 일봉(도트 캔버스 + 평단 금색·현재가 빨강 꼬리표 + 날짜 셋). 밖을 누르면 물러난다. 폰(390)은 예전처럼 아래 창(P15).
{
  const { ctx, page } = await open({ news: NEWS });
  const P = await page.evaluate(() => window.__plant.planOf());
  await tapWorld(page, P.lines[0].mx + 10, P.lines[0].my + 10);
  await page.waitForTimeout(800);
  const d = await page.evaluate(() => {
    const st = document.querySelector(".plant-stage"), zm = document.querySelector(".plant-zoom"), cv = document.querySelector(".lc canvas");
    let ink = 0;
    if (cv) { const px = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; for (let i = 0; i < px.length; i += 4) if (px[i] > 150 || px[i + 2] > 150) ink++; }
    const talk = document.querySelector(".talk"), tr = talk?.getBoundingClientRect(), sr = st?.getBoundingClientRect();
    return { z: window.__plant.cameras.main.zoom, place: talk?.dataset.place, zoom: st?.dataset.zoom, tf: zm?.style.transform ?? "", focus: !!document.querySelector(".plant-focus"), ink,
      tags: [...document.querySelectorAll(".lc-tag")].map((e) => `${e.dataset.k}:${e.textContent}`), days: document.querySelectorAll(".lc-days span").length,
      right: tr && sr ? Math.round(sr.right - tr.right) : null, who: talk?.querySelector(".talk-who")?.textContent,
      head: talk?.querySelector(".ls-head")?.textContent ?? "", tower: [...document.querySelectorAll(".ls-tower > div")].map((e) => `${e.dataset.side}:${e.textContent}`),
      chips: talk?.querySelector(".ls-chips")?.textContent ?? "", more: !!talk?.querySelector("details.talk-more"),
      order: (() => { const o = talk?.querySelector(".plant-order"), m = talk?.querySelector(".talk-more"); return !!o && !!m && !!(o.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING); })() };
  });
  await page.screenshot({ path: shot("line-detail") });
  // 기간 꼬리표 「주」 → 주봉을 부른다 · 하루 기록 꼬리표 → 「신용」을 누르면 그 한 줄 · 「더 보기」는 접힌 표를 연다
  CANDLE_URLS.length = 0;
  await page.click('.lc-tf button:has-text("주")').catch(() => {});
  await page.waitForTimeout(500);
  const dayTabs = await page.$$eval(".ls-days [role=tablist] button", (es) => es.map((e) => e.textContent)).catch(() => []);
  await page.click('.ls-days button:has-text("신용")').catch(() => {});
  const dayLine = await page.$eval(".ls-days p", (e) => e.textContent).catch(() => "");
  await page.click('.ls-days button:has-text("더 보기")').catch(() => {});
  const opened = await page.$eval("details.talk-more", (e) => e.open).catch(() => false);
  // 「더 보기」는 판 안에서만 내린다 — 그림 무대·방이 밀리면 다가간 그림과 글판이 엇갈린다(실계좌로 봄)
  const stageTop = await page.evaluate(() => [".plant-stage", ".plant-room", ".plant"].map((q) => document.querySelector(q)?.scrollTop ?? 0).reduce((a, b) => a + b, 0));
  const tf = { stageTop, asked: CANDLE_URLS.some((u) => u.includes("timeframe=1w")), cap: await page.$eval(".lc figcaption", (e) => e.textContent).catch(() => ""), dayTabs, dayLine, opened };
  await page.mouse.click(60, 300);
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ talk: !!document.querySelector(".talk"), zoom: document.querySelector(".plant-stage")?.dataset.zoom ?? null, tf: document.querySelector(".plant-zoom")?.style.transform ?? "" }));
  await check("P54", "라인 상세 — 넓은 창은 그 라인에 금색 귀(그림이 3배 미만이면 2배로 다가감 — 3배 이상은 이미 커서 그대로), 오른쪽 세로 판 = 머리(이름·현재가·숫자 넷) → 생산 일지(일봉 도트·평단·현재가·날짜) → 호가 상자 탑(5+5층) → 표지 칩 → 하루 기록 꼬리표 → 주문 → 자세히(접힘), 일지 기간 꼬리표(분·일·주), 밖을 누르면 물러난다", async () =>
    [d.place === "side" && d.zoom === "1" && (d.z >= 3 ? d.tf === "" : d.tf.includes("scale(2)")) && d.focus && d.ink > 40 && d.tags.some((t) => t.startsWith("avg:") && t.includes("90,000"))
      && d.tags.some((t) => /^(up|down):/.test(t) && t.includes("101,000")) && d.days === 3
      && d.head.includes("삼성전자") && d.head.includes("평가금액") && d.head.includes("매수 평균가") && d.head.includes("₩101,000")
      && d.tower.length === 10 && d.tower[0] === "bid:99,500" && d.tower[5] === "ask:100,000" && d.chips.includes("VI 없음") && d.more && d.order
      && tf.asked && tf.cap.includes("주봉") && tf.dayTabs[0] === "투자자별" && tf.dayTabs.includes("신용") && tf.dayLine.includes("신용") && tf.opened && tf.stageTop === 0 && d.right != null && d.right < 20 && d.who?.includes("삼성전자")
      && !after.talk && after.zoom === null && !after.tf, JSON.stringify({ d, tf, after })]);
  await ctx.close();
}
// P54b — 그림이 2배인 창(1024×700)에서는 라인 상세가 그 라인으로 2배 다가간다(목업 4판).
{
  const { ctx, page } = await open({ news: NEWS, viewport: { width: 1024, height: 700 } });
  const P = await page.evaluate(() => window.__plant.planOf());
  await tapWorld(page, P.lines[0].mx + 10, P.lines[0].my + 10);
  await page.waitForTimeout(800);
  const d = await page.evaluate(() => ({ z: window.__plant.cameras.main.zoom, place: document.querySelector(".talk")?.dataset.place,
    tf: document.querySelector(".plant-zoom")?.style.transform ?? "", focus: !!document.querySelector(".plant-focus") }));
  await check("P54b", "라인 상세 — 그림이 2배인 창(1024)은 그 라인으로 2배 다가가 금색 귀", async () =>
    [d.z < 3 && d.place === "side" && d.tf.includes("scale(2)") && d.focus, JSON.stringify(d)]);
  await ctx.close();
}
// P55 — ⑥ 견학 공장: 관심 목록(이 브라우저 localStorage 만)에 넣은 안 가진 종목은 견학 라인 — 국내동 끝에 서고, 더미·원금선 없음,
//   명판 「견학」·지금 값은 실제 체결 값, 누르면 안내원 말 + 주문판 + 「견학 끝내기」. 사무실 새 종목 사기에서 「견학 공장으로」로 넣는다.
{
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, timezoneId: "Asia/Seoul" });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("plant.watch", JSON.stringify([{ provider: "toss_kr", symbol: "999990", name: "가나전자" }])); sessionStorage.setItem("seeded", "1"); } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("페이지 오류:", String(e.message).slice(0, 300)));
  const lanes = [...allLanes(), lane(["toss_kr", "999990"], { ticks: [tick(1, "up", 3, 52300)] })];
  await page.route("**/api/**", (route) => {
    const url = route.request().url();
    if (url.includes("/factory/order/") || url.includes("/api/setup/")) return route.fulfill({ json: { ok: true } });
    if (url.includes("/api/search")) return route.fulfill({ json: SEARCH });
    if (url.includes("/api/candles")) return route.fulfill({ json: { candles: CANDLES } });
    const body = url.includes("/factory/account") ? accountOf() : url.includes("/factory/pulse") ? pulseOf(true)
      : url.includes("/factory/floor") ? floorOf("regular", lanes) : url.includes("/factory/phase") ? { phases: floorOf("regular", []).phases }
      : url.includes("/factory/outside") ? outside : url.includes("/factory/market") ? NEWS : url.includes("/factory/quotes") ? { quotes: [{ provider: "toss_kr", symbol: "035720", name: "카카오", price: 41000 }] } : {};
    return route.fulfill({ json: body });
  });
  await page.goto(BASE);
  await page.waitForFunction(() => window.__plant?.snapshot?.().lines.length > 5, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const s = await page.evaluate(() => window.__plant.snapshot());
  const card = await page.$eval(".plant-card[data-watch]", (e) => `${e.dataset.line}|${e.textContent}`).catch(() => "");
  const idx = Number(card.split("|")[0]);
  await page.screenshot({ path: shot("tour") });
  const P = await page.evaluate(() => window.__plant.planOf());
  await tapWorld(page, P.lines[idx].mx + 10, P.lines[idx].my + 10);
  await page.waitForTimeout(600);
  const talk = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
  const hasOrder = !!(await page.$(".talk .ord-box"));
  await page.click(".talk .tour-end").catch(() => {});
  await page.waitForTimeout(800);
  const afterEnd = { cards: await page.$$eval(".plant-card[data-watch]", (es) => es.length), store: await page.evaluate(() => localStorage.getItem("plant.watch")) };
  // 사무실 새 종목 사기 → 카카오 → 「견학 공장으로」
  await tapWorld(page, P.office.x + 20, P.office.y + 8);
  await page.fill(".plant-order .ord-new-find input", "카카오").catch(() => {});
  await page.waitForSelector(".plant-order .ord-hits button", { timeout: 4000 }).catch(() => {});
  await page.click(".plant-order .ord-hits button").catch(() => {});
  await page.click(".plant-order button.ord-new-watch").catch(() => {});
  await page.waitForTimeout(400);
  const added = { mark: await page.$eval(".plant-order .ord-new-watch", (e) => e.textContent).catch(() => ""), store: await page.evaluate(() => localStorage.getItem("plant.watch")) };
  await check("P55", "견학 공장 — 관심 목록 종목은 견학 라인(국내동 끝·더미 없음·명판 「견학」·지금 값 = 실제 체결), 누르면 안내원·주문판·「견학 끝내기」, 새 종목 사기에서 「견학 공장으로」", async () =>
    [s.lines.length === ITEMS.length + 1 && idx === 3 && s.lines[3].pile === 0 && card.includes("가나전자") && card.includes("관심") && card.includes("52,300")
      && talk.includes("관심 종목") && talk.includes("보유하지 않아") && hasOrder && !/사세요|파세요|하세요/.test(talk)
      && afterEnd.cards === 0 && afterEnd.store === "[]" && added.mark.includes("관심 종목") && (added.store ?? "").includes("035720"),
     JSON.stringify({ n: s.lines.length, idx, pile: s.lines[3]?.pile, card, talk: talk.slice(0, 80), hasOrder, afterEnd, added })]);
  await ctx.close();
}
// P56 — 보기 설정 한 벌(`view.ts`, 목업 10장 표): 기본은 업종 구역(구역 평가금액 합 큰 것부터) → 평가금액, 일지 일봉 30개, 하루 기록 꼬리표 둘.
//   머리줄 「보기 설정」 창에서 바꾸면 라인 순서·일지 기본 봉·길이·꼬리표·움직임이 바로 따라오고, 이 브라우저(localStorage)에만 적힌다.
{
  RAW_VIEW = true;
  const { ctx, page } = await open({ news: NEWS });
  RAW_VIEW = false;
  const order = () => page.$$eval(".plant-card", (es) => es.map((e) => [Number(e.dataset.line), e.textContent]).sort((a, b) => a[0] - b[0])
    .map(([, t]) => ["삼성전자", "SK하이닉스", "NAVER", "애플", "SPY"].find((n) => t.includes(n))));
  const first = await order();
  const talkOf = async (name) => {
    const idx = await page.$$eval(".plant-card", (es, n) => Number(es.find((e) => e.textContent.includes(n))?.dataset.line), name);
    const P = await page.evaluate(() => window.__plant.planOf());
    CANDLE_URLS.length = 0;
    await tapWorld(page, P.lines[idx].mx + 10, P.lines[idx].my + 10);
    await page.waitForTimeout(800);
    return { urls: [...CANDLE_URLS], cap: await page.$eval(".lc figcaption", (e) => e.textContent).catch(() => ""),
      days: await page.$$eval(".ls-days [role=tablist] button", (es) => es.map((e) => e.textContent)).catch(() => []) };
  };
  const before = await talkOf("삼성전자");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.click(".plant-viewset");
  const dlg = !!(await page.$('[role=dialog][aria-labelledby="plant-view-title"]'));
  for (const w of ["토스 보유 목록 순서", "주", "60개", "신용", "줄임"]) await page.click(`.plant-view .vs-row button:text-is("${w}")`).catch(() => {});
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("plant.view") ?? "{}"));
  await page.screenshot({ path: shot("view-settings") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const closed = !(await page.$(".plant-view"));
  const second = await order();
  const after = await talkOf("삼성전자");
  const calm = await page.evaluate(() => window.__plant.snapshot().calm);
  await check("P56", "보기 설정 — 기본 = 업종 구역 → 평가금액·일봉 30개·꼬리표 둘, 「보기 설정」 창에서 바꾸면 라인 순서·일지 봉·길이·꼬리표·움직임이 바로 따라온다(이 브라우저에만)", async () =>
    [first.join() === "삼성전자,NAVER,SK하이닉스,애플,SPY" && before.urls.some((u) => u.includes("timeframe=1d") && u.includes("limit=31")) && before.cap.includes("일봉")
      && before.days.join() === "투자자별,더 보기" && dlg && saved.order === "toss" && saved.tf === "1w" && saved.bars === 60 && saved.days?.includes("신용") && saved.motion === "calm"
      && closed && second.join() === "삼성전자,SK하이닉스,NAVER,애플,SPY" && after.urls.some((u) => u.includes("timeframe=1w") && u.includes("limit=61")) && after.cap.includes("주봉")
      && after.days.join() === "투자자별,신용,더 보기" && calm === true,
     JSON.stringify({ first, before, dlg, saved, closed, second, after, calm })]);
  await ctx.close();
}
// P57 — 라인 자리는 종목 구성·배치 설정·업종이 바뀔 때만 다시 정한다(값이 20초마다 바뀌어도 라인이 춤추지 않는다),
//   자리가 바뀌면 열어 둔 라인 상세가 그 종목을 따라간다(같은 번호의 다른 종목으로 말없이 바뀌지 않는다).
{
  let secs = { ready: false, sectors: {} }, acc = accountOf();
  RAW_VIEW = true;
  const { ctx, page } = await open({ news: NEWS, sectors: () => secs, account: () => acc });
  RAW_VIEW = false;
  const order = () => page.$$eval(".plant-card", (es) => es.map((e) => [Number(e.dataset.line), e.textContent]).sort((a, b) => a[0] - b[0])
    .map(([, t]) => ["삼성전자", "SK하이닉스", "NAVER", "애플", "SPY"].find((n) => t.includes(n))));
  const who = () => page.$eval(".talk .talk-who", (e) => e.textContent).catch(() => "");
  const o0 = await order();
  const P = await page.evaluate(() => window.__plant.planOf());
  await tapWorld(page, P.lines[0].mx + 10, P.lines[0].my + 10);
  await page.waitForTimeout(600);
  const w0 = await who();
  secs = { ready: true, sectors: { "000660": { name: "반도체", change: 0.01 } } };
  await page.clock.runFor(31_000);
  await page.waitForTimeout(800);
  const o1 = await order(), w1 = await who();
  acc = accountOf({ items: ITEMS.map((r) => item(r[1] === "035420" ? [...r.slice(0, 6), 400000, r[7]] : r)) });   // NAVER 평가금액이 삼성전자를 넘는다
  await page.clock.runFor(21_000);
  await page.waitForTimeout(800);
  const o2 = await order(), naver = await page.$$eval(".plant-card", (es) => es.find((e) => e.textContent.includes("NAVER"))?.textContent ?? "");
  await check("P57", "라인 자리 붙잡기 — 업종이 오면 구역 순으로 한 번 다시 서고(열린 라인 상세는 그 종목을 따라감), 값만 바뀌면 자리 그대로", async () =>
    [o0.join() === "삼성전자,NAVER,SK하이닉스,애플,SPY" && w0.includes("삼성전자") && o1.join() === "SK하이닉스,삼성전자,NAVER,애플,SPY" && w1.includes("삼성전자")
      && o2.join() === o1.join() && naver.includes("480"),
     JSON.stringify({ o0, w0, o1, w1, o2, naver })]);
  await ctx.close();
}
// P25·P26 — 장 단계가 바뀌면 동 이름판 종 + 한 줄 알림 / 동 이름판 = 그 시장의 지금 장 단계·지수(2026-12-17 ② 벽시계·창 자리를 넘겨받음)
{
  let phase = "regular";
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("페이지 오류:", String(e.message).slice(0, 300)));
  await page.route("**/api/**", (route) => {
    const url = route.request().url();
    const body = url.includes("/factory/account") ? accountOf() : url.includes("/factory/pulse") ? pulseOf(phase === "regular")
      : url.includes("/factory/floor") ? floorOf(phase, allLanes(() => ({ phase, active: phase === "regular" })))
      : url.includes("/factory/phase") ? { phases: floorOf(phase, []).phases } : url.includes("/factory/outside") ? outside
      : url.includes("/factory/market") ? NEWS0 : {};
    return route.fulfill({ json: body });
  });
  await page.goto(BASE);
  await page.waitForFunction(() => window.__plant?.snapshot?.().lines.length > 0, null, { timeout: 15000 });
  await page.waitForTimeout(3500);
  const quiet = await page.evaluate(() => window.__plant.snapshot().bells);
  phase = "close_auction";
  await page.waitForTimeout(4500);
  const rang = await page.evaluate(() => window.__plant.snapshot().bells);
  const notice = await page.$eval(".plant-notice", (e) => e.textContent).catch(() => "");
  await check("P25", "장 단계가 바뀌면(정규장 → 종가 단일가) 동 이름판 종이 울리고 한 줄 알림 — 처음 열 때는 안 울려요", async () =>
    [quiet === 0 && rang >= 1 && notice.includes("국내 종가 단일가"), `처음 ${quiet} · 바뀐 뒤 ${rang} · ${notice}`]);
  const signs = await page.$$eval(".plant-sign", (els) => els.map((e) => ({ m: e.dataset.m, ring: e.dataset.ring, lamp: e.querySelector("i")?.dataset.lamp, t: e.textContent })));
  const kr = signs.find((g) => g.m === "kr"), us = signs.find((g) => g.m === "us");
  const old = await page.evaluate(() => !!document.querySelector(".plant-board") || "clock" in window.__plant.planOf());
  await check("P26", "동 이름판 둘(국내동·미국동) — 지금 장 단계와 불, 종이 울린 이름판은 흔들린다, 칠판·벽시계 없음", async () =>
    [signs.length === 2 && kr?.t.includes("국내 주식") && kr?.t.includes("종가") && kr.lamp === "half" && kr.ring === "1" && us?.t.includes("미국 주식") && !old,
     JSON.stringify(signs)]);
  await ctx.close();
}

// P40 — 공장 출입증(25단계): 키가 없으면 처음 한 번 저절로 열리고, IP·키 안내, 넣은 키를 토스에 물어 사유별로 말한다
{
  const sent = [];
  let state = { ok: false, problem: "keys", accounts: 0, chosen: null };
  const { ctx, page } = await open({
    account: { available: false, setup: "keys", reason: "토스 API 키가 없어 계좌를 연결하지 못했어요 — 공장 화면의 「토스 연결」에서 넣어 주세요." },
    setup: (url, req) => {
      if (url.endsWith("/api/setup/ip")) return { ip: "203.0.113.7" };
      if (url.endsWith("/api/setup/keys") && req.method() === "POST") {
        const b = req.postDataJSON(); sent.push(b);
        state = b.clientSecret === "good-secret-1234" ? { ok: true, problem: null, accounts: 2, chosen: 0 } : { ok: false, problem: "ip", accounts: 0, chosen: null };
      }
      if (url.endsWith("/api/setup/account")) state = { ...state, chosen: req.postDataJSON().index };
      return state;
    } });
  await page.waitForSelector(".sx", { timeout: 5000 }).catch(() => null);
  const first = await page.$eval(".sx", (e) => e.textContent).catch(() => "");
  await page.screenshot({ path: shot("pass") });
  await page.fill('.sx-form input:not([type="password"])', "my-client-id-1");
  await page.fill('.sx-form input[type="password"]', "wrong-secret-12");
  await page.click('.sx-form button[type="submit"]');
  await page.waitForTimeout(400);
  const ipSay = await page.$eval(".sx-state", (e) => e.textContent);
  await page.fill('.sx-form input[type="password"]', "good-secret-1234");
  await page.click('.sx-form button[type="submit"]');
  await page.waitForTimeout(400);
  const okSay = await page.$eval(".sx-state", (e) => e.textContent);
  const accts = await page.$$eval(".sx-accts button", (els) => els.map((e) => e.textContent));
  await page.click(".sx-accts button:nth-of-type(2)");
  await page.waitForTimeout(300);
  const picked = await page.$eval('.sx-accts button[data-on="true"]', (e) => e.textContent).catch(() => "");
  const cleared = await page.$eval('.sx-form input[type="password"]', (e) => e.value);
  await page.screenshot({ path: shot("pass-ok") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const closed = (await page.$(".sx")) === null;
  const headBtn = await page.$eval(".plant-pass", (e) => e.textContent).catch(() => "");
  await check("P40", "출입증 — 키 없으면 저절로 열림, 이 PC IP·발급 길 안내, IP 막힘을 IP 와 함께 말함, 통과하면 계좌를 '첫째·둘째' 로 고름(계좌번호 없음), 비밀값 칸 비움, 머리줄 단추", async () =>
    [first.includes("203.0.113.7") && first.includes("Open API Key 설정") && first.includes("허용 IP 관리") && ipSay.includes("203.0.113.7")
      && okSay.includes("토스 연결됨") && accts.join() === "첫째 계좌,둘째 계좌" && picked === "둘째 계좌" && cleared === "" && closed
      && headBtn.includes("토스 연결") && sent.length === 2 && sent[0].clientId === "my-client-id-1",
     `${ipSay.slice(0, 60)} · ${okSay.slice(0, 30)} · ${accts} · ${picked} · 닫힘 ${closed} · ${headBtn}`]);
  await ctx.close();
}

// P49 — 서킷브레이커 추정(31단계): 코스피 정지 추정이면 코스피 라인만 전원이 내려가고(벨트·작업자 0) 명판 아래 「매매 정지(추정)」,
//        위에 팻말 한 줄 — 「추정」·「어림」을 밝힌다. 코스닥 라인은 그대로 돈다. (검사용 배치: 세 번째 국내 종목을 코스닥 쪽에 둔다)
{
  const row = (key, market, state, level, change, more = {}) => ({ key, market, state, level, change, quietMs: 180_000, late: false, haltMin: 20, estimate: true, ...more });
  const breaker = { breaker: { KOSPI: row("KOSPI", "kr", "halt", 1, -8.4), KOSDAQ: row("KOSDAQ", "kr", "none", 0, -3.1), SP500: row("SP500", "us", "none", 0, null) }, now: NOW };
  const outsideView = { ...outside, items: { "toss_kr:005930": { index: "KOSPI", guessed: false }, "toss_kr:000660": { index: "KOSPI", guessed: false },
    "toss_kr:035420": { index: "KOSDAQ", guessed: false }, "toss_us:AAPL": { index: "NASDAQ", guessed: false }, "toss_us:SPY": { index: "SP500", guessed: false } } };
  const { ctx, page, snap } = await open({ breaker, outsideView });
  await page.waitForTimeout(1500);
  const s = await snap();
  const tags = await page.$$eval(".pc-halt", (els) => els.map((e) => [e.closest(".plant-card").dataset.line, e.textContent]));
  const sign = await page.$eval(".plant-breaker", (e) => e.textContent).catch(() => "");
  await page.screenshot({ path: shot("breaker") });
  await check("P49", "서킷브레이커 추정 — 코스피 정지 추정이면 코스피 라인만 전원 차단(벨트 멈춤·작업자 0)·「매매 정지(추정)」, 코스닥 라인은 그대로, 팻말이 「추정」과 어림인 것을 밝혀요", async () =>
    [!s.lines[0].moving && !s.lines[1].moving && s.lines[0].workers === 0 && s.lines[1].workers === 0 && s.lines[2].moving && s.lines[2].workers > 0
      && JSON.stringify(tags) === '[["0","매매 정지(추정)"],["1","매매 정지(추정)"]]' && sign.includes("매매 일시 정지 추정") && sign.includes("−8.4%")
      && sign.includes("1단계 기준선 −8%") && sign.includes("추정") && !/사세요|파세요|하세요/.test(sign),
     `벨트 ${s.lines.map((l) => l.moving).join(",")} · 작업자 ${s.lines.map((l) => l.workers).join(",")} · ${JSON.stringify(tags)} · ${sign.slice(0, 90)}`]);
  await ctx.close();
}

// P58 — 아래 줄 배치(목업 4판, 2026-12-17 "너가 해"): 넓은 화면에서 가진 라인이 다 들어가면 생산동이 위 전체 폭, 가로 보 아래에 사무실 | 금고방 | 하역장.
//        칸끼리 안 겹치고, 라인은 전부 보 위, 글판은 금고 이름패 위, 체결 상자는 오른쪽 끝 세로 벨트로 내려와 하역장 팔레트에 쌓인다.
{
  const { ctx, page, snap } = await open({ viewport: { width: 1920, height: 1080 } });
  // 첫 상자가 라인 → 세로 벨트 → 아래 벨트 → 하역장 세로 벨트 → 일손 → 팔레트까지 오는 데 10초 남짓
  await page.waitForFunction(() => { const l = window.__plant.snapshot().lift; return l.boxes.some((n) => n > 0) || l.hauled > 0; }, null, { timeout: 30000 }).catch(() => {});
  const P = await page.evaluate(() => window.__plant.planOf()), s = await snap();
  await page.screenshot({ path: shot("strip") });
  const o = P.office, v = P.vault, d = P.dock, beam = P.pillar.y + P.pillar.h;
  const ok = P.strip && d && o.y >= beam && v.y >= beam && d.y >= beam && o.x + o.w <= v.x && v.x + v.w <= d.x && d.x + d.w <= P.W - 6
    && P.lines.every((l) => l.hit.y + l.hit.h <= P.pillar.y) && P.slate.y + P.slate.h <= P.cases[0].y - 13 + 1
    && P.chute && P.chute.x > Math.max(...P.trunks) + 10 && P.door.x < P.dump.x;
  const stacked = s.lift.boxes.reduce((a, b) => a + b, 0) + s.lift.hauled * 6;
  await check("P58", "아래 줄 배치(1920×1080) — 생산동 위 전체 폭, 보 아래 사무실|금고방|하역장(안 겹침), 상자가 세로 벨트로 내려와 하역장 팔레트에 쌓인다", async () =>
    [ok && stacked > 0, `배치 ${ok} · strip ${P.strip} · 칸 ${o.x},${v.x},${d?.x} · 보 ${beam} · 들어온 ${JSON.stringify(s.moved)} · 팔레트 ${JSON.stringify(s.lift.boxes)} 실어 냄 ${s.lift.hauled}`]);
  await ctx.close();
}

// P59 — 환전 통로(목업 4판): 두 동이 열로 갈리고 남는 폭이 있으면 동 사이에 통로(벽 둘·건널 길·벨트 덮개)를 낸다 — 배율·라인 수는 그대로.
//   국내 라인의 세로 벨트는 통로 왼쪽, 미국 라인은 통로 오른쪽. 환전 받음(거래내역)이 들어오면 금 상자가 건널 길을 한 번 건넌다.
{
  const { ctx, page, snap } = await open({ viewport: { width: 1366, height: 768 }, news: NEWS, floor: floorOf("regular", allLanes((i) => ({ active: ITEMS[i][3] !== "us" }))) });
  const P = await page.evaluate(() => window.__plant.planOf());
  const s = await snap(), c = P.corridor;
  const kr = P.lines.filter((_, i) => s.markets[i] !== "us"), us = P.lines.filter((_, i) => s.markets[i] === "us");
  const fx = await page.$eval(".plant-fx", (e) => e.textContent).catch(() => "");
  await page.evaluate(() => { const sc = window.__plant; sc.setPlant({ ...sc.plant, post: [{ id: 1, dir: -1, cur: "krw" }, { id: 2, dir: 1, cur: "usd", fx: true }] }); });
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("corridor") });
  await page.waitForTimeout(1500);
  const s2 = await snap();
  const ok = c && s.split != null && kr.every((l) => l.trunk + 10 <= c.x) && us.every((l) => l.hit.x >= c.x + c.w) && c.walk > c.y && c.walk + 22 < c.y + c.h;
  await check("P59", "환전 통로(1366×768) — 국내동 | 통로 | 미국동(라인이 통로에 안 걸림), 요금판, 환전 받음이면 금 상자가 한 번 건너요(입금은 안 건넘)", async () =>
    [ok && fx.includes("1,330") && s2.fxTrips === 1, JSON.stringify({ c, split: s.split, scale: P.W, fx, trips: s2.fxTrips })]);
  await ctx.close();
}

// P60 — 창밖 날씨(2026-12-18, 사용자: "눈에 봐도 변화가 있을 것"): 위 벽 창은 그 아래 동의 지수 날씨, 하역장 높은 창은 지금 도는 시장의 지수 날씨.
//   국내 지수 비 · 미국 지수 맑음으로 끼우면 두 동 창이 따로 그려진다. 시세가 없는 지수는 날씨를 지어내지 않는다(null).
{
  const outsideView = { ...outside, indexes: { ...outside.indexes, KOSPI: { ...outside.indexes.KOSPI, weather: "rain" }, NASDAQ: { ...outside.indexes.NASDAQ, weather: "sun" } } };
  const { ctx, page, snap } = await open({ viewport: { width: 1366, height: 768 }, outsideView });
  await page.waitForTimeout(500);
  const s = await snap(), w = s.windows ?? [], P = await page.evaluate(() => window.__plant.planOf());
  const top = w.filter((x) => x.m !== "site"), site = w.find((x) => x.m === "site");
  const ok = top.length > 0 && top.every((x) => x.weather === (x.m === "us" ? "sun" : "rain")) && (!P.dock || (site && site.n > 0 && ["sun", "rain"].includes(site.weather)));
  await page.screenshot({ path: shot("windows") });
  await check("P60", "창밖 날씨(1366×768) — 위 벽 창은 아래 동의 지수(국내 비 · 미국 맑음), 하역장이 있으면 높은 창은 지금 도는 시장의 지수", async () => [!!ok, JSON.stringify(w)]);
  await ctx.close();
}

// P61 — 하역장 트럭(39단계): 찬 팔레트를 지게차가 싣고 나갈 때만 하역 문 너머에 트럭이 와 서고(셔터 다 올림), 지게차가 나간 만큼 트럭에 실리며,
//   하역이 잦아들면 문을 닫고 떠난다(셔터 반쯤). 실어 낼 것이 없으면 트럭은 없다 — 빈 트럭을 세워 두지 않는다.
{
  // 장을 닫아 끼운다 — 하역장에 떨군 상자만 남게. 트럭은 내려오는 상자가 6초 끊겨야 떠난다.
  const { ctx, page, snap } = await open({ viewport: { width: 1366, height: 768 }, open: false, floor: floorOf("closed", allLanes(() => ({ phase: "closed", active: false, ticks: [] }))) });
  await page.waitForTimeout(500);
  const t0 = (await snap()).lift.truck;
  await page.evaluate(() => window.__plant.dropToDock(12));
  await page.waitForFunction(() => window.__plant.snapshot().lift.truck?.load >= 1, null, { timeout: 15000 }).catch(() => {});
  const s1 = (await snap()).lift;
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("truck") });
  await page.waitForFunction(() => { const l = window.__plant.snapshot().lift; return l.truck?.at === "none" && l.truck.sent >= 1 && l.truck.slat === -10 && l.out === 0; }, null, { timeout: 25000 }).catch(() => {});
  const s2 = (await snap()).lift;
  await check("P61", "하역장 트럭 — 실어 낼 팔레트가 없으면 트럭 없음(셔터 반쯤), 지게차가 싣고 나가면 문 너머에 와 서서 실린 만큼 차고, 내려오는 상자가 끊기면 떠나요", async () =>
    [t0 && t0.at === "none" && t0.sent === 0 && t0.slat === -10 && s1.truck.at === "docked" && s1.truck.slat === -19 && s1.truck.load >= 1 && s1.truck.load <= s1.hauled
      && s2.truck.at === "none" && s2.truck.sent >= 1 && s2.hauled === 2 && s2.truck.slat === -10, JSON.stringify({ t0, s1: { truck: s1.truck, hauled: s1.hauled }, s2: { truck: s2.truck, hauled: s2.hauled } })]);
  await ctx.close();
}

// P62 — 사무실 서류함(40단계): 주문 데스크 왼쪽 두 칸 서류꽂이. 위 칸 = 체결 대기 주문(매수 빨강 먼저 · 매도 파랑), 아래 칸 = 조건주문(노랑) — 건수만큼만 꽂힌다.
//   주문이 없으면 빈 서류함, 데스크가 없는 배치(낮은 창)는 서류함도 없다.
{
  const a = await open({ viewport: { width: 1920, height: 1080 }, account: accountOf({ ...PAPERS, items: ITEMS.map(item) }) });
  await a.page.waitForTimeout(500);
  const s1 = await a.snap(), P1 = await a.page.evaluate(() => window.__plant.planOf());
  await a.page.screenshot({ path: shot("tray") });
  await a.ctx.close();
  const b = await open({ viewport: { width: 1920, height: 1080 } });
  await b.page.waitForTimeout(500);
  const s2 = await b.snap();
  await b.ctx.close();
  const c = await open({ viewport: { width: 1366, height: 768 }, account: accountOf({ ...PAPERS, items: ITEMS.map(item) }) });
  await c.page.waitForTimeout(500);
  const s3 = await c.snap(), P3 = await c.page.evaluate(() => window.__plant.planOf());
  await c.ctx.close();
  const d = P1.desks[0], t = P1.tray, o = P1.office;
  const fits = t && d && t.x >= o.x + 2 && t.x + 24 <= d.x && t.y >= P1.officeFloor && t.y + 26 <= o.y + o.h;
  await check("P62", "사무실 서류함 — 체결 대기 매수 2 · 매도 1 → 위 칸 빨강 둘·파랑 하나, 조건주문 1 → 아래 칸 노랑 하나. 주문이 없으면 빈 칸, 데스크 없는 배치엔 서류함 없음", async () =>
    [!!fits && JSON.stringify(s1.papers) === JSON.stringify({ top: ["buy", "buy", "sell"], low: 1 }) && s2.papers.top.length === 0 && s2.papers.low === 0 && (P3.desks.length > 0 || (P3.tray === null && s3.papers === null)),
     JSON.stringify({ tray: t, desk: d, s1: s1.papers, s2: s2.papers, s3: s3.papers, desks3: P3.desks.length })]);
}

// P63 — 처음 열었을 때만 한 줄 안내(지시 20-2): 처음엔 뜨고, 아무 데나 누르면 사라지고, 다시 열어도 안 뜬다. 그림 칸 크기는 그대로.
{
  FIRST_HINT = true;
  const a = await open({ viewport: { width: 1366, height: 768 } });
  FIRST_HINT = false;
  await a.page.waitForTimeout(400);
  const first = await a.page.$$eval(".plant-first", (e) => e.map((x) => x.textContent));
  await a.page.mouse.click(5, 300);
  await a.page.waitForTimeout(200);
  const after = await a.page.$$eval(".plant-first", (e) => e.length);
  await a.page.reload(); await a.page.waitForTimeout(800);
  const again = await a.page.$$eval(".plant-first", (e) => e.length);
  await a.ctx.close();
  await check("P63", "처음 열 때만 한 줄 안내 — 처음 1, 누르면 0, 다시 열어도 0", async () =>
    [first.length === 1 && /토스 계좌/.test(first[0]) && after === 0 && again === 0, `처음 ${first.length} · 누른 뒤 ${after} · 다시 ${again}`]);
}

await browser.close();
let pass = 0;
for (const r of rows) { console.log(`${r.ok ? "✔" : "✘"} ${r.id} ${r.name} — ${r.detail}`); if (r.ok) pass++; }
console.log(`\n${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
