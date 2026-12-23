/**
 * 숫자를 말로 옮기는 **한 곳**.
 *
 * 이 도구를 쓰는 사람이 분위수·적중률·skill 을 공부했을 이유가 없다. 화면이
 * `+0.17% · −3.7%~+4.3% · 오를 확률 52%` 만 내놓으면, 읽는 사람은 그게 좋다는
 * 뜻인지 나쁘다는 뜻인지 알 수가 없다. **의사가 환자에게 말하듯** 먼저 문장으로
 * 말하고, 숫자는 `숫자 보기` 로 접어 둔다.
 *
 * ## 규칙 셋
 *
 * 1. **문구를 화면마다 적지 않는다.** 같은 상황이 추천에서 "거의 안 움직인다",
 *    판단에서 "잠잠하다" 로 읽히면 두 화면이 다른 말을 하는 것처럼 보인다.
 *    여기가 한 벌이고 화면들은 가져다 쓴다.
 * 2. **숫자를 지우지 않는다.** 접을 뿐이다. "믿지 마세요" 만 적고 근거를 감추면
 *    읽는 사람이 얼마나 안 믿어야 하는지 모른다 — 그건 더 나쁜 화면이다.
 * 3. **명령형을 쓰지 않는다.** "사세요" 가 아니라 "이렇게 보입니다" 다. 방향
 *    적중이 동전던지기를 겨우 넘는 모델로 명령을 하면 그 사실을 숨기는 화면이 된다.
 *    `alerts` 가 같은 규칙을 지키고 `test_alerts.py` 가 금지어를 잡는다.
 */

/** 비율을 `열에 여덟` 로. 퍼센트를 안 읽는 사람에게는 이쪽이 훨씬 빨리 들어온다. */
function outOfTen(ratio: number | null | undefined): string | null {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return null;
  const n = Math.round(ratio * 10);
  const words = ["한 번도 못", "열에 하나", "열에 둘", "열에 셋", "열에 넷", "열에 다섯",
                 "열에 여섯", "열에 일곱", "열에 여덟", "열에 아홉", "거의 다"];
  return words[Math.max(0, Math.min(10, n))];
}

/**
 * 얼마나 움직일까. **이 도구가 실제로 맞히는 쪽**이라 제일 앞에 온다.
 *
 * `confidence` 는 그날 그 시장 안에서 `move_atr` 을 3분위로 가른 라벨이다 —
 * 화면에서 지어낸 문턱이 아니라 서버가 잰 것이다.
 */
export function moveWords(confidence?: string | null, band?: [number, number] | null): string {
  // 「±」도 오른다로 읽혀 「오르든 내리든」으로 풀었다(지시 16 5초 점검).
  // 「흔들림」이라 말한다 — 「크게 움직일 것 같아요 (±4.9%)」가 오른다는 말로 읽혔다(2026-12-23 물어볼것 14).
  const word = confidence === "high" ? "흔들림이 평소보다 클"
    : confidence === "low" ? "거의 안 흔들릴"
    : "평소만큼 흔들릴";
  // **얼마나인지 같이 적는다.** "크게" 만으로는 3% 인지 30% 인지 알 수 없다.
  // 밴드 반폭이 "대개 이만큼" 이다.
  const half = band && band.length === 2 ? (band[1] - band[0]) / 2 : null;
  const size = half !== null && Number.isFinite(half) ? ` (오르든 내리든 대개 ${half.toFixed(1)}% 안쪽)` : "";
  return `${word} 것 같아요${size}`;
}

/** 추천 줄의 한마디(지시 25-2 — 줄마다 두 줄이라 셋이 한 화면에 안 들어왔다). 누르면 `moveWords` 문장이 펼쳐진다.
 *  「±」는 오른다로 읽혀(지시 16) 쓰지 않는다. */
export function moveShort(confidence?: string | null, band?: [number, number] | null): string {
  const word = confidence === "high" ? "흔들림 큼" : confidence === "low" ? "잠잠" : "평소만큼";
  const half = band && band.length === 2 ? (band[1] - band[0]) / 2 : null;
  return half !== null && Number.isFinite(half) ? `${word} · 대개 ${half.toFixed(1)}% 안` : word;
}

