// 가상 토스 검사(29단계, 사용자 2026-12-15: "일단 가상으로 해야지") — 화면 → 우리 서버 → 가상 토스를 **진짜로** 끝까지 누른다.
//
//   ① .venv/Scripts/python -m uvicorn marketlens.sandbox.vtoss:app --app-dir server --port 8100
//   ② TOSS_VIRTUAL=http://127.0.0.1:8100 로 우리 서버(8000)   ③ vite(5173)   ④ npm run virtualcheck
//
// plantcheck 는 주문 길을 끼워 넣어 화면만 잰다. 여기는 아무것도 끼우지 않는다 — 대신 **서버가 가상 토스로 떠 있지 않으면 첫 줄에서 멈춘다.**
// (CLAUDE.md: 실제 토스로 나가는 검사를 만들지 말 것.) 가상 장부는 처음에 되돌리고 시작한다.
import { chromium } from "playwright";

const API = "http://127.0.0.1:8000", VT = "http://127.0.0.1:8100", WEB = "http://localhost:5173";
const OUT = new URL(`file:///${(process.env.USERPROFILE || process.env.HOME || ".").replace(/\\/g, "/")}/scratch/ml-shots/`);
const shot = (n) => new URL(`virtual-${n}.png`, OUT).pathname.replace(/^\/([A-Za-z]:)/, "$1");

const acc0 = await (await fetch(`${API}/api/factory/account`)).json().catch(() => ({}));
if (acc0.virtual !== true) {
  console.log("✗ 우리 서버가 가상 토스로 떠 있지 않다(TOSS_VIRTUAL) — 실제 계좌에 누를 수 있으니 여기서 멈춰요");
  process.exit(2);
}
await fetch(`${VT}/__virtual/reset`, { method: "POST" });
await fetch(`${VT}/__virtual/clock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "open" }) });
const vstate = async () => (await fetch(`${VT}/__virtual/state`)).json();
const vprice = (symbol, price) => fetch(`${VT}/__virtual/price`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol, price }) });

let fails = 0;
const check = async (id, what, fn) => {
  let ok = false, note = "";
  try { [ok, note] = await fn(); } catch (e) { note = String(e).slice(0, 200); }
  if (!ok) fails++;
  console.log(`${ok ? "✓" : "✗"} ${id} ${what}${ok ? "" : `\n    ${note}`}`);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("페이지 오류:", String(e.message).slice(0, 300)));
const orderReplies = [];
page.on("response", async (r) => {
  if (r.url().includes("/api/factory/order/")) orderReplies.push(await r.json().catch(() => ({})));
});
// 혹시 중간에 서버가 바뀌어도 실제 계좌로 못 나가게 — 주문 길은 매번 가상인지 다시 묻는다
await page.route("**/api/factory/order/**", async (route) => {
  const a = await (await fetch(`${API}/api/factory/account`)).json().catch(() => ({}));
  return a.virtual === true ? route.continue() : route.abort();
});

await page.goto(`${WEB}/#factory`);
await page.waitForFunction(() => window.__plant?.snapshot?.().lines?.length >= 1, null, { timeout: 30000 });
await page.waitForTimeout(800);
const stamp = await page.$eval(".plant-pass", (e) => [e.dataset.on, e.textContent]).catch(() => []);
await page.screenshot({ path: shot("factory") });
await check("V0", "머리줄에 「연습용 가상 계좌 · 실제 돈 아님」 도장(출입증 단추 자리) — 실제 계좌와 헷갈리지 않게", async () =>
  [stamp[0] === "virtual" && stamp[1].includes("연습용 가상 계좌 · 실제 돈 아님"), JSON.stringify(stamp)]);

async function tapWorld(x, y) {
  const at = await page.evaluate(([x, y]) => {
    const sc = window.__plant, cm = sc.cameras.main, r = sc.game.canvas.getBoundingClientRect();
    return { x: r.left + (x - sc.view().x) * cm.zoom, y: r.top + (y - sc.view().y) * cm.zoom };
  }, [x, y]);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(900);
}
async function openLine(name) {
  const P = await page.evaluate(() => window.__plant.planOf());
  for (const l of P.lines) {
    await page.keyboard.press("Escape");
    await tapWorld(l.mx + 10, l.my + 10);
    const t = await page.$eval(".talk", (e) => e.textContent).catch(() => "");
    if (t.includes(name)) return t;
  }
  return "";
}
const pending = () => page.$$eval(".plant-order .ord-pending .ord-po-what", (es) => es.map((e) => e.textContent)).catch(() => []);
const waitFor = async (fn, ms = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await page.waitForTimeout(400); } return false; };
// 성공 결과는 주문 칸 맨 위 한 줄(`.plant-order > .ord-result`) — 앞 결과가 남아 있으니 글이 바뀔 때까지 기다린다.
const lastResult = () => page.$eval(".plant-order > .ord-result", (e) => e.textContent).catch(() => "");
async function sheetGo() {
  await page.waitForSelector(".plant-order .ord-sheet", { timeout: 6000 });
  const sheet = await page.$eval(".plant-order .ord-sheet", (e) => e.textContent);
  const go = await page.$eval(".plant-order .ord-sheet .ord-go", (e) => e.textContent).catch(() => "");
  const before = await lastResult();
  await page.click(".plant-order .ord-sheet .ord-go");
  await waitFor(async () => { const t = await lastResult(); return t && t !== before; }, 8000);
  return { sheet, go, result: await lastResult() };
}

