/** 실제 주문 창(27단계) — 앱 종목 화면(`#app`)과 게임 라인 대화(`#factory`)가 같이 쓴다. 겉모양만 `skin` 으로 갈린다.
 *
 *  두 걸음이다: 고르기 → 「확인표 받기」(서버가 토스에 물어 만든다, 아무것도 안 나간다) → 「토스에 주문 넣기」(확인표 그대로).
 *  화면은 주문 내용을 두 번 보내지 않는다 — 확인 때는 확인표 번호만 간다. 그래서 보여 준 것과 나가는 것이 갈라질 수 없다.
 *  말은 일어난 일·사실만(명령형 없이). 막히면 확인 단추가 없다. 1억 원 이상은 확인 칸에 표시해야 단추가 열린다. */
import { useEffect, useMemo, useRef, useState } from "react";

import { factory, type OrderSheet } from "../api";
import { shareNum } from "../factory/words";
import { scrollInPanel } from "../scrollInPanel";
import "./order.css";

export type Skin = "app" | "plant";
type Side = "buy" | "sell";
type Kind = "limit" | "market" | "loc" | "amount";
const KIND_WORD: Record<Kind, string> = { limit: "지정가", market: "시장가", loc: "장마감 지정가", amount: "금액으로" };
const SIDE_WORD: Record<Side, string> = { buy: "매수", sell: "매도" };

/** 호가 단위 어림(+·− 단추용) — 정답은 서버 확인표가 낸다(ETF·ETN 은 5원이라 서버가 바로잡는다). */
export function tickOf(cur: "KRW" | "USD", p: number): number {
  if (cur === "USD") return p >= 1 ? 0.01 : 0.0001;
  for (const [edge, t] of [[2000, 1], [5000, 5], [20000, 10], [50000, 50], [200000, 100], [500000, 500]] as const) if (p < edge) return t;
  return 1000;
}
const snap = (cur: "KRW" | "USD", p: number) => {
  const t = tickOf(cur, p);
  return Number((Math.round(p / t) * t).toFixed(cur === "USD" ? 4 : 0));
};
export function moneyOf(v: number | null | undefined, cur: "KRW" | "USD"): string {
  if (v == null || !Number.isFinite(v)) return "—";
  if (cur === "KRW") return `₩${Math.round(v).toLocaleString("ko-KR")}`;
  const d = Math.abs(v) < 1 && v !== 0 ? 4 : 2;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}
const num = (s: string) => s.replace(/[^\d.]/g, "");
// 소수 주식(미국)은 자릿수를 다 적는다 — toLocaleString 기본(소수 셋째 자리 반올림)이면 0.0265주가 「0.027주」로, 가진 것보다 많게 보였다.
const qtyText = (q: number | null | undefined) => (q == null ? "—" : `${shareNum(q, 6)}주`);

const goWord = (sh: OrderSheet) => {
  const s = sh.summary;
  if (s?.legs) return s.before ? "토스에 조건주문 정정 넣기" : "토스에 조건주문 걸기";
  if (s?.conditional) return "토스에 조건주문 취소 넣기";
  return `토스에 ${s?.before ? "정정" : s?.left != null ? "취소" : "주문"} 넣기`;
};

