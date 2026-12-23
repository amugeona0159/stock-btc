/**
 * 알림 화면 — 받은 알림과 걸어 둔 규칙.
 *
 * 이 화면의 규칙 하나: **"사세요" 라고 쓰지 않는다.** 서버가 보내는 문구도 그렇고
 * 여기 라벨도 그렇다. 이 도구가 아는 건 "설정한 값에 닿았다" 까지고, 방향 적중은
 * 55% 다. 명령형으로 쓰면 그 55% 를 숨기는 화면이 된다.
 */
import { useCallback, useEffect, useState } from "react";

import { alerts } from "../api";
import { ruleBandWords } from "../say";
import { installed, isIos, register, subscribe } from "../push";
import { CardTabs, useCardTab } from "./Tabs";
import { More } from "./Numbers";
import type { AlertFired, AlertRule, AlertsView } from "../types";

/** 종류 이름표. **기록 화면도 이걸 쓴다** — 두 벌이 되면 같은 알림이 화면마다 달리 읽힌다. */
export const KIND: Record<string, string> = {
  buy_below: "내려와 닿으면",
  stop_below: "손절선 이탈",
  sell_above: "올라가 닿으면",
  target_above: "목표가 도달",
};

function won(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const digits = value >= 1000 ? 0 : value >= 1 ? 1 : 4;
  return value.toLocaleString("ko-KR", { maximumFractionDigits: digits });
}

