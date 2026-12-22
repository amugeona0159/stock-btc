/** 앱 화면(`#app`, `docs/FACTORY.md` 19단계) 검사 A1~A9. 폰(아이폰 12, 390×664)에서 잰다.
 *
 *  종목 화면에 공장이 붙어 견학 도감이 쌓이므로 도감을 백업했다가 되돌린다.
 *  ⚠ **주문(`/api/factory/order/*`)과 계좌(`/api/factory/account`)는 늘 끼운다**(27단계) — 실제 토스로 주문이 나가면 안 되고,
 *  실제 계좌를 찍은 그림이 공개 저장소에 올라가면 안 된다. 끼운 계좌는 널리 알려진 종목만 쓴다.
 *
 *      cd web; npm run appcheck      # uvicorn(8000) 과 vite(5173) 가 떠 있어야 한다
 */
import fs from "node:fs";
import { chromium, devices } from "playwright";

const BASE = "http://localhost:5173/";
const FOLDER = new URL("../../alerts/", import.meta.url);
const FILES = ["factory-visits.json"].map((n) => new URL(n, FOLDER));
const backup = FILES.map((f) => (fs.existsSync(f) ? fs.readFileSync(f) : null));
const restore = () => FILES.forEach((f, i) => {
  if (backup[i] === null) { if (fs.existsSync(f)) fs.rmSync(f); } else fs.writeFileSync(f, backup[i]);
});
const SHOTS = new URL("../../screenshots/", import.meta.url);
const RAW = /Failed to fetch|NetworkError|TypeError|Internal Server Error|ECONNREFUSED|undefined|NaN/;

const rows = [];
// 토스 종목 목록 데우기 — 서버를 막 띄운 직후엔 목록(4천여 종목) 첫 적재가 30초를 넘겨 A3 이 실패하고 흐름이 끊겼다(26단계 5차, 「2/4」).
// 검사가 재는 것은 찾기 화면이지 첫 적재 속도가 아니므로, 열기 전에 한 번 받아 둔다(최대 90초).
for (let k = 0; k < 9; k++) {
  const r = await fetch("http://localhost:8000/api/search?q=" + encodeURIComponent("삼성전자"), { signal: AbortSignal.timeout(10000) }).then((x) => x.json()).catch(() => null);
  if (JSON.stringify(r ?? "").includes("005930")) break;
}
// 가상 토스(29단계)는 명세 예시에 나오는 종목만 안다 — 시장 날씨(QQQ·SPY)·종목 일봉은 없어 A1·A4 를 잴 수 없다.
// 지어 넣지 않고(가상 토스 규칙) 그 둘만 건너뛰고 밝힌다. 실제 서버로 돌리면 다 잰다.
const VIRTUAL = await fetch("http://localhost:8000/api/setup/status").then((x) => x.json()).then((x) => x.virtual === true).catch(() => false);
const REAL_ONLY = new Set(["A1", "A4"]);
const check = async (id, name, fn) => {
  if (VIRTUAL && REAL_ONLY.has(id)) { rows.push({ id, name, ok: null, detail: "가상 토스 — 명세 예시에 없는 시세라 건너뜀(실제 서버로 잴 것)" }); return; }
  let ok = false, detail = "";
  try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
  rows.push({ id, name, ok, detail });
};
/** 끼운 계좌 — 삼성전자 5주(매수 대기 1건), 애플 2주. 현금 원화·달러. */
const ACCOUNT = { available: true, accountType: "종합매매",
  items: [{ provider: "toss_kr", symbol: "005930", name: "삼성전자", market: "kr", currency: "KRW", quantity: 5, last: 70000, avg: 65000 },
    { provider: "toss_us", symbol: "AAPL", name: "애플", market: "us", currency: "USD", quantity: 2, last: 230, avg: 200 }],
  orders: [{ ref: "r-samsung", symbol: "005930", name: "삼성전자", side: "buy", kind: "limit", price: 69000, quantity: 3, filled: 1, amount: null,
    currency: "KRW", status: "PARTIAL_FILLED", at: "2026-12-15T09:10:00+09:00" }],
  cash: { KRW: 1000000, USD: 50 }, markets: {}, all: {} };
const SHEET = { ok: true, ticket: "T-check", ttl: 120, highValue: false, problems: [], notes: ["끼운 확인표"],
  summary: { what: "삼성전자 1주 지정가 70,000원 매수", symbol: "005930", name: "삼성전자", currency: "KRW", side: "buy", kind: "limit",
    estimate: { price: 70000, gross: 70000, fee: 10.5, feeRate: 0.00015, total: 70010.5, won: null }, cash: 1000000 } };
