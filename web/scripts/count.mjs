// 첫 화면(스크롤 전)에 보이는 단추·숫자 수 — 지시 22-2 깔끔 기준점 견주기
import { chromium } from "playwright";
const [w, h, hash = ""] = [+process.argv[2], +process.argv[3], process.argv[4]];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: w, height: h } });
await p.goto("http://localhost:5173/" + hash); await p.waitForTimeout(7000);
const r = await p.evaluate(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }) && r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && s.visibility !== "hidden" && s.opacity !== "0"; };
  const btn = [...document.querySelectorAll("button, select, input, a[href], summary")].filter(vis);
  const nums = []; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) { const t = n.textContent.trim(); if (!/\d/.test(t) || !n.parentElement || !vis(n.parentElement)) continue;
    for (const m of t.match(/[+\-−₩$]?\d[\d,.:\-/]*%?/g) ?? []) nums.push(m); }
  const words = [...document.querySelectorAll("p, li, h2, h3")].filter(vis).map((e) => e.innerText.trim()).filter(Boolean);
  return { buttons: btn.length, btnText: btn.map((e) => (e.innerText || e.value || e.getAttribute("aria-label") || "").trim().slice(0, 14)), nums: nums.length, numList: nums, sentences: words.length };
});
console.log(JSON.stringify(r)); await b.close();