/** 어느 쪽으로. **이 도구가 약한 쪽**이라 늘 뒤에 오고 단정하지 않는다.
 *  확률도 같이 적는다 — "기울었다" 만으로는 얼마나 기울었는지 알 수 없다. */
export function directionWords(probUp?: number | null): string {
  if (probUp === null || probUp === undefined || !Number.isFinite(probUp)) {
    return "오를지 내릴지는 숫자가 없어 적지 않았어요";
  }
  const size = ` (오를 확률 ${Math.round(probUp * 100)}%)`;
  if (probUp >= 0.58) return `오르는 쪽으로 기울었어요${size}`;
  if (probUp >= 0.53) return `오르는 쪽으로 조금 기울었어요${size}`;
  if (probUp <= 0.42) return `내리는 쪽으로 기울었어요${size}`;
  if (probUp <= 0.47) return `내리는 쪽으로 조금 기울었어요${size}`;
  return `오를지 내릴지는 반반에 가까워요${size}`;
}

/**
 * 이 묶음 전체에 대한 한 문장. **줄마다 되풀이하지 않으려고 여기 모았다.**
 *
 * 예전에 이 말을 행마다 적었더니 여섯 줄이 "후보들이 거의 붙어 있습니다. 오를지
 * 내릴지는 반반에 가깝습니다." 로 똑같아졌다. 그러면 정작 줄마다 다른 것(얼마나
 * 움직일까)이 안 읽힌다. **묶음 공통은 위에 한 번, 줄에는 그 종목만의 것.**
 *
 * `spread` 는 1위와 꼴찌의 기대 차이(%p), `probs` 는 후보들의 오를 확률이다.
 */
export function groupWords(spread: number | null, probs: (number | null | undefined)[], top?: string | null): string {
  const tight = spread !== null && Number.isFinite(spread) && spread < 1.0;
  const sure = probs.filter((p): p is number =>
    p !== null && p !== undefined && Number.isFinite(p) && (p >= 0.55 || p <= 0.45));
  // **첫 줄은 오늘 할 일로**(2026-12-23 물어볼것 14 — 「순위 차이는 크지 않아요… 반반이에요」로는 사라는 건지 말라는 건지 몰랐다).
  // 같은 결과를 알아듣게 말할 뿐 — 순위·숫자는 그대로 아래에 있다(숨기지 않기).
  const rank = tight
    ? "오늘은 뚜렷하게 앞선 종목이 없어요 — 순위 차이가 작아 아래 순서는 참고만 하세요"
    : top ? `${top}${josaIGa(top)} 가장 앞서요 — 다른 종목과 기대 수익 차이가 제법 있어요`
    : "후보들 사이에 기대 차이가 제법 있어요";
  const way = sure.length === 0
    ? "오를지 내릴지는 어느 쪽으로도 기울지 않았어요"
    // 말을 낮춘다(지시 18-4, docs/NUMBERS.md): 지난 추천 5,634건을 맞춰 보니 오를 확률 53~58% 라고 본 날 실제로 오른 건 48.4%,
    // 47~53% 는 41.4% — 순서는 맞지만 「기울었다」고 할 만큼 갈리지 않았다.
    : `${sure.length}종목이 한쪽으로 조금 기울었지만, 지난 기록에서 이 정도 기울기는 반반과 거의 같았어요`;
  return `${rank}. ${way}.`;
}

/** 사지 말 것 목록의 뜻. **목록 위에 한 번만** 적는다. 공매도 신호로 읽히면 안 된다. */
export const avoidWords = "이 묶음에서 기대가 제일 낮았던 셋이에요. 내린다는 뜻이 아니라 꼴찌라는 뜻이에요.";

/**
 * 되돌려 본 성적을 한 문장으로.
 *
 * `edge` 는 추천 셋의 평균에서 후보 전체 평균을 뺀 값이다. **0 과 견주지 않는다** —
 * 시장이 다 오른 날 추천도 올랐다는 건 아무 말도 아니기 때문이다.
 */