/** 확인표 한 장 — 새 주문·정정·취소·조건주문이 같이 쓴다. */
export function SheetView({ sheet, skin, onBack, onDone }: { sheet: OrderSheet; skin: Skin; onBack: () => void; onDone: (ok: boolean, msg: string) => void }) {
  const [high, setHigh] = useState(false);
  const [busy, setBusy] = useState(false);
  // 서버가 준 남은 초를 받은 때부터 이 화면 시계로 센다(PC 시계가 틀려도 맞다). 오가는 시간만큼 2초 일찍 닫는다.
  const [left, setLeft] = useState(() => Math.max(0, Math.floor((sheet.ttl ?? 0) - 2)));
  useEffect(() => {
    if (!sheet.ttl) return;
    const t0 = performance.now();
    const id = window.setInterval(() => setLeft(Math.max(0, Math.floor(sheet.ttl! - 2 - (performance.now() - t0) / 1000))), 1000);
    return () => window.clearInterval(id);
  }, [sheet]);
  // 확인표가 대화창 안에서 위로 밀려 첫 줄(무엇을 하나)이 가리지 않게 — 나타날 때 첫 줄이 보이게 당긴다.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollInPanel(box.current, "start");
    // 확인표를 받은 단추가 사라지며 초점이 화면 밖(body)으로 빠졌다 — 표 자체에 둔다(지시 10-2).
    // 보내기 단추가 아니라 표에 두므로 Enter 한 번으로 주문이 나가지 않는다.
    box.current?.focus({ preventScroll: true });
  }, [sheet]);   // 그 판 안에서만 — 공장 옆 판에선 그림 무대까지 밀었다
  const s = sheet.summary;
  const cur = s?.currency ?? "KRW";
  const e = s?.estimate;
  const rows: [string, string][] = [];
  if (s?.legs) {        // 조건주문 확인표(28단계)
    rows.push(["종류", s.typeWord ?? "조건주문"]);
    s.legs.forEach((l, i) => rows.push([s.legs!.length > 1 ? (i === 0 ? "첫째 조건" : "둘째 조건") : "조건", l]));
    if (s.quantity != null) rows.push(["수량", qtyText(s.quantity)]);
    if (s.expire) rows.push(["만료일", s.expire]);
    if (s.last != null) rows.push(["현재가", moneyOf(s.last, cur)]);
    if (e?.won != null) rows.push(["원화 환산(예상)", moneyOf(e.won, "KRW")]);
  } else if (e) {
    if (s?.kind === "market" && s.amount == null) rows.push(["예상 단가", `${moneyOf(e.price, cur)} (현재가 기준 — 시장가는 이보다 비싸거나 싸게 체결될 수 있어요)`]);
    rows.push([s?.side === "buy" ? "주문 금액" : "예상 판매 금액", moneyOf(e.gross, cur)]);
    rows.push(["매매 수수료", e.fee == null ? "—" : `${moneyOf(e.fee, cur)}${e.feeRate != null ? ` (${(e.feeRate * 100).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%)` : ""}`]);
    rows.push([s?.side === "buy" ? "예상 필요 금액" : "예상 받을 금액(세전)", moneyOf(e.total, cur)]);
    if (e.won != null) rows.push(["원화 환산(예상)", moneyOf(e.won, "KRW")]);
  }
  if (s?.before) rows.push(["정정 전", s.before], ["정정 후", s.after ?? "—"]);
  if (s?.side === "buy" && s.cash != null) rows.push(["매수 가능 금액", moneyOf(s.cash, cur)]);
  if (s?.side === "sell" && s.sellable != null) rows.push(["판매 가능 수량", qtyText(s.sellable)]);
  if (s?.limits && (s.limits.upper != null || s.limits.lower != null)) rows.push(["오늘 상·하한가", `${moneyOf(s.limits.upper, cur)} · ${moneyOf(s.limits.lower, cur)}`]);
  const can = sheet.ok && !!sheet.ticket && left > 0 && (!sheet.highValue || high) && !busy;
  const go = () => {
    if (!sheet.ticket) return;
    setBusy(true);
    factory.order.confirm(sheet.ticket, high).then((r) => onDone(r.ok, r.message))
      .catch(() => onDone(false, "토스의 답을 받지 못했어요 — 주문이 들어갔을 수 있으니, 다시 넣기 전에 체결 대기 목록을 꼭 확인해 주세요")).finally(() => setBusy(false));
  };
  return (
    <div ref={box} className="ord-sheet" data-skin={skin} data-side={s?.side} role="dialog" aria-label="주문 확인표" tabIndex={-1}>
      <b className="ord-what">{s?.what ?? sheet.message ?? "확인표"}</b>
      {rows.length > 0 && <dl className="ord-rows">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      {sheet.problems.length > 0 && (
        <ul className="ord-problems" aria-label="주문할 수 없는 까닭">{sheet.problems.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
      {(sheet.notes.length > 0 || s?.tax) && (
        <ul className="ord-notes" aria-label="알아 둘 것">{[...sheet.notes, ...(s?.tax ? [s.tax] : [])].map((n) => <li key={n}>{n}</li>)}</ul>
      )}
      {sheet.ok && sheet.highValue && (
        <label className="ord-high"><input type="checkbox" checked={high} onChange={(ev) => setHigh(ev.target.checked)} />
          1억 원 이상 주문임을 확인했어요(토스 착오주문 확인)</label>
      )}
      <div className="ord-actions">
        <button type="button" className="ord-back" onClick={onBack} disabled={busy}>고치기</button>
        {sheet.ok && sheet.ticket && (
          <button type="button" className="ord-go" data-side={s?.side} disabled={!can} onClick={go}>
            {busy ? "보내는 중…" : left > 0 ? `${sheet.virtual ? "가상 " : ""}${goWord(sheet)}` : "확인표 시간이 지났어요"}
          </button>
        )}
      </div>
      {sheet.ok && sheet.ticket && <p className="ord-clock">{left > 0 ? `확인표가 ${left}초 뒤에 닫혀요 — 닫히면 다시 받아야 해요` : "2분이 지나 확인표가 닫혔어요 — 고치기에서 다시 받아요"}</p>}
    </div>
  );
}

export interface OrderTarget {
  provider: "toss_kr" | "toss_us"; symbol: string; name: string; currency: "KRW" | "USD";
  last: number | null; held: number | null; avg?: number | null; cash?: number | null; sellable?: number | null;
}

/** 새 주문. `onDone` 은 토스가 받았을 때(계좌를 다시 읽게). */
export default function OrderPanel({ t, skin, side0 = "buy", onDone }: { t: OrderTarget; skin: Skin; side0?: Side; onDone?: (msg: string) => void }) {
  const us = t.currency === "USD";
  const [side, setSide] = useState<Side>(side0);
  const [kind, setKind] = useState<Kind>("limit");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState(() => (t.last ? String(snap(t.currency, t.last)) : ""));
  const [amount, setAmount] = useState("");
  const [sheet, setSheet] = useState<OrderSheet | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  useEffect(() => { if (!price && t.last) setPrice(String(snap(t.currency, t.last))); }, [t.last]); // eslint-disable-line react-hooks/exhaustive-deps
  const kinds: Kind[] = us ? (side === "buy" ? ["limit", "market", "loc", "amount"] : ["limit", "market", "loc"]) : ["limit", "market"];
  useEffect(() => { if (!kinds.includes(kind)) setKind("limit"); }, [side]); // eslint-disable-line react-hooks/exhaustive-deps
  const pNum = Number(price) || 0;
  const unit = kind === "limit" || kind === "loc" ? pNum : (t.last ?? 0);
  const canSell = t.sellable ?? t.held ?? 0;
  // 수수료 몫을 남긴다(넉넉히 0.3% — 토스 수수료율보다 크게). 안 남기면 「살 수 있는 만큼」이 확인표에서 현금 부족으로 막힌다.
  const maxBuy = useMemo(() => (t.cash && unit > 0 ? Math.floor(t.cash / (unit * 1.003)) : null), [t.cash, unit]);
  const fractional = us && kind === "market" && side === "sell";
  const step = (dir: 1 | -1) => {
    const base = pNum || t.last || 0;
    if (!base) return;
    setPrice(String(snap(t.currency, Math.max(tickOf(t.currency, base), base + dir * tickOf(t.currency, base)))));
  };
  const ask = () => {
    setBusy(true); setResult(null);
    const body = { provider: t.provider, symbol: t.symbol, side, kind: kind === "amount" ? "market" : kind,
      ...(kind === "amount" ? { amount } : { quantity: qty }), ...(kind === "limit" || kind === "loc" ? { price } : {}) };
    factory.order.preview(body).then(setSheet)
      .catch(() => setSheet({ ok: false, problems: ["확인표를 못 받았어요 — 서버와 연결이 끊겼어요. 주문은 나가지 않았어요"], notes: [] })).finally(() => setBusy(false));
  };
  if (sheet) {
    return <SheetView sheet={sheet} skin={skin} onBack={() => setSheet(null)}
      onDone={(ok, msg) => { setSheet(null); setResult(ok && onDone ? null : { ok, msg }); if (ok) onDone?.(msg); }} />;
  }
  const qOk = kind === "amount" ? Number(amount) > 0 : Number(qty) > 0;
  const pOk = !(kind === "limit" || kind === "loc") || pNum > 0;
  return (
    <div className="ord" data-skin={skin} data-side={side}>
      {result && <p key={result.msg} ref={(el) => el?.scrollIntoView({ block: "center" })} className="ord-result" data-ok={result.ok} role="status">{result.msg}</p>}
      <div className="ord-seg" role="group" aria-label="사고팔기">
        {(["buy", "sell"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={side === s} data-side={s} onClick={() => setSide(s)}
                  disabled={s === "sell" && !canSell}>{SIDE_WORD[s]}</button>
        ))}
      </div>
      <div className="ord-seg ord-kinds" role="group" aria-label="주문 방식">
        {kinds.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_WORD[k]}</button>)}
      </div>
      {(kind === "limit" || kind === "loc") && (
        <label className="ord-field"><span>가격</span>
          <span className="ord-step">
            <button type="button" onClick={() => step(-1)} aria-label="한 호가 내리기">−</button>
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(num(e.target.value))} aria-label={`주문 가격(${us ? "달러" : "원"})`} />
            <button type="button" onClick={() => step(1)} aria-label="한 호가 올리기">＋</button>
          </span>
          <em>{pNum > 0 ? moneyOf(pNum, t.currency) : ""}{pNum > 0 && pNum === t.last ? " (현재가)" : `${pNum > 0 ? " · " : ""}${t.last != null ? `현재가 ${moneyOf(t.last, t.currency)}` : "현재가 모름"}`}</em>
        </label>
      )}
      {kind === "amount" ? (
        <label className="ord-field"><span>금액($)</span>
          <span className="ord-step"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(num(e.target.value))} aria-label="주문 금액(달러)" /></span>
          <em>금액 주문은 정규장에서만 돼요 · 수량은 체결 가격에 따라 정해져요</em>
        </label>
      ) : (
        <label className="ord-field"><span>수량</span>
          <span className="ord-step">
            <button type="button" onClick={() => setQty(String(Math.max(1, Math.floor(Number(qty) || 1) - 1)))} aria-label="한 주 줄이기">−</button>
            <input inputMode={fractional ? "decimal" : "numeric"} value={qty} aria-label="주문 수량"
                   onChange={(e) => setQty(fractional ? num(e.target.value) : e.target.value.replace(/\D/g, ""))} />
            <button type="button" onClick={() => setQty(String(Math.floor(Number(qty) || 0) + 1))} aria-label="한 주 늘리기">＋</button>
          </span>
          <span className="ord-quick">
            {side === "buy" && maxBuy != null && maxBuy > 0 && <button type="button" onClick={() => setQty(String(maxBuy))}>살 수 있는 만큼 {maxBuy.toLocaleString("ko-KR")}주</button>}
            {side === "sell" && canSell > 0 && <>
              {canSell >= 2 && <button type="button" onClick={() => setQty(String(Math.floor(canSell / 2)))}>절반</button>}
              {(fractional || Math.floor(canSell) > 0) && <button type="button" onClick={() => setQty(String(fractional ? canSell : Math.floor(canSell)))}>전부 {qtyText(fractional ? canSell : Math.floor(canSell))}</button>}
              {us && !fractional && canSell % 1 > 0 && (
                <button type="button" onClick={() => { setKind("market"); setQty(String(canSell)); }}>소수점까지 전부(시장가) {qtyText(canSell)}</button>
              )}
            </>}
          </span>
        </label>
      )}
      <p className="ord-hint">
        {side === "buy" ? (t.cash != null ? `매수 가능 금액 ${moneyOf(t.cash, t.currency)}` : "매수 가능 금액은 확인표에")
          : `판매 가능 수량 ${qtyText(canSell)}`}
        {t.held != null && t.held > 0 && ` · 보유 ${qtyText(t.held)}${t.avg ? ` (매수 평균가 ${moneyOf(t.avg, t.currency)})` : ""}`}
      </p>
      <button type="button" className="ord-ask" data-side={side} disabled={busy || !qOk || !pOk} onClick={ask}>
        {busy ? "토스에 묻는 중…" : `${SIDE_WORD[side]} 확인표 받기`}
      </button>
      <p className="ord-hint dim">확인표를 받아도 주문은 안 나가요 — 확인표에서 한 번 더 누를 때만 토스로 가요.</p>
    </div>
  );
}

