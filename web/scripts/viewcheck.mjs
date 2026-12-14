/** 목표 6 "차트 옆 공장" 평가표(V1~V7, `docs/FACTORY-SCORECARD.md`).
 *  차트 화면 툴바의 [차트][공장][미니] 전환 — 차트를 켜 둔 채 지금 그 종목을 공장으로 본다.
 *
 *      cd web; npm run viewcheck      # uvicorn(8000) 과 vite(5173) 가 떠 있어야 한다
 */
import fs from "node:fs";
import { checkMode } from "./checkmode.mjs";
import { chromium } from "playwright";

const PAGE = "http://localhost:5173/";
const API = "http://localhost:8000";
const FILE = new URL("../../alerts/game.json", import.meta.url);
const backup = fs.existsSync(FILE) ? fs.readFileSync(FILE) : null;
checkMode();   // 백업 뒤에 — 검사만 코인을 산다(끝나면 백업으로 되돌린다)
// 견학 도감도 되돌린다 — 검사가 큰 공장을 열 때마다 사용자 도감에 가짜 견학이 쌓이면 안 된다
const VISITS = new URL("../../alerts/factory-visits.json", import.meta.url);
const visitsBackup = fs.existsSync(VISITS) ? fs.readFileSync(VISITS) : null;
const restore = () => {
  if (backup === null) { if (fs.existsSync(FILE)) fs.rmSync(FILE); } else fs.writeFileSync(FILE, backup);
  if (visitsBackup === null) { if (fs.existsSync(VISITS)) fs.rmSync(VISITS); } else fs.writeFileSync(VISITS, visitsBackup);
};
const post = (path, body) => fetch(API + path, {
  method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
}).then((r) => r.json());

const rows = [];
const check = async (id, fn) => {
  let ok = false, detail = "";
  try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
  rows.push({ id, ok, detail });
};
const browser = await chromium.launch();
const open = async ({ w = 1600, h = 950, screen = "chart", mini = "0" } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 600, hasTouch: w < 600 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(([s, m]) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("chart.screen", s); localStorage.setItem("chart.mini", m);
  }, [screen, mini]);
  await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector(".topbar b", { timeout: 60000 });
  return { ctx, page, errors };
};
const chartWidth = (page) => page.evaluate(() => {
  const c = document.querySelector(".charts canvas");
  return c ? c.getBoundingClientRect().width : 0;
});

