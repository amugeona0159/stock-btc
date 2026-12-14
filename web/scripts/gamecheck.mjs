/** 투자 공장 평가표(`docs/FACTORY-SCORECARD.md`)를 실제 브라우저로 눌러 보며 잰다.
 *
 *  사고팔고 짓기까지 하므로 **게임 지갑을 백업했다가 끝나면 되돌린다**(`alerts/game.json`).
 *  타임머신 파일도 같다. 실제 장부(`positions.json`)는 건드리지 않고, 안 건드렸는지를 H3 로 잰다.
 *
 *      cd web; npm run gamecheck     # uvicorn(8000) 과 vite(5173) 가 떠 있어야 한다
 */
import fs from "node:fs";
import { checkMode } from "./checkmode.mjs";
import { chromium, firefox, webkit } from "playwright";

// W1: 같은 평가표를 다른 엔진에서도 — `BROWSER=firefox` · `BROWSER=webkit`(사파리 엔진).
const ENGINE = process.env.BROWSER ?? "chromium";
const engine = { chromium, firefox, webkit }[ENGINE];

const PAGE = "http://localhost:5173/#factory-old";
const API = "http://localhost:8000";
const FOLDER = new URL("../../alerts/", import.meta.url);
const FILES = ["game.json", "timemachine.json", "timemachine-log.jsonl"].map((n) => new URL(n, FOLDER));
const SIZES = [
  { name: "데스크톱", w: 1600, h: 950, phone: false },
  { name: "폰", w: 390, h: 664, phone: true },
];

const post = (path, body) => fetch(API + path, {
  method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
}).then((r) => r.json());
const get = (path) => fetch(API + path).then((r) => r.json());

/** 한국 시각으로 국내 정규장이 열려 있나 — 화면과 **따로** 계산해 맞춘다(F6). 휴장일은 모른다. */
function krOpen(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const day = kst.getUTCDay();
  const min = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  return day >= 1 && day <= 5 && min >= 9 * 60 && min < 15 * 60 + 30;
}

const backup = FILES.map((f) => (fs.existsSync(f) ? fs.readFileSync(f) : null));
checkMode();   // 백업 뒤에 — 검사만 코인을 산다(끝나면 백업으로 되돌린다)
const restore = () => FILES.forEach((f, i) => {
  if (backup[i] === null) { if (fs.existsSync(f)) fs.rmSync(f); } else fs.writeFileSync(f, backup[i]);
});

