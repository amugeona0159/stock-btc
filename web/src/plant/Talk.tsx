/** 대화창 — 라인·사무실·금고를 누르면 장면 위에 뜬다(`PlantScene` "talk" → `PlantView`).
 *
 *  도트 창(얼굴 그림 + 이름표 + 한 글자씩 써지는 글). 말은 **일어난 일만**, 명령형 없이. 추정이면 추정이라 적는다.
 *  얼굴은 장면과 같은 스프라이트 시트를 4배로 잘라 쓴다 — 그림을 두 벌 두지 않는다. */
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { ATLAS } from "./atlas.gen";
import { PxX } from "./PxX";

export interface Face { sheet: keyof typeof ATLAS; frame: string }
export interface TalkView {
  /** 누가 말하나("반장 · 삼성전자 레인"). */
  who: string;
  face: Face;
  lines: string[];
  /** 글 아래에 붙는 것(사고팔기·게시판 보기). */
  extra?: ReactNode;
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
export function Talk({ view, talkKey, place, onClose }: { view: TalkView; talkKey: string; place: "top" | "bottom"; onClose: () => void }) {
  const total = useMemo(() => view.lines.reduce((n, l) => n + l.length, 0), [view.lines]);
  const [shown, setShown] = useState(() => (still() ? Infinity : 0));
  const done = shown >= total;
  const timer = useRef<number | null>(null);
  useEffect(() => { setShown(still() ? Infinity : 0); }, [talkKey]);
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
  return (
    <section className="talk" data-place={place} data-talk={talkKey} role="dialog" aria-label={view.who}>
      <Portrait face={view.face} />
      <div className="talk-body" onClick={() => setShown(Infinity)}>
        <b className="talk-who">{view.who}</b>
        {/* 화면 읽기 프로그램에는 다 쓴 글을 바로 준다 */}
        <div className="sr-only">{view.lines.join(" ")}</div>
        <div aria-hidden="true">
          {view.lines.map((l, k) => {
            const part = l.slice(0, Math.max(0, left));
            left -= l.length;
            return part ? <p key={k}>{part}</p> : null;
          })}
          {done ? null : <span className="talk-caret" />}
        </div>
        {done && view.extra && <div className="talk-extra">{view.extra}</div>}
      </div>
      <button className="talk-close" onClick={onClose} aria-label="대화 닫기"><PxX /></button>
    </section>
  );
}