// V1 — 지정가 매수 2주 ₩71,000(지금 값 아래라 체결 대기로 남는다)
const talk = await openLine("삼성전자");
await page.click('.plant-order .ord-kinds button:has-text("지정가")').catch(() => {});
await page.fill('.plant-order input[aria-label^="주문 가격"]', "71000");
await page.fill('.plant-order input[aria-label="주문 수량"]', "2");
await page.click(".plant-order .ord-ask");
const buy = await sheetGo();
await page.screenshot({ path: shot("buy-result") });
const sawBuy = await waitFor(async () => (await pending()).some((t) => t.includes("₩71,000")));
await check("V1", "지정가 매수 → 확인표(가상 표시) → 「가상 토스에 주문 넣기」 → 결과 한 줄 → 그 라인의 체결 대기에 뜬다", async () =>
  [talk.includes("삼성전자") && buy.sheet.includes("가상 토스 — 실제 계좌로는 아무것도 안 나가요") && buy.go === "가상 토스에 주문 넣기"
    && buy.result.includes("가상 토스에 주문을 넣었어요") && sawBuy && (await vstate()).orders.filter((o) => o.status === "PENDING").length === 1,
    JSON.stringify({ go: buy.go, result: buy.result, pending: await pending() })]);

// V2 — 정정(₩71,500) → 새 번호, 목록에 새 가격만
await page.click('.plant-order .ord-pending .ord-po-act button:has-text("정정")');
await page.fill('.plant-order .ord-po-edit input[aria-label="새 가격"]', "71500");
await page.click(".plant-order .ord-po-edit .ord-ask");
const mod = await sheetGo();
await page.waitForTimeout(300);
const modSeen = await page.$eval(".plant-order > .ord-result", (e) => {
  const r = e.getBoundingClientRect(), box = e.closest(".talk")?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
  return r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
}).catch(() => false);
await page.screenshot({ path: shot("modify-result") });
const sawMod = await waitFor(async () => { const p = await pending(); return p.some((t) => t.includes("₩71,500")) && !p.some((t) => t.includes("₩71,000")); });
const st2 = await vstate();
await check("V2", "정정 → 확인표 → 가상 토스가 새 주문 번호로 바꿔요 → 목록엔 새 가격 하나, 결과 줄이 창 안에 보여요", async () =>
  [mod.go === "가상 토스에 정정 넣기" && mod.result.includes("가상 토스에 정정을 넣었어요") && sawMod && modSeen
    && st2.orders.filter((o) => o.status === "REPLACED").length === 1 && st2.orders.filter((o) => o.status === "PENDING").length === 1,
    JSON.stringify({ result: mod.result, pending: await pending() })]);

