/** 조건주문 판(28단계) — 「이 값에 닿으면 이렇게 주문」을 토스에 걸어 둔다. 주문판(`OrderPanel`)과 같은 두 걸음:
 *  고르기 → 확인표(아무것도 안 나감) → 「토스에 조건주문 걸기」(확인표 번호만 보냄).
 *
 *  종류 셋(토스 명세 그대로): 한 조건(SINGLE) · 익절·손절(OCO, 매도 둘 — 하나가 되면 나머지 취소) · 산 뒤 팔기(OTO, 매수가 체결되면 매도 감시).
 *  처음 값은 지금 값 근처로 채워 두기만 한다 — 어디에 걸지는 사람이 정한다(추천하지 않는다).
 */
import { useEffect, useState } from "react";
import { factory, type CondBody, type OrderSheet } from "../api";
import { shareNum } from "../factory/words";
import type { Cond } from "../plant/PlantView";
import { SheetView, moneyOf, tickOf, type OrderTarget, type Skin } from "./OrderPanel";
import "./order.css";

type CType = CondBody["type"];
type Side = "buy" | "sell";
const TYPE_WORD: Record<CType, string> = { SINGLE: "한 조건", OCO: "익절·손절", OTO: "산 뒤 팔기" };
const TYPE_HINT: Record<CType, string> = {
  SINGLE: "감시 가격에 닿으면 주문 하나를 내요.",
  OCO: "매도 둘을 같이 걸고, 하나가 발동하면 나머지는 취소돼요. 익절 감시 가격은 현재가보다 높게, 손절 감시 가격은 낮게 정해 주세요.",
  OTO: "매수가 체결되면 그때부터 매도 조건을 감시해요.",
};
const SIDE_WORD: Record<Side, string> = { buy: "매수", sell: "매도" };
const num = (s: string) => s.replace(/[^\d.]/g, "");
const snap = (cur: "KRW" | "USD", p: number) => { const t = tickOf(cur, p); return Number((Math.round(p / t) * t).toFixed(cur === "USD" ? 4 : 0)); };
const dayPlus = (n: number) => { const d = new Date(Date.now() + 9 * 3600_000 + n * 86400_000); return d.toISOString().slice(0, 10); };

type Leg = { side: Side; trigger: string; price: string };

function startLegs(type: CType, last: number | null, cur: "KRW" | "USD", held: boolean): [Leg, Leg] {
  const at = (r: number) => (last ? String(snap(cur, last * r)) : "");
  if (type === "OCO") return [{ side: "sell", trigger: at(1.1), price: at(1.1) }, { side: "sell", trigger: at(0.95), price: at(0.95) }];
  if (type === "OTO") return [{ side: "buy", trigger: at(0.95), price: at(0.95) }, { side: "sell", trigger: at(1.05), price: at(1.05) }];
  const side: Side = held ? "sell" : "buy";
  const r = side === "sell" ? 1.05 : 0.95;
  return [{ side, trigger: at(r), price: at(r) }, { side: "sell", trigger: "", price: "" }];
}

function fromRow(row: Cond): { type: CType; kind: "limit" | "market"; qty: string; expire: string; legs: [Leg, Leg] } {
  const leg = (i: number, fallback: Side): Leg => {
    const l = row.legs[i];
    return { side: l?.side ?? fallback, trigger: l?.trigger != null ? String(l.trigger) : "", price: l?.price != null ? String(l.price) : "" };
  };
  const type = (["SINGLE", "OCO", "OTO"].includes(row.type) ? row.type : "SINGLE") as CType;
  return { type, kind: row.orderType === "MARKET" ? "market" : "limit", qty: row.quantity != null ? String(row.quantity) : "",
    expire: row.expire ?? dayPlus(30), legs: [leg(0, "sell"), leg(1, "sell")] };
}

