/**
 * 보유 — 산 것을 팔 때까지 따라간다.
 *
 * 이 화면의 규칙 둘.
 *
 * **자동으로 팔지 않는다.** 값이 닿으면 "닿았다"까지만 뜨고, 「팔았다」·「안 팔았다」는
 * 사람이 누른다. 실제로 팔았는지는 프로그램이 모르고, 모르는 채로 장부를 움직이면
 * 그 순간 손익이 아무 뜻도 없는 숫자가 된다.
 *
 * **통화를 더하지 않는다.** 원화 판과 달러 판은 따로 센다. 환율로 맞추지도 않는다 —
 * 곱해서 나온 값에는 살 수도 팔 수도 없다.
 */
import { useCallback, useEffect, useState } from "react";

import { positions as api } from "../api";
import { ledgerWords, roomWords, sizeWords } from "../say";
import { More, Numbers } from "./Numbers";
import { CardTabs } from "./Tabs";
import type { Position, PositionAdvice, PositionsView, RiskSize } from "../types";

const SIGN: Record<string, string> = { KRW: "₩", USD: "$", JPY: "¥" };

const REASON: Record<string, string> = {
  target: "목표",
  stop: "손절",
  manual: "직접",
};

function money(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  // 원화·엔화는 1 단위 아래가 없다.
  const digits = currency === "KRW" || currency === "JPY" ? 0 : Math.abs(value) >= 100 ? 2 : 4;
  return `${SIGN[currency] ?? ""}${value.toLocaleString("ko-KR", {
    maximumFractionDigits: digits,
  })}`;
}

