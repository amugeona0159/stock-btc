/** 주문 판 한 칸 — [바로 주문 | 조건주문] 을 고른다. 라인 창(#factory)·앱 종목(#app)이 같이 쓴다. */
import { useState } from "react";
import CondPanel from "./CondPanel";
import OrderPanel, { type OrderTarget, type Skin } from "./OrderPanel";

export default function TradeBox({ t, skin, onDone }: { t: OrderTarget; skin: Skin; onDone?: (msg: string) => void }) {
  const [mode, setMode] = useState<"now" | "cond">("now");
  return (
    <div className="ord-box" data-skin={skin}>
      <div className="ord-seg ord-mode" role="tablist" aria-label="주문 종류">
        <button type="button" role="tab" aria-pressed={mode === "now"} aria-selected={mode === "now"} onClick={() => setMode("now")}>바로 주문</button>
        <button type="button" role="tab" aria-pressed={mode === "cond"} aria-selected={mode === "cond"} onClick={() => setMode("cond")}>조건주문</button>
      </div>
      {mode === "now" ? <OrderPanel t={t} skin={skin} onDone={onDone} /> : <CondPanel t={t} skin={skin} onDone={onDone} />}
    </div>
  );
}