function ago(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const minutes = Math.floor((Date.now() - then) / 60000);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}시간 전`;
  return `${Math.floor(minutes / 1440)}일 전`;
}

interface Props {
  provider: string;
  symbol: string;
  onPick: (symbol: string) => void;
}

export function AlertsPanel({ provider, symbol, onPick }: Props) {
  const [view, setView] = useState<AlertsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pushNote, setPushNote] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const load = useCallback(() => {
    // 받으면 고장 글을 지운다 — 30초마다 다시 읽어도 글이 안 지워져, 서버가 돌아와도 고장 글이 남았다(남은것 35).
    alerts.list().then((v) => { setView(v); setError(null); }).catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    load();
    register();
    // 알림이 오면 화면도 따라 바뀌어야 한다. 30초면 충분하다.
    const timer = window.setInterval(load, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const turnOnPush = async () => {
    if (!view) return;
    const got = await subscribe(view.push.publicKey);
    if (got.ok) {
      setPushNote("알림을 켰어요. 아래 '시험 알림' 으로 확인해 보세요.");
      return;
    }
    setPushNote(got.reason);
  };

  const fired = (view?.fired ?? []).filter((f) => showArchived || !f.archived);
  const unread = (view?.fired ?? []).filter((f) => !f.read && !f.archived).length;

  // **두 목록이 세로로 쌓여 있었다.** 알림함이 길면 규칙은 화면 아래 어딘가고,
  // 규칙을 고치려면 매번 온 알림을 지나쳐 내려가야 한다 — 둘은 서로 다른 일이다.
  const [side, setSide] = useCardTab(["box", "rules"]);
  // 알림도 규칙도 없으면 처음부터 「규칙」(값을 거는 칸)을 연다 — 빈 알림함만 보고 거는 곳을 못 찾았다(하루 써 보기 d10, 두 사람).
  // 받은 알림이 하나도 없으면 칸 둘을 안 만든다 — 빈 칸 둘 + 같은 이름의 카드가 「같은 게 두 번」으로 읽혀 셋 중 둘이 차이를 몰랐다
  // (남은것 30, 「비는 카드에는 칸을 만들지 않는다」). 첫 알림이 오면 「받은 알림 · 걸어 둔 값」 두 칸이 생긴다.
  const noBox = view !== null && (view?.fired ?? []).length === 0;
  useEffect(() => { if (noBox) setSide("rules"); }, [noBox]);  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {/* --- 홈 화면 추가 안내: iOS 는 이걸 해야만 푸시가 온다 --- */}
      {isIos() && !installed() && (
        <section className="card">
          <h2>알림을 받으려면</h2>
          <p className="note warn" style={{ marginTop: 0 }}>
            <b>홈 화면에 추가해야 알림이 와요.</b> 사파리 아래 <b>공유</b> 버튼 →{" "}
            <b>홈 화면에 추가</b>. 아이폰은 이 방법으로 설치한 경우에만 웹 알림을
            허용해요 — 사파리 탭으로 열어 두면 권한 요청조차 뜨지 않아요.
          </p>
        </section>
      )}

      {/* 켜고 끄는 것과 시험은 **어느 칸에 있든 닿아야 한다.** 알림함 안에 두면
          규칙을 보는 중에는 알림을 켤 수가 없다. */}
      <section className="card">
        <h2>
          알림
          {unread > 0 && <span className="scope">안 읽음 {unread}</span>}
        </h2>
        <More style={{ marginTop: 0 }} lead={<>정해 둔 값에 닿으면 알려 줘요 — <b>「사세요·파세요」라고 하지 않아요.</b></>}>
          이 도구가 아는 건
          「정한 값에 닿았다」까지고, 오를지 내릴지는 55% 정도만 맞혀요.
        </More>
        <div className="chips">
          <button className="chip" onClick={turnOnPush}
                  disabled={!view?.push.available}>
            알림 켜기
          </button>
          <button className="chip" onClick={() => alerts.test().then((r) =>
            setPushNote(r.sent > 0
              ? `${r.sent}곳에 보냈어요. 폰을 확인해 주세요.`
              : `보낼 곳이 없어요 (알림을 켠 기기 ${r.subscriptions}대, 서버 알림 ${r.push ? "켜짐" : "꺼짐"})`))}>
            시험 알림
          </button>
        </div>
        {pushNote && <p className="note" style={{ marginTop: 8 }}>{pushNote}</p>}
        {view && !view.push.available && (
          <p className="note warn" style={{ marginTop: 8 }}>
            폰 알림은 지금 쓸 수 없어요(설정 없음) — 온 알림은 여기와 「더 보기 → 기록」에서 봐요.
          </p>
        )}
        {error && <p className="error" style={{ marginTop: 8 }}>{error}</p>}

        {/* 「알림함·규칙」 두 칸 차이를 셋 다 바로 몰랐고, 위에 풀이 한 줄을 달아도 셋 중 하나였다(FIRST-LOOK 열 번째 ③, 남은것 30) — 칸 이름 자체가 무엇이 들었는지 말한다. */}
        {view !== null && !noBox && <>
        <div className="group-label">무엇을 볼지</div>
        <CardTabs
          label="알림함과 규칙 중 무엇을 볼지"
          items={[
            { key: "box", label: `받은 알림 ${fired.length}` },
            { key: "rules", label: `걸어 둔 값 ${(view?.rules ?? []).length}` },
          ]}
          active={side}
          onPick={setSide}
        />
        </>}
      </section>

      {side === "box" && (
      <section className="card">
        <h2>
          받은 알림
          {unread > 0 && <span className="scope">안 읽음 {unread}</span>}
        </h2>
        {view?.quiet && (
          <p className="note" style={{ marginTop: 0 }}>
            지금은 조용한 시간이에요(23~07시). 손절 말고는 모아 뒀다가 아침에 한 번 보내요.
          </p>
        )}

        {/* 보관함은 **이 목록의 것**이라 여기 남는다. 켜고 끄는 것과 달리 다른
            칸에서는 뜻이 없다. */}
        <div className="chips">
          <button className="chip" data-active={showArchived}
                  onClick={() => setShowArchived((v) => !v)}>
            보관함
          </button>
        </div>

        <div className="rows" style={{ marginTop: 10 }}>
          {fired.length === 0 && (
            <p className="note" style={{ marginTop: 0 }}>
              {/* 「아래에서」라고 했는데 아래엔 거는 칸이 없었다 — 「규칙」 칸에 있다(하루 써 보기, 남은것 16). 바로 가는 단추. */}
              아직 온 알림이 없어요. 「걸어 둔 값」에서 값을 걸어 두면 그 값에 닿을 때 와요.{" "}
              <button className="linky go" onClick={() => setSide("rules")}>값 걸러 가기</button>
            </p>
          )}
          {fired.map((item, index) => (
            <FiredRow key={`${item.id}-${index}`} item={item} onChange={load} onPick={onPick} />
          ))}
        </div>
      </section>
      )}

      {side === "rules" && (
        <RulesCard view={view} provider={provider} symbol={symbol}
                   onChange={load} onPick={onPick} />
      )}
    </>
  );
}

function FiredRow({ item, onChange, onPick }: {
  item: AlertFired; onChange: () => void; onPick: (s: string) => void;
}) {
  return (
    <div className="row" style={{ alignItems: "flex-start", opacity: item.read ? 0.8 : 1 }}>
      <span style={{ flex: 1 }}>
        <button className="linky" onClick={() => item.symbol && onPick(item.symbol)}>
          {item.title}
        </button>
        <span style={{ display: "block", color: "var(--text-dim)", fontSize: 11 }}>
          {item.body}
        </span>
        <span style={{ display: "block", color: "var(--text-dim)", fontSize: 11 }}>
          {ago(item.at)}
        </span>
      </span>
      <span style={{ display: "flex", gap: 4, flexDirection: "column" }}>
        {!item.read && (
          <button className="chip" onClick={() => alerts.read(item.id).then(onChange)}>
            읽음
          </button>
        )}
        {!item.archived && (
          <button className="chip" onClick={() => alerts.archive(item.id).then(onChange)}>
            보관
          </button>
        )}
      </span>
    </div>
  );
}

function RulesCard({ view, provider, symbol, onChange, onPick }: {
  view: AlertsView | null; provider: string; symbol: string;
  onChange: () => void; onPick: (s: string) => void;
}) {
  const [price, setPrice] = useState("");
  const [kind, setKind] = useState("buy_below");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const add = () => {
    const value = Number(price);
    if (!Number.isFinite(value) || value <= 0) {
      setNote("가격을 숫자로 넣어 주세요");
      return;
    }
    setBusy(true);
    alerts.create({ provider, symbol, kind, price: value })
      .then(() => { setPrice(""); setNote(null); onChange(); })
      .catch((e) => setNote(String(e.message ?? e)))
      .finally(() => setBusy(false));
  };

  const fromToday = () => {
    setBusy(true);
    alerts.fromRecommendation(provider, 1)
      .then((r) => { setNote(`오늘 추천 종목으로 알림 규칙 ${r.made.length}개를 만들었어요`); onChange(); })
      .catch((e) => setNote(String(e.message ?? e)))
      .finally(() => setBusy(false));
  };

  const rules = view?.rules ?? [];
  return (
    <section className="card">
      <h2>걸어 둔 값</h2>
      <More style={{ marginTop: 0 }} lead={<>걸어 둔 값에 닿으면 <b>한 번</b> 알려요.</>}>
        <b>한 규칙은 한 번만 울려요</b> — 가격이 그 값 근처에서
        오르내릴 때 알림이 쏟아지지 않게 하려는 거예요. 다시 받으려면 <b>되살리기</b>를 눌러 주세요.
      </More>

      <div className="ask-form" style={{ marginTop: 8 }}>
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {Object.entries(KIND).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
        <input inputMode="decimal" placeholder={`${symbol} 가격`}
               value={price} onChange={(e) => setPrice(e.target.value)} />
        <button onClick={add} disabled={busy}>추가</button>
      </div>
      <div className="chips">
        <button className="chip" onClick={fromToday} disabled={busy}>
          오늘 추천에서 만들기
        </button>
      </div>
      {note && <p className="note" style={{ marginTop: 8 }}>{note}</p>}

      <div className="rows" style={{ marginTop: 10 }}>
        {rules.length === 0 && (
          <p className="note" style={{ marginTop: 0 }}>걸어 둔 값이 없어요.</p>
        )}
        {rules.map((rule) => (
          <RuleRow key={rule.id} rule={rule} onChange={onChange} onPick={onPick} />
        ))}
      </div>
    </section>
  );
}

function RuleRow({ rule, onChange, onPick }: {
  rule: AlertRule; onChange: () => void; onPick: (s: string) => void;
}) {
  const done = Boolean(rule.fired_at);
  return (
    <div className="row" style={{ alignItems: "flex-start",
                                  opacity: rule.active && !done ? 1 : 0.8 }}>
      <span style={{ flex: 1 }}>
        <button className="linky" onClick={() => onPick(rule.symbol)}>
          {rule.label}
        </button>
        <span style={{ display: "block", color: "var(--text-dim)", fontSize: 11 }}>
          {KIND[rule.kind] ?? rule.kind} {won(rule.price)}
          {rule.source === "recommend" && " · 추천에서"}
          {done && " · 울렸음"}
          {!rule.active && " · 꺼짐"}
        </span>
        {/* **이 값이 어디서 나왔는지**를 말한다. `3일 안에 −5.5% ~ +5.6% 안에 있을
            확률 80%` 만 적혀 있으면 그게 이 알림값과 무슨 상관인지 알 수가 없다. */}
        {rule.band && rule.days && (
          <span style={{ display: "block", color: "var(--text-dim)", fontSize: 11 }}>
            {ruleBandWords(rule.days, rule.band)}
          </span>
        )}
      </span>
      <span style={{ display: "flex", gap: 4, flexDirection: "column" }}>
        {done && (
          <button className="chip"
                  onClick={() => alerts.patch(rule.id, { rearm: true }).then(onChange)}>
            되살리기
          </button>
        )}
        {!done && (
          <button className="chip"
                  onClick={() => alerts.patch(rule.id, { active: !rule.active })
                    .then(onChange)}>
            {rule.active ? "끄기" : "켜기"}
          </button>
        )}
        <button className="chip"
                onClick={() => alerts.remove(rule.id).then(onChange)}>
          삭제
        </button>
      </span>
    </div>
  );
}
