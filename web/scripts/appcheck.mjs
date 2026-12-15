/** 앱 화면(`#app`, `docs/FACTORY.md` 19단계) 검사 A1~A9. 폰(아이폰 12, 390×664)에서 잰다.
 *
 *  사고팔기를 하므로 게임 지갑을, 종목 화면에 공장이 붙어 견학 도감이 쌓이므로 도감을 백업했다가 되돌린다.
 *
 *      cd web; npm run appcheck      # uvicorn(8000) 과 vite(5173) 가 떠 있어야 한다
 */
import fs from "node:fs";
import { chromium, devices } from "playwright";

const BASE = "http://localhost:5173/";
const FOLDER = new URL("../../alerts/", import.meta.url);
const FILES = ["game.json", "factory-visits.json"].map((n) => new URL(n, FOLDER));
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
const check = async (id, name, fn) => {
  let ok = false, detail = "";
  try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
  rows.push({ id, name, ok, detail });
};
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices["iPhone 12"], viewport: { width: 390, height: 664 } });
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
  await check("A3", "찾기 — 토스 종목으로 나온다", async () => {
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
  await check("A5", "종목 — 이 종목의 공장이 붙는다", async () => {
    await page.waitForSelector(".mapp-factory canvas", { timeout: 15000 });
    return [true, "캔버스 있음"];
  });
  const stockOver = await overflow(page);
  await page.screenshot({ path: new URL("app-stock.png", SHOTS).pathname.slice(1), fullPage: true });

  await check("A6", "게임 사고팔기 — 열린 장은 체결, 닫힌 장은 막고 까닭을 적는다", async () => {
    await page.waitForFunction(() => document.querySelector(".mapp-trade .buy") && /\d/.test(document.querySelector(".mapp-price .now")?.textContent ?? ""));
    const closed = await page.$("[data-closed]");
    if (closed) {
      const off = await page.isDisabled(".mapp-trade .buy");
      return [off, `닫힘: ${await closed.textContent()}`];
    }
    await page.click(".mapp-trade .buy");
    await page.waitForFunction(() => /샀다/.test(document.querySelector(".mapp-note")?.textContent ?? ""), null, { timeout: 15000 });
    const bought = await page.textContent(".mapp-note");
    await page.click(".mapp-tabs a[href='#app']");
    await page.waitForSelector(".mapp-card:has(h2:has-text('내 공장')) .mapp-row[data-symbol='005930']", { timeout: 15000 });
    await page.click(".mapp-card:has(h2:has-text('내 공장')) .mapp-row[data-symbol='005930']");
    await page.waitForFunction(() => !document.querySelector(".mapp-trade .sell")?.disabled, null, { timeout: 15000 });
    await page.click(".mapp-trade .sell");
    await page.waitForFunction(() => /팔았다/.test(document.querySelector(".mapp-note")?.textContent ?? ""), null, { timeout: 15000 });
    return [true, `${bought} / ${await page.textContent(".mapp-note")}`];
  });
  await check("A7", "폰 가로 넘침 0 (홈·찾기·종목)", async () => [homeOver <= 0 && searchOver <= 0 && stockOver <= 0, `${homeOver}/${searchOver}/${stockOver}px`]);
  await check("A8", "날것의 오류 글이 없다", async () => {
    const text = await page.textContent("body");
    const hit = text.match(RAW);
    return [!hit, hit ? hit[0] : "없음"];
  });
  // A9 — 정규장은 닫혔어도 장 밖(애프터·프리·NXT)에 실제 체결이 나면: 종목 공장 라인이 돌고 "휴무" 글은 안 뜬다
  //      (글과 그림이 같은 근거 — 체결 현황 `floor.active`). 체결이 없으면 그대로 "휴무". 맥박(닫힘)·체결 현황을 끼워 둘 다 본다.
  await check("A9", "장 밖 체결이 있으면 휴무라 쓰지 않고, 없으면 휴무", async () => {
    const shutWith = async (active) => {
      const c2 = await browser.newContext({ ...devices["iPhone 12"], viewport: { width: 390, height: 664 } });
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
} catch (e) {
  rows.push({ id: "—", name: "검사 흐름이 멈춤", ok: false, detail: String(e.message ?? e).split("\n")[0] });
} finally {
  await browser.close();
  restore();
}

for (const r of rows) console.log(`${r.ok ? "✓" : "✗"} ${r.id} ${r.name} — ${r.detail}`);
const passed = rows.filter((r) => r.ok).length;
console.log(`\n앱 검사 ${passed}/${rows.length}`);
process.exit(passed === rows.length ? 0 : 1);
