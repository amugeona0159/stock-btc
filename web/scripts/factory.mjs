/** 투자 공장(#factory) 점검. **그림이 아니라 숫자로 답한다** — `phone.mjs` 와 같은 이유.
 *
 *  재는 것 세 가지, 폰 네 폭 + 가로 + 데스크톱에서 화면(지도·공장·타임머신·실제 보유)마다:
 *   1. 페이지가 가로로 밀리는가(장면은 상자 안에서 밀리는 게 정상이고, 페이지가 밀리면 안 된다)
 *   2. 화면 오류(pageerror)가 났는가
 *   3. 지도 명판의 **날씨 말이 그 지수 변동과 같은 말을 하는가** — 맑음이면 +0.5% 넘게, 비면 −0.5% 넘게.
 *      15단계부터 날씨는 시장 지수(코스피 등)다. 명판의 '오늘 %' 는 내 종목이라 날씨와 달라도 맞다 —
 *      그래서 날씨는 명판 % 가 아니라 `data-index-change`(지수 변동)와 맞춰 본다.
 *
 *  상태를 바꾸지 않는다(사고팔지 않는다). 지갑이 비어 있으면 3 은 잴 것이 없다 —
 *  그건 실패가 아니라 "잴 게 없다" 로 적는다.
 *
 *      cd web; npm run factory    # uvicorn(8000) 과 vite(5173) 가 떠 있어야 한다
 */
import { chromium } from "playwright";

const URL = "http://localhost:5173/#factory-old";
const SIZES = [
  { name: "SE", w: 375, h: 667 },
  { name: "12", w: 390, h: 664 },
  { name: "12ProMax", w: 428, h: 746 },
  { name: "landscape", w: 844, h: 390 },
  { name: "desktop", w: 1600, h: 950 },
];
const VIEWS = [
  { name: "게임·지도", mode: "game", view: "map" },
  { name: "게임·공장", mode: "game", view: "factory" },
  { name: "타임머신", mode: "time", view: "factory" },
  { name: "실제·공장", mode: "real", view: "factory" },
];
const WORD = { 맑음: (v) => v > 0.5, 비: (v) => v < -0.5, 흐림: (v) => Math.abs(v) <= 0.5 };

const browser = await chromium.launch();
let bad = 0;
for (const s of SIZES) {
  for (const v of VIEWS) {
    const page = await browser.newPage({ viewport: { width: s.w, height: s.h } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(([mode, view]) => {
      localStorage.setItem("factory.mode", mode);
      localStorage.setItem("factory.view", view);
      localStorage.setItem("factory.region", "all");
    }, [v.mode, v.view]);
    await page.goto(URL, { waitUntil: "domcontentloaded" });
    // 폰은 도크가 닫힌 시트라 안 보인다 — HUD 지갑으로 첫 화면이 떴는지 본다.
    await page.waitForSelector(".stage canvas", { timeout: 30000 });
    await page.waitForTimeout(1500);
    // 시세가 붙을 때까지("…" 가 사라질 때까지). 못 받아도 20초 뒤에는 잰다.
    await page.waitForFunction(() => ![...document.querySelectorAll(".lab")]
      .some((e) => e.textContent.includes("…")), null, { timeout: 20000 }).catch(() => {});
    // 지도 명판에는 "…" 가 없다 — 라인이 있는 지역마다 % 가 붙을 때까지 기다린다.
    // (처음엔 이걸 빠뜨려서 시세 도착 전에 재고 "잴 게 없다" 로 지나갔다.)
    if (v.view === "map") {
      await page.waitForFunction(() => [...document.querySelectorAll(".lab.region")]
        .filter((e) => /\d+라인/.test(e.textContent))
        .every((e) => /(?:오늘|그날) [+-]?\d+\.\d+%/.test(e.textContent)), null, { timeout: 20000 }).catch(() => {});
      // 창밖(지수) 날씨가 붙을 때까지 — 열린 지역이면 산 게 없어도 날씨가 있다.
      if (v.mode !== "time") await page.waitForFunction(() => [...document.querySelectorAll(".lab.region .head .dim")]
        .some((e) => e.hasAttribute("data-index-change")), null, { timeout: 20000 }).catch(() => {});
    }
    await page.waitForTimeout(800);

    const r = await page.evaluate(() => {
      const d = document.documentElement;
      const regions = [...document.querySelectorAll(".lab.region")].map((el) => {
        const dim = el.querySelector(".head .dim");
        const word = (dim?.textContent ?? "").trim().split(" ").pop();
        const idx = dim?.getAttribute("data-index-change");
        return { name: el.querySelector(".name")?.textContent, word, pct: idx ? Number(idx) : null };
      });
      return { over: d.scrollWidth - d.clientWidth, regions };
    });
    const clash = r.regions.filter((x) => x.pct !== null && WORD[x.word] && !WORD[x.word](x.pct));
    const checked = r.regions.filter((x) => x.pct !== null && WORD[x.word]).length;
    const fail = r.over > 0 || errors.length > 0 || clash.length > 0;
    if (fail) bad += 1;
    console.log(`${fail ? "✗" : "✓"} ${s.name} ${s.w}x${s.h} ${v.name}: 넘침 ${r.over}px`
      + (v.view === "map" ? ` · 날씨 ${checked ? `${checked}곳 확인` : "잴 게 없다"}` : "")
      + (clash.length ? ` · 어긋남 ${JSON.stringify(clash)}` : "")
      + (errors.length ? ` · 오류 ${errors.join(" | ")}` : ""));
    await page.close();
  }
}
await browser.close();
console.log(bad ? `\n${bad}곳 실패` : "\n전부 통과");
process.exit(bad ? 1 : 0);
