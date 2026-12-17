/** 대화창 — 라인·사무실·금고를 누르면 장면 위에 뜬다(`PlantScene` "talk" → `PlantView`).
 *
 *  도트 창(얼굴 그림 + 이름표 + 한 글자씩 써지는 글). 말은 **일어난 일만**, 명령형 없이. 추정이면 추정이라 적는다.
 *  얼굴은 장면과 같은 스프라이트 시트를 4배로 잘라 쓴다 — 그림을 두 벌 두지 않는다. */
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { ATLAS } from "./atlas.gen";

export interface Face { sheet: keyof typeof ATLAS; frame: string }
/** 막대 한 줄 — 길이 = |v| ÷ 그 묶음의 가장 큰 |v|. 음수가 하나라도 있으면 가운데 축에서 좌(파랑)·우(빨강)로 뻗는다. */
export interface Bar { k: string; v: number; text: string; tone?: string }
function Bars({ bars }: { bars: Bar[] }) {
  const max = Math.max(...bars.map((b) => Math.abs(b.v)), 1e-12);
  const two = bars.some((b) => b.v < 0);
  return (
    <div className="talk-bars" data-two={two || undefined}>
      {bars.map((b) => {
        const w = Math.round((Math.abs(b.v) / max) * (two ? 50 : 100));
        return (
          <div key={b.k}><span>{b.k}</span>
            <i><b className={b.tone ?? (b.v > 0 ? "up" : b.v < 0 ? "down" : "flat")}
              style={two ? (b.v < 0 ? { right: "50%", width: `${w}%` } : { left: "50%", width: `${w}%` }) : { left: 0, width: `${Math.max(w, 1)}%` }} /></i>
            <em className={b.tone ?? (b.v > 0 ? "up" : b.v < 0 ? "down" : "flat")}>{b.text}</em></div>
        );
      })}
    </div>
  );
}
export interface TalkView {
  /** 누가 말하나("반장 · 삼성전자 레인"). */
  who: string;
  face: Face;
  lines: string[];
  /** 글 아래 표 — 묶음마다 이름표 한 줄 + (항목, 값, 색) 줄들. 한 글자씩 쓰지 않고 글이 끝나면 한 번에 뜬다. */
  sheet?: { head: string; rows: [string, string, string?][]; bars?: Bar[] }[];
  /** 글 아래에 붙는 것(사고팔기·게시판 보기). */
  extra?: ReactNode;
  /** 글 위에 바로 뜨는 것(⑤ 라인 상세의 생산 일지 — 한 글자씩 쓰기를 기다리지 않는다). */
  chart?: ReactNode;
  /** 옆 판(⑤)에서만 — 생산 일지 위 머리(이름·현재가·숫자 넷)와 아래(호가 상자 탑·표지 칩). */
  lead?: ReactNode;
  mid?: ReactNode;
}

const SCALE = 4;
function Portrait({ face }: { face: Face }) {
  const a = ATLAS[face.sheet];
  const i = Math.max(0, (a.frames as readonly string[]).indexOf(face.frame));
  return (
    <div className="talk-face" aria-hidden="true">
      <div style={{
        backgroundImage: `url(/sprites/${face.sheet}.png)`,
        backgroundSize: `${a.frames.length * a.frameWidth * SCALE}px ${a.frameHeight * SCALE}px`,
        backgroundPosition: `${-i * a.frameWidth * SCALE}px ${-1 * SCALE}px`,
      }} />
    </div>
  );
}

const still = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** `talkKey` 가 바뀔 때만 처음부터 다시 쓴다 — 같은 자리에서 자료가 새로 오면(3초마다) 이미 쓴 글은 그대로 둔다. */
export function Talk({ view, talkKey, place, onClose }: { view: TalkView; talkKey: string; place: "top" | "bottom" | "side"; onClose: () => void }) {
  const total = useMemo(() => view.lines.reduce((n, l) => n + l.length, 0), [view.lines]);
  // 옆 판(라인 상세)은 정보 판이라 한 글자씩 쓰지 않는다 — 대화(아래 창)만 쓴다.
  const instant = () => still() || place === "side";
  const [shown, setShown] = useState(() => (instant() ? Infinity : 0));
  const done = shown >= total;
  const timer = useRef<number | null>(null);
  useEffect(() => { setShown(instant() ? Infinity : 0); }, [talkKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (done) { if (shown !== Infinity) setShown(Infinity); return; }
    timer.current = window.setTimeout(() => setShown((n) => n + 2), 16);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, [shown, done]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  let left = shown;
  const side = place === "side";
  return (
    <section className="talk" data-place={place} data-talk={talkKey} role="dialog" aria-label={view.who}>
      <Portrait face={view.face} />
      <div className="talk-body" onClick={() => setShown(Infinity)}>
        <b className="talk-who">{view.who}</b>
        {side && view.lead}
        {view.chart && <div className="talk-chart">{view.chart}</div>}
        {side && view.mid}
        {/* 화면 읽기 프로그램에는 다 쓴 글을 바로 준다 */}
        <div className="sr-only">{view.lines.join(" ")}{view.sheet?.map((g) => ` ${g.head}: ${[...(g.bars ?? []).map((b) => `${b.k} ${b.text}`), ...g.rows.map(([k, v]) => `${k} ${v}`)].join(", ")}.`).join("")}</div>
        <div aria-hidden="true">
          {view.lines.map((l, k) => {
            const part = l.slice(0, Math.max(0, left));
            left -= l.length;
            return part ? <p key={k}>{part}</p> : null;
          })}
          {done ? null : <span className="talk-caret" />}
        </div>
        {(() => {
          const sheet = done && view.sheet ? (
            <div className="talk-sheet" aria-hidden="true">
              {view.sheet.filter((g) => g.rows.length || g.bars?.length).map((g) => (
                <section key={g.head} data-k={g.head}><h4>{g.head}</h4>
                  {g.bars?.length ? <Bars bars={g.bars} /> : null}
                  <dl>{g.rows.map(([k, v, t], i) => <div key={i}><dt>{k}</dt><dd className={t}>{v}</dd></div>)}</dl></section>
              ))}
            </div>
          ) : null;
          const extra = done && view.extra ? <div className="talk-extra">{view.extra}</div> : null;
          // 옆 판: 주문이 먼저(목업 4판의 사기·팔기), 표는 「자세히」 아래로 접는다. 아래 창(폰)은 예전 순서.
          return side ? <>{extra}{sheet && <details className="talk-more"><summary>자세히 — {view.sheet!.filter((g) => g.rows.length || g.bars?.length).map((g) => g.head.split(" ")[0]).join(" · ")}</summary>{sheet}</details>}</>
            : <>{sheet}{extra}</>;
        })()}
      </div>
      <button className="talk-close" onClick={onClose} aria-label="대화 닫기"></button>
    </section>
  );
}