export function edgeWords(edge?: number | null): string {
  if (edge === null || edge === undefined || !Number.isFinite(edge)) {
    return "아직 잴 만큼 쌓이지 않았어요";
  }
  // **짧게 끝낸다.** "판이 적다" 같은 단서는 묶음마다 같은 말이라 목록 밑에 한 번만
  // 쓴다 — 줄마다 붙이면 세 줄이 통째로 같아져 정작 다른 부분이 안 읽힌다.
  if (edge > 0.3) return "후보 종목을 모두 똑같이 산 것보다 나았어요";
  if (edge < -0.3) return "후보 종목을 모두 똑같이 산 것보다 못했어요";
  return "후보 종목을 모두 똑같이 산 것과 별 차이가 없었어요";
}

/** 판이 모자랄 때 붙이는 단서. **목록 밑에 한 번만.** */
export function fewHandsWords(hands: (number | null | undefined)[]): string | null {
  const most = Math.max(0, ...hands.map((n) => n ?? 0));
  return most < 30 ? "아직 판이 적어 어느 쪽으로도 단정할 수는 없어요." : null;
}

/** 밴드가 얼마나 맞았나. 이 도구가 잘하는 쪽이라 성적표에서 살려 준다. */
export function bandWords(hit?: number | null): string | null {
  const words = outOfTen(hit);
  if (!words) return null;
  return `"이 범위 안에서 움직인다" 는 ${words} 맞혔어요`;
}

/**
 * 종합 판단의 신뢰도를 말로. **여기가 제일 헷갈리는 자리다.**
 *
 * `signals/engine.py` 의 주석 그대로 — 관망일 때의 신뢰도는 "관망이라는 판단"의
 * 신뢰도가 아니라 **쏠림의 크기**다. 그래서 `관망 · 신뢰도 5%` 는 "관망을 5%만
 * 확신한다" 가 아니라 "규칙들이 거의 완전히 상쇄됐다" 는 뜻인데, 숫자로만 내놓으면
 * 정반대로 읽힌다. 실제로 그렇게 읽혔다.
 */
export function verdictWords(direction: number, confidence: number): string {
  // 쏠림의 크기를 같이 적는다. 다만 **말이 먼저** 와야 한다 — 숫자만 있으면
  // `관망 · 5%` 가 "관망을 5%만 확신한다" 로 정반대로 읽힌다.
  // 「쏠림·문턱」만 적으면 처음 쓰는 사람이 못 읽었다(남은것 32) — 숫자 칸·NUMBERS 와 같은 낱말 「쏠림」은 두고 문턱은 풀어 쓴다.
  // 두 숫자가 어떻게 이어지는지까지 말한다 — 「82% 와 24%」만 두면 관계를 못 읽었다(남은것 32 다시 본 셋).
  const pct = Math.round(confidence * 100);
  const side0 = direction > 0 ? "매수" : "매도";
  const size = direction === 0
    ? ` (규칙 쏠림 ${pct}% — 24%에 못 미쳐 관망이에요)`
    : ` (규칙 쏠림 ${pct}% — 24%를 넘어 ${side0} 쪽으로 봤어요)`;
  if (direction === 0) {
    return (confidence < 0.2
      ? "규칙 신호가 서로 엇갈려 매수·매도 어느 쪽도 아니에요"
      : "한쪽으로 기울긴 했지만 판단을 내릴 만큼은 아니었어요") + size;
  }
  const side = direction > 0 ? "사는" : "파는";
  const strength = confidence >= 0.7 ? `규칙 대부분이 ${side} 쪽 신호예요`
    : confidence >= 0.4 ? `규칙 다수가 ${side} 쪽 신호예요`
    : `${side} 쪽이 조금 우세했지만 아슬아슬했어요`;
  return strength + size;
}

/** 아침 추천이 이 종목을 지평별로 어디에 뒀나. `GET /api/recommend/symbol` 이 준다. */
export interface SymbolPlan {
  available: boolean;
  date?: string;
  name?: string | null;
  days?: Record<string, {
    expected: number | null; band: [number, number] | null;
    probUp: number | null; confidence: string | null;
    side: "buy" | "avoid" | "mid";
  }>;
}

const SIDE: Record<string, string> = { buy: "기대가 높은 셋", avoid: "기대가 낮은 셋", mid: "중간" };