// V3 — 취소 → 목록이 빈다
await page.click('.plant-order .ord-pending .ord-po-act button:has-text("취소")');
const can = await sheetGo();
const sawCancel = await waitFor(async () => !(await pending()).some((t) => t.startsWith("매수")));
await check("V3", "취소 → 확인표 → 체결 대기에서 사라진다(보유 그대로 100주)", async () =>
  [can.result.includes("가상 토스에 취소를 넣었어요") && sawCancel && (await vstate()).holdings["005930"].qty === "100", can.result]);

// V4 — 시장가 매수 3주 → 바로 체결 → 라인 수량이 103주로
await page.click('.plant-order .ord-kinds button:has-text("시장가")');
await page.fill('.plant-order input[aria-label="주문 수량"]', "3");
await page.click(".plant-order .ord-ask");
const mkt = await sheetGo();
const st4 = await vstate();
await page.keyboard.press("Escape");
const grew = await waitFor(async () => (await openLine("삼성전자")).includes("103주"), 30000);
await page.screenshot({ path: shot("market-filled") });
await check("V4", "시장가 매수 3주 → 가상 토스에서 바로 체결 → 현금이 줄고 공장 라인이 103주를 말해요", async () =>
  [mkt.result.includes("가상 토스에 주문을 넣었어요") && st4.holdings["005930"].qty === "103" && Number(st4.cash.KRW) < 5000000 - 216000 && grew,
    JSON.stringify({ result: mkt.result, qty: st4.holdings["005930"], cash: st4.cash })]);

// V5 — 익절·손절(OCO) 4주를 걸고, 시세를 익절가로 옮기면 한쪽이 주문이 되어 체결되고 다른 쪽은 저절로 취소된다
await page.click(".plant-order .ord-mode button:nth-child(2)");
await page.waitForSelector(".plant-order .ord-cond", { timeout: 4000 });
await page.click('.plant-order .ord-cond .ord-seg button:has-text("익절")');
await page.fill('.plant-order input[aria-label="조건주문 수량"]', "4");
const legs = await page.$$eval(".plant-order .ord-leg input", (es) => es.map((e) => e.value));
await page.click(".plant-order .ord-cond .ord-ask");
const oco = await sheetGo();
const st5a = await vstate();
await page.screenshot({ path: shot("oco-placed") });
await vprice("005930", legs[0]);
const st5 = await vstate();
const c = st5.conds[0] || {};
await check("V5", "익절·손절 → 「가상 토스에 조건주문 걸기」 → 감시 중 → 시세가 익절가에 닿으면 매도 체결, 손절 쪽은 저절로 취소", async () =>
  [oco.go === "가상 토스에 조건주문 걸기" && oco.result.includes("가상 토스에 조건주문을 걸었어요") && st5a.conds.length === 1 && st5a.conds[0].status === "WATCHING"
    && c.status === "COMPLETED" && c.second?.status === "CANCELED" && st5.holdings["005930"].qty === "99",
    JSON.stringify({ legs, result: oco.result, cond: c.status, second: c.second?.status, qty: st5.holdings["005930"] })]);

// V6 — 화면으로 나간 주문 응답 어디에도 토스 번호·계좌 번호가 없다, 전부 가상 표시
await check("V6", "주문 응답 전부 virtual 표시 · orderId·conditionalOrderId·accountNo·accountSeq 가 화면으로 안 나가요", async () =>
  [orderReplies.length >= 10 && orderReplies.every((r) => r.virtual === true) && !/orderId|conditionalOrderId|accountNo|accountSeq/.test(JSON.stringify(orderReplies)),
    `${orderReplies.length}건`]);

