// 검사 전부를 한 번에(지시 24-6). 차례로 돌리고 무엇을 몇 개 돌려 몇 개 통과했는지 docs/CHECK-MMDD.md 한 장에 적는다.
// 가상 토스(8100) + TOSS_VIRTUAL 서버(8000) + vite(5173)가 떠 있어야 한다 — 가상이 아니면 첫 줄에서 멈춘다.
// plantcheck 은 공장 도감(alerts/factory-visits.json)을 건드리므로 앞뒤로 복사해 되돌린다.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const acc = await (await fetch("http://127.0.0.1:8000/api/factory/account")).json().catch(() => ({}));
if (acc.virtual !== true) { console.error("가상 토스가 아니라 멈춰요 — TOSS_VIRTUAL 서버(8000)를 켜 주세요"); process.exit(1); }

const py = join(ROOT, ".venv", "Scripts", "python");
const tick = (out) => ({ pass: (out.match(/^\s*[✓✔]/gm) ?? []).length, fail: (out.match(/^\s*[✗✘]/gm) ?? []).length });
const STEPS = [
  ["pytest", py, ["-m", "pytest", "server/tests", "-q"], ROOT,
    (out) => ({ pass: +(out.match(/(\d+) passed/)?.[1] ?? 0), fail: +(out.match(/(\d+) failed/)?.[1] ?? 0) + +(out.match(/(\d+) error/)?.[1] ?? 0) })],
  ["tsc", "npx", ["tsc", "-b"], "web", (out, code) => ({ pass: code === 0 ? 1 : 0, fail: code === 0 ? 0 : 1 })],
  ["saycheck", "npm", ["run", "saycheck"], "web", tick],
  ["viewcheck", "npm", ["run", "viewcheck"], "web", tick],
  ["appcheck", "npm", ["run", "appcheck"], "web", tick],
  ["plantcheck", "npm", ["run", "plantcheck"], "web", tick],
  ["virtualcheck", "npm", ["run", "virtualcheck"], "web", tick],
  ["daycheck", "npm", ["run", "daycheck"], "web", tick],
  ["phone", "npm", ["run", "phone"], "web",
    (out) => ({ pass: (out.match(/넘침 0px/g) ?? []).length, fail: (out.match(/넘침 [1-9]\d*px/g) ?? []).length })],
];

const visits = join(ROOT, "alerts", "factory-visits.json"), keep = visits + ".allcheck.bak";
const rows = [];
for (const [name, cmd, args, cwd, count] of STEPS) {
  if (name === "plantcheck" && existsSync(visits)) copyFileSync(visits, keep);
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { cwd: cwd === "web" ? join(ROOT, "web") : cwd, shell: true, encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" }, maxBuffer: 64 << 20 });
  if (name === "plantcheck" && existsSync(keep)) copyFileSync(keep, visits);
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  const { pass, fail } = count(out, r.status);
  const ok = r.status === 0 && fail === 0;
  rows.push({ name, pass, fail, ok, sec: Math.round((Date.now() - t0) / 1000) });
  console.log(`${ok ? "✓" : "✗"} ${name} 통과 ${pass} · 실패 ${fail} · ${rows.at(-1).sec}초`);
  if (!ok) console.log(out.split("\n").filter((l) => /✗|failed|error/i.test(l)).slice(0, 8).join("\n"));
}

const now = new Date(), mmdd = `${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
const md = [
  `# 검사 한 번에 — ${now.toLocaleString("ko-KR")}`, "",
  "`cd web; npm run allcheck` 가 만든 한 장이에요(가상 토스·가상 계좌로만 — 실제 토스로 나가는 검사는 없어요).", "",
  "| 검사 | 통과 | 실패 | 걸린 시간 | 결과 |", "|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.name} | ${r.pass} | ${r.fail} | ${r.sec}초 | ${r.ok ? "통과" : "**실패**"} |`), "",
  `합계: 검사 ${rows.length}개 중 ${rows.filter((r) => r.ok).length}개 통과 · 항목 ${rows.reduce((a, r) => a + r.pass, 0)}개 통과 · ${rows.reduce((a, r) => a + r.fail, 0)}개 실패`, "",
];
writeFileSync(join(ROOT, "docs", `CHECK-${mmdd}.md`), md.join("\n"), "utf8");
console.log(`docs/CHECK-${mmdd}.md`);
process.exit(rows.every((r) => r.ok) ? 0 : 1);
