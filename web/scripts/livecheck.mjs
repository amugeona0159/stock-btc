/** 목표 4 "살아있는 공장" 평가표(L1~L7, `docs/FACTORY-SCORECARD.md`)를 잰다.
 *
 *  코인 8종을 게임 지갑에 사서 라인 8개를 채운다. 끝나면 지갑을 되돌린다.
 *  지금 일어날 수 없는 장면(휴무·소식·출고)은 브라우저 안에서 맥박 응답을 바꿔 만든다 —
 *  서버 쪽 규칙(작업자 수·흐름·경광등)은 `server/tests/test_pulse.py` 가 고정한다.
 *
 *      cd web; npm run livecheck      # uvicorn(8000) 과 vite(5173) 가 떠 있어야 한다
 */
import fs from "node:fs";
import { checkMode } from "./checkmode.mjs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const PAGE = "http://localhost:5173/#factory-old";
const API = "http://localhost:8000";
const ROOT = new URL("../../", import.meta.url);
const FILES = ["game.json"].map((n) => new URL(`alerts/${n}`, ROOT));
const backup = FILES.map((f) => (fs.existsSync(f) ? fs.readFileSync(f) : null));
checkMode();   // 백업 뒤에 — 검사만 코인을 산다(끝나면 백업으로 되돌린다)
const restore = () => FILES.forEach((f, i) => {
  if (backup[i] === null) { if (fs.existsSync(f)) fs.rmSync(f); } else fs.writeFileSync(f, backup[i]);
});
const post = (path, body) => fetch(API + path, {
  method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
}).then((r) => r.json());
const COINS = ["BTC", "ETH", "XRP", "SOL", "DOGE", "ADA", "TRX", "LINK"].map((c) => `KRW-${c}`);
/** 명령형 — 일어난 일만 적고 시키지 않는다. */
const ORDER = /사세요|파세요|하세요|매수하라|매도하라|팔아라|사라[.!]|팔라[.!]|들어가라|나와라/;

const rows = [];
const check = async (id, fn) => {
  let ok = false, detail = "";
  try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
  rows.push({ id, ok, detail });
};

const browser = await chromium.launch();
/** `shape(pulse, i)` 로 i 번째 라인의 맥박을 바꿔 준다. */
const open = async (shape, { fresh = true, lines = 8 } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((fresh) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    Object.entries({ "factory.mode": "game", "factory.view": "factory", "factory.region": "all", "factory.tab": "buy",
      "factory.guided": "1" }).forEach(([k, v]) => localStorage.setItem(k, v));
    if (fresh) localStorage.removeItem("factory.seen");
  }, fresh);
  // 창을 닫는 순간 날아가던 요청은 버린다(닫힌 창에 답하려다 측정기가 죽었다).
  if (shape) await page.route("**/api/factory/pulse**", async (r) => {
    try {
      const j = await (await r.fetch()).json();
      j.pulse.forEach((x, i) => shape(x, i));
      await r.fulfill({ json: j });
    } catch { /* 창이 닫혔다 */ }
  });
  await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector(".stage canvas", { timeout: 60000 });
  await page.waitForFunction((n) => document.querySelectorAll(".lab.line:not(.empty)").length >= n, lines, { timeout: 30000 });
  await page.waitForTimeout(2500);
  return { ctx, page, errors };
};
/** 라인을 열어 설명 글을 읽는다. 화면은 가치 순으로 줄 세우므로 순서가 아니라 이름(또는 번호)으로 찾는다. */
const liveOf = async (page, which) => {
  const plates = page.locator(".lab.line:not(.empty)");
  await (typeof which === "number" ? plates.nth(which) : plates.filter({ hasText: which })).first().click();
  await page.waitForTimeout(300);
  return page.locator(".holding[data-open=true] .live").innerText();
};

