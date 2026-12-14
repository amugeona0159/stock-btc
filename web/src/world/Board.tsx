/** 사무동 게시판 — 물류센터 사무동 벽에 붙는 것(`factory/board.py`). 캔버스에 한글을 안 그리므로 여기 DOM 으로.
 *
 *  국내공장: 레인마다 외국인·기관·개인이 **실어 왔나(순매수)·실어 갔나(순매도)**. 마지막 확정일과 오늘 장중 잠정을 따로 적는다.
 *  해외공장: 달러/원 — 해외공장 짐값(달러)을 원화로 셀 때의 값. 일어난 일만 적고 따라 하라는 말은 하지 않는다. */
export interface Flow { date: string; foreigner: number | null; institution: number | null; individual?: number | null; at?: string }
export interface BoardRow { provider: string; symbol: string; day?: Flow | null; today?: Flow | null; error?: string }
export interface BoardView { flows: BoardRow[]; fx: { pair: string; rate: number; change: "up" | "down" | "flat"; at: string | null } | null }

const WHO: Array<[keyof Flow, string]> = [["foreigner", "외국인"], ["institution", "기관"], ["individual", "개인"]];
const md = (d: string) => { const [, m, dd] = d.split("-"); return `${+m}/${+dd}`; };
const hm = (iso?: string) => (iso ? iso.slice(11, 16) : "");
function qty(n: number): string {
  const a = Math.abs(n);
  return a >= 10_000 ? `${(a / 10_000).toLocaleString("ko-KR", { maximumFractionDigits: a >= 1e6 ? 0 : 1 })}만주` : `${a.toLocaleString("ko-KR")}주`;
}
/** "외국인 581만주 실어 감" — 순매수면 들여옴, 순매도면 실어 감. */
function words(f: Flow): string {
  return WHO.filter(([k]) => typeof f[k] === "number").map(([k, name]) => {
    const n = f[k] as number;
    return n === 0 ? `${name} 그대로` : `${name} ${qty(n)} ${n > 0 ? "들여옴" : "실어 감"}`;
  }).join(" · ");
}

export function Board({ site, board, names }: { site: "kr" | "us"; board: BoardView | null; names: Record<string, string> }) {
  if (!board) return null;
  const rows = board.flows.filter((r) => !r.error && (r.day || r.today));
  if (site === "us" && !board.fx) return null;
  if (site === "kr" && !rows.length) return null;
  return (
    <section className="world-board" aria-label="사무동 게시판">
      <h3>사무동 게시판</h3>
      {site === "us" && board.fx && (
        <p data-fx>
          달러/원 <b>{board.fx.rate.toLocaleString("ko-KR")}원</b>
          <span className={board.fx.change === "up" ? "up" : board.fx.change === "down" ? "down" : "dim"}>
            {board.fx.change === "up" ? " ▲ 올랐다" : board.fx.change === "down" ? " ▼ 내렸다" : " 그대로"}
          </span>
          <span className="dim"> · {hm(board.fx.at ?? undefined)} 토스 기준 — 해외공장 짐값(달러)을 원화로 셀 때의 값</span>
        </p>
      )}
      {site === "kr" && (
        <>
          <p className="dim">누가 짐을 들여왔나(순매수)·실어 갔나(순매도) — 주 수 그대로, 점수가 아니다.</p>
          <ul>
            {rows.map((r) => (
              <li key={r.symbol} data-flow={r.symbol}>
                <b>{names[r.symbol] ?? r.symbol}</b>
                {r.day && <span> {md(r.day.date)} 확정: {words(r.day)}</span>}
                {r.today && <span className="dim"> · 오늘 {hm(r.today.at)} 잠정: {words(r.today)}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
