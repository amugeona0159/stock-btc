/** 가격 표기 한 벌. 차트 가격축과 헤더 현재가가 같은 자리수를 쓴다.
 *
 *  자리수는 **시세에서 읽는다.** 시장을 보고 정하면(`if market === "kr"`) 화면에
 *  시장 분기가 새고, 업비트 원화 마켓처럼 같은 시장 안에서도 호가 단위가 다른
 *  종목을 못 맞춘다. 최근 종가들이 쓰는 소수 자리 중 가장 긴 것을 쓴다 —
 *  그래야 `48,405` 와 `48,405.01` 이 틱마다 번갈아 보이지 않는다. */

const MAX_DECIMALS = 8;
const SAMPLE = 200;

function decimalsOf(value: number): number {
  for (let d = 0; d < MAX_DECIMALS; d++) {
    const scaled = value * 10 ** d;
    if (Math.abs(scaled - Math.round(scaled)) < 1e-6 * Math.max(1, Math.abs(scaled))) return d;
  }
  return MAX_DECIMALS;
}

export function pricePrecision(closes: number[]): number {
  let best = 0;
  for (const close of closes.slice(-SAMPLE)) {
    if (Number.isFinite(close)) best = Math.max(best, decimalsOf(close));
  }
  return best;
}

export function formatPrice(value: number, precision: number): string {
  return value.toLocaleString("ko-KR", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}