/** 대기 주문 목록 — 정정·취소(둘 다 확인표를 거친다). */
interface PendingOrder {
  ref?: string | null; symbol: string; name?: string | null; side: Side; kind: string; price: number | null; quantity: number | null;
  filled: number; currency: "KRW" | "USD"; status: string;
}
export function PendingOrders({ orders, skin, onDone }: { orders: PendingOrder[]; skin: Skin; onDone?: (msg: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [kind, setKind] = useState<"limit" | "market">("limit");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const [sheet, setSheet] = useState<OrderSheet | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const live = orders.filter((o) => o.ref);
  if (!live.length && !result) return null;
  if (sheet) {
    return <SheetView sheet={sheet} skin={skin} onBack={() => setSheet(null)}
      onDone={(ok, msg) => { setSheet(null); setOpen(null); setResult(ok && onDone ? null : { ok, msg }); if (ok) onDone?.(msg); }} />;
  }
  const ask = (p: Promise<OrderSheet>) => {
    setBusy(true); setResult(null);
    p.then(setSheet).catch(() => setSheet({ ok: false, problems: ["확인표를 못 받았어요 — 서버와 연결이 끊겼어요. 주문은 나가지 않았어요"], notes: [] })).finally(() => setBusy(false));
  };
  return (
    <div className="ord-pending" data-skin={skin}>
      {result && <p key={result.msg} ref={(el) => el?.scrollIntoView({ block: "center" })} className="ord-result" data-ok={result.ok} role="status">{result.msg}</p>}
      {live.map((o) => {
        const left = (o.quantity ?? 0) - o.filled;
        const kr = o.currency === "KRW";
        const waiting = o.status === "PENDING_CANCEL" ? "취소 대기" : o.status === "PENDING_REPLACE" ? "정정 대기" : null;
        return (
          <div key={o.ref!} className="ord-po" data-side={o.side}>
            <span className="ord-po-what">
              <b>{SIDE_WORD[o.side]}</b> {o.name ?? o.symbol} · {o.kind === "market" ? "시장가" : o.kind === "loc" ? "장마감 지정가" : "지정가"}
              {o.price != null && ` ${moneyOf(o.price, o.currency)}`} · 남은 {qtyText(left)}{o.filled > 0 && ` (체결 ${qtyText(o.filled)})`}
              {waiting && ` · ${waiting}(토스가 처리 중)`}
            </span>
            <span className="ord-po-act">
              <button type="button" disabled={busy || !!waiting} onClick={() => { setOpen(open === o.ref ? null : o.ref!); setKind("limit"); setPrice(o.price != null ? String(o.price) : ""); setQty(String(left)); }}>정정</button>
              <button type="button" disabled={busy || !!waiting} onClick={() => ask(factory.order.cancel(o.ref!))}>취소</button>
            </span>
            {open === o.ref && (
              <div className="ord-po-edit">
                {kr && <div className="ord-seg" role="group" aria-label="정정 방식">
                  {(["limit", "market"] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_WORD[k]}</button>)}
                </div>}
                {kind === "limit" && (
                  <label className="ord-field"><span>새 가격</span>
                    <span className="ord-step"><input inputMode="decimal" value={price} onChange={(e) => setPrice(num(e.target.value))} aria-label="새 가격" /></span>
                  </label>
                )}
                {kr ? (
                  <label className="ord-field"><span>수량</span>
                    <span className="ord-step"><input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} aria-label="정정 수량" /></span>
                    <em>남은 {qtyText(left)}까지</em>
                  </label>
                ) : <p className="ord-hint">미국 주식은 가격만 정정돼요.</p>}
                <button type="button" className="ord-ask" disabled={busy || (kind === "limit" && !(Number(price) > 0))}
                        onClick={() => ask(factory.order.modify({ ref: o.ref!, kind, ...(kind === "limit" ? { price } : {}), ...(kr ? { quantity: qty } : {}) }))}>
                  정정 확인표 받기
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