// V7 — 앱 화면(#app)도 늘 「가상 토스」 띠
await page.goto(`${WEB}/#app`);
await page.waitForSelector(".mapp-virtual", { timeout: 15000 }).catch(() => {});
const band = await page.$eval(".mapp-virtual", (e) => e.textContent).catch(() => "");
await page.screenshot({ path: shot("app") });
await check("V7", "앱 화면 맨 위에 「가상 토스」 띠", async () => [band.includes("가상 토스"), band]);

// V8~V13 — 지시 17-3: 경우마다 화면 글과 기록이 맞는지. 확인표는 API 로 받고(화면이 보이는 글과 같은 칸), 두 번 누르기는 화면에서.
const H = { "content-type": "application/json", Origin: API };
const opost = async (p, b) => (await fetch(`${API}/api/factory/order/${p}`, { method: "POST", headers: H, body: JSON.stringify(b) })).json();
const pv = (b) => opost("preview", { provider: "toss_kr", symbol: "005930", ...b });
const LOGF = new URL(`file:///${process.cwd().replace(/\\/g, "/")}/../alerts/orders.virtual.jsonl`);
const { readFileSync } = await import("node:fs");
const logLines = () => { try { return readFileSync(LOGF, "utf-8").trim().split("\n").filter(Boolean); } catch { return []; } };
const said = (r) => [...(r.problems ?? []), ...(r.notes ?? []), r.message ?? ""].join(" / ");

const sell = await pv({ side: "sell", kind: "limit", quantity: "1", price: "80000" });
const before8 = logLines().length;
const sold = sell.ticket ? await opost("confirm", { ticket: sell.ticket }) : {};
const st8 = await vstate(), log8 = logLines();
await check("V8", "지정가 매도 1주 → 확인표 → 넣었어요 → 가상 장부에 SELL 대기, 기록 한 줄(ok·같은 문장)", async () =>
  [sell.ok && sold.ok && st8.orders.some((o) => o.side === "SELL" && o.status === "PENDING" && o.price === "80000")
    && log8.length === before8 + 1 && JSON.parse(log8.at(-1)).ok === true && sold.message.includes(JSON.parse(log8.at(-1)).what),
    JSON.stringify({ sold: sold.message, last: log8.at(-1) })]);
// 반대쪽 대기가 있으면 토스가 안 받는다 — 다음 경우를 깨끗하게 보려고 그 매도를 취소해 둔다
const ref8 = sold.ref; if (ref8) { const c8 = await opost("cancel", { ref: ref8 }); if (c8.ticket) await opost("confirm", { ticket: c8.ticket }); }

const poor = await pv({ side: "buy", kind: "limit", quantity: "1000", price: "72000" });
const over = await pv({ side: "sell", kind: "limit", quantity: "500", price: "80000" });
const zero = await pv({ side: "buy", kind: "limit", quantity: "0", price: "72000" });
await check("V9", "잔고 부족·판매 가능 초과·수량 0 → 확인표 없음, 무엇이 모자라고 어떻게 하면 되는지 한 줄", async () =>
  [!poor.ok && !poor.ticket && /매수 가능 금액.*모자라요.*수량을 줄여/.test(said(poor))
    && !over.ok && !over.ticket && /판매 가능 수량 \d+주보다 많아요/.test(said(over))
    && !zero.ok && !zero.ticket && /0보다 커야/.test(said(zero)),
    JSON.stringify({ poor: said(poor), over: said(over), zero: said(zero) })]);

await fetch(`${VT}/__virtual/clock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "closed" }) });
const shut = await pv({ side: "buy", kind: "limit", quantity: "1", price: "71000" });
await fetch(`${VT}/__virtual/clock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "open" }) });
await check("V10", "장 닫힘 → 확인표는 주되 「장이 닫힌 때예요 — 토스가 받지 않거나 다음 장까지」를 적는다", async () =>
  [shut.ok && /장이 닫힌 때/.test(said(shut)), said(shut)]);

