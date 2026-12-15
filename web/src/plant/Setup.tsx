// 공장 출입증(25단계) — 처음 여는 사람이 자기 토스 키로 자기 계좌를 잇는 창.
// 키는 이 PC 의 서버(`api/setup.py`)가 토스에 실제로 물어본 뒤에만 `.env` 에 적고, 화면으로 다시 내보내지 않는다.
// 계좌번호도 안 보인다 — 계좌가 여럿이면 '첫째·둘째' 로만 고른다.
import { useEffect, useRef, useState } from "react";
import { setup as api, type SetupView } from "../api";

const PROBLEM: Record<NonNullable<SetupView["problem"]>, (ip: string | null) => string> = {
  keys: () => "아직 출입증이 없다 — 아래 두 칸을 채우면 공장 문이 열린다.",
  format: () => "키 모양이 아니다 — 앞뒤 빈칸이나 줄바꿈이 섞여 들어갔을 수 있다. 토스 화면에서 다시 복사해 붙인다.",
  auth: () => "토스가 이 키를 받지 않았다 — client_id 와 client_secret 이 서로 바뀌었거나, 키를 다시 발급해 옛 키가 무효가 됐을 수 있다.",
  ip: (ip) => `토스가 이 PC 의 IP${ip ? `(${ip})` : ""}를 막았다 — 「허용 IP 관리」에 이 IP 가 들어가면 풀린다. 집 인터넷은 IP 가 가끔 바뀌어, 잘 되다가 이렇게 막히기도 한다.`,
  network: () => "토스 경비실과 연락이 안 닿는다 — 인터넷이 끊겼거나 토스 쪽이 잠시 멈췄다. 조금 뒤 다시 확인한다.",
  "no-account": () => "키는 맞는데 그릴 주식 계좌가 없다 — 이 게임은 토스증권 종합(주식) 계좌만 그린다. 연금저축·해외선물 계좌는 아직 못 그린다.",
};

const ORD = ["첫째", "둘째", "셋째", "넷째", "다섯째", "여섯째"];