function signed(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value >= 0 ? "+" : "−"}${money(Math.abs(value), currency)}`;
}

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

/** 오르면 up, 내리면 down. 손익이라 여기서는 방향이 곧 좋고 나쁨이다. */
function tone(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "var(--text-dim)";
  }
  if (value > 0) return "var(--up)";
  if (value < 0) return "var(--down)";
  return "var(--text-dim)";
}

function num(value: string): number | null {
  const parsed = Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

interface Props {
  provider: string;
  symbol: string;
  onPick: (symbol: string) => void;
}

export function PositionsPanel({ provider, symbol, onPick }: Props) {
  const [view, setView] = useState<PositionsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);

  const load = useCallback(() => {
    // 받으면 고장 글을 지운다 — 30초마다 다시 읽어도 글이 안 지워져, 서버가 돌아와도 고장 글이 남았다(남은것 35).
    api.list().then((v) => { setView(v); setError(null); }).catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    load();
    // 평가손익은 지금 값이라 따라 움직여야 한다. 30초면 충분하다.
    const timer = window.setInterval(load, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const all = view?.positions ?? [];
  const open = all.filter((p) => p.status === "open");
  const closed = all.filter((p) => p.status === "closed");
  const shown = showClosed ? closed : open;

  return (
    <>
      <section className="card">
        <h2>
          보유
          {view && view.waiting > 0 && (
            <span className="scope">정할 것 {view.waiting}</span>
          )}
        </h2>

        {/* 처음 보이는 건 한 문장(지시 24-1) — 이 칸이 무엇인지와 토스 계좌가 어디 있는지(지시 23). 나머지는 「자세히」. */}
        <More className="plain" style={{ marginTop: 0 }} lead="손절·목표 알림을 받으려고 직접 적는 장부예요. 토스 보유 종목은 맨 위 「계좌」에 있어요.">
          산 종목을 적어 두면 손절가·목표가에 닿을 때 알려 줘요. 실제로 팔았는지는 알 수 없어서{" "}
          <b>팔았으면 직접 눌러 주세요</b>. 손절가·목표가는 그날 추천의 <b>예상 범위(80%)</b>에서 정해요.
        </More>

        {error && <p className="error" style={{ marginTop: 8 }}>{error}</p>}

        {/* 다른 화면의 안쪽 탭과 **같은 것**이다. 모양을 따로 만들면 한 화면에
            비슷하지만 다른 것이 둘 생긴다. */}
        <CardTabs
          label="보유 중과 매도 완료 중 무엇을 볼지"
          items={[
            { key: "open", label: `보유 중 ${open.length}` },
            { key: "closed", label: `매도 완료 ${closed.length}` },
          ]}
          active={showClosed ? "closed" : "open"}
          onPick={(key) => setShowClosed(key === "closed")}
        />

        <Record view={view} />
      </section>

      <OpenForm provider={provider} symbol={symbol} onDone={load} />

      {shown.length === 0 && (
        <section className="card">
          {/* 빈 상태는 한 줄 + 단추 하나(지시 24-2). 단추는 위 적는 칸으로 옮겨 진입가에 손을 둔다. */}
          <p className="note" style={{ marginTop: 0 }}>
            {showClosed ? "아직 매도 완료한 종목이 없어요." : <>보유 중인 종목이 없어요.{" "}
              <button className="linky go" onClick={() => {
                const el = document.querySelector<HTMLInputElement>(".open-form input");
                el?.scrollIntoView({ block: "center" });
                el?.focus();
              }}>보유에 적기</button></>}
          </p>
        </section>
      )}

      {shown.map((item) => (
        <PositionCard key={item.id} item={item} onChange={load} onPick={onPick} />
      ))}
    </>
  );
}

function Record({ view }: { view: PositionsView | null }) {
  const record = view?.record;
  if (!record || record.n === 0) {
    return (
      <More className="plain" style={{ marginTop: 10 }} lead="아직 성적이 없어요 — 다 팔고 나면 손익이 쌓여요.">
        이 장부의 성적이고, 추천의 성적은 아니에요.
      </More>
    );
  }
  return (
    <>
      {/* 말이 먼저. 승률에는 부호를 안 붙인다 — `+50%` 로 적으면 손익처럼 읽힌다. */}
      <p className="plain" style={{ marginTop: 10 }}>
        {ledgerWords(record.n, record.wins ?? 0)}
        {" ("}이익 비율 {((record.winRate ?? 0) * 100).toFixed(0)}%{")"}
      </p>
      {/* **번 돈은 접지 않는다.** 여기선 숫자가 곧 답이다. */}
      <div className="rows" style={{ marginTop: 6 }}>
        {Object.entries(record.byCurrency).map(([currency, body]) => (
          <div className="row" key={currency}>
            <span>{currency} {body.n}건</span>
            <b style={{ color: tone(body.realized) }}>
              {signed(body.realized, currency)}
              {body.avgPct !== null && ` · 건당 평균 ${pct(body.avgPct)}`}
            </b>
          </div>
        ))}
      </div>
      <Numbers>
        <div className="row">
          <span>어떻게 팔았나</span>
          <b>
            {Object.entries(record.reasons)
              .map(([key, n]) => `${REASON[key] ?? key} ${n}`)
              .join(" · ")}
          </b>
        </div>
      </Numbers>
    </>
  );
}

function OpenForm({ provider, symbol, onDone }: {
  provider: string; symbol: string; onDone: () => void;
}) {
  const [entry, setEntry] = useState("");
  const [shares, setShares] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // 계좌 크기는 한 번 적으면 이 기기에 남긴다. 서버에는 안 보낸다(장부에 안 들어가는 값).
  const capitalKey = `ml.capital.${provider}`;
  const [capital, setCapital] = useState(() => localStorage.getItem(capitalKey) ?? "");
  const [size, setSize] = useState<RiskSize | null>(null);

  useEffect(() => {
    setSize(null);
    const cap = num(capital);
    if (cap === null) return;
    localStorage.setItem(capitalKey, capital);
    const id = window.setTimeout(() => {
      api.size(provider, symbol, cap, num(entry) ?? undefined).then(setSize).catch(() => setSize(null));
    }, 400);
    return () => window.clearTimeout(id);
  }, [capital, entry, provider, symbol, capitalKey]);

  const submit = () => {
    const price = num(entry);
    const count = num(shares);
    if (price === null || count === null) {
      setNote("매수가와 수량을 숫자로 넣어 주세요");
      return;
    }
    setBusy(true);
    api.open({ provider, symbol, entry: price, shares: count })
      .then((r) => {
        setEntry("");
        setShares("");
        // 밴드가 없으면 변동성으로 내려가고, 그것도 없으면 계획을 못 낸다.
        setNote(r.warning || "적었어요. 손절·목표에 알림을 걸었어요.");
        onDone();
      })
      .catch((e) => setNote(String(e.message ?? e)))
      .finally(() => setBusy(false));
  };

  return (
    <section className="card open-form">
      <h2>보유에 적기 <span style={{ marginLeft: 6, color: "var(--text-dim)", fontSize: 12, fontWeight: 400 }}>장부에만 적어요 — 주문이 아니에요</span></h2>
      <More style={{ marginTop: 0 }} lead={<><b>{symbol}</b> 을 얼마에 얼마나 샀는지 적어 주세요.</>}>
        손절가·목표가는 이 종목의 변동성(ATR)으로
        정해요 — 추천에서 적으면 그날 추천의 예상 범위(80%)로 정해요.
      </More>
      <div className="ask-form" style={{ marginTop: 8 }}>
        <input inputMode="decimal" placeholder="매수가"
               value={entry} onChange={(e) => setEntry(e.target.value)} />
        <input inputMode="decimal" placeholder="수량"
               value={shares} onChange={(e) => setShares(e.target.value)} />
        <button onClick={submit} disabled={busy}>적기</button>
      </div>
      {/* 사기 전에 쓰는 칸. 전문가는 손절부터 정하고 수량을 거꾸로 뽑는다(docs/ANALYSIS.md). */}
      <div className="ask-form" style={{ marginTop: 8 }}>
        <input inputMode="decimal" placeholder="내 계좌 총액 (살 수량 계산용)"
               value={capital} onChange={(e) => setCapital(e.target.value)} />
        {size && (
          <button onClick={() => setShares(String(Math.floor(size.shares * 1e4) / 1e4))}>이 수량으로</button>
        )}
      </div>
      {size && <p className="formula" style={{ marginTop: 6 }}>{sizeWords(size)}</p>}
      {note && <p className="note" style={{ marginTop: 8 }}>{note}</p>}
    </section>
  );
}

function PositionCard({ item, onChange, onPick }: {
  item: Position; onChange: () => void; onPick: (symbol: string) => void;
}) {
  const [sellPrice, setSellPrice] = useState("");
  const [sellShares, setSellShares] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [advice, setAdvice] = useState<PositionAdvice | null>(null);

  const pending = item.pending ?? [];
  const total = (item.realized ?? 0) + (item.unrealized ?? 0);
  const totalPct = item.cost > 0 || item.realized
    ? (total / (item.entry * item.shares)) * 100
    : null;

  const run = (work: Promise<unknown>) => {
    setBusy(true);
    work.then(() => { setNote(null); onChange(); })
      .catch((e) => setNote(String(e.message ?? e)))
      .finally(() => setBusy(false));
  };

  const sell = (price: number, shares: number, reason: string) =>
    run(api.sold(item.id, { price, shares, reason }));

  return (
    <section className="card">
      <h2>
        <button className="linky" onClick={() => onPick(item.symbol)}>
          {item.label}
        </button>
        <span className="scope">
          {item.status === "closed"
            ? `${REASON[item.closeReason ?? "manual"] ?? ""} 로 닫힘`
            : `${item.sharesLeft.toLocaleString("ko-KR", { maximumFractionDigits: 6 })}주`}
        </span>
      </h2>

      {/* --- 닿았다. 사람이 정할 자리 --- */}
      {pending.map((hit) => (
        <div className="note warn" key={hit.hitAt}>
          <b>{money(hit.price, item.currency)} 에 닿았어요.</b> 실제로 팔았나요?
          <div className="chips">
            <button className="chip" disabled={busy}
                    onClick={() => sell(hit.price,
                      item.sharesLeft * (hit.kind === "stop" ? 1 : 0.5),
                      hit.kind === "stop" ? "stop" : "target")}>
              팔았어요
            </button>
            <button className="chip" disabled={busy}
                    onClick={() => run(api.held(item.id))}>
              안 팔았어요 — 손절선 올리기
            </button>
          </div>
        </div>
      ))}

      {/* **합계가 답이다.** 여기선 숫자를 접지 않고 제일 크게 둔다 — "얼마 벌었나" 를
          말로 바꾸면 오히려 못 읽는다. 말이 필요한 건 "그래서 지금 어디쯤인가" 다. */}
      <div className="rows" style={{ marginTop: 8 }}>
        <div className="row">
          <span>지금까지</span>
          <b style={{ color: tone(total), fontSize: 15 }}>
            {signed(total, item.currency)} {totalPct !== null && `(${pct(totalPct)})`}
          </b>
        </div>
      </div>
      {roomWords(item.price, item.entry, item.stop, item.targets) && (
        <p className="plain">
          {roomWords(item.price, item.entry, item.stop, item.targets)}
        </p>
      )}
      <Numbers>
        <div className="rows">
          <div className="row">
            <span>진입</span>
            <b>{money(item.entry, item.currency)} × {item.shares.toLocaleString("ko-KR", { maximumFractionDigits: 6 })}주</b>
          </div>
          <div className="row">
            <span>지금</span>
            <b>{item.price === null ? "시세 못 받음" : money(item.price, item.currency)}</b>
          </div>
          <div className="row">
            <span>평가손익</span>
            <b style={{ color: tone(item.unrealized) }}>
              {signed(item.unrealized, item.currency)}
            </b>
          </div>
          {item.realized !== 0 && (
            <div className="row">
              <span>실현손익</span>
              <b style={{ color: tone(item.realized) }}>
                {signed(item.realized, item.currency)}
              </b>
            </div>
          )}
        </div>
      </Numbers>

      {item.status === "open" && (
        <div className="rows" style={{ marginTop: 8 }}>
          <div className="row">
            <span>손절선</span>
            <b>
              {item.stop > 0 ? money(item.stop, item.currency) : "없음"}
              {item.stop > 0 && ` (${pct((item.stop / item.entry - 1) * 100)})`}
            </b>
          </div>
          {item.targets.map((target) => (
            <div className="row" key={target.price}>
              <span>
                {target.label} · {Math.round(target.portion * 100)}%
              </span>
              <b style={{ opacity: target.settledAt ? 0.8 : 1 }}>
                {money(target.price, item.currency)}
                {` (${pct((target.price / item.entry - 1) * 100)})`}
                {target.settledAt ? " · 정함" : target.hitAt ? " · 닿음" : ""}
              </b>
            </div>
          ))}
        </div>
      )}

      {item.band && (
        <p className="formula" style={{ marginTop: 8 }}>
          근거: {item.days}일 안에 {item.band[0].toFixed(1)}% ~ {item.band[1].toFixed(1)}%
          안에 있을 확률 80%. 손절선은 그 아래끝이에요.
        </p>
      )}

      {item.status === "open" && (
        <>
          <div className="ask-form" style={{ marginTop: 8 }}>
            <input inputMode="decimal" placeholder="판 값"
                   value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} />
            <input inputMode="decimal" placeholder={`수량 (최대 ${item.sharesLeft})`}
                   value={sellShares} onChange={(e) => setSellShares(e.target.value)} />
            <button disabled={busy} onClick={() => {
              const price = num(sellPrice);
              const count = num(sellShares);
              if (price === null || count === null) {
                setNote("판 값과 수량을 숫자로 넣어 주세요");
                return;
              }
              setSellPrice("");
              setSellShares("");
              sell(price, count, "manual");
            }}>
              팔았어요
            </button>
          </div>
          <div className="chips">
            <button className="chip" disabled={busy}
                    onClick={() => run(api.close(item.id, "manual"))}>
              계획 접기 (알림 거두기)
            </button>
            <button className="chip" disabled={busy}
                    onClick={() => run(api.remove(item.id))}>
              잘못 적었어요 — 지우기
            </button>
          </div>
        </>
      )}

      {item.status === "closed" && (
        <div className="chips">
          <button className="chip" disabled={busy}
                  onClick={() => api.advice(item.id, item.days ?? 1)
                    .then(setAdvice)
                    .catch((e) => setNote(String(e.message ?? e)))}>
            다음에 할 일
          </button>
        </div>
      )}

      {advice && <Advice advice={advice} currency={item.currency} />}
      {note && <p className="note" style={{ marginTop: 8 }}>{note}</p>}

      <details style={{ marginTop: 8 }}>
        <summary className="formula">있었던 일 {item.events.length}</summary>
        <div className="rows" style={{ marginTop: 6 }}>
          {item.events.map((event, index) => (
            <div className="row" key={`${event.at}-${index}`}>
              <span>{event.at.slice(5, 16).replace("T", " ")}</span>
              <b style={{ fontWeight: 400 }}>{event.text}</b>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}

function Advice({ advice, currency }: { advice: PositionAdvice; currency: string }) {
  return (
    <div className="note" style={{ marginTop: 8 }}>
      <p style={{ margin: 0 }}>{advice.why}</p>
      <p style={{ margin: "6px 0 0" }}>
        <b>쉬는 기간: {advice.rest}</b> — {advice.restWhy}
      </p>
      {advice.reentry && (
        <p style={{ margin: "6px 0 0" }}>
          <b>재진입 값: {money(advice.reentry.price, currency)}</b> — {advice.reentry.how}
        </p>
      )}
      {advice.note && <p style={{ margin: "6px 0 0" }}>{advice.note}</p>}
    </div>
  );
}
