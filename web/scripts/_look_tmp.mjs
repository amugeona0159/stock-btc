import { chromium, devices } from "playwright";
const b = await chromium.launch();
const out = "C:/Users/user/scratch/ml-shots/real/";
for (const [name, opt] of [["w1920", { viewport: { width: 1920, height: 1080 } }], ["w1366", { viewport: { width: 1366, height: 768 } }], ["phone", { ...devices["iPhone 12"] }]]) {
  const ctx = await b.newContext(opt);
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 200)));
  p.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 200)); });
  await p.route("**/api/factory/order/**", (r) => r.fulfill({ json: { ok: false } }));
  await p.goto("http://localhost:5173/#factory");
  await p.waitForFunction(() => window.__plant?.snapshot?.().lines.length > 0, null, { timeout: 40000 }).catch(() => errs.push("no lines"));
  await p.waitForTimeout(8000);
  await p.screenshot({ path: out + `bug-${name}.png` });
  const P = await p.evaluate(() => window.__plant.planOf());
  const L = P.lines[P.lines.length > 2 ? 2 : 0];
  const at = await p.evaluate(([x, y]) => { const sc = window.__plant, cm = sc.cameras.main, r = sc.game.canvas.getBoundingClientRect();
    return { x: r.left + (x - sc.view().x) * cm.zoom, y: r.top + (y - sc.view().y) * cm.zoom }; }, [L.mx + 10, L.my + 10]);
  await p.mouse.click(at.x, at.y);
  await p.waitForTimeout(3500);
  await p.screenshot({ path: out + `bug-${name}-talk.png` });
  const sw = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.documentElement.scrollHeight, innerHeight]);
  console.log(name, JSON.stringify(sw), errs.join(" || "));
  await ctx.close();
}
await b.close();