try {
  // 게임 지갑: 코인 하나를 두 시간 전부터 들고 있던 것으로 — 차트만 켜 둔 날에도 정산되는지(V5)
  await post("/api/factory/reset");
  await post("/api/factory/trade", { provider: "upbit", symbol: "KRW-BTC", side: "buy", shares: 0.01 });
  const w = JSON.parse(fs.readFileSync(FILE, "utf8"));
  w.holdings.forEach((h) => { h.settled = Date.now() - 2 * 3600_000; });
  fs.writeFileSync(FILE, JSON.stringify(w));

  const { ctx, page, errors } = await open();
  await page.waitForTimeout(2500);
  await check("V1", async () => {
    const n = await page.locator(".view-toggle button").count();
    const before = await chartWidth(page);
    await page.locator(".view-toggle button", { hasText: "공장" }).click();
    await page.locator(".solo-full canvas[role=img]").waitFor({ timeout: 10000 });
    const hidden = await page.locator(".charts").isHidden();
    await page.locator(".view-toggle button", { hasText: "차트" }).click();
    await page.waitForTimeout(800);
    const after = await chartWidth(page);
    return [n === 3 && hidden && before > 300 && Math.abs(after - before) < 2,
      `버튼 ${n} · 공장일 때 차트 숨김 ${hidden} · 차트 폭 ${Math.round(before)} → ${Math.round(after)}`];
  });
  await check("V2", async () => {
    const chartName = (await page.locator(".topbar > button").first().innerText()).split(" ")[0];
    await page.locator(".view-toggle button", { hasText: "공장" }).click();
    const plate = page.locator(".solo-full .lab.line .name");
    await page.waitForFunction((n) => document.querySelector(".solo-full .lab.line .name")?.textContent?.includes(n), chartName, { timeout: 15000 });
    const t = await plate.innerText();
    const words = await page.locator(".solo-words").innerText();
    return [t.includes(chartName) && /작업자|셔터|1분봉/.test(words), `차트 "${chartName}" · 공장 명판 "${t}"`];
  });
  // V11 — 공장 일지: 시간대별 막대 + 일어난 일 문장(코인은 최근 6시간). 명령형 없음
  await check("V11", async () => {
    const j = page.locator(".solo-full .journal");
    await j.locator(".journal-bars").waitFor({ timeout: 30000 });
    const bars = await j.locator(".journal-bars > span").count();
    const head = await j.locator("h3").innerText();
    const text = await j.locator("p").first().innerText();
    const bossy = /(사세요|파세요|하세요|해라|하라)/.test(text);
    return [bars >= 6 && /가동/.test(text) && /추정/.test(text) && !bossy && /최근 6시간|장/.test(head),
      `${head} · 막대 ${bars}칸 · "${text.slice(0, 40)}…"`];
  });
  // V13 — 견학 도감: 큰 공장으로 본 종목이 처음 본 순서로, 지금 종목은 표시만. 개수 목표 문구 없음
  await check("V13", async () => {
    const card = page.locator(".solo-full .visits");
    await card.waitFor({ timeout: 20000 });
    // 5초 머문 뒤에야 적힌다(`Visits.DWELL_MS`) — 처음 보는 종목이면 그 뒤에 나타난다
    await card.locator("li[data-here='true']").waitFor({ timeout: 15000 }).catch(() => {});
    const n = await card.locator(".visit-list li").count();
    const here = await card.locator("li[data-here='true']").count();
    const text = await card.innerText();
    const goal = /남은 칸|\d+\s*개 중|채우|다 모으|컴플리트/.test(text);   // 날짜(12/13)와 헷갈리지 않는 말로
    return [n >= 1 && here === 1 && !goal, `도감 ${n}줄 · 지금 종목 표시 ${here} · 목표 문구 ${goal}`];
  });
  await check("V4", async () => {
    // 차트로 들어오는 체결마다 ▲/▼ — 비트코인은 몇 초면 값이 바뀐다
    let seen = 0;
    for (let k = 0; k < 40 && !seen; k++) { seen = await page.locator(".solo .pop").count(); await page.waitForTimeout(500); }
    return [seen > 0, `체결 반응 ${seen ? "있음" : "20초 동안 없음"}`];
  });
  await check("V5", async () => {
    const note = page.locator(".solo-away");
    const shown = await note.waitFor({ timeout: 40000 }).then(() => true, () => false);
    const t = shown ? await note.innerText() : "";
    const words = await page.locator(".solo-words").innerText();
    return [shown && /⚙ \+\d/.test(t) && /⚙ \d/.test(words), shown ? t.replace("\n", " ").slice(0, 50) : "자리 비운 사이 알림 없음"];
  });
  // V8 — 지난 장 다시 보기: 시계가 1분봉씩 앞으로 가고, 명판이 '다시 보기'로 바뀌고, '지금으로'로 돌아온다
  await check("V8", async () => {
    await page.locator(".replay-start").click();
    const clock = page.locator(".replay-bar .replay-clock");
    await clock.waitFor({ timeout: 20000 });
    const t1 = await clock.innerText();
    await page.waitForTimeout(1500);
    const t2 = await clock.innerText();
    const head = await page.locator(".solo-words h3").innerText();
    await page.locator(".replay-bar button", { hasText: "16×" }).click();
    await page.locator(".replay-bar button", { hasText: "지금으로" }).click();
    const back = await page.locator(".replay-bar").count() === 0 && (await page.locator(".solo-words h3").innerText()).includes("지금 공장");
    return [t1 !== t2 && head.includes("다시 보기") && back, `시계 ${t1} → ${t2} · 제목 "${head}" · 지금으로 ${back}`];
  });
  await check("V3", async () => {
    await page.locator(".view-toggle button", { hasText: "미니" }).click();
    const mini = page.locator(".mini-dock .solo-mini");
    await mini.waitFor({ timeout: 10000 });
    const box = await mini.boundingBox();
    const chartOk = (await chartWidth(page)) > 300;
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".topbar b", { timeout: 60000 });
    const kept = await page.locator(".mini-dock .solo-mini").waitFor({ timeout: 10000 }).then(() => true, () => false);
    await page.locator(".solo-mini button[aria-label='미니 공장 닫기']").click();
    const closed = await page.locator(".mini-dock").count() === 0;
    return [chartOk && kept && closed && box.width <= 340, `차트와 같이 보임 ${chartOk} · 새로고침 뒤 유지 ${kept} · 닫힘 ${closed} · 폭 ${Math.round(box.width)}`];
  });
  await check("오류", async () => [errors.length === 0, errors.slice(0, 2).join(" | ") || "없음"]);
  await ctx.close();

  // V6 — 폰: 미니를 켜도 가로 넘침 0, 미니가 화면 안
  await check("V6", async () => {
    const { ctx, page } = await open({ w: 390, h: 664, mini: "1" });
    await page.locator(".mini-dock .solo-mini").waitFor({ timeout: 15000 });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const m = document.querySelector(".mini-dock .solo-mini").getBoundingClientRect();
      return { over: document.documentElement.scrollWidth - window.innerWidth, left: m.left, right: m.right, vw: window.innerWidth };
    });
    await ctx.close();
    return [r.over <= 0 && r.left >= 0 && r.right <= r.vw, `넘침 ${r.over}px · 미니 ${Math.round(r.left)}~${Math.round(r.right)} / ${r.vw}`];
  });
  // V7 — 공장으로 바꿔 둔 채 새로고침해도 공장, 차트는 살아서 값이 들어온다
  await check("V7", async () => {
    const { ctx, page } = await open({ screen: "factory" });
    await page.locator(".solo-full").waitFor({ timeout: 15000 });
    const p1 = await page.locator(".topbar .price b").innerText();
    let p2 = p1;
    for (let k = 0; k < 40 && p2 === p1; k++) { await page.waitForTimeout(500); p2 = await page.locator(".topbar .price b").innerText(); }
    await ctx.close();
    return [p1 !== p2, `공장 화면 동안 현재가 ${p1} → ${p2}`];
  });
  // V9 — 공장 화면 "자리 비운 사이" 보고서의 ▶ 그때 보기 → 차트 옆 공장이 그 종목을 그 시각 근처부터 다시 튼다
  await check("V9", async () => {
    const w = JSON.parse(fs.readFileSync(FILE, "utf8"));
    w.holdings.forEach((h) => { h.settled = Date.now() - 2 * 3600_000; });
    fs.writeFileSync(FILE, JSON.stringify(w));
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("factory.guided", "1"); localStorage.setItem("factory.mode", "game");
      localStorage.setItem("factory.view", "factory"); localStorage.setItem("chart.screen", "chart");
    });
    await page.goto(PAGE + "#factory-old", { waitUntil: "domcontentloaded", timeout: 120000 });
    const btn = page.locator(".away-watch").first();
    await btn.waitFor({ timeout: 40000 });
    const line = await page.locator(".away-line").first().innerText();
    const busy = line.match(/제일 붐빈 때 (\d\d):(\d\d)/);
    await btn.click();
    const clock = page.locator(".replay-bar .replay-clock");
    await clock.waitFor({ timeout: 30000 });
    const t = await clock.innerText();
    // 차트 화면은 해시를 읽고 지운다(App 의 딥링크) — 주소 대신 '큰 공장의 명판이 그 종목' 으로 본다
    const name = line.split(" — ")[0].trim();
    await page.waitForFunction((n) => document.querySelector(".solo-full .lab.line .name")?.textContent?.includes(n), name, { timeout: 15000 }).catch(() => {});
    const plate = await page.locator(".solo-full .lab.line .name").innerText();
    const out = await page.locator(".solo-words p", { hasText: "구간(" }).count();
    await ctx.close();
    const [, h, m] = t.match(/(\d\d):(\d\d)$/) ?? [];
    const gap = busy && h ? (+h * 60 + +m) - (+busy[1] * 60 + +busy[2]) : NaN;
    return [plate.includes(name) && out === 0 && gap >= -11 && gap <= 20,
      `보고서 "${name} ${busy?.[0]}" → 명판 "${plate}" · 다시 보기 ${t} (차이 ${gap}분) · 범위 밖 안내 ${out}`];
  });
  // V10 — '움직임 줄이기' 면 그림이 0.5초에 한 칸, 보통이면 매 프레임 움직인다(끄지는 않는다)
  await check("V10", async () => {
    const frames = async (reducedMotion) => {
      const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, reducedMotion });
      const page = await ctx.newPage();
      await page.addInitScript(() => { localStorage.setItem("chart.screen", "factory"); localStorage.setItem("chart.mini", "0"); });
      await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 120000 });
      await page.locator(".solo-full canvas").waitFor({ timeout: 30000 });
      // 창밖 날씨(토스 지수)가 도착한 뒤에 잰다 — 데이터 도착은 움직임이 아닌데, 측정 창 안에 떨어지면 한 번 더 센다.
      await page.locator(".outside-words").waitFor({ timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(3000);
      // 화면 안에서 3초 동안 40ms 마다 — 바뀐 횟수를 정확히 센다(밖에서 꺼내 오면 꺼내는 시간만큼 창이 늘어난다)
      const changes = await page.evaluate(async () => {
        const c = document.querySelector(".solo-full canvas"); let last = "", n = 0; const t0 = performance.now();
        while (performance.now() - t0 < 3000) {
          const d = c.toDataURL(); if (d !== last) { n += 1; last = d; }
          await new Promise((r) => setTimeout(r, 40));
        }
        return n;
      });
      await ctx.close();
      return changes;
    };
    const slow = await frames("reduce"), normal = await frames("no-preference");
    // 0.5초 한 칸이면 3초에 6~7번(+ 데이터 한 번). 초침이 진짜 시각으로 돌던 때는 11번쯤이었다.
    return [slow <= 8 && normal >= 30, `3초 동안 그림이 바뀐 횟수 — 움직임 줄이기 ${slow} · 보통 ${normal}`];
  });
  // V12 — 내 가격 알림이 닿으면 미니가 깜빡이고 띠가 뜬다. 확인하면 사라지고 새로고침해도 다시 안 뜬다.
  //       실제 알림 기록(fired.jsonl)은 지우지 않는 기록이라 건드리지 않고, 맥박 응답에만 사건을 끼운다.
  await check("V12", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
    const page = await ctx.newPage();
    const at = Date.now() - 60_000;
    await page.route("**/api/factory/pulse**", async (r) => {
      try {
        const res = await r.fetch(); const body = await res.json();
        body.pulse = body.pulse.map((x) => ({ ...x, events: [...(x.events ?? []),
          { at, kind: "alert", source: "내 알림", title: "설정한 값에 닿았다", note: "검사용" }] }));
        await r.fulfill({ response: res, json: body });
      } catch {}
    });
    await page.addInitScript(() => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("chart.screen", "chart"); localStorage.setItem("chart.mini", "1");
      localStorage.removeItem("factory.alertSeen");
    });
    await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 120000 });
    const band = page.locator(".solo-mini .solo-alert");
    const shown = await band.waitFor({ timeout: 40000 }).then(() => true, () => false);
    const blink = await page.locator(".solo-mini .solo-head[data-alert='true']").count();
    const text = shown ? await band.innerText() : "";
    if (shown) await band.locator("button", { hasText: "확인" }).click();
    const gone = await band.count() === 0;
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".mini-dock .solo-mini").waitFor({ timeout: 30000 });
    await page.waitForTimeout(4000);
    const back = await page.locator(".solo-mini .solo-alert").count();
    await ctx.close();
    return [shown && blink === 1 && gone && back === 0, `띠 "${text.replace(/\s+/g, " ").slice(0, 30)}" · 깜빡임 ${blink} · 확인 뒤 사라짐 ${gone} · 새로고침 뒤 다시 ${back}`];
  });
} finally {
  await browser.close();
  restore();
}
const pass = rows.filter((r) => r.ok).length;
console.log(`\n■ 목표 6 차트 옆 공장 — ${pass}/${rows.length}`);
for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) console.log(`  ${r.ok ? "✓" : "✗"} ${r.id}  ${r.detail}`);
process.exit(pass < rows.length ? 1 : 0);
