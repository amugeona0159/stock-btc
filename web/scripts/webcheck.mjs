/** 목표 3 "웹 완성" 평가표(W2~W8, `docs/FACTORY-SCORECARD.md`)를 잰다. W1 은 `BROWSER=… npm run gamecheck`.
 *
 *  사고팔기를 하므로 게임 지갑을 백업했다가 끝나면 되돌린다(`gamecheck.mjs` 와 같다).
 *
 *      cd web; npm run webcheck      # uvicorn(8000) 과 vite(5173) 가 떠 있어야 한다
 */
import fs from "node:fs";
import { checkMode } from "./checkmode.mjs";
import { chromium } from "playwright";

const PAGE = "http://localhost:5173/#factory-old";
const API = "http://localhost:8000";
const FOLDER = new URL("../../alerts/", import.meta.url);
const FILES = ["game.json", "timemachine.json", "timemachine-log.jsonl"].map((n) => new URL(n, FOLDER));
const backup = FILES.map((f) => (fs.existsSync(f) ? fs.readFileSync(f) : null));
checkMode();   // 백업 뒤에 — 검사만 코인을 산다(끝나면 백업으로 되돌린다)
const restore = () => FILES.forEach((f, i) => {
  if (backup[i] === null) { if (fs.existsSync(f)) fs.rmSync(f); } else fs.writeFileSync(f, backup[i]);
});
const post = (path, body) => fetch(API + path, {
  method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
}).then((r) => r.json());
/** 사람이 보면 안 되는 날것의 오류 글. */
const RAW = /Failed to fetch|NetworkError|Load failed|TypeError|Internal Server Error|Bad Gateway|ECONNREFUSED|undefined|NaN/;

const rows = [];
const check = async (id, fn) => {
  let ok = false, detail = "";
  try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
  rows.push({ id, ok, detail });
};
const seed = (extra = {}) => (e) => {
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  Object.entries({ "factory.mode": "game", "factory.view": "factory", "factory.region": "all", "factory.tab": "buy",
    "factory.guided": "1", ...e }).forEach(([k, v]) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)));
};

const browser = await chromium.launch();
const open = async (extra = {}, { route } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(seed(), extra);
  if (route) await route(page);
  await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 120000 });
  return { ctx, page, errors };
};
const visibleText = (page) => page.evaluate(() => document.body.innerText);