/**
 * **"언제" 에 답한다.** 추천과 판단이 어긋나 보이는 가장 흔한 이유가 지평이다.
 *
 * 아침 추천은 일봉으로 1·2·3일을 **각각** 봤고 그 답이 서로 다를 수 있다 —
 * 실제로 삼성바이오로직스가 하루 뒤에는 `사라`, 이틀 뒤에는 `사지 말 것` 이었다.
 * 그걸 안 보여 주면 "추천은 사라는데 판단은 팔라네" 로만 읽힌다.
 *
 * **여기서 사라고 하지 않는다.** 며칠 뒤를 어떻게 봤는지를 적을 뿐이다 — 방향
 * 적중이 반반을 겨우 넘는 모델로 시점을 찍어 주면 그 사실을 숨기는 화면이 된다.
 */
export function whenWords(plan?: SymbolPlan | null): string[] {
  if (!plan?.available || !plan.days) return [];
  const rows = Object.entries(plan.days)
    .map(([key, v]) => ({ day: Number(key), ...v }))
    .filter((r) => Number.isFinite(r.day))
    .sort((a, b) => a.day - b.day);
  if (rows.length === 0) return [];

  const out = [
    `아침 추천은 이 종목을 ${rows.map((r) => `${r.day}일 뒤 ${SIDE[r.side] ?? "중간"}`).join(", ")}에 뒀어요.`,
  ];

  const sides = new Set(rows.map((r) => r.side));
  const buys = rows.filter((r) => r.side === "buy");

  if (buys.length > 0 && sides.size > 1) {
    // **`살 만한 셋` 에 든 날만 그렇게 부른다.** 셋 다 아닌데 "제일 좋게 봤다" 고
    // 쓰면 없던 매수 신호가 생긴다.
    out.push(
      `**며칠을 보느냐에 따라 답이 달라요.** ${buys.map((r) => `${r.day}일 뒤`).join("·")}로 볼 때만 ` +
      "기대가 높은 셋에 들었어요 — 어느 쪽을 따를지는 얼마나 보유할 생각인지에 달렸어요.",
    );
  } else if (sides.size > 1) {
    out.push(
      "**며칠을 보느냐에 따라 답이 달라요.** 다만 1·2·3일 어느 기준으로도 기대가 높은 셋에는 " +
      "들지 않았어요.",
    );
  } else if (rows.every((r) => r.side === "buy")) {
    out.push("1·2·3일 어느 기준으로 봐도 기대가 높은 셋에 들었어요.");
  } else if (rows.every((r) => r.side === "avoid")) {
    out.push("1·2·3일 어느 쪽으로 봐도 그 묶음에서 기대가 낮은 쪽이었어요.");
  }
  return out;
}

/**
 * 이 도구를 얼마나 믿을 것인가 — 한 문장.
 *
 * **숫자를 여기 박지 않는다.** `api/recommend.py: measured()` 가 학습 실행에서
 * 읽어 넘긴 값을 받아 말로 옮길 뿐이다. 박아 두면 학습이 다시 돌 때 화면만 옛말을 한다.
 */
export function trustWords(measured?: { directionHit?: number; bandHit?: number }): string | null {
  if (!measured) return null;
  const band = outOfTen(measured.bandHit);
  const way = measured.directionHit;
  if (!band || way === undefined) return null;
  const direction = way >= 0.6 ? "제법 맞히고"
    : way >= 0.53 ? "반반을 조금 넘는 정도고"
    : "반반에 가깝고";
  return `이 도구는 "얼마나 움직일까" 를 ${band} 맞혀요. "오를까 내릴까" 는 ${direction}, 그래서 폭을 먼저 읽는 게 맞아요.`;
}

// --- 보유 · 알림 · 기록 ---------------------------------------------------

/**
 * 들고 있는 판 하나를 한 문장으로.
 *
 * **손익 숫자는 접지 않는다.** 거기선 숫자가 곧 답이다 — "얼마 벌었나" 를 말로
 * 바꾸면 오히려 못 읽는다. 말이 필요한 건 **"그래서 지금 어디쯤인가"** 쪽이라,
 * 손절선·목표까지 얼마나 남았는지를 문장으로 붙인다.
 */