const browser = await engine.launch();
const all = [];
try {
  for (const s of process.env.ONLY === "app" ? [] : SIZES) {
    await post("/api/factory/tm/stop").catch(() => {});
    await post("/api/factory/reset");
    const ledgerBefore = (await get("/api/positions")).positions.length;

    const page = await browser.newPage({ viewport: { width: s.w, height: s.h } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    // 첫 접속에만 상태를 심는다 — 새로고침(F9)에서 다시 심으면 유지되는지를 잴 수 없다.
    await page.addInitScript(() => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      Object.entries({ "factory.mode": "game", "factory.view": "factory", "factory.region": "all", "factory.tab": "lines", "factory.guided": "1" })
        .forEach(([k, v]) => localStorage.setItem(k, v));
    });

    const rows = [];
    const check = async (id, fn) => {
      let ok = false, detail = "";
      try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
      rows.push({ id, ok, detail });
    };
    // 폰은 도크 탭 줄 대신 **아래 탭바 + 시트**다(목표 2). 지금 탭은 열린 시트의 머리 글자로 읽는다.
    const TABS = s.phone ? ".tabbar" : ".dock-tabs";
    const activeTab = () => (s.phone
      ? page.evaluate(() => (document.querySelector(".factory-side")?.dataset.sheet === "open"
        ? document.querySelector(".sheet-head b")?.textContent ?? "" : ""))
      : page.locator(".dock-tabs button[data-active=true]").textContent().catch(() => ""));
    const coins = () => page.locator(".hud .coin").allTextContents();
    const tab = async (label) => {
      if (s.phone && (await activeTab()).includes(label)) return;   // 탭바는 같은 탭을 다시 누르면 시트를 닫는다
      await page.locator(`${TABS} button`, { hasText: label }).click();
    };
    // 폰: 시트가 열려 있으면 그림을 가린다 — 사람처럼 먼저 닫고 명판을 누른다.
    const plate = async () => {
      if (s.phone && await page.locator(".factory-side[data-sheet=open]").count()) {
        await page.locator(".sheet-close").click();
        await page.waitForTimeout(300);
      }
      await page.locator(".stage .lab.line:not(.empty):not(.region)").first().click();
    };
    const button = (label) => page.locator(".factory-side button:visible", { hasText: label }).first();

    await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector(".hud .coin", { timeout: 60000 });
    await page.waitForTimeout(1500);

    await check("C1", async () => {
      const r = await page.evaluate(() => {
        const inView = (sel) => [...document.querySelectorAll(sel)].some((e) => {
          const b = e.getBoundingClientRect();
          return b.width > 0 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth;
        });
        return { mode: inView(".factory-top .seg button[data-active=true]"), grade: inView(".hud .grade"), cash: inView(".hud .coin") };
      });
      return [r.mode && r.grade && r.cash, JSON.stringify(r)];
    });
    await check("C2", async () => {
      const n = await page.evaluate(() => [...document.querySelectorAll(".goal")].filter((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && b.top >= 0 && b.bottom <= innerHeight;
      }).length);
      return [n > 0, `화면 안 목표 ${n}줄`];
    });
    const lint = () => page.evaluate((phone) => {
      const lum = (c) => {
        const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => {
          v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const alpha = (c) => { const m = c.match(/[\d.]+/g); return m.length > 3 ? Number(m[3]) : 1; };
      const bgOf = (el) => {
        for (let e = el; e; e = e.parentElement) {
          const c = getComputedStyle(e).backgroundColor;
          if (alpha(c) > 0.9) return c;
        }
        return "rgb(36, 19, 24)";
      };
      const visible = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
      const buttons = [...document.querySelectorAll(".factory button")].filter((b) => visible(b) && !b.closest(".lab"));
      const cut = buttons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim());
      const small = phone ? buttons.filter((b) => { const r = b.getBoundingClientRect(); return r.width < 24 || r.height < 24; })
        .map((b) => `${b.textContent.trim()} ${Math.round(b.getBoundingClientRect().width)}×${Math.round(b.getBoundingClientRect().height)}`) : [];
      const low = [];
      for (const el of document.querySelectorAll(".factory-side *, .factory-top *")) {
        if (!visible(el) || el.closest("button:disabled")) continue;
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!own) continue;
        const st = getComputedStyle(el);
        const fg = lum(st.color), bg = lum(bgOf(el));
        const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        if (ratio < 4.5) low.push(`${el.textContent.trim().slice(0, 14)} ${ratio.toFixed(2)}`);
      }
      return { cut, small, low };
    }, s.phone);
    let first = await lint();
    await check("C3", async () => [first.cut.length === 0, first.cut.join(" | ") || "없음"]);
    await check("C4", async () => [first.small.length === 0, s.phone ? first.small.slice(0, 8).join(" | ") || "없음" : "데스크톱은 재지 않음"]);

    await check("H2", async () => {
      const t = await page.locator(".goals").textContent();
      return [!/매매\s*\d|\d+\s*번|거래 횟수|접속/.test(t), t.slice(0, 40)];
    });
    await check("H1", async () => {
      const w = await get("/api/factory/wallet");
      const st = w.standing;
      const want = st.grade >= st.max ? 100
        : Math.max(0, Math.min(1, (st.growth - (st.grade - 1) * st.step) / st.step)) * 100;
      const got = await page.evaluate(() => parseFloat(document.querySelector(".hud .xp > span").style.width));
      return [Math.abs(got - want) <= 0.5, `막대 ${got.toFixed(2)}% · 서버 ${want.toFixed(2)}%`];
    });

    // ── 흐름 ──
    await check("F1", async () => {
      await page.locator(".stage .lab.line.empty").first().click();
      await page.waitForTimeout(400);
      const t = await activeTab();
      const focused = await page.evaluate(() => document.activeElement?.placeholder?.startsWith("종목 찾기") ?? false);
      return [t.includes("사기") && focused, `탭 ${t} · 커서 ${focused}`];
    });
    const buy = async (query, match) => {
      const input = page.locator(".factory-side input[placeholder^='종목 찾기']:visible");
      await input.fill(query);
      const pick = page.locator(".found button", { hasText: match }).first();
      await pick.waitFor({ timeout: 20000 });
      await pick.click();
      await page.locator(".ticket").waitFor();
    };
    let cashBefore = await coins();
    let toast = false;
    await check("F2", async () => {
      await buy("비트코인", "비트코인");
      await page.locator(".ticket .seg button", { hasText: "10%" }).click({ trial: true });
      await page.waitForFunction(() => !document.querySelector(".ticket .seg button")?.disabled, null, { timeout: 20000 });
      await page.locator(".ticket .seg button", { hasText: "10%" }).click();
      await page.locator(".ticket button.primary").click();
      // 무대 반응은 **체결이 확정된 뒤**에만 뜬다(그 전에 띄우면 안 된 체결을 축하한다). 서버가 등급을 다시 재느라
      // 1.5초를 넘길 때가 있어(라운드마다 한 번씩 F10 이 흔들렸다) 5초까지 기다린다.
      toast = await page.locator(".stage .toast").first().waitFor({ timeout: 5000 }).then(() => true, () => false);
      await page.locator(".note", { hasText: "샀다" }).first().waitFor({ timeout: 15000 });
      await page.waitForFunction((sel) => /라인 1/.test(document.querySelector(sel)?.textContent ?? ""), TABS, { timeout: 15000 });
      const after = await coins();
      return [after[0] !== cashBefore[0], `현금 ${cashBefore[0]} → ${after[0]}`];
    });
    await check("F10", async () => [toast, toast ? "떴다" : "무대 반응 없음"]);
    // 대비는 두 번 잰다 — 체결 직후(안내 글이 떠 있을 때)와 맨 끝. 끝에서만 재면 체결 안내가 빠진다(2회차에 눈으로 찾았다).
    await page.waitForTimeout(3000);
    const afterTrade = await lint();
    await check("F3", async () => {
      await plate();
      await page.waitForTimeout(400);
      const t = await activeTab();
      const open = await page.locator(".holding[data-open=true]:visible").count();
      const sel = await page.locator(".stage .lab.line[data-selected=true]").count();
      return [t.includes("라인") && open === 1 && sel === 1, `탭 ${t} · 펼침 ${open} · 강조 ${sel}`];
    });
    await check("F4", async () => {
      await button("더 사기").click();
      await page.waitForTimeout(400);
      const t = await activeTab();
      const title = await page.locator(".ticket b:visible").first().textContent();
      return [t.includes("사기") && title.includes("비트코인"), `탭 ${t} · ${title}`];
    });
    await check("F5", async () => {
      await plate();
      await button("전부 팔기").click();
      await page.locator(".note:visible", { hasText: "팔았다" }).first().waitFor({ timeout: 15000 });
      await page.waitForFunction((sel) => /라인 0/.test(document.querySelector(sel)?.textContent ?? ""), TABS, { timeout: 15000 });
      return [true, "라인 0"];
    });
    await check("F6", async () => {
      await tab("사기");
      await buy("삼성전자", "삼성전자");
      // 앞 종목(비트코인)의 표가 남아 있다 — 제목이 바뀌고 값이 붙을 때까지 기다린다(1회차에 이걸 빠뜨려 헛실패).
      await page.waitForFunction(() => {
        const t = document.querySelector(".ticket")?.textContent ?? "";
        return t.includes("삼성전자") && !t.includes("…");
      }, null, { timeout: 30000 });
      await page.waitForTimeout(300);
      const shut = await page.locator(".ticket .note", { hasText: "다음 개장" }).count() > 0;
      const disabled = await page.locator(".ticket button.primary").isDisabled();
      const expect = !krOpen();
      return [shut === expect && (!shut || disabled), `닫힘 표시 ${shut} · 기대 ${expect} · 버튼 꺼짐 ${disabled}`];
    });
    await check("F7", async () => {
      await tab("키우기");
      const locked = page.locator(".shop-item[data-locked=true]:visible");
      const lockedOk = await locked.evaluateAll((rows) => rows.every((r) => !r.querySelector("button") && /Lv\.\d/.test(r.textContent)));
      const before = (await coins())[0];
      const row = page.locator(".shop-item:visible:has(button:enabled)").first();
      const name = (await row.locator("b").textContent()).trim();
      await row.locator("button").click();
      await page.locator(".shop-item:visible", { hasText: name }).filter({ hasText: "있음" }).waitFor({ timeout: 10000 });
      const after = (await coins())[0];
      return [lockedOk && after !== before, `잠김 표시 ${lockedOk} · ${name} · 현금 ${before} → ${after}`];
    });
    await check("H3", async () => {
      const n = (await get("/api/positions")).positions.length;
      return [n === ledgerBefore, `실제 장부 ${ledgerBefore} → ${n}`];
    });
    await check("F8", async () => {
      await page.locator(".factory-top .seg button", { hasText: "타임머신" }).click();
      await button("1년 전").click();
      await page.locator(".factory-side button.primary", { hasText: "출발" }).click();
      await page.waitForFunction((sel) => (document.querySelectorAll(`${sel} button`).length === 4), TABS, { timeout: 30000 });
      const clock = page.locator(".factory-top .clock");
      const c0 = await clock.textContent();
      await button("하루").click();
      await page.waitForFunction((c) => document.querySelector(".factory-top .clock")?.textContent !== c, c0, { timeout: 60000 });
      const c1 = await clock.textContent();
      await button("타임머신 끝내기").click();
      await button("한 번 더 누르면").click();
      await page.locator(".factory-side button.primary", { hasText: "출발" }).waitFor({ timeout: 20000 });
      return [true, `${c0} → ${c1} → 끝냄`];
    });
    await check("F9", async () => {
      await page.locator(".factory-top .seg button", { hasText: "게임" }).click();
      await page.locator(".stage-bar button", { hasText: "지도" }).click();
      await tab("기록");
      await page.waitForTimeout(300);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector(TABS, { timeout: 60000 });
      const mode = await page.locator(".factory-top .seg button[data-active=true]").first().textContent();
      const view = await page.locator(".stage-bar button[data-active=true]").first().textContent();
      // 폰은 새로고침하면 시트가 닫힌 채 열린다(그림부터) — 고른 탭은 시트 머리에 남아 있다.
      const t = s.phone ? await page.locator(".sheet-head b").textContent() : await activeTab();
      return [mode === "게임" && view === "지도" && t === "기록", `${mode} · ${view} · ${t}`];
    });
    // 대비는 맨 끝에 — 라인·건물·안내가 다 나온 상태에서 잰다.
    await tab("키우기");
    first = await lint();
    const low = [...new Set([...afterTrade.low, ...first.low])];
    await check("C5", async () => [low.length === 0, low.slice(0, 6).join(" | ") || "없음"]);
    await check("R2", async () => [errors.length === 0, errors.slice(0, 3).join(" | ") || "없음"]);

    await page.screenshot({ path: `../screenshots/gamecheck-${s.phone ? "phone" : "desktop"}.png` });
    await page.close();
    const pass = rows.filter((r) => r.ok).length;
    console.log(`\n■ ${s.name} ${s.w}×${s.h} — ${pass}/${rows.length}`);
    for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) console.log(`  ${r.ok ? "✓" : "✗"} ${r.id}  ${r.detail}`);
    all.push({ size: s.name, pass, total: rows.length });
  }
  // ── 목표 2: 폰 앱 (A1~A8) ── docs/FACTORY-SCORECARD.md
  {
    await post("/api/factory/tm/stop").catch(() => {});
    await post("/api/factory/reset");
    const page = await browser.newPage({ viewport: { width: 390, height: 664 }, ...(ENGINE === "firefox" ? {} : { isMobile: true, hasTouch: true }) });
    const rows = [];
    const check = async (id, fn) => {
      let ok = false, detail = "";
      try { [ok, detail] = await fn(); } catch (e) { detail = String(e.message ?? e).split("\n")[0]; }
      rows.push({ id, ok, detail });
    };
    // 지난 방문: 세 시간 전, 원화 공장 가치가 지금의 90% 였다고 심는다(A7).
    await page.addInitScript(() => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      Object.entries({ "factory.mode": "game", "factory.view": "factory", "factory.region": "all", "factory.tab": "buy", "factory.guided": "1",
        "factory.visit": JSON.stringify({ at: Date.now() - 3 * 3600_000, mode: "game", totals: { KRW: 9_000_000, USD: 7_000 } }) })
        .forEach(([k, v]) => localStorage.setItem(k, v));
    });
    await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector(".hud .coin", { timeout: 60000 });
    await page.waitForTimeout(1500);

    const fits = () => page.evaluate(() => {
      const st = document.querySelector(".stage"), box = document.querySelector(".stage-scroll");
      const r = st.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, scale: Number(st.dataset.scale),
        inner: box.scrollWidth - box.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    await check("A7", async () => {
      const el = page.locator(".welcome");
      const ok = await el.isVisible().catch(() => false);
      const t = ok ? (await el.textContent()).replace(/\s+/g, " ") : "";
      return [ok && /자리 비운/.test(t) && /%/.test(t) && /시장/.test(t), t.slice(0, 70) || "없음"];
    });
    await page.locator(".welcome button").first().click().catch(() => {});
    await check("A1", async () => {
      const f = await fits();
      return [f.w <= f.vw && f.inner <= 1 && f.page <= 0 && f.h > f.w && f.scale >= 2, JSON.stringify(f)];
    });
    await check("A3", async () => {
      const r = await page.evaluate(() => {
        const bar = document.querySelector(".tabbar");
        if (!bar) return null;
        const b = bar.getBoundingClientRect();
        const btns = [...bar.querySelectorAll("button")].map((x) => Math.round(x.getBoundingClientRect().height));
        // 보이는 영역의 아래 끝과 견준다 — 모바일 웹킷은 고정 요소를 visualViewport 에 붙인다(innerHeight 보다 10px 작다).
        const bottom = window.visualViewport?.height ?? innerHeight;
        return { fixed: getComputedStyle(bar).position === "fixed", gap: Math.round(bottom - b.bottom), min: Math.min(...btns), n: btns.length };
      });
      return [!!r && r.fixed && r.gap <= 1 && r.min >= 44, JSON.stringify(r)];
    });
    await check("A4", async () => {
      await page.locator(".tabbar button", { hasText: "라인" }).click();
      await page.waitForTimeout(500);
      const open = await page.evaluate(() => {
        const r = document.querySelector(".factory-side").getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, y: scrollY };
      });
      await page.locator(".sheet-close").click();
      await page.waitForTimeout(500);
      const shut = await page.evaluate(() => {
        const r = document.querySelector(".factory-side").getBoundingClientRect();
        return r.height === 0 || r.top >= innerHeight - 1 || getComputedStyle(document.querySelector(".factory-side")).visibility === "hidden";
      });
      return [open.top >= 0 && open.top < open.vh * 0.6 && open.bottom <= open.vh && open.y === 0 && shut, `${JSON.stringify(open)} · 닫힘 ${shut}`];
    });
    await check("A5", async () => {
      const n = await page.evaluate(() => [...document.styleSheets].flatMap((sh) => { try { return [...sh.cssRules]; } catch { return []; } })
        .filter((r) => /safe-area-inset-bottom/.test(r.cssText)).length);
      return [n > 0, `규칙 ${n}개`];
    });
    await check("A6", async () => {
      const m = await fetch("http://localhost:5173/manifest.webmanifest").then((r) => r.json());
      const sc = (m.shortcuts ?? []).find((x) => String(x.url).includes("#factory"));
      return [!!sc, sc ? `${sc.name} → ${sc.url}` : "바로가기 없음"];
    });
    await check("A8", async () => {
      await page.locator(".tabbar button", { hasText: "사기" }).click();
      const input = page.locator(".factory-side input[placeholder^='종목 찾기']:visible");
      await input.fill("비트코인");
      await page.locator(".found button", { hasText: "비트코인" }).first().click();
      await page.waitForFunction(() => !document.querySelector(".ticket .seg button")?.disabled, null, { timeout: 20000 });
      await page.locator(".ticket .seg button", { hasText: "10%" }).click();
      await page.locator(".ticket button.primary").click();
      await page.locator(".toast").first().waitFor({ timeout: 3000 });
      const r = await page.evaluate(() => {
        const t = document.querySelector(".toast").getBoundingClientRect();
        const sh = document.querySelector(".factory-side").getBoundingClientRect();
        return { toastBottom: Math.round(t.bottom), toastTop: Math.round(t.top), sheetTop: Math.round(sh.top) };
      });
      return [r.toastTop >= 0 && r.toastBottom <= r.sheetTop, JSON.stringify(r)];
    });
    await page.locator(".sheet-close").click().catch(() => {});
    await page.locator(".stage-bar button", { hasText: "지도" }).click();
    await page.waitForTimeout(800);
    await check("A2", async () => {
      const f = await fits();
      return [f.w <= f.vw && f.inner <= 1 && f.page <= 0 && f.scale >= 2, JSON.stringify(f)];
    });
    await page.screenshot({ path: "../screenshots/gamecheck-app.png" });
    await page.close();
    const pass = rows.filter((r) => r.ok).length;
    console.log(`\n■ 폰 앱 390×664 — ${pass}/${rows.length}`);
    for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) console.log(`  ${r.ok ? "✓" : "✗"} ${r.id}  ${r.detail}`);
    all.push({ size: "폰 앱", pass, total: rows.length });
  }
} finally {
  await browser.close();
  restore();
}
const bad = all.some((a) => a.pass < a.total);
console.log(`\n[${ENGINE}] ${all.map((a) => `${a.size} ${a.pass}/${a.total}`).join(" · ")}  (R1 은 npm run factory)`);
process.exit(bad ? 1 : 0);
