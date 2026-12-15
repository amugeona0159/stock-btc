/** 순위 창 — 게시판 쪽지(급등·급락·거래대금·외인 순매수)를 누르면 뜬다. 쪽지는 1위만, 여기는 토스 실시간 순위 위 10.
 *  이름과 숫자뿐 — 사라·팔라 없음. 「범례」 창과 같은 판(`plant-key`)을 작게 쓴다. */
import { useEffect, useRef } from "react";

export type RankKind = "up" | "down" | "hot" | "foreign" | "foreignSell";
export type RankMarket = "kr" | "us";
export interface RankRow { name: string; value: string; tone?: string; mine?: boolean; sub?: string }
export interface RankBoard { kind: RankKind; label: string; rows: RankRow[] }

export function RankWin({ market, markets, boards, kind, at, onKind, onMarket, onClose }: {
  market: RankMarket; markets: Array<{ m: RankMarket; name: string }>; boards: RankBoard[]; kind: RankKind; at: string;
  onKind: (k: RankKind) => void; onMarket: (m: RankMarket) => void; onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeFn = useRef(onClose);   // 초점은 열릴 때 한 번만(부모가 그릴 때마다 onClose 가 새 함수다)
  closeFn.current = onClose;
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") closeFn.current(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const b = boards.find((x) => x.kind === kind) ?? boards[0];
  return (
    <div className="plant-modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="plant-key rk" role="dialog" aria-modal="true" aria-labelledby="rk-title">
        <header>
          <h2 id="rk-title">오늘 시장 게시판</h2>
          <p>토스 실시간 순위 위 10 · {at}</p>
          <button ref={closeRef} className="plant-key-close" onClick={onClose} aria-label="닫기"></button>
        </header>
        {markets.length > 1 && (
          <div className="rk-tabs" role="tablist" aria-label="시장">
            {markets.map((x) => <button key={x.m} role="tab" aria-selected={x.m === market} onClick={() => onMarket(x.m)}>{x.name}</button>)}
          </div>
        )}
        <div className="rk-tabs" role="tablist" aria-label="순위">
          {boards.map((x) => <button key={x.kind} role="tab" aria-selected={x.kind === b?.kind} onClick={() => onKind(x.kind)}>{x.label}</button>)}
        </div>
        {b?.rows.length ? (
          <ol className="rk-list">
            {b.rows.map((r, i) => (
              <li key={i} data-mine={r.mine || undefined}><span className="rk-n">{i + 1}</span><b>{r.name}{r.mine ? <small> 보유</small> : null}{r.sub ? <small className="rk-sub">{r.sub}</small> : null}</b><em className={r.tone}>{r.value}</em></li>
            ))}
          </ol>
        ) : <p className="rk-none">아직 순위가 안 왔다 — 장이 열리면 붙는다.</p>}
      </section>
    </div>
  );
}
