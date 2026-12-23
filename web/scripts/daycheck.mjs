// 하루 시계 돌리기(지시 21-3) — 가상 토스 시계를 장 시작 전 → 장중 → 마감 → 밤으로 옮기며 모든 화면을 연다.
//   잣대: 페이지 오류·콘솔 오류 0, 서버 5xx 0, 빈 화면 0, 「못 받았어요」류가 뜨면 같은 칸에 까닭이나 할 일이 같이 있는지.
//   가상 토스(8100) + TOSS_VIRTUAL 서버(8000) + vite(5173). 가상이 아니면 첫 줄에서 멈춘다(시계를 바꾸므로).
//   cd web; npm run daycheck
import { chromium } from "playwright";

const W = "http://localhost:5173/", API = "http://127.0.0.1:8000", V = "http://127.0.0.1:8100";
const acc = await (await fetch(`${API}/api/factory/account`)).json();
if (acc.virtual !== true) { console.error("가상 토스가 아니라 멈춤"); process.exit(1); }

// KST 시각 — 예시 시간표(국내 정규 09:00~15:30, 미국 정규 23:30~06:00)에서 하루를 돈다.
const TIMES = [["07:00", "장 시작 전"], ["08:30", "국내 프리마켓"], ["10:00", "국내 장중"], ["15:25", "국내 종가 단일가"],
  ["16:30", "국내 마감 뒤"], ["22:00", "미국 프리마켓"], ["00:30", "미국 장중(밤)"], ["06:30", "미국 마감 뒤(새벽)"]];
const BTC = "#chart?provider=binance&symbol=BTCUSDT&tf=1h";
const TOSS = "#chart?provider=toss_kr&symbol=005930&tf=1d";
// 「못 받」 말에는 까닭이나 할 일이 같이 있어야 한다 — 같은 칸 글에 이 중 하나.
const WHY = /—|까닭|때문|확인해 주세요|다시|잠시 뒤|중이에요|켜져 있는지|되면/;
// 학습 모델이 없는 봉의 404(POST /api/learned)는 정해진 답이다(남은것 12).
const KNOWN = (url, status) => status === 404 && url.includes("/api/learned");

const b = await chromium.launch();
let fails = 0;
const rows = [];
for (const [hm, label] of TIMES) {
  await fetch(`${V}/__virtual/clock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: `at:${hm}` }) });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 800 } });
  await ctx.addInitScript(() => localStorage.setItem("plant-first-seen", "1"));
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(`페이지 오류 ${e.message.split("\n")[0]}`));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(`콘솔 ${m.text().slice(0, 120)}`); });
  p.on("response", (r) => { if (r.status() >= 500 || (r.status() >= 400 && !KNOWN(r.url(), r.status()) && r.url().includes("/api/"))) errs.push(`응답 ${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/, "").slice(0, 80)}`); });
  const blanks = [], noWhy = [];
  const look = async (where) => {
    const r = await p.evaluate(() => {
      const main = document.querySelector(".side, .mapp, .plant, main, #root");
      const text = (main?.innerText ?? "").trim();
      const miss = [...document.querySelectorAll("p, span, div, li")].filter((e) => e.children.length === 0 && /못 받|받지 못|못 불러|못 읽/.test(e.textContent ?? ""))
        .map((e) => (e.closest("p, li, section, .card, .plant-notice, .offline") ?? e).innerText.trim().replace(/\s+/g, " ").slice(0, 140));
      return { len: text.length, miss: [...new Set(miss)] };
    });
    if (r.len < 20) blanks.push(where);
    for (const m of r.miss) if (!WHY.test(m)) noWhy.push(`${where}: ${m}`);
  };
  const go = async (url) => { await p.goto(W + url); await p.waitForTimeout(4500); };
  // 차트 — 탭 전부(앞줄 다섯 + 더 보기 넷)
  for (const url of [BTC, TOSS]) {
    await go(url);
    await look(`차트 ${url.includes("toss") ? "토스" : "BTC"}`);
    for (const t of ["추천", "보유", "알림", "질문하기", "뉴스·자료", "기록", "예측 적중률", "판단", "지표"]) {
      const btn = p.locator(".tabs button", { hasText: t }).first();
      if (!(await btn.isVisible())) await p.locator(".tabs button", { hasText: "더 보기" }).first().click().catch(() => {});
      await p.locator(".tabs button", { hasText: t }).first().click().catch(() => errs.push(`탭 못 누름 ${t}`));
      await p.waitForTimeout(1200);
      await look(`차트 ${t}`);
    }
  }
  await go("#app"); await look("앱 홈");
  await go("#app/search"); await look("앱 찾기");
  await go("#factory"); await p.waitForTimeout(2000); await look("공장");
  const ph = await (await fetch(`${API}/api/factory/phase`)).json().catch(() => ({}));
  const phase = ph?.phases ? `국내 ${ph.phases.kr?.phase} · 미국 ${ph.phases.us?.phase}` : "";
  await ctx.close();
  const ok = errs.length === 0 && blanks.length === 0 && noWhy.length === 0;
  if (!ok) fails++;
  rows.push(`${ok ? "✓" : "✗"} ${hm} ${label}${phase ? ` (${phase})` : ""} — 오류 ${errs.length} · 빈 화면 ${blanks.length} · 까닭 없는 「못 받」 ${noWhy.length}`
    + (ok ? "" : `\n    ${[...new Set(errs)].slice(0, 6).concat(blanks.map((x) => `빈 화면 ${x}`), [...new Set(noWhy)].slice(0, 6)).join("\n    ")}`));
}
await fetch(`${V}/__virtual/clock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "open" }) });

