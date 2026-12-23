import { useEffect, useState } from "react";
import { factory } from "../api";
import type { FactoryJournal, JournalPage, JournalWeek } from "../types";
import { useVisible } from "./words";

/** 공장 일지 — 그날 공장이 한 일을 한 장으로. 다시 보기와 같은 프레임을 모은 것이라 같은 숫자를 말한다.
 *  일어난 일만 적는다(명령형 없음). 사고파는 쪽은 1분봉으로 짐작한 값이라 "(추정)". */
const POLL_MS = 5 * 60_000;
const hm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

function journalTitle(p: JournalPage, done: boolean): string {
  if (p.session === "recent") return `최근 6시간 (${hm(p.from)}~${hm(p.to)})`;
  const d = new Date(`${p.day}T00:00:00`);
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEK[d.getDay()]}) 장${done ? "" : " — 지금까지"}`;
}

function journalWords(p: JournalPage): string {
  const h = Math.floor(p.minutes / 60), m = p.minutes % 60;
  const ran = h ? `${h}시간${m ? ` ${m}분` : ""}` : `${m}분`;
  const parts = [
    `${ran} 동안 기록했어요. 거래 활발도는 평균 ${p.avgWorkers.toFixed(1)}/5, 가장 활발한 때는 ${hm(p.busiest.at)}(${p.busiest.workers}/5)예요.`,
    `매수 우세 ${p.inMinutes}분 · 매도 우세 ${p.outMinutes}분 · 비슷 ${p.evenMinutes}분(추정).`,
  ];
  if (p.alarms) parts.push(`급변동 ${p.alarms}번.`);
  if (p.change !== null) parts.push(`그동안 ${p.change >= 0 ? "+" : ""}${p.change.toFixed(2)}%.`);
  return parts.join(" ");
}

const md = (day: string) => { const d = new Date(`${day}T00:00:00`); return `${d.getMonth() + 1}/${d.getDate()}`; };

function weekTitle(w: JournalWeek): string {
  return `${md(w.week)} 주 — 기록 ${w.days}일`;
}

function weekWords(w: JournalWeek): string {
  const h = Math.floor(w.minutes / 60), m = w.minutes % 60;
  const d = new Date(`${w.busiestDay.day}T00:00:00`);
  const parts = [
    `${h}시간${m ? ` ${m}분` : ""} 동안 기록했어요. 거래 활발도는 평균 ${w.avgWorkers.toFixed(1)}/5, 가장 활발한 날은 ${md(w.busiestDay.day)}(${WEEK[d.getDay()]}, 평균 ${w.busiestDay.avgWorkers.toFixed(1)}/5)예요.`,
    `매수 우세 ${w.inMinutes}분 · 매도 우세 ${w.outMinutes}분 · 비슷 ${w.evenMinutes}분(추정).`,
  ];
  if (w.alarms) parts.push(`급변동 ${w.alarms}번.`);
  if (w.change !== null) parts.push(`장 안 변화를 이어 붙이면 ${w.change >= 0 ? "+" : ""}${w.change.toFixed(2)}%(밤사이 움직임은 빠져 있어요).`);
  return parts.join(" ");
}

/** 월~금 다섯 칸. 일지가 없는 날은 빈 칸으로 둔다 — 채워 넣지 않는다. */
function weekSlots(w: JournalWeek) {
  const mon = new Date(`${w.week}T00:00:00`);
  return Array.from({ length: 5 }, (_, k) => {
    const d = new Date(mon); d.setDate(mon.getDate() + k);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { day, label: WEEK[d.getDay()], page: w.daily.find((x) => x.day === day) ?? null };
  });
}

export function Journal({ provider, symbol }: { provider: string; symbol: string }) {
  const visible = useVisible();
  const [data, setData] = useState<FactoryJournal | null>(null);
  const [failed, setFailed] = useState(false);
  const [i, setI] = useState(0);
  const [span, setSpan] = useState<"day" | "week">("day");
  useEffect(() => { setData(null); setI(0); setFailed(false); }, [provider, symbol]);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const pull = () => factory.journal(provider, symbol)
      .then((d) => { if (alive) { setData(d); setFailed(false); } })
      .catch(() => { if (alive) setFailed(true); });
    pull();
    const id = window.setInterval(pull, POLL_MS);
    return () => { alive = false; window.clearInterval(id); };
  }, [provider, symbol, visible]);

  // 끝난 장이면 지난 일지에 이미 들어 있다 — 두 번 안 보이게.
  const pages: Array<{ page: JournalPage; done: boolean }> = data
    ? [...(data.latest && !(data.done && data.past.some((x) => x.day === data.latest!.day)) ? [{ page: data.latest, done: data.done }] : []),
       ...data.past.map((page) => ({ page, done: true }))]
    : [];
  const cur = pages[Math.min(i, pages.length - 1)];
  const weeks = data?.weeks ?? [];
  const wk = weeks[Math.min(i, weeks.length - 1)];
  const count = span === "week" ? weeks.length : pages.length;
  const pick = (s: "day" | "week") => { setSpan(s); setI(0); };
  return (
    <div className="card journal">
      <div className="journal-head">
        <h3>거래 기록{span === "week" ? (wk ? ` — ${weekTitle(wk)}` : "") : cur ? ` — ${journalTitle(cur.page, cur.done)}` : ""}</h3>
        {weeks.length > 0 && (
          <span className="seg journal-span" role="group" aria-label="기록 단위">
            <button data-active={span === "day"} aria-pressed={span === "day"} onClick={() => pick("day")}>하루</button>
            <button data-active={span === "week"} aria-pressed={span === "week"} onClick={() => pick("week")}>한 주</button>
          </span>
        )}
        {count > 1 && (
          <span className="journal-nav">
            <button aria-label="이전 기록" disabled={i >= count - 1} onClick={() => setI(i + 1)}>◀</button>
            <span className="dim">{i + 1}/{count}</span>
            <button aria-label="다음 기록" disabled={i <= 0} onClick={() => setI(i - 1)}>▶</button>
          </span>
        )}
      </div>
      {!data && !failed && <p className="dim">기록 만드는 중…</p>}
      {failed && !data && <p className="dim">1분봉을 받지 못해 기록이 없어요. 잠시 뒤 다시 열어 주세요.</p>}
      {data && !cur && <p className="dim">아직 기록이 없어요.</p>}
      {span === "week" && wk && (
        <>
          <div className="journal-bars week" role="img" aria-label={`요일별 거래 활발도 평균 — ${weekSlots(wk).map((x) => `${x.label} ${x.page ? `${x.page.avgWorkers}/5` : "기록 없음"}`).join(", ")}`}>
            {weekSlots(wk).map((x) => (
              <span key={x.day} title={x.page ? `${md(x.day)} 평균 ${x.page.avgWorkers}/5` : `${md(x.day)} 기록 없음`}>
                {x.page ? <i style={{ height: `${Math.max(6, (x.page.avgWorkers / 5) * 100)}%` }} data-busy={x.page.avgWorkers >= 3} />
                        : <i data-empty="true" />}
                <b>{x.label}</b>
              </span>
            ))}
          </div>
          <p>{weekWords(wk)}</p>
          <p className="dim">기록이 있는 날만 더했어요. 화면을 열지 않은 날과 휴장일은 빈 칸이에요.</p>
        </>
      )}
      {span === "day" && cur && (
        <>
          <div className="journal-bars" role="img" aria-label={`시간대별 거래 활발도 — ${cur.page.buckets.map((b) => `${hm(b.at)} ${b.workers}/5`).join(", ")}`}>
            {cur.page.buckets.map((b) => (
              <span key={b.at} title={`${hm(b.at)} 평균 ${b.workers}/5`}>
                <i style={{ height: `${Math.max(6, (b.workers / 5) * 100)}%` }} data-busy={b.workers >= 3} />
                <b>{hm(b.at)}</b>
              </span>
            ))}
          </div>
          <p>{journalWords(cur.page)}</p>
          {cur.page.session === "session" && <p className="dim">장이 끝난 날의 기록은 지우지 않고 남아요.</p>}
        </>
      )}
    </div>
  );
}