/** 새로 걸기(`t`) 또는 고치기(`edit`). */
export default function CondPanel({ t, edit, skin, onDone, onClose }: {
  t: OrderTarget; edit?: Cond & { ref: string }; skin: Skin; onDone?: (msg: string) => void; onClose?: () => void;
}) {
  const cur = t.currency;
  const held = (t.held ?? 0) > 0;
  const init = edit ? fromRow(edit) : null;
  const [type, setType] = useState<CType>(init?.type ?? "SINGLE");
  const [kind, setKind] = useState<"limit" | "market">(init?.kind ?? "limit");
  const [qty, setQty] = useState(init?.qty ?? "1");
  const [expire, setExpire] = useState(init?.expire ?? dayPlus(30));
  const [legs, setLegs] = useState<[Leg, Leg]>(init?.legs ?? startLegs("SINGLE", t.last, cur, held));
  // 지금 값이 판보다 늦게 오면(앱 종목 화면) 빈 칸을 그때 채운다 — 사람이 이미 넣은 값은 건드리지 않는다.
  useEffect(() => {
    if (edit || t.last == null) return;
    setLegs((ls) => (ls[0].trigger === "" && ls[1].trigger === "" ? startLegs(type, t.last, cur, held) : ls));
  }, [t.last]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [sheet, setSheet] = useState<OrderSheet | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const pickType = (k: CType) => {
    setType(k);
    if (k !== "SINGLE") setKind("limit");
    if (!edit) setLegs(startLegs(k, t.last, cur, held));
  };
  const setLeg = (i: 0 | 1, patch: Partial<Leg>) => setLegs((ls) => {
    const next = [...ls] as [Leg, Leg];
    next[i] = { ...next[i], ...patch };
    return next;
  });
  const body = (): CondBody => {
    const leg = (l: Leg) => ({ side: l.side, trigger: l.trigger, price: kind === "limit" ? l.price : null });
    return { type, kind, quantity: qty, expire, first: leg(legs[0]), second: type === "SINGLE" ? null : leg(legs[1]) };
  };
  const ask = () => {
    setBusy(true); setResult(null);
    const p = edit ? factory.order.conditional.modify({ ...body(), ref: edit.ref })
      : factory.order.conditional.preview({ ...body(), provider: t.provider, symbol: t.symbol });
    p.then(setSheet).catch(() => setSheet({ ok: false, problems: ["확인표를 못 받았어요 — 서버와 연결이 끊겼어요. 주문은 나가지 않았어요"], notes: [] })).finally(() => setBusy(false));
  };
  if (sheet) {
    return <SheetView sheet={sheet} skin={skin} onBack={() => setSheet(null)} onDone={(ok, msg) => {
      setSheet(null); setResult(ok && onDone ? null : { ok, msg });
      if (ok) onDone?.(msg);
    }} />;
  }
  const fixedSide = type !== "SINGLE";
  const legView = (i: 0 | 1) => {
    const l = legs[i];
    const label = type === "SINGLE" ? "조건" : type === "OCO" ? (i === 0 ? "익절" : "손절") : (i === 0 ? "먼저 매수" : "그다음 매도");
    return (
      <fieldset className="ord-leg" data-side={l.side} key={i}>
        <legend>{label}</legend>
        {!fixedSide && (
          <div className="ord-seg" role="group" aria-label="조건 매수·매도">
            {(["buy", "sell"] as const).map((s) => (
              <button key={s} type="button" data-side={s} aria-pressed={l.side === s} onClick={() => setLeg(i, { side: s })}>{SIDE_WORD[s]}</button>
            ))}
          </div>
        )}
        <label className="ord-field"><span>감시 가격</span>
          <span className="ord-step"><input inputMode="decimal" value={l.trigger} aria-label={`${label} 감시 가격`}
            onChange={(e) => { const v = num(e.target.value); setLeg(i, { trigger: v, price: kind === "limit" && (l.price === "" || l.price === l.trigger) ? v : l.price }); }} /></span>
        </label>
        {kind === "limit" && (
          <label className="ord-field"><span>주문 가격</span>
            <span className="ord-step"><input inputMode="decimal" value={l.price} aria-label={`${label} 주문 가격`} onChange={(e) => setLeg(i, { price: num(e.target.value) })} /></span>
          </label>
        )}
        <p className="ord-hint dim">
          {l.trigger ? `${moneyOf(Number(l.trigger), cur)}에 닿으면 ${kind === "limit" ? `${moneyOf(Number(l.price || 0), cur)} 지정가` : "시장가"} ${SIDE_WORD[l.side]}` : "감시 가격을 입력해 주세요"}
          {t.last && l.trigger ? ` · 현재가에서 ${((Number(l.trigger) / t.last - 1) * 100).toFixed(1).replace(/^(?!-)/, "+")}%` : ""}
        </p>
      </fieldset>
    );
  };
  const ready = Number(qty) > 0 && !!expire && legs.slice(0, type === "SINGLE" ? 1 : 2).every((l) => Number(l.trigger) > 0 && (kind === "market" || Number(l.price) > 0));
  return (
    <div className="ord ord-cond" data-skin={skin}>
      {result && <p key={result.msg} ref={(el) => el?.scrollIntoView({ block: "center" })} className="ord-result" data-ok={result.ok} role="status">{result.msg}</p>}
      {edit && <p className="ord-new-head"><b>조건주문 정정</b>{onClose && <button type="button" className="ord-new-back" onClick={onClose}>닫기</button>}</p>}
      <div className="ord-seg" role="group" aria-label="조건주문 종류">
        {(["SINGLE", "OCO", "OTO"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={type === k} onClick={() => pickType(k)}>{TYPE_WORD[k]}</button>
        ))}
      </div>
      <p className="ord-hint dim">{TYPE_HINT[type]}</p>
      {type === "SINGLE" && (
        <div className="ord-seg ord-kinds" role="group" aria-label="주문 방식">
          {(["limit", "market"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{k === "limit" ? "지정가" : "시장가"}</button>
          ))}
        </div>
      )}
      {legView(0)}
      {type !== "SINGLE" && legView(1)}
      <label className="ord-field"><span>수량</span>
        <span className="ord-step"><input inputMode="decimal" value={qty} onChange={(e) => setQty(num(e.target.value))} aria-label="조건주문 수량" /></span>
      </label>
      <label className="ord-field"><span>만료일</span>
        <span className="ord-step"><input type="date" value={expire} min={dayPlus(0)} max={dayPlus(365)} onChange={(e) => setExpire(e.target.value)} aria-label="만료일" /></span>
      </label>
      <p className="ord-hint">{cur === "KRW" ? "국내는 KRX 정규장에서만 발동해요." : "미국은 프리·애프터까지 거래되는 모든 시간에 발동해요."}
        {t.last != null ? ` 현재가 ${moneyOf(t.last, cur)}.` : ""}{held ? ` 보유 수량 ${shareNum(t.held ?? 0, 6)}주.` : ""}</p>
      <button type="button" className="ord-ask" disabled={busy || !ready} onClick={ask}>
        {busy ? "토스에 묻는 중…" : edit ? "정정 확인표 받기" : "조건주문 확인표 받기"}
      </button>
      <p className="ord-hint dim">확인표를 받는 것만으로는 조건주문이 걸리지 않아요. 확인표에서 한 번 더 눌러야 토스에 걸려요.</p>
    </div>
  );
}

/** 걸어 둔 조건주문 — 고치기·취소(둘 다 확인표를 거친다). */
export function CondList({ conds, t, skin, onDone }: { conds: Array<Cond & { ref?: string | null }>; t: OrderTarget; skin: Skin; onDone?: (msg: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<OrderSheet | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const live = conds.filter((c): c is Cond & { ref: string } => !!c.ref);
  if (!live.length) return null;
  if (sheet) {
    return <SheetView sheet={sheet} skin={skin} onBack={() => setSheet(null)} onDone={(ok, msg) => { setSheet(null); setResult(ok && onDone ? null : { ok, msg }); if (ok) onDone?.(msg); }} />;
  }
  const cur = t.currency;
  const legWord = (c: Cond) => c.legs.map((l) => `${l.trigger != null ? moneyOf(l.trigger, cur) : l.rate != null ? `${l.rate > 0 ? "+" : ""}${l.rate}%` : "—"}→${SIDE_WORD[l.side]}`).join(" · ");
  return (
    <div className="ord-pending" data-skin={skin}>
      {result && <p key={result.msg} ref={(el) => el?.scrollIntoView({ block: "center" })} className="ord-result" data-ok={result.ok} role="status">{result.msg}</p>}
      {live.map((c) => (
        <div key={c.ref} className="ord-po" data-side={c.legs[0]?.side}>
          <span className="ord-po-what">
            <b>{TYPE_WORD[(c.type as CType)] ?? "조건주문"}</b> {legWord(c)} · {c.quantity ?? "—"}주{c.expire ? ` · ${c.expire}까지` : ""}
            {c.status === "PAUSED" ? " · 감시 멈춤" : c.status === "ORDERED" || c.status === "ORDERING" ? " · 발동함" : ""}
          </span>
          <span className="ord-po-act">
            <button type="button" disabled={busy || c.legs.some((l) => l.kind === "rate")} title={c.legs.some((l) => l.kind === "rate") ? "수익률 조건은 토스 앱에서 고칠 수 있어요" : undefined}
              onClick={() => setOpen(open === c.ref ? null : c.ref)}>정정</button>
            <button type="button" disabled={busy} onClick={() => {
              setBusy(true); setResult(null);
              factory.order.conditional.cancel(c.ref).then(setSheet)
                .catch(() => setSheet({ ok: false, problems: ["확인표를 못 받았어요 — 서버와 연결이 끊겼어요. 주문은 나가지 않았어요"], notes: [] })).finally(() => setBusy(false));
            }}>취소</button>
          </span>
          {open === c.ref && (
            <div className="ord-po-edit">
              <CondPanel t={t} edit={c} skin={skin} onClose={() => setOpen(null)} onDone={(msg) => { setOpen(null); if (onDone) onDone(msg); else setResult({ ok: true, msg }); }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