const mk = await pv({ side: "sell", kind: "market", quantity: "1" });
const q0 = (await vstate()).holdings["005930"].qty;
const mkDone = mk.ticket ? await opost("confirm", { ticket: mk.ticket }) : {};
const q1 = (await vstate()).holdings["005930"].qty;
await check("V11", "시장가 매도 1주 → 바로 체결 → 보유가 한 주 준다", async () =>
  [mk.ok && mkDone.ok && Number(q1) === Number(q0) - 1, JSON.stringify({ q0, q1, m: mkDone.message })]);

const twice = await pv({ side: "buy", kind: "limit", quantity: "1", price: "70000" });
const once = await opost("confirm", { ticket: twice.ticket });
const again = await opost("confirm", { ticket: twice.ticket });
const n70 = (await vstate()).orders.filter((o) => o.price === "70000" && o.status === "PENDING").length;
await check("V12", "같은 확인표 두 번 → 주문은 하나, 두 번째는 「이미 썼어요」(「2분이 지났어요」가 아니라)", async () =>
  [once.ok && !again.ok && /이미 썼어요/.test(again.message) && n70 === 1, JSON.stringify({ again: again.message, n70 })]);

// 화면에서 「가상 토스에 주문 넣기」를 빠르게 두 번 — 주문은 하나
await page.goto(`${WEB}/#factory`);
await page.waitForFunction(() => window.__plant?.snapshot?.().lines?.length >= 1, null, { timeout: 30000 });
await page.waitForTimeout(800);
await openLine("삼성전자");
await page.click('.plant-order .ord-kinds button:has-text("지정가")').catch(() => {});
await page.fill('.plant-order input[aria-label^="주문 가격"]', "69000");
await page.fill('.plant-order input[aria-label="주문 수량"]', "1");
await page.click(".plant-order .ord-ask");
await page.waitForSelector(".plant-order .ord-sheet .ord-go", { timeout: 6000 });
await page.dblclick(".plant-order .ord-sheet .ord-go").catch(() => {});
await page.waitForTimeout(2500);
const n69 = (await vstate()).orders.filter((o) => o.price === "69000" && o.status === "PENDING").length;
const r13 = await lastResult();
await page.screenshot({ path: shot("double-click") });
await check("V13", "화면에서 주문 단추를 빠르게 두 번 → 가상 장부에 주문 하나, 결과 한 줄은 넣었어요", async () =>
  [n69 === 1 && r13.includes("넣었어요"), JSON.stringify({ n69, r13 })]);

// V14 — 남은것 11: 가상 토스는 지난 시세를 지어내지 않아 첫 차트가 봉 두 개다. 빈 차트로 두지 않고 까닭 + 야후로 가는 길.
await page.goto(`${WEB}/#chart?provider=toss_kr&symbol=005930&tf=1d`);
await page.waitForSelector(".chart-thin", { timeout: 20000 }).catch(() => {});
const thin = (await page.locator(".chart-thin").textContent().catch(() => "")) ?? "";
await page.screenshot({ path: shot("thin-chart") });
await page.locator(".chart-thin button").click().catch(() => {});
await page.waitForFunction(() => document.querySelector(".topbar > select")?.value === "yahoo", null, { timeout: 15000 }).catch(() => {});
const after = await page.evaluate(() => ({ p: document.querySelector(".topbar > select")?.value, thin: document.querySelectorAll(".chart-thin").length }));
await check("V14", "가상 토스 첫 차트 → 「지난 시세가 없어요」 띠, 누르면 같은 종목 야후(005930.KS)로", async () =>
  [/지난 시세가 없어요/.test(thin) && after.p === "yahoo" && after.thin === 0, JSON.stringify({ thin, after })]);

await browser.close();
console.log(fails ? `✗ ${fails}개 실패` : "✓ 전부 통과");
process.exit(fails ? 1 : 0);