export function roomWords(price: number | null, entry: number,
                          stop: number, targets: { price: number; settledAt?: string | null }[]): string | null {
  if (price === null || !Number.isFinite(price) || price <= 0) return null;
  // 어미를 떼고 모았다가 마지막에 한 번만 붙인다. 통째로 이어 붙이면
  // "…밑돌고 있습니다, 다음 목표까지…" 처럼 문장이 두 번 끝난다.
  const clauses: string[] = [];
  if (stop > 0) {
    const away = (price / stop - 1) * 100;
    clauses.push(away >= 0
      ? `손절선까지 ${away.toFixed(1)}% 남았`
      : `손절선을 ${Math.abs(away).toFixed(1)}% 밑돌고 있`);
  }
  const next = targets.find((tg) => !tg.settledAt && tg.price > price);
  if (next) clauses.push(`다음 목표까지 ${((next.price / price - 1) * 100).toFixed(1)}% 남았`);
  else if (targets.length && targets.every((tg) => tg.settledAt)) clauses.push("목표는 다 정리했");
  if (clauses.length === 0) return null;
  const side = price >= entry ? "매수가보다 위" : "매수가보다 아래";
  return `${side}에 있고, ${clauses.join("고, ")}어요.`;
}

/** 장부의 성적. **추천의 성적이 아니라 내가 실제로 사고판 결과다.** */
export function ledgerWords(n: number, wins: number): string {
  if (n === 0) return "아직 매도 완료한 종목이 없어요. 다 팔고 나면 여기에 손익이 쌓여요.";
  const rest = n - wins;
  if (wins === n) return `매도 완료 ${n}건 모두 이익이었어요.`;
  if (wins === 0) return `매도 완료 ${n}건 모두 손실이었어요.`;
  return `매도 완료 ${n}건 가운데 ${wins}건이 이익, ${rest}건이 손실이었어요.`;
}

/**
 * 알림 규칙의 밴드 줄. **이 값이 어디서 나왔는지**를 말한다.
 *
 * `3일 안에 −5.5% ~ +5.6% 안에 있을 확률 80%` 만 적혀 있으면, 그게 이 알림값과
 * 무슨 상관인지 알 수가 없다. 알림값은 그 밴드 끝에서 잡은 것이다.
 */
export function ruleBandWords(days: number, band: [number, number]): string {
  const half = ((band[1] - band[0]) / 2).toFixed(1);
  return `이 값은 ${days}일 예상 변동 폭(대개 ±${half}%)의 끝으로 잡았어요`;
}

/**
 * 알림이 나간 뒤 값이 어디로 갔나 — 한 마디.
 *
 * **점수를 매기지 않는다.** `buy_below` 는 뒤가 오르면 반갑고 `target_above` 는
 * 이미 닿아서 나간 알림이라, 한 잣대로 더하면 없는 성적이 생긴다(`followup.py`).
 * 그래서 "잘했다/못했다" 가 아니라 **움직인 방향**만 적는다.
 */
export function afterWords(points: number[]): string | null {
  const seen = points.filter((v) => Number.isFinite(v));
  if (seen.length === 0) return null;
  const last = seen[seen.length - 1];
  if (Math.abs(last) < 1) return "그 뒤로는 거의 제자리였어요";
  const rising = seen.length > 1 && seen[seen.length - 1] > seen[0];
  if (last > 0) return rising ? "그 뒤로 계속 올랐어요" : "그 뒤로 올랐다가 힘이 빠졌어요";
  return rising ? "내렸다가 돌아오는 중이에요" : "그 뒤로 계속 내렸어요";
}

// --- 예측 (유사구간) -----------------------------------------------------

/**
 * 유사구간 예측을 한 문단으로.
 *
 * 이 예측은 "지금과 비슷했던 과거를 찾아 그때 이후를 본다" 하나다. 그래서 **사례가
 * 몇 건이고 얼마나 비슷했나**가 답의 무게를 정한다 — 사례 셋짜리 60%와 스물짜리
 * 60%는 다른 말이다(`analog/projection.py: diagnostics.reliable`).
 *
 * **답을 되풀이하지 않는다.** 위의 「답」 카드가 이미 "그래서 어떻게 갔나" 를 말하므로
 * 여기는 **"그 답을 얼마나 믿을 만한가"** 만 맡는다 — 몇 건이고 얼마나 닮았나.
 */