// 고장 둘 — 토스 열쇠 틀림(가상 토스 401)·서버 꺼짐(브라우저에서 /api 끊음). 「못 받」 말마다 까닭이나 할 일이 같이 있는지.
for (const [name, fault, broken] of [["토스 열쇠 틀림", "auth", false], ["서버 꺼짐", "none", true]]) {
  await fetch(`${V}/__virtual/fault`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: fault }) });
  // 서버가 묵혀 둔 보유(성공 값, factory/account.py HOLD_TTL 20초)가 지나가게 — 15초였을 때 다른 창(하룻밤 켜 두기)이 바로 전에 읽어 두면 묵힌 값이 남아 「아무 말도 안 뜸」으로 걸렸다(12-24).
  if (!broken) await new Promise((r) => setTimeout(r, 22000));
  const ctx = await b.newContext({ viewport: { width: 1366, height: 800 } });
  await ctx.addInitScript(() => localStorage.setItem("plant-first-seen", "1"));
  const p = await ctx.newPage();
  if (broken) { await p.route("**/api/**", (r) => r.abort()); await p.routeWebSocket(/\/ws/, (ws) => ws.close()); }
  const seen = [], noWhy = [];
  for (const url of ["#app", "#factory", BTC]) {
    await p.goto(W + url); await p.waitForTimeout(broken ? 6000 : 5000);
    const miss = await p.evaluate(() => [...document.querySelectorAll("p, span, div, li, small, em")].filter((e) => e.children.length === 0 && /못 받|받지 못|못 불러|못 읽|연결이 끊|연결되지 않|받지 않았|실패했어요/.test(e.textContent ?? ""))
      .map((e) => (e.closest("p, li, .card, .mapp-card, .plant-notice, .plant-empty, .offline") ?? e).innerText.trim().replace(/\s+/g, " ").slice(0, 160)));
    for (const m of new Set(miss)) { seen.push(m); if (!WHY.test(m)) noWhy.push(`${url}: ${m}`); }
  }
  await ctx.close();
  const ok = seen.length > 0 && noWhy.length === 0;
  if (!ok) fails++;
  rows.push(`${ok ? "✓" : "✗"} 고장 · ${name} — 알린 말 ${new Set(seen).size} · 까닭 없는 말 ${noWhy.length}` + (ok ? "" : `\n    ${seen.length ? [...new Set(noWhy)].slice(0, 6).join("\n    ") : "아무 말도 안 뜸"}`));
}
await fetch(`${V}/__virtual/fault`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "none" }) });
await b.close();
for (const r of rows) console.log(r);
console.log(fails ? `✗ ${fails}개 걸림` : `✓ ${TIMES.length} 시각 + 고장 둘 모두 통과`);
process.exit(fails ? 1 : 0);