const sent = [];
/** 모든 창(context)에 건다 — 주문은 서버까지 가지 않는다. */
const guard = async (ctx) => {
  await ctx.route("**/api/factory/order/**", (r) => {
    const url = r.request().url();
    sent.push({ url, body: r.request().postDataJSON?.() ?? null });
    if (url.includes("/confirm")) return r.fulfill({ json: { ok: true, message: "토스에 주문을 넣었어요 — 삼성전자 1주 지정가 70,000원 매수(끼운 응답)", ref: "r-new" } });
    if (url.includes("/cancel")) return r.fulfill({ json: { ...SHEET, summary: { what: "삼성전자 매수 대기 주문 취소 — 남은 2주", symbol: "005930", name: "삼성전자", side: "buy", currency: "KRW", left: 2 } } });
    return r.fulfill({ json: SHEET });
  });
  await ctx.route("**/api/factory/account**", (r) => r.fulfill({ json: ACCOUNT }));
};
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices["iPhone 12"], viewport: { width: 390, height: 664 } });
  await guard(ctx);
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.removeItem("app.watch");           // 처음 연 사람 — 예시 둘
    localStorage.setItem("factory.guided", "1");
  });
  const page = await ctx.newPage();
  await page.goto(BASE + "#app");

  await check("A1", "홈 — 시장 날씨 넷이 숫자로", async () => {
    await page.waitForFunction(() => document.querySelectorAll(".mapp-index[data-index]").length === 4, null, { timeout: 20000 });
    const tiles = await page.$$eval(".mapp-index[data-index]", (els) => els.map((e) => `${e.dataset.index}:${e.querySelector("b")?.textContent}`));
    return [tiles.every((t) => /[+−-]?\d+\.\d\d%$/.test(t)), tiles.join(" ")];
  });
  await check("A2", "홈 — 관심 예시 둘에 값", async () => {
    await page.waitForFunction(() => [...document.querySelectorAll(".mapp-row .px b")].filter((b) => /\d/.test(b.textContent)).length >= 2,
      null, { timeout: 20000 });
    const names = await page.$$eval(".mapp-row .who b", (els) => els.map((e) => e.textContent));
    return [names.includes("삼성전자"), names.join(", ")];
  });
  const homeOver = await overflow(page);
  await page.screenshot({ path: new URL("app-home.png", SHOTS).pathname.slice(1), fullPage: true });

  await page.click(".mapp-tabs a[href='#app/search']");
  await check("A3", "찾기 — 토스 종목으로 나와요", async () => {
    await page.fill(".mapp-search", "삼성전자");
    await page.waitForSelector(".mapp-row[data-symbol='005930']", { timeout: 30000 });   // 첫 검색은 토스 목록 적재를 기다린다
    return [true, await page.textContent(".mapp-row[data-symbol='005930']")];
  });
  const searchOver = await overflow(page);
  await page.screenshot({ path: new URL("app-search.png", SHOTS).pathname.slice(1) });

  await page.click(".mapp-row[data-symbol='005930']");
  await page.waitForTimeout(300);
  const stockUrl = page.url();
  await check("A4", "종목 — 값과 일봉 선, 기간을 바꾸면 점이 는다", async () => {
    await page.waitForSelector(".mapp-chart[data-points]", { timeout: 20000 });
    const a = Number(await page.getAttribute(".mapp-chart", "data-points"));
    await page.click(".mapp-seg button:has-text('1년')");
    await page.waitForFunction((n) => Number(document.querySelector(".mapp-chart[data-points]")?.dataset.points) > n, a, { timeout: 20000 });
    const b = Number(await page.getAttribute(".mapp-chart", "data-points"));
    await page.waitForFunction(() => /\d/.test(document.querySelector(".mapp-price .now")?.textContent ?? ""), null, { timeout: 20000 });
    const now = await page.textContent(".mapp-price .now");
    return [a >= 40 && b > a && /\d/.test(now), `3달 ${a}점 → 1년 ${b}점 · ${now}`];
  });
  await check("A5", "종목 — 이 종목의 공장이 붙어요", async () => {
    await page.waitForSelector(".mapp-factory canvas", { timeout: 15000 });
    return [true, "캔버스 있음"];
  });
  const stockOver = await overflow(page);
  await page.screenshot({ path: new URL("app-stock.png", SHOTS).pathname.slice(1), fullPage: true });

  await check("A6", "실제 주문 — 확인표를 받고 한 번 더 눌러야 나가요(확인 때는 확인표 번호만 가요), 대기 주문 취소도 확인표, 홈은 토스 계좌", async () => {
    await page.waitForSelector(".mapp-trade .ord-ask", { timeout: 15000 });
    const before = sent.length;
    await page.click(".mapp-trade .ord-ask");
    await page.waitForSelector(".mapp-trade .ord-sheet .ord-go", { timeout: 10000 });
    const previewOnly = sent.length === before + 1 && sent.at(-1).url.includes("/preview");
    const sheet = await page.textContent(".mapp-trade .ord-sheet");
    await page.click(".mapp-trade .ord-go");
    await page.waitForSelector(".mapp-trade .ord-result[data-ok='true']", { timeout: 10000 });
    const conf = sent.at(-1);
    const onlyTicket = conf.url.includes("/confirm") && JSON.stringify(Object.keys(conf.body).sort()) === JSON.stringify(["highValue", "ticket"]);
    await page.click(".mapp-trade .ord-po-act button:has-text('취소')");
    await page.waitForSelector(".mapp-trade .ord-sheet .ord-go", { timeout: 10000 });
    const cancelSheet = (await page.textContent(".mapp-trade .ord-sheet")).includes("취소");
    await page.click(".mapp-tabs a[href='#app']");
    await page.waitForSelector(".mapp-card[data-account] .mapp-row[data-symbol='005930']", { timeout: 15000 });
    const home = await page.textContent(".mapp-card[data-account]");
    return [previewOnly && onlyTicket && cancelSheet && sheet.includes("예상 필요 금액") && home.includes("5주") && home.includes("체결 대기 주문 1건"),
      `확인표만 ${previewOnly} · 확인 때 번호만 ${onlyTicket} · 취소 확인표 ${cancelSheet} · 홈 ${home.slice(0, 60)}`];
  });
  await check("A7", "폰 가로 넘침 0 (홈·찾기·종목)", async () => [homeOver <= 0 && searchOver <= 0 && stockOver <= 0, `${homeOver}/${searchOver}/${stockOver}px`]);
  await check("A8", "날것의 오류 글이 없어요", async () => {
    const text = await page.textContent("body");
    const hit = text.match(RAW);
    return [!hit, hit ? hit[0] : "없음"];
  });
  // A9 — 정규장은 닫혔어도 장 밖(애프터·프리·NXT)에 실제 체결이 나면: 종목 공장 라인이 돌고 "휴무" 글은 안 뜬다
  //      (글과 그림이 같은 근거 — 체결 현황 `floor.active`). 체결이 없으면 그대로 "휴무". 맥박(닫힘)·체결 현황을 끼워 둘 다 본다.
  await check("A9", "장 밖 체결이 있으면 휴무라 쓰지 않고, 없으면 휴무", async () => {
    const shutWith = async (active) => {
      const c2 = await browser.newContext({ ...devices["iPhone 12"], viewport: { width: 390, height: 664 } });
      await guard(c2);
      const p2 = await c2.newPage();
      await p2.route("**/api/factory/pulse**", async (r) => {
        try {
          const res = await r.fetch(); const body = await res.json();
          body.pulse = body.pulse.map((x) => ({ ...x, open: false, error: undefined, nextOpen: Date.now() + 3600_000 }));
          await r.fulfill({ response: res, json: body });
        } catch {}
      });
      await p2.route("**/api/factory/floor**", (r) => r.fulfill({ json: { lanes: [{ active, phase: active ? "after" : "closed", auction: false,
        ticks: active ? [{ at: Date.now() - 5000, price: 100, size: 1, side: "up" }] : [] }] } }));
      await p2.goto(stockUrl);
      await p2.locator(".solo .solo-plate").first().waitFor({ timeout: 40000 });
      await p2.waitForTimeout(5000);
      const shut = await p2.locator(".solo .lab.shut").count();
      await c2.close();
      return shut;
    };
    const busy = await shutWith(true), idle = await shutWith(false);
    return [busy === 0 && idle >= 1, `장 밖 체결 있음 → 휴무 글 ${busy}개 · 체결 없음 → ${idle}개`];
  });
  // A10 — 정규장 밖이어도 프리마켓이면 「장이 닫혀 있다」가 아니라 「프리마켓 · 다음 정규장 …」(실계좌 미국 종목으로 봄), 정말 닫혔으면 그대로.
  await check("A10", "종목 — 정규장 밖 프리마켓이면 「프리마켓 · 다음 정규장」, 닫혔으면 「장이 닫혀 있어요」", async () => {
    const wordsWith = async (phase) => {
      const c2 = await browser.newContext({ ...devices["iPhone 12"], viewport: { width: 390, height: 664 } });
      await guard(c2);
      const p2 = await c2.newPage();
      await p2.route("**/api/factory/quotes**", async (r) => {
        try {
          const res = await r.fetch(); const body = await res.json();
          body.quotes = body.quotes.map((x) => ({ ...x, marketOpen: false, holiday: false, phase, nextOpen: Date.now() + 3600_000 }));
          await r.fulfill({ response: res, json: body });
        } catch {}
      });
      await p2.goto(stockUrl);
      const t = await p2.locator("[data-closed]").first().textContent({ timeout: 40000 }).catch(() => "");
      await c2.close();
      return t;
    };
    const pre = await wordsWith("pre"), shut = await wordsWith("closed");
    return [pre.startsWith("프리마켓 · 다음 정규장") && !pre.includes("닫혀") && shut.includes("장이 닫혀 있어요"), `${pre} | ${shut}`];
  });
} catch (e) {
  rows.push({ id: "—", name: "검사 흐름이 멈춤", ok: false, detail: String(e.message ?? e).split("\n")[0] });
} finally {
  await browser.close();
  restore();
}

for (const r of rows) console.log(`${r.ok === null ? "–" : r.ok ? "✓" : "✗"} ${r.id} ${r.name} — ${r.detail}`);
const counted = rows.filter((r) => r.ok !== null);
const passed = counted.filter((r) => r.ok).length;
const skipped = rows.length - counted.length;
console.log(`\n앱 검사 ${passed}/${counted.length}${skipped ? ` (가상 토스라 ${skipped}개 건너뜀)` : ""}`);
process.exit(passed === counted.length ? 0 : 1);
