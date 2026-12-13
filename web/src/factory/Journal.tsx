import { useEffect, useState } from "react";
import { factory } from "../api";
import type { FactoryJournal, JournalPage } from "../types";
import { useVisible } from "./FactoryApp";

/** 공장 일지 — 그날 공장이 한 일을 한 장으로. 다시 보기와 같은 프레임을 모은 것이라 같은 숫자를 말한다.
 *  일어난 일만 적는다(명령형 없음). 사고파는 쪽은 1분봉으로 짐작한 값이라 "(추정)". */
const POLL_MS = 5 * 60_000;
const hm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

export function journalTitle(p: JournalPage, done: boolean): string {
  if (p.session === "recent") return `최근 6시간 (${hm(p.from)}~${hm(p.to)})`;
  const d = new Date(`${p.day}T00:00:00`);
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEK[d.getDay()]}) 장${done ? "" : " — 지금까지"}`;
}

export function journalWords(p: JournalPage): string {
  const h = Math.floor(p.minutes / 60), m = p.minutes % 60;
  const ran = h ? `${h}시간${m ? ` ${m}분` : ""}` : `${m}분`;
  const parts = [
    `${ran} 가동, 작업자는 평균 ${p.avgWorkers.toFixed(1)}명이었고 제일 붐빈 때는 ${hm(p.busiest.at)}(${p.busiest.workers}명)였다.`,
    `입고 ${p.inMinutes}분 · 출고 ${p.outMinutes}분 · 비슷 ${p.evenMinutes}분(추정).`,
  ];
  if (p.alarms) parts.push(`경광등이 ${p.alarms}번 켜졌다.`);
  if (p.change !== null) parts.push(`그동안 ${p.change >= 0 ? "+" : ""}${p.change.toFixed(2)}%.`);
  return parts.join(" ");
}

export function Journal({ provider, symbol }: { provider: string; symbol: string }) {
  const visible = useVisible();
  const [data, setData] = useState<FactoryJournal | null>(null);
  const [failed, setFailed] = useState(false);
  const [i, setI] = useState(0);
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
  return (
    <div className="card journal">
      <div className="journal-head">
        <h3>공장 일지{cur ? ` — ${journalTitle(cur.page, cur.done)}` : ""}</h3>
        {pages.length > 1 && (
          <span className="journal-nav">
            <button aria-label="이전 일지" disabled={i >= pages.length - 1} onClick={() => setI(i + 1)}>◀</button>
            <span className="dim">{i + 1}/{pages.length}</span>
            <button aria-label="다음 일지" disabled={i <= 0} onClick={() => setI(i - 1)}>▶</button>
          </span>
        )}
      </div>
      {!data && !failed && <p className="dim">일지를 쓰는 중…</p>}
      {failed && !data && <p className="dim">1분봉을 못 받아 일지를 못 썼다 — 잠시 뒤 다시.</p>}
      {data && !cur && <p className="dim">아직 일지가 없다.</p>}
      {cur && (
        <>
          <div className="journal-bars" role="img" aria-label={`시간대별 작업자 수 — ${cur.page.buckets.map((b) => `${hm(b.at)} ${b.workers}명`).join(", ")}`}>
            {cur.page.buckets.map((b) => (
              <span key={b.at} title={`${hm(b.at)} 평균 ${b.workers}명`}>
                <i style={{ height: `${Math.max(6, (b.workers / 5) * 100)}%` }} data-busy={b.workers >= 3} />
                <b>{hm(b.at)}</b>
              </span>
            ))}
          </div>
          <p>{journalWords(cur.page)}</p>
          {cur.page.session === "session" && <p className="dim">장이 끝난 날의 일지는 지우지 않고 남는다.</p>}
        </>
      )}
    </div>
  );
}