export function analogWords(count: number, distance: number,
                            reliable?: boolean): string[] {
  const many = count >= 20 ? "제법 많아요" : count >= 10 ? "그럭저럭 돼요" : "적어요";
  // 거리는 z-정규화한 창끼리의 DTW 거리다. 작을수록 모양이 닮았다.
  const close = distance < 0.2 ? "지금과 거의 판박이였어요"
    : distance < 0.4 ? "지금과 제법 닮았어요"
    : distance < 0.7 ? "지금과 어느 정도만 닮았어요"
    : "지금과 그리 닮지 않았어요";
  const out = [`비슷했던 자리를 ${count}건 찾았어요 — 이 정도면 ${many}. 그중 가장 가까운 자리는 ${close}.`];

  // **믿을 자리인지 먼저 말한다.** 이 도구가 제일 조심해야 하는 자리다 —
  // 사례 셋짜리 60%와 스물짜리 60%는 다른 말이다.
  out.push(reliable
    ? "사례가 충분히 모였고 서로 비슷해서, 위 답의 **폭**은 믿을 만해요."
    : "**다만 사례가 적거나 서로 흩어져 있어요.** 폭이 실제를 못 담고 있을 수 있으니 방향보다 폭을 보는 데만 쓰는 게 맞아요.");
  return out;
}

/** 밴드가 실제로 얼마나 맞았나(사례 하나를 빼고 만든 밴드가 그 사례를 덮었나). */
export function coverageWords(coverage: number | null, target: number,
                              widen: number): string | null {
  if (coverage === null || !Number.isFinite(coverage)) return null;
  const hit = outOfTen(coverage);
  const goal = Math.round(target * 100);
  const wide = widen > 1.01 ? ` 모자란 만큼 폭을 ${widen.toFixed(2)}배로 넓혔어요.` : "";
  return `지난 사례로 시험하니 실제 값이 예상 폭 안에 든 비율이 ${hit}이었어요 (목표 ${goal}%).${wide}`;
}

/**
 * 이벤트 스터디를 말로. **`t 값 2.01 유의` 를 그대로 내보내지 않는다.**
 *
 * 그 표시가 뜻하는 것은 "우연으로 보기 어렵다" 이고, 아닐 때는 "우연일 수도 있다" 다.
 * t값을 모르면 못 읽고, 알면 굳이 문장으로 안 읽는다 — 뜻을 풀고 숫자는 남긴다.
 *
 * `overlapping` 이면 그 판정 자체를 믿으면 안 된다. 사건 창이 겹치면 사건들이 독립이
 * 아니라서 t 값이 실제보다 커진다.
 */
export function eventStudyWords(count: number, after: number, carPct: number | null,
                                significant: boolean, hitRate: number | null,
                                overlapping: boolean): string[] {
  const car = carPct ?? 0;
  const where = Math.abs(car) < 0.3 ? "평소와 별로 다르지 않았어요"
    : car > 0 ? `평소 움직임보다 ${car.toFixed(1)}%p 높았어요`
    : `평소 움직임보다 ${Math.abs(car).toFixed(1)}%p 낮았어요`;
  const out = [`같은 종류의 사건이 과거에 ${count}건 있었고, 그 뒤 ${after}봉 동안 ${where}.`];

  if (overlapping) {
    // **겹치면 판정을 믿을 수 없다.** 유의/유의하지 않음보다 이 말이 먼저다.
    out.push("**다만 사건 뒤 살펴본 기간이 서로 겹쳐요.** 그러면 사건들이 서로 독립이 아니어서 " +
             "이 차이가 실제보다 커 보여요 — 우연인지 아닌지는 판단하지 않는 게 맞아요.");
  } else {
    out.push(significant
      ? "우연으로 보기는 어려운 차이예요."
      : "다만 우연히 그렇게 보일 수도 있는 정도라, 이것만으로는 말하기 어려워요.");
  }
  const hit = outOfTen(hitRate);
  if (hit) out.push(`방향은 ${hit} 같은 쪽이었어요.`);
  return out;
}

