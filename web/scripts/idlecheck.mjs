/** 목표 5 "방치형 공장" 평가표(I1~I6, `docs/FACTORY-SCORECARD.md`)를 잰다. 설계 `docs/PLAN-IDLE.md`.
 *
 *  게임 지갑에 코인 셋을 사고, 정산 시각을 몇 시간 전으로 돌려 "자리를 비웠다 온" 상태를 만든다.
 *  끝나면 지갑을 되돌린다.
 *
 *      cd web; npm run idlecheck      # uvicorn(8000) 과 vite(5173) 가 떠 있어야 한다
 */
import fs from "node:fs";
import { checkMode } from "./checkmode.mjs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const PAGE = "http://localhost:5173/#factory-old";
const API = "http://localhost:8000";
const ROOT = new URL("../../", import.meta.url);
const FILE = new URL("alerts/game.json", ROOT);
const backup = fs.existsSync(FILE) ? fs.readFileSync(FILE) : null;
checkMode();   // 백업 뒤에 — 검사만 코인을 산다(끝나면 백업으로 되돌린다)
const restore = () => (backup === null ? fs.existsSync(FILE) && fs.rmSync(FILE) : fs.writeFileSync(FILE, backup));
const post = (path, body) => fetch(API + path, {
  method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
}).then((r) => r.json());
const ORDER = /사세요|파세요|하세요|매수하라|매도하라|팔아라|사라[.!]|팔라[.!]/;
/** 지갑 파일을 직접 고친다 — "몇 시간 전부터 들고 있었다" 를 만드는 유일한 길. */
const edit = (fn) => { const w = JSON.parse(fs.readFileSync(FILE, "utf8")); fn(w); fs.writeFileSync(FILE, JSON.stringify(w)); };

const rows = [];
const check = async (id, fn) => {
  let ok = false, detail = "";
  try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
  rows.push({ id, ok, detail });
};
const pytest = (k) => execFileSync(".venv/Scripts/python", ["-m", "pytest", "server/tests/test_idle.py", "-q", "-k", k],
  { cwd: ROOT, encoding: "utf8" });

const browser = await chromium.launch();
const open = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    Object.entries({ "factory.mode": "game", "factory.view": "factory", "factory.region": "all", "factory.tab": "buy",
      "factory.guided": "1" }).forEach(([k, v]) => localStorage.setItem(k, v));
    localStorage.removeItem("factory.visit");
  });
  await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector(".hud .coin", { timeout: 60000 });
  return { ctx, page, errors };
};

try {
  await post("/api/factory/tm/stop").catch(() => {});
  await post("/api/factory/reset");
  for (const [s, n] of [["KRW-BTC", 0.01], ["KRW-ETH", 0.05], ["KRW-XRP", 300]])
    await post("/api/factory/trade", { provider: "upbit", symbol: s, side: "buy", shares: n });
  const hoursAgo = [6, 3, 2];
  edit((w) => { w.holdings.forEach((h, i) => { h.settled = Date.now() - hoursAgo[i] * 3600_000; }); w.parts = 0; });

  const { ctx, page, errors } = await open();
  // I2·I3 — 돌아오면 보고서: 라인마다 가동·부품, 창고가 넘친 사실
  await check("I2", async () => {
    const card = page.locator(".away");
    await card.waitFor({ timeout: 40000 });
    const t = await card.innerText();
    const lines = await card.locator(".away-line").count();
    const ok = lines === 3 && /가동/.test(t) && /⚙ \+\d/.test(t) && /손익·매매 횟수와는 무관/.test(t) && !ORDER.test(t);
    return [ok, `줄 ${lines} · "${t.split("\n").find((x) => /가동/.test(x))?.slice(0, 60) ?? ""}"`];
  });
  await check("I3", async () => {
    const t = await page.locator(".away").innerText();
    return [/창고가 4시간에서 찼다/.test(t) && /2시간은 못 담았다/.test(t), t.split("\n").find((x) => /창고/.test(x)) ?? "창고 문장 없음"];
  });
  // I1 — HUD 의 부품이 보고서의 합과 같다(돈 칸과 따로)
  await check("I1", async () => {
    const hud = await page.locator(".hud .parts").innerText();
    const got = await page.locator(".away p b").first().innerText();
    const n = (x) => Number(x.replace(/[^\d]/g, ""));
    return [n(hud) === n(got) && n(hud) > 0, `HUD "${hud.trim()}" · 보고서 "${got}"`];
  });
  await page.locator(".away button", { hasText: "확인" }).click();

  // I4 — 부품으로 창고를 넓힌다
  await check("I4", async () => {
    edit((w) => { w.parts = 100; });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".hud .parts", { timeout: 60000 });
    await page.locator(".dock-tabs button", { hasText: "키우기" }).click();
    const btn = page.locator(".store button", { hasText: "넓히기" });
    await btn.waitFor({ timeout: 10000 });
    await page.waitForFunction(() => !document.querySelector(".store button")?.disabled, null, { timeout: 20000 });
    await btn.click();
    await page.locator(".store h3", { hasText: "Lv.2" }).waitFor({ timeout: 10000 });
    const t = await page.locator(".store").innerText();
    const w = JSON.parse(fs.readFileSync(FILE, "utf8"));
    return [/8시간/.test(t) && w.store === 1 && Math.round(w.parts) <= 70, `창고 Lv.${w.store + 1} · 남은 부품 ${Math.round(w.parts)}`];
  });
  // I7 — 부품 상점: 부품으로 사고, 모습만 바뀐다(현금·장부 그대로)
  await check("I7", async () => {
    const before = JSON.parse(fs.readFileSync(FILE, "utf8"));
    const row = page.locator(".perk-shop .perk", { hasText: "금빛 안전모" });
    await row.locator("button").click();
    await row.getByText("달았다").waitFor({ timeout: 10000 });
    const w = JSON.parse(fs.readFileSync(FILE, "utf8"));
    const same = JSON.stringify(w.cash) === JSON.stringify(before.cash) && w.log.length === before.log.length;
    await page.screenshot({ path: new URL("../../screenshots/factory-perks.png", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });
    return [w.perks.includes("helmets") && same && Math.round(before.parts - w.parts) === 60,
      `산 것 ${w.perks.join(",")} · 부품 ${Math.round(before.parts)} → ${Math.round(w.parts)} · 현금·장부 그대로 ${same}`];
  });
  await check("오류", async () => [errors.length === 0, errors.slice(0, 2).join(" | ") || "없음"]);
  await ctx.close();

  // I5·I6 — 서버 규칙(두 번 세지 않음, 손익 무관, 시장 공평, 먼지 라인)
  await check("I5", async () => {
    const out = pytest("counts_once or store_caps or forming");
    return [/3 passed/.test(out), out.match(/\d+ passed/)?.[0] ?? out.slice(-80)];
  });
  await check("I6", async () => {
    const out = pytest("profit or week_makes or dust");
    return [/3 passed/.test(out), out.match(/\d+ passed/)?.[0] ?? out.slice(-80)];
  });
} finally {
  await browser.close();
  restore();
}
const pass = rows.filter((r) => r.ok).length;
console.log(`\n■ 목표 5 방치형 공장 — ${pass}/${rows.length}`);
for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) console.log(`  ${r.ok ? "✓" : "✗"} ${r.id}  ${r.detail}`);
process.exit(pass < rows.length ? 1 : 0);
