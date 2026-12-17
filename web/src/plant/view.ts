/** 보기 설정 한 벌(`docs/DESIGN-MAP.md` 10장 「보기 설정 한 벌」, 2026-12-17) — 사람마다·상황마다 다른 것.
 *
 *  사용자: "사람마다 보는 게 다르고 상황마다 바뀌니까 사용자가 설정할 수 있게, 이런 게 한두 가지가 아니라서".
 *  설정은 **이 표 한 곳**에만 둔다(화면마다 따로 두면 같은 공장이 화면마다 다르게 보인다). 바꾸는 곳은 머리줄 「보기 설정」 창 하나.
 *  이 브라우저의 localStorage(`plant.view`)에만 적는다 — 계좌·서버와 상관없다. 기본값은 설계가 정한 값. */
import { useCallback, useEffect, useState } from "react";

export type Tf = "1m" | "1d" | "1w";
export type Order = "sector-value" | "sector-rate" | "sector-name" | "value" | "toss";
export type DayKey = "투자자별" | "외국인 보유" | "프로그램" | "공매도" | "신용" | "대차";
export interface ViewPrefs {
  /** 생산 일지 기본 봉 — 일지의 꼬리표로 그 자리에서 바꿀 수도 있다. */
  tf: Tf;
  /** 생산 일지 봉 개수. */
  bars: 20 | 30 | 60 | 120;
  /** 라인 배치 — 시장(국내동·미국동)은 늘 먼저 가르고, 그 안에서의 순서. */
  order: Order;
  /** 라인 상세 하루 기록 꼬리표 — 켜 둔 것만. */
  days: DayKey[];
  /** 움직임 — 줄임 = 벨트·작업자·상자가 느리게(뜻은 그대로, 속도만). */
  motion: "normal" | "calm";
}

export const DAY_KEYS: DayKey[] = ["투자자별", "외국인 보유", "프로그램", "공매도", "신용", "대차"];
export const DEFAULTS: ViewPrefs = { tf: "1d", bars: 30, order: "sector-value", days: ["투자자별", "외국인 보유"], motion: "normal" };
export const CHOICES = {
  tf: [["1m", "1분"], ["1d", "일"], ["1w", "주"]] as const,
  bars: [[20, "20개"], [30, "30개"], [60, "60개"], [120, "120개"]] as const,
  order: [["sector-value", "업종 구역 → 평가금액"], ["sector-rate", "업종 구역 → 수익률"], ["sector-name", "업종 구역 → 이름"],
    ["value", "구역 없이 평가금액"], ["toss", "토스 보유 목록 순서"]] as const,
  motion: [["normal", "보통"], ["calm", "줄임"]] as const,
};

const KEY = "plant.view";
const EVT = "plant-view";
export function readView(): ViewPrefs {
  let v: Partial<ViewPrefs> = {};
  try { v = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}; } catch { v = {}; }
  const pick = <T,>(x: unknown, ok: readonly T[], d: T): T => (ok.includes(x as T) ? (x as T) : d);
  return {
    tf: pick(v.tf, CHOICES.tf.map((c) => c[0]), DEFAULTS.tf),
    bars: pick(v.bars, CHOICES.bars.map((c) => c[0]), DEFAULTS.bars),
    order: pick(v.order, CHOICES.order.map((c) => c[0]), DEFAULTS.order),
    days: Array.isArray(v.days) ? DAY_KEYS.filter((k) => v.days!.includes(k)) : DEFAULTS.days,
    // 운영체제에서 움직임 줄이기를 켠 사람은 기본이 줄임.
    motion: pick(v.motion, CHOICES.motion.map((c) => c[0]),
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "calm" : DEFAULTS.motion),
  };
}

/** 설정 + 바꾸기. 같은 탭의 다른 자리(일지·장면)와 다른 탭이 같이 따라온다. */
export function useView(): [ViewPrefs, (patch: Partial<ViewPrefs>) => void] {
  const [v, setV] = useState<ViewPrefs>(readView);
  useEffect(() => {
    const on = () => setV(readView());
    const st = (e: StorageEvent) => { if (e.key === KEY) on(); };
    window.addEventListener(EVT, on);
    window.addEventListener("storage", st);
    return () => { window.removeEventListener(EVT, on); window.removeEventListener("storage", st); };
  }, []);
  const set = useCallback((patch: Partial<ViewPrefs>) => {
    localStorage.setItem(KEY, JSON.stringify({ ...readView(), ...patch }));
    window.dispatchEvent(new Event(EVT));
  }, []);
  return [v, set];
}
