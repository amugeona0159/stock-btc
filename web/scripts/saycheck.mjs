// 화면 글 검사(지시 17-8) — 처음 쓰는 사람 점검으로 고친 말이 다시 틀어지지 않게. 서버·브라우저 없이 바로 돈다.
//   cd web; npm run saycheck
// Node 24 가 .ts 의 타입을 지우고 불러온다(say.ts 는 타입만 들인다).
import { moveWords, groupWords, tfWord, directionWords, dayWords } from "../src/say.ts";

let fails = 0;
const check = (id, what, ok, note = "") => { if (!ok) fails++; console.log(`${ok ? "✓" : "✗"} ${id} ${what}${ok ? "" : `\n    ${note}`}`); };
const ORDER = /사세요|파세요|매수하세요|매도하세요|사라\b|팔아라/;

const hi = moveWords("high", [95, 105]);
check("S1", "흔들림 말에 「±」 없이 「오르든 내리든 대개 N% 안쪽」(±가 오른다로 읽혔다 — 지시 16)",
  /오르든 내리든 대개 5\.0% 안쪽/.test(hi) && !hi.includes("±"), hi);
check("S2", "흔들림 세 갈래가 서로 다른 말", new Set(["high", "mid", "low"].map((c) => moveWords(c, null))).size === 3);

const tight = groupWords(0.4, [0.5, 0.51], "현대차");
const wide = groupWords(3.2, [0.5, 0.5], "셀트리온");
check("S3", "순위 차이가 작으면 첫 줄이 할 일 — 「뚜렷하게 앞선 종목이 없어요 … 참고만」", /뚜렷하게 앞선 종목이 없어요.*참고만/.test(tight), tight);
check("S4", "차이가 있으면 1위 이름 + 맞는 조사(셀트리온이·현대차가)",
  wide.startsWith("셀트리온이 가장 앞서요") && groupWords(3, [], "현대차").startsWith("현대차가 가장 앞서요"), wide);
check("S5", "추천 말에 매매 명령형 없음", ![tight, wide, hi, directionWords(0.7), directionWords(0.3)].some((t) => ORDER.test(t)));

const TF = { "1m": "1분", "3m": "3분", "5m": "5분", "15m": "15분", "30m": "30분", "1h": "1시간", "4h": "4시간", "1d": "1일", "1w": "1주" };
const bad = Object.entries(TF).filter(([k, v]) => tfWord(k) !== v);
check("S6", "봉 단추 이름 1분…1주(물어볼것 13-②), 모르는 봉은 그대로", bad.length === 0 && tfWord("7x") === "7x" && tfWord(undefined) === "", JSON.stringify(bad));

const lean = groupWords(3.2, [0.56, 0.5], "셀트리온");
check("S7", "기운 종목이 있어도 「지난 기록에서 반반과 거의 같았어요」로 낮춘다(docs/NUMBERS.md — 53~58% 실제 48.4%)",
  /반반과 거의 같았어요/.test(lean) && !/종목만 한쪽으로 기울었어요/.test(lean), lean);

// 시계를 돌린다 — 자정 전·후, 아침 추천 전·후(지시 19-3 「긴 시간 뒤」)
const at = (s) => new Date(s);
const d1 = dayWords("2026-12-23", at("2026-12-23T23:59:00"));   // 자정 1분 전
const d2 = dayWords("2026-12-23", at("2026-12-24T00:01:00"));   // 자정 1분 뒤 — 아직 새 추천 없음
const d3 = dayWords("2026-12-24", at("2026-12-24T10:30:00"));   // 아침 추천이 나온 뒤
const d4 = dayWords("2026-12-20", at("2026-12-24T09:00:00"));   // PC 가 며칠 꺼져 있었음
const d5 = dayWords("2026-12-31", at("2027-01-01T00:05:00"));   // 해 넘김
check("S8", "추천 날짜: 오늘이면 말 없음, 자정 넘으면 「어제(12/23) 추천 — 오늘 것은 아직」, 며칠 전이면 그 날짜, 해 넘김도 어제",
  d1 === null && /^어제\(12\/23\)/.test(d2 ?? "") && d3 === null && /^12\/20 추천/.test(d4 ?? "") && /^어제\(12\/31\)/.test(d5 ?? ""),
  JSON.stringify({ d1, d2, d3, d4, d5 }));

// S9 — 낱말표(docs/WORDS.md, 지시 22-1): 버린 말이 화면 글에 다시 나오지 않게. 주석 줄은 뺀다.
{
  const { readFileSync, readdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const BANNED = ["산 것 적기", "살 만한", "살 것이", "오늘의 기대 순위", "외인", "레짐", "섹터", "허락", "못 불러왔", "못 읽었", "불러오는 중", "1개월", "3개월", "매매를 세웠", "사려는 ", "팔려는 ", "가진 종목 없음", "가진 종목이 없어요"];
  const files = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name)) files.push(p); } };
  walk(new URL("../src", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
  const hits = [];
  for (const f of files) readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") || t.startsWith("{/*")) return;
    const code = line.replace(/\/\/.*$/, "");
    for (const w of BANNED) if (code.includes(w)) hits.push(`${f.split(/[\\/]src[\\/]/)[1]}:${i + 1} 「${w}」`);
  });
  check("S9", `낱말표의 버린 말이 화면 글에 없음 (${files.length}개 파일)`, hits.length === 0, hits.slice(0, 10).join("\n    "));
}

console.log(fails ? `✗ ${fails}개 실패` : "✓ 전부 통과");
process.exit(fails ? 1 : 0);
