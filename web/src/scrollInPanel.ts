/** 글을 보이게 내리되 **가장 가까운 스크롤 판 하나만** 움직인다.
 *
 *  `scrollIntoView` 는 조상 전부를 민다 — 공장 라인 상세(옆 판)에서 쓰면 넘침을 감춘 그림 무대까지 밀려,
 *  다가간 그림이 위로 밀리고 글판과 엇갈렸다(실계좌로 봄). 그래서 스크롤되는 첫 조상만 고치고,
 *  그런 조상이 없으면(앱처럼 쪽 전체가 스크롤) 그때만 `scrollIntoView`. */
export function scrollInPanel(el: HTMLElement | null | undefined, block: "start" | "nearest" = "nearest") {
  if (!el) return;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) {
      const r = el.getBoundingClientRect(), b = p.getBoundingClientRect();
      if (block === "start") p.scrollTop += r.top - b.top - 8;
      else if (r.top < b.top) p.scrollTop += r.top - b.top - 8;
      else if (r.bottom > b.bottom) p.scrollTop += r.bottom - b.bottom + 8;
      return;
    }
    if (p.classList.contains("talk")) return;   // 말 창이 안 넘치면 이미 다 보인다 — 그 밖(그림 무대)은 건드리지 않는다
  }
  el.scrollIntoView({ block });
}