try {
  await post("/api/factory/tm/stop").catch(() => {});
  await post("/api/factory/reset");

  // W4 — 서버가 끊겼다가 돌아온다
  await check("W4", async () => {
    let blocked = true;
    const { ctx, page } = await open({}, {
      route: (p) => p.route("**/api/**", (r) => (blocked ? r.abort() : r.continue())),
    });
    const banner = page.locator(".offline");
    const shown = await banner.waitFor({ timeout: 8000 }).then(() => true, () => false);
    const words = shown ? (await banner.textContent()).trim() : "";
    const raw = (await visibleText(page)).match(RAW)?.[0] ?? null;
    blocked = false;
    const back = await page.locator(".hud .coin").first().waitFor({ timeout: 15000 }).then(() => true, () => false);
    const gone = back && !(await banner.isVisible().catch(() => false));
    await ctx.close();
    return [shown && !raw && gone, `알림 ${shown ? `"${words.slice(0, 30)}"` : "없음"} · 날것 ${raw ?? "없음"} · 회복 ${gone}`];
  });

  // W6 — 느린 서버: 값이 오기 전 "불러오는 중"
  await check("W6", async () => {
    const { ctx, page } = await open({}, {
      route: (p) => p.route("**/api/**", async (r) => { await new Promise((ok) => setTimeout(ok, 3000)); await r.continue(); }),
    });
    await page.waitForTimeout(1200);
    const t = await visibleText(page);
    const ok = /불러오는 중/.test(t);
    await ctx.close();
    return [ok, ok ? "있음" : `없음 — 첫 화면: ${t.replace(/\s+/g, " ").slice(0, 50)}`];
  });

  // W5 — 처음 온 사람
  await check("W5", async () => {
    const { ctx, page } = await open({ "factory.guided": null });
    const guide = page.locator(".guide");
    const shown = await guide.waitFor({ timeout: 10000 }).then(() => true, () => false);
    let steps = 0;
    if (shown) {
      for (let k = 0; k < 6 && await guide.isVisible(); k++) {
        steps += 1;
        await guide.locator("button.primary").click();
        await page.waitForTimeout(200);
      }
    }
    const closed = !(await guide.isVisible().catch(() => false));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".hud .coin", { timeout: 60000 });
    await page.waitForTimeout(800);
    const again = await guide.isVisible().catch(() => false);
    await ctx.close();
    return [shown && steps === 3 && closed && !again, `보임 ${shown} · ${steps}장 · 닫힘 ${closed} · 다시 뜸 ${again}`];
  });

  // 나머지는 정상 서버로
  const { ctx, page, errors } = await open();
  await page.waitForSelector(".hud .coin", { timeout: 60000 });
  await page.waitForTimeout(1500);

  // W2 — 키보드만으로 사고팔기
  await check("W2", async () => {
    const tabTo = async (pred, arg, max = 80) => {
      for (let k = 0; k < max; k++) {
        await page.keyboard.press("Tab");
        if (await page.evaluate(pred, arg)) return true;
      }
      throw new Error(`Tab 으로 못 닿음: ${arg ?? pred}`);
    };
    const isButton = (label) => {
      const a = document.activeElement;
      return a?.tagName === "BUTTON" && a.textContent.includes(label) && !a.disabled;
    };
    await page.evaluate(() => document.activeElement?.blur());
    await tabTo(() => document.activeElement?.placeholder?.startsWith("종목 찾기") ?? false);
    // 포커스 테두리: 지금 버튼에 테두리가 보이는가(outline 또는 테두리 그림자가 바뀌는가)
    await page.keyboard.type("비트코인");
    await page.locator(".found button").first().waitFor({ timeout: 20000 });
    await tabTo(isButton, "비트코인");
    const ring = await page.evaluate(() => {
      const a = document.activeElement, st = getComputedStyle(a);
      return st.outlineStyle !== "none" && parseFloat(st.outlineWidth) >= 2;
    });
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => [...document.querySelectorAll(".ticket .seg button")].some((b) => !b.disabled), null, { timeout: 20000 });
    await tabTo(isButton, "10%");
    await page.keyboard.press("Enter");
    await tabTo((l) => { const a = document.activeElement; return a?.classList.contains("primary") && !a.disabled && a.textContent.includes(l); }, "사기");
    await page.keyboard.press("Enter");
    await page.locator(".note", { hasText: "샀다" }).first().waitFor({ timeout: 15000 });
    await tabTo(isButton, "라인 1");
    await page.keyboard.press("Enter");
    await tabTo(isButton, "비트코인");
    await page.keyboard.press("Enter");
    await tabTo(isButton, "전부 팔기");
    await page.keyboard.press("Enter");
    await page.locator(".note:visible", { hasText: "팔았다" }).first().waitFor({ timeout: 15000 });
    return [ring, `사기·팔기 키보드로 끝 · 포커스 테두리 ${ring}`];
  });

  // W8 — 기록 탭: 판 것의 손익을 통화별로
  await check("W8", async () => {
    await page.locator(".dock-tabs button", { hasText: "기록" }).click();
    const sum = page.locator(".ledger-sum:visible");
    const ok = await sum.count() > 0;
    const t = ok ? (await sum.first().textContent()).replace(/\s+/g, " ") : "";
    const counts = /\d+\s*번|매매 횟수/.test(t);
    return [ok && /원화/.test(t) && /[+−-]?[₩\d]/.test(t) && !counts, t.slice(0, 70) || "요약 없음"];
  });

  // W3 — 그림의 설명
  await check("W3", async () => {
    const r = await page.evaluate(() => {
      const c = document.querySelector(".stage canvas");
      return { role: c.getAttribute("role"), label: c.getAttribute("aria-label") ?? "",
               lines: document.querySelectorAll(".stage .lab.line:not(.empty):not(.region)").length };
    });
    const ok = r.role === "img" && r.label.includes(`라인 ${r.lines}개`) && /공장 가치/.test(r.label);
    return [ok, `${r.role} · "${r.label.slice(0, 60)}"`];
  });

  // W7 — 긴 작업 0, 안 보이면 묻지 않는다
  await check("W7", async () => {
    const long = await page.evaluate(() => new Promise((done) => {
      let n = 0;
      const ob = new PerformanceObserver((l) => { n += l.getEntries().length; });
      ob.observe({ type: "longtask", buffered: false });
      setTimeout(() => { ob.disconnect(); done(n); }, 5000);
    }));
    // 탭을 숨긴 척: 그 사이 /api 요청이 나가면 안 된다(주기 20초를 넘겨 기다린다).
    let calls = 0;
    page.on("request", (r) => { if (r.url().includes("/api/")) calls += 1; });
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(23000);
    return [long === 0 && calls === 0, `긴 작업 ${long}개 · 숨긴 동안 요청 ${calls}개`];
  });

  await check("오류", async () => [errors.length === 0, errors.slice(0, 2).join(" | ") || "없음"]);
  await ctx.close();
} finally {
  await browser.close();
  restore();
}
const pass = rows.filter((r) => r.ok).length;
console.log(`\n■ 목표 3 웹 완성 — ${pass}/${rows.length}`);
for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) console.log(`  ${r.ok ? "✓" : "✗"} ${r.id}  ${r.detail}`);
process.exit(pass < rows.length ? 1 : 0);
