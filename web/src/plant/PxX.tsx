// 닫기 단추의 X — 글자(×·✕)는 글꼴마다 기준선·옆 여백이 달라 단추 한가운데에 안 선다. 7×7 칸을 손으로 찍은 픽셀 X 를
// 2배 정수로 그리고(14px), 단추는 격자 가운데 정렬로 세운다. 단추 안쪽 폭이 짝수(18·26px)라 양옆 여백이 정확히 같다.
const ROWS = ["XX...XX", "XXX.XXX", ".XXXXX.", "..XXX..", ".XXXXX.", "XXX.XXX", "XX...XX"];
const D = ROWS.flatMap((r, y) => [...r].map((c, x) => (c === "X" ? `M${x} ${y}h1v1h-1z` : ""))).join("");

export function PxX() {
  return (
    <svg className="px-x" width="14" height="14" viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      <path d={D} fill="currentColor" />
    </svg>
  );
}