export function Setup({ onClose, onConnected, first }: { onClose: () => void; onConnected: () => void; first: boolean }) {
  const [view, setView] = useState<SetupView | null>(null);
  const [ip, setIp] = useState<string | null | undefined>(undefined);
  const [cid, setCid] = useState("");
  const [sec, setSec] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);       // 연결 끊기는 한 번 더 묻는다
  const [down, setDown] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  // 열릴 때 한 번만 — onClose 를 deps 에 두면 부모가 그릴 때마다 초점이 위로 튀고 상태·IP 를 다시 묻는다.
  const closeFn = useRef(onClose);
  closeFn.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") closeFn.current(); };
    window.addEventListener("keydown", key);
    api.status().then(setView).catch(() => setDown(true));
    api.ip().then((r) => setIp(r.ip)).catch(() => setIp(null));
    return () => { window.removeEventListener("keydown", key); back?.focus?.({ preventScroll: true }); };
  }, []);

  const done = (v: SetupView) => { setView(v); if (v.ok) onConnected(); };
  const connect = async () => {
    setBusy(true);
    try { const v = await api.keys(cid, sec); done(v); if (v.ok) { setCid(""); setSec(""); } }
    catch { setDown(true); }
    finally { setBusy(false); }
  };
  const choose = async (i: number) => {
    setBusy(true);
    try { done(await api.account(i)); } catch { setDown(true); } finally { setBusy(false); }
  };
  const forget = async () => {
    setBusy(true);
    try { setView(await api.forget()); setSure(false); onConnected(); } catch { setDown(true); } finally { setBusy(false); }
  };
  const copy = async () => {
    if (!ip) return;
    try { await navigator.clipboard.writeText(ip); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* 복사가 막힌 브라우저 — 글자를 직접 고른다 */ }
  };

  const ok = view?.ok ?? false;
  const say = view?.problem ? PROBLEM[view.problem](ip ?? null) : null;
  return (
    <div className="plant-modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="plant-key sx" role="dialog" aria-modal="true" aria-labelledby="sx-title" data-ok={ok}>
        <header>
          <h2 id="sx-title">공장 출입증</h2>
          <p>{first
            ? "이 게임은 내 토스증권 계좌를 공장으로 그린다. 처음 한 번, 내 토스 키를 이 PC 에 넣어 공장 문을 연다."
            : "이 PC 가 내 토스 계좌를 읽는 열쇠. 키는 이 PC 안(.env)에만 있고 어디로도 보내지 않는다."}</p>
          <button ref={closeRef} className="plant-key-close" onClick={onClose} aria-label="닫기"></button>
        </header>

        <div className={`sx-state ${ok ? "on" : view ? "off" : "wait"}`} role="status" data-problem={view?.problem ?? ""}>
          <i aria-hidden="true" />
          <div>
            <b>{down ? "통신실이 꺼져 있다" : !view ? "출입증 확인하는 중…" : ok ? "출입 허가 — 공장이 내 계좌의 물건을 받고 있다" : "아직 공장 문이 잠겨 있다"}</b>
            {down ? <span>통신실은 이 PC 에서 도는 게임 서버(uvicorn)다 — 그게 꺼져 있으면 출입증도 확인할 수 없다.</span> : say && <span>{say}</span>}
          </div>
        </div>

        {ok && view && view.accounts > 1 && (
          <div className="sx-accts" role="radiogroup" aria-label="그릴 계좌">
            <span>주식 계좌가 {view.accounts}개다 — 공장으로 그릴 하나:</span>
            {Array.from({ length: view.accounts }, (_, i) => (
              <button key={i} role="radio" aria-checked={view.chosen === i} data-on={view.chosen === i} disabled={busy}
                onClick={() => choose(i)}>{ORD[i] ?? `${i + 1}번째`} 계좌</button>
            ))}
          </div>
        )}

        <ol className="sx-steps">
          <li>
            <em>1</em>
            <div>
              <b>토스증권 PC 웹에서 키 받기</b>
              <span><a href="https://www.tossinvest.com" target="_blank" rel="noreferrer noopener">tossinvest.com</a> 에 로그인 → 오른쪽 아래 <q>설정</q> → <q>Open API Key 설정</q> 에서 동의하고 발급.
                client_secret 은 발급할 때 한 번만 보이니 바로 복사해 둔다.</span>
            </div>
          </li>
          <li>
            <em>2</em>
            <div>
              <b>이 PC 의 IP 허락하기</b>
              <span>같은 화면 아래 <q>허용 IP 관리</q> 에 이 IP 를 넣는다. 토스는 허락한 IP 에서 온 요청만 받는다.</span>
              <span className="sx-ip">
                <code>{ip === undefined ? "주소 찾는 중…" : ip ?? "못 찾았다"}</code>
                <button onClick={copy} disabled={!ip}>{copied ? "복사됨" : "복사"}</button>
              </span>
            </div>
          </li>
          <li>
            <em>3</em>
            <div>
              <b>{ok ? "다른 키로 바꾸기" : "키 넣고 확인"}</b>
              <span>넣으면 서버가 토스에 실제로 물어보고, 통과할 때만 저장한다. 안 되는 키로 원래 키를 덮지 않는다.</span>
              <form className="sx-form" onSubmit={(e) => { e.preventDefault(); if (cid && sec && !busy) connect(); }}>
                <label><span>client_id</span><input value={cid} onChange={(e) => setCid(e.target.value)} autoComplete="off" spellCheck={false} /></label>
                <label><span>client_secret</span><input type="password" value={sec} onChange={(e) => setSec(e.target.value)} autoComplete="new-password" /></label>
                <button type="submit" disabled={!cid || !sec || busy}>{busy ? "토스 경비실에 확인 중…" : "출입증 확인"}</button>
              </form>
            </div>
          </li>
        </ol>

        <footer className="sx-foot">
          <span>읽기만 한다 — 이 게임은 주문을 내지 않는다. 토스 약관상 키는 내 것만, 내 PC 에서만 쓴다(남에게 빌려주지 않는다).</span>
          {ok && (sure
            ? <span className="sx-sure">이 PC 에서 키를 지운다? <button onClick={forget} disabled={busy}>지운다</button><button onClick={() => setSure(false)}>그만</button></span>
            : <button className="sx-cut" onClick={() => setSure(true)}>출입증 반납</button>)}
        </footer>
      </section>
    </div>
  );
}
