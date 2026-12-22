/** 「보기 설정」 창 — 표(`view.ts`) 한 벌을 바꾸는 유일한 곳. 「그림 읽는 법」과 같은 판·나무 테. Esc·바깥 누름으로 닫는다. */
import { useEffect, useRef } from "react";

import { CHOICES, DAY_KEYS, DEFAULTS, useView } from "./view";

export function ViewSettings({ onClose }: { onClose: () => void }) {
  const [v, set] = useView();
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeFn = useRef(onClose);
  closeFn.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") closeFn.current(); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); back?.focus?.({ preventScroll: true }); };
  }, []);
  const seg = <K extends string | number>(name: string, now: K, list: readonly (readonly [K, string])[], put: (k: K) => void) => (
    <div className="vs-row" role="radiogroup" aria-label={name}><span>{name}</span>
      <div>{list.map(([k, w]) => <button key={String(k)} type="button" role="radio" aria-checked={now === k} data-on={now === k ? "1" : undefined} onClick={() => put(k)}>{w}</button>)}</div>
    </div>
  );
  return (
    <div className="plant-modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="plant-key plant-view" role="dialog" aria-modal="true" aria-labelledby="plant-view-title">
        <header>
          <h2 id="plant-view-title">보기 설정</h2>
          <p>사람마다·상황마다 다른 것만 모았다. 이 브라우저에만 적힌다 — 계좌와 주문에는 아무 영향이 없다.</p>
          <button ref={closeRef} className="plant-key-close" onClick={onClose} aria-label="닫기"></button>
        </header>
        <div className="vs-groups">
          <div className="plant-key-group"><h3>생산 일지(라인 상세의 차트)</h3>
            {seg("봉", v.tf, CHOICES.tf, (tf) => set({ tf }))}
            {seg("길이", v.bars, CHOICES.bars, (bars) => set({ bars }))}
          </div>
          <div className="plant-key-group"><h3>라인 배치</h3>
            {seg("순서", v.order, CHOICES.order, (order) => set({ order }))}
            <p className="vs-note">국내 주식과 미국 주식은 늘 먼저 나눈다. 업종 구역은 구역 안 평가금액 합이 큰 구역부터, 업종을 모르는 종목은 끝에.</p>
          </div>
          <div className="plant-key-group"><h3>하루 기록 꼬리표(라인 상세)</h3>
            <div className="vs-row" role="group" aria-label="하루 기록 꼬리표"><span>켤 것</span>
              <div>{DAY_KEYS.map((k) => {
                const on = v.days.includes(k);
                return <button key={k} type="button" role="checkbox" aria-checked={on} data-on={on ? "1" : undefined}
                  onClick={() => set({ days: on ? v.days.filter((x) => x !== k) : DAY_KEYS.filter((x) => x === k || v.days.includes(x)) })}>{k}</button>;
              })}</div>
            </div>
          </div>
          <div className="plant-key-group"><h3>움직임</h3>
            {seg("벨트·작업자", v.motion, CHOICES.motion, (motion) => set({ motion }))}
            <p className="vs-note">줄임 = 같은 움직임을 느리게(뜻은 그대로). 운영체제에서 움직임 줄이기를 켜 두면 처음부터 줄임.</p>
          </div>
        </div>
        <p className="vs-foot"><button type="button" onClick={() => set({ ...DEFAULTS })}>처음 값으로</button></p>
      </section>
    </div>
  );
}