try {
  await post("/api/factory/tm/stop").catch(() => {});
  // L8·L9 — 하나 가지면 라인 하나(크게), 수량은 명판 숫자 + 창고 상자
  await post("/api/factory/reset");
  await post("/api/factory/trade", { provider: "upbit", symbol: "KRW-XRP", side: "buy", shares: 37 });
  {
    const { ctx, page } = await open(null, { lines: 1 });
    await check("L8", async () => {
      const plates = await page.locator(".stage .lab.line:not(.empty):not(.region)").count();
      const doors = await page.locator(".stage .lab.line.empty").count();
      const idle = await page.locator(".stage span.lab.empty").count();
      const big = await page.locator(".stage .lab.line[data-zoom='2']:not(.empty)").count();
      return [plates === 1 && doors === 1 && idle === 0 && big === 1,
        `라인 ${plates} · 새 라인 문 ${doors} · 놀고 있는 빈 라인 ${idle} · 2배 칸 ${big}`];
    });
    await check("L9", async () => {
      const plate = await page.locator(".stage .lab.line:not(.empty) .qty").innerText();
      await page.locator(".stage .lab.line:not(.empty)").first().click();
      await page.waitForTimeout(300);
      const say = await page.locator(".holding[data-open=true] .stock").innerText();
      const ok = plate.includes("37개") && /꽉 찬 상자 3개/.test(say) && /70% 찬 상자 1개/.test(say) && /상자 하나 = 10개/.test(say);
      return [ok, `명판 "${plate}" · "${say}"`];
    });
    await ctx.close();
  }

  await post("/api/factory/reset");
  for (const s of COINS) await post("/api/factory/trade", { provider: "upbit", symbol: s, side: "buy", shares: 0.001 });

  // L1 — 서버가 1분봉으로 답하고, 30초 안의 같은 질문은 한 번만 받는다(같은 답)
  await check("L1", async () => {
    const q = `${API}/api/factory/pulse?items=${encodeURIComponent(COINS.map((c) => `upbit:${c}`).join(","))}`;
    // 30초 캐시가 첫 요청과 둘째 요청 사이에 막 끝났을 수 있다 — 그때는 한 번 더 붙여 묻는다.
    let a = await (await fetch(q)).json(), b = await (await fetch(q)).json();
    if (JSON.stringify(a) !== JSON.stringify(b)) { a = b; b = await (await fetch(q)).json(); }
    const okA = a.pulse.length === 8 && a.pulse.every((p) => p.open && p.minutes.length > 0 && p.workers >= 1);
    const same = JSON.stringify(a) === JSON.stringify(b);
    return [okA && same, `라인 ${a.pulse.length}개 · 1분봉 있음 ${a.pulse.filter((p) => p.minutes.length).length} · 캐시 ${same ? "같은 답" : "다름"}`];
  });

  // L3 — 거래량 배수 → 작업자 · 흐름 · 경광등 규칙(서버 한 곳)
  await check("L3", async () => {
    const out = execFileSync(".venv/Scripts/python", ["-m", "pytest", "server/tests/test_pulse.py", "-q"],
      { cwd: ROOT, encoding: "utf8" });
    const m = out.match(/(\d+) passed/);
    return [!!m && !/failed/.test(out), m ? `pulse 시험 ${m[1]}개 통과` : out.slice(-120)];
  });

  // L2·L4·L6 — 셔터, 입고/출고, 문장
  {
    const { ctx, page } = await open((x, i) => {
      if (x.symbol === "KRW-BTC") Object.assign(x, { open: false, workers: 0, nextOpen: Date.now() + 36e5 * 10, holiday: true });
      if (x.symbol === "KRW-ETH") Object.assign(x, { flow: "in", buyShare: 0.62 });
      if (x.symbol === "KRW-XRP") Object.assign(x, { flow: "out", buyShare: 0.33, alarm: true, change15: -1.2 });
    });
    await check("L2", async () => {
      await page.waitForSelector(".lab.shut", { timeout: 30000 }).catch(() => {});
      const shut = await page.locator(".lab.shut").allInnerTexts();
      const t = await liveOf(page, "비트코인");
      return [shut.length === 1 && /휴무/.test(shut[0]) && /다음 개장/.test(shut[0]) && /셔터/.test(t),
        `셔터 글 ${shut.length}개 "${shut[0] ?? ""}"`];
    });
    // L10 — 평일인데 쉬는 날(토스 장 운영 정보의 holiday)은 셔터 글과 라인 문장이 "오늘은 휴장일" 이라고 말한다
    await check("L10", async () => {
      const shut = await page.locator(".lab.shut").allInnerTexts();
      const t = await liveOf(page, "비트코인");
      return [/휴장일/.test(shut[0] ?? "") && /오늘은 휴장일/.test(t) && /다음 개장/.test(t),
        `셔터 "${shut[0] ?? ""}" · 문장 "${t.split("\n").find((x) => /휴장일/.test(x)) ?? ""}"`];
    });
    const texts = [];
    await check("L4", async () => {
      const tin = await liveOf(page, "이더리움"), tout = await liveOf(page, "엑스알피");
      texts.push(tin, tout);
      const ok = /트럭/.test(tin) && /택배/.test(tout) && /추정/.test(tin) && /추정/.test(tout);
      const say = (t) => t.split("\n").find((x) => /트럭|택배|비슷/.test(x)) ?? "";
      return [ok, `입고 "${say(tin)}" · 출고 "${say(tout)}"`];
    });
    await check("L6", async () => {
      for (let i = 0; i < 8; i++) texts.push(await liveOf(page, i));
      const bad = texts.filter((t) => ORDER.test(t));
      const est = texts.every((t) => /추정|셔터/.test(t));
      return [bad.length === 0 && est, `명령형 ${bad.length}개 · 추정 표시 ${est ? "모두" : "빠짐"}`];
    });
    await ctx.close();
  }

  // L5 — 소식 있는 라인에만 「!」, 누르면 문장, 본 뒤에는 안 튄다(다시 열어도)
  await check("L5", async () => {
    const events = [{ at: Date.now() - 6e5, kind: "volume", source: "1분봉", title: "거래량이 평소의 4배로 터졌다", note: "최근 5분 평균 ÷ 평소" },
                    { at: Date.now() - 864e5, kind: "chart", source: "일봉", title: "20일 신저점", note: "" }];
    const shape = (x, i) => { x.events = i === 4 ? events : []; };
    const { ctx, page } = await open(shape);
    await page.waitForSelector(".lab.bang", { timeout: 30000 });
    await page.waitForTimeout(500);
    const bangs = await page.locator(".lab.bang").count();
    const freshBefore = await page.locator(".lab.bang").getAttribute("data-fresh");
    await page.locator(".lab.bang").click();
    await page.waitForTimeout(400);
    const items = await page.locator(".holding[data-open=true] .events li").count();
    const freshAfter = await page.locator(".lab.bang").getAttribute("data-fresh");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".lab.bang", { timeout: 30000 });
    const freshReload = await page.locator(".lab.bang").getAttribute("data-fresh");
    await ctx.close();
    return [bangs === 1 && freshBefore === "true" && items === 2 && freshAfter === "false" && freshReload === "false",
      `! ${bangs}개 · 소식 ${items}줄 · 튐 ${freshBefore}→${freshAfter}→새로고침 ${freshReload}`];
  });

  // L7 — 라인 8개(작업자·트럭·택배·셔터 섞음)에서 긴 작업 0, 30초마다 다시 묻는다
  await check("L7", async () => {
    const { ctx, page, errors } = await open((x, i) => {
      Object.assign(x, { workers: 5, flow: ["in", "out", "even"][i % 3], alarm: i % 2 === 0 });
      if (i === 7) Object.assign(x, { open: false, workers: 0 });
    });
    let calls = 0;
    page.on("request", (r) => { if (r.url().includes("/api/factory/pulse")) calls += 1; });
    const long = await page.evaluate(() => new Promise((done) => {
      let n = 0;
      const ob = new PerformanceObserver((l) => { n += l.getEntries().length; });
      ob.observe({ type: "longtask", buffered: false });
      setTimeout(() => { ob.disconnect(); done(n); }, 32000);
    }));
    await ctx.close();
    return [long === 0 && calls >= 1 && errors.length === 0, `긴 작업 ${long}개 · 32초 동안 맥박 요청 ${calls}번 · 오류 ${errors.length}`];
  });
} finally {
  await browser.close();
  restore();
}
const pass = rows.filter((r) => r.ok).length;
console.log(`\n■ 목표 4 살아있는 공장 — ${pass}/${rows.length}`);
for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) console.log(`  ${r.ok ? "✓" : "✗"} ${r.id}  ${r.detail}`);
process.exit(pass < rows.length ? 1 : 0);