/** 몇 주 살까. **손절이 먼저, 수량이 나중** — 문장 순서도 그렇게 쓴다. */
export function sizeWords(size: { shares: number; risk: number; loss: number; stopPct: number;
                                   capped: boolean; currency: "KRW" | "USD" | "JPY"; whole?: boolean }): string {
  const money = size.currency === "KRW" ? `₩${Math.round(size.loss).toLocaleString("ko-KR")}`
    : size.currency === "JPY" ? `¥${Math.round(size.loss).toLocaleString("ko-KR")}`
    : `$${size.loss.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  // 주식은 정수 주로(버튼이 넣는 수와 같은 말을 하게). 1주도 안 되면 그 사실을 그대로 쓴다.
  const shares = size.whole && size.shares >= 1 || size.shares >= 10
    ? Math.floor(size.shares).toLocaleString("ko-KR")
    : (Math.floor(size.shares * 1e4) / 1e4).toString();
  const head = `손절(${size.stopPct.toFixed(1)}%)에서 팔면 계좌의 약 ${(size.risk * 100).toFixed(0)}%(${money})를 잃는 수량은 ${shares}주예요. 값이 갑자기 크게 떨어지면 더 잃을 수 있어요.`;
  return size.capped ? `${head} 이 종목은 움직임이 작아 계산한 수량이 계좌 전체를 넘어서, 계좌 전체로 살 수 있는 만큼으로 줄였어요.` : head;
}

/** 봉 이름을 말로 — 「1m」 이 앱 기간 단추 「1달」 처럼 읽혔다(2026-12-23 물어볼것 13-②). 모르는 이름은 그대로. */
const TF_WORD: Record<string, string> = {
  "1m": "1분", "3m": "3분", "5m": "5분", "15m": "15분", "30m": "30분",
  "1h": "1시간", "2h": "2시간", "4h": "4시간", "6h": "6시간", "12h": "12시간",
  "1d": "1일", "1w": "1주", "1M": "1달",
};
/** 「10봉」을 시간으로(남은것 32 — 「봉」을 모르는 사람이 둘). 일봉은 거래일로 센다(주식은 장 쉬는 날이 빠진다). */
export function barsWord(n: number, tf: string | undefined): string {
  const m = tf?.match(/^(\d+)([mhdwM])$/);
  if (!m) return `${n}봉`;
  const k = Number(m[1]) * n, u = m[2];
  if (u === "m") return k % 60 === 0 ? `${k / 60}시간` : `${k}분`;
  if (u === "h") return k % 24 === 0 && k >= 48 ? `${k}시간(${k / 24}일)` : `${k}시간`;
  if (u === "d") return `${k}거래일`;
  return u === "w" ? `${k}주` : `${k}달`;
}

export function tfWord(tf: string | undefined): string {
  return tf ? TF_WORD[tf] ?? tf : "";
}

/** 이름 뒤 「이/가」 — 받침이 있으면 「이」. 한글이 아닌 끝(영문·숫자)은 「가」로 둔다. */
function josaIGa(word: string): string {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return "가";
  return (c - 0xac00) % 28 ? "이" : "가";
}

/**
 * 추천 날짜가 오늘이 아니면 그 사실을 말한다(지시 19-3 「긴 시간 뒤」). 화면을 밤새 켜 두면
 * 어제 추천이 「오늘의 기대 순위」로 남아 있었다. `date` 는 추천을 뽑은 날(이 PC 의 날짜), `now` 는 지금.
 * 오늘 것이면 `null`(덧붙일 말 없음).
 */
export function dayWords(date: string | null | undefined, now: Date): string | null {
  if (!date) return null;
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (date === ymd(now)) return null;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  const [, m, d] = date.split("-");
  const md = `${Number(m)}/${Number(d)}`;
  return date === ymd(y)
    ? `어제(${md}) 추천이에요 — 오늘 추천은 아직 안 나왔어요`
    : `${md} 추천이에요 — 그 뒤로 새 추천이 없어요`;
}
