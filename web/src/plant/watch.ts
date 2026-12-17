/** 견학 공장(2026-12-17 ⑥) — 우리 쪽 관심 목록. 토스 Open API 에는 관심종목 기능이 없어서(명세 1.2.32 확인, `docs/DESIGN-MAP.md` 10장)
 *  이 브라우저의 localStorage 한 곳(`plant.watch`)에만 둔다 — 서버·저장소로 보내지 않는다(주인 관심 종목이 밖에 남지 않게).
 *  견학 라인은 내 것이 아니라 더미·원금선·창고가 없다(없는 손익을 그리지 않는다). 움직임은 그 종목의 실제 체결만. */
import { useCallback, useEffect, useState } from "react";

export interface WatchItem { provider: "toss_kr" | "toss_us"; symbol: string; name: string }
const KEY = "plant.watch";
const MAX = 12;

export function readWatch(): WatchItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((w) => w && (w.provider === "toss_kr" || w.provider === "toss_us") && typeof w.symbol === "string").slice(0, MAX) : [];
  } catch { return []; }
}

/** 목록 + 넣기·빼기. 다른 탭에서 바꿔도 따라온다(storage 이벤트). */
export function useWatch() {
  const [list, setList] = useState<WatchItem[]>(readWatch);
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === KEY) setList(readWatch()); };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  const save = (next: WatchItem[]) => { localStorage.setItem(KEY, JSON.stringify(next.slice(0, MAX))); setList(next.slice(0, MAX)); };
  const add = useCallback((w: WatchItem) => {
    const cur = readWatch();
    if (!cur.some((x) => x.provider === w.provider && x.symbol === w.symbol)) save([...cur, { provider: w.provider, symbol: w.symbol, name: w.name }]);
  }, []);
  const drop = useCallback((provider: string, symbol: string) => save(readWatch().filter((x) => !(x.provider === provider && x.symbol === symbol))), []);
  return { list, add, drop };
}
