import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * `▸ 숫자 보기` — 접어 둔 숫자.
 *
 * 화면은 **말로 먼저** 설명하고 숫자는 여기 넣는다. 지우지 않는 이유는
 * `say.ts` 머리말에 적은 그대로다 — "믿지 마세요" 만 적고 근거를 감추면 읽는
 * 사람이 얼마나 안 믿어야 하는지 알 수가 없다.
 *
 * **한 벌로 둔다.** 화면마다 `<details>` 를 따로 쓰면 여는 글자도 여백도 조금씩
 * 달라지고, 그게 쌓이면 같은 앱이 아닌 것처럼 보인다.
 */
export function Numbers({ children, label = "숫자 보기", open }: {
  children: ReactNode;
  label?: string;
  /** 묶음 위 단추 하나가 여닫을 때(추천 줄 — 지시 22-2: 줄마다 단추면 단추가 줄 수만큼 는다). 주면 제 단추는 안 그린다. */
  open?: boolean;
}) {
  if (open !== undefined) return open ? <div className="numbers"><div>{children}</div></div> : null;
  return (
    <details className="numbers">
      <summary>{label}</summary>
      <div>{children}</div>
    </details>
  );
}

/**
 * `자세히` — 긴 단서 문장을 **첫 줄만** 보이고 접는다(2026-12-23 사장님, 물어볼것 9).
 *
 * 처음 쓰는 사람 둘이 「…아니에요」 같은 단서 문장이 판단보다 많다고 했다. 그 문장들은
 * 「숨기지 않기」 규칙이 넣은 것이라 지우지 않는다 — 글은 화면에 그대로 있고, 한 줄로
 * 넘치면 그때만 「자세히」가 붙는다(한 줄에 들어가는 글에는 단추가 없다).
 */
export function More({ children, className = "formula", style, lead }: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 늘 다 보이는 첫 문장(지시 24-5) — 있으면 줄 자르기 대신 이 문장만 보이고 나머지는 통째로 「자세히」 안.
   *  처음 쓰는 사람 셋이 한 줄에서 「…」로 잘린 첫 문장을 「핵심 말이 가려진다」고 했다. */
  lead?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (lead !== undefined) {
    return (
      <div className={`more ${className}`} data-open="true" style={style}>
        <p>{lead}</p>
        {open ? <p style={{ marginTop: 4 }}>{children}</p>
          : <button type="button" className="more-btn" onClick={() => setOpen(true)}>자세히</button>}
      </div>
    );
  }
  return <Clamp className={className} style={style}>{children}</Clamp>;
}

function Clamp({ children, className, style }: { children: ReactNode; className: string; style?: CSSProperties }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const box = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && !open) setLong(el.scrollHeight > el.clientHeight + 1);
  });
  return (
    <div className={`more ${className}`} data-open={open} style={style}>
      <p ref={box}>{children}</p>
      {long && !open && <button type="button" className="more-btn" onClick={() => setOpen(true)}>자세히</button>}
    </div>
  );
}
