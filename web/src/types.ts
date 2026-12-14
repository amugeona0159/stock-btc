/** 서버가 내려주는 모양. 지표 목록을 여기 다시 적지 않는다 —
 *  화면의 지표 패널은 /api/indicators 가 준 카탈로그로 만들어진다. */

export type Direction = -1 | 0 | 1;

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closed: boolean;
}

export interface Point {
  time: number;
  /** 값이 없는 자리(warm-up·결측)는 `time` 만 온다 — lightweight-charts 의
   *  whitespace 다. 버리지 않고 보내야 보조 패널의 시간축 인덱스가 메인과 맞는다. */
  value?: number;
}

export type Draw =
  | "line" | "area" | "histogram" | "band" | "cloud" | "marker" | "level" | "step";

export interface OutputSpec {
  key: string;
  label: string;
  draw: Draw;
  pane: "price" | "own";
  color: string;
  pair: string | null;
  optional: boolean;
  offset: number;
  offsetParam: string | null;
}

export interface ParamSpec {
  key: string;
  label: string;
  default: number | string | boolean;
  kind: "int" | "float" | "choice" | "bool";
  min: number | null;
  max: number | null;
  step: number | null;
  choices: string[];
}

export interface IndicatorSpec {
  key: string;
  name: string;
  category: string;
  formula: string;
  pane: "price" | "own";
  source: string | null;
  params: ParamSpec[];
  outputs: OutputSpec[];
}

export interface SeriesOutput extends Omit<OutputSpec, "offset" | "offsetParam"> {
  data: Point[];
}

export interface IndicatorResult {
  id: string;
  key: string;
  name?: string;
  category?: string;
  pane?: "price" | "own";
  params?: Record<string, unknown>;
  formula?: string;
  outputs?: SeriesOutput[];
  error?: string;
}

export interface Reason {
  key: string;
  label: string;
  direction: Direction;
  strength: number;
  weight: number;
  text: string;
}

export interface Signal {
  direction: Direction;
  label: string;
  confidence: number;
  score: number;
  barTs: number | null;
  reasons: Reason[];
}

export interface StatForecast {
  available: boolean;
  reason?: string;
  horizon?: number;
  last?: number;
  mid?: number;
  bands?: Record<string, { low: number; high: number }>;
  atrBand?: { low: number; high: number; atr: number } | null;
  expectedMovePct?: number;
  targetTs?: number;
}

export interface MonteCarlo {
  available: boolean;
  reason?: string;
  probUp?: number;
  percentiles?: Record<string, number>;
}

export interface Forecast {
  horizon: number;
  timeframe: string;
  layers: {
    rule: { available: boolean; direction: Direction; label: string; confidence: number };
    stat: StatForecast;
    monteCarlo: MonteCarlo;
    ml: { available: boolean; reason?: string; direction?: number; confidence?: number };
  };
}

export interface PatternHit {
  key: string;
  label: string;
  direction: Direction;
  ts: number;
  bars_ago: number;
}

export interface ProviderInfo {
  key: string;
  name: string;
  market: string;
  timeframes: string[];
  requiresKey: boolean;
  realtime: boolean;
  note: string;
  available: boolean;
  reason: string;
  defaultSymbols: string[];
  /** 전체 종목 목록을 줄 수 있나. false 면 '검색만 되는 시장'이다. */
  listsSymbols: boolean;
}

export interface Requested {
  key: string;
  params: Record<string, unknown>;
}

// --- 예측·이벤트·근거 -------------------------------------------------------

export interface PathPoint {
  time: number;
  value: number;
}

export interface AnalogPath {
  id: string;
  source: string;
  ts: number;
  distance: number;
  weight: number;
  outcome: number;
  windowStartTs: number;
  windowEndTs: number;
  points: PathPoint[];
}

export interface Projection {
  available: boolean;
  reason?: string;
  horizon?: number;
  last?: number;
  lastTs?: number;
  targetTs?: number;
  sampleCount: number;
  paths: AnalogPath[];
  bands: Record<string, PathPoint[]>;
  median?: number;
  expectedMovePct?: number;
  probUp?: number;
  diagnostics: {
    coverage: number | null;
    nominalCoverage: number;
    widenFactor: number;
    distanceMin: number;
    distanceMedian: number;
    distanceMax: number;
    reliable: boolean;
  };
  citations?: Evidence[];
}

export interface EventMark {
  id: string;
  ts: number;
  kind: string;
  kindLabel: string;
  title: string;
  source: string;
  sourceLabel: string;
  scope: string;
  severity: number;
  scheduled: boolean;
  url: string;
  tags: string[];
  note: string;
}

export interface EventStudy {
  available: boolean;
  reason?: string;
  label?: string;
  count?: number;
  before?: number;
  after?: number;
  offsets?: number[];
  meanCar?: number[];
  medianCar?: number[];
  carLow?: number[];
  carHigh?: number[];
  tStat?: number[];
  finalCarPct?: number;
  finalTStat?: number;
  hitRate?: number;
  significant?: boolean;
  overlapping?: boolean;
  events?: Array<EventMark & { carPct: number; immediatePct: number }>;
}

export interface Source {
  title: string;
  authors: string;
  year: number;
  venue: string;
  url: string;
}

export interface Evidence {
  key: string;
  field: string;
  fieldLabel: string;
  claim: string;
  effect: string;
  limits: string;
  confidence: "strong" | "moderate" | "weak" | "contested";
  confidenceLabel: string;
  usedBy: string[];
  sources: Source[];
}

export interface ScenarioForm {
  horizon_hours: number;
  horizon_text: string;
  event_kinds: string[];
  event_tags: string[];
  require_volatility: number | null;
  require_trend: number | null;
  emphasis: string[];
  context_weight: number;
  direction_hint: number | null;
  interpretation: string;
}

export interface ScenarioView {
  question: string;
  timeframe: string;
  horizon: number;
  horizonHours: number;
  horizonText: string;
  eventKinds: string[];
  eventTags: string[];
  requireVolatility: number | null;
  requireVolatilityLabel: string | null;
  requireTrend: number | null;
  requireTrendLabel: string | null;
  emphasis: string[];
  contextWeight: number;
  directionHint: number | null;
  interpretation: string;
  parsedBy: "rule" | "llm" | "form";
  notes: string[];
}

export interface Situation {
  available: boolean;
  calendar?: { iso: string; text: string };
  regime?: {
    volatility: number;
    volatilityLabel: string;
    trend: number;
    trendLabel: string;
    volPercentile: number;
    adx: number | null;
  };
}

export interface AskResult {
  scenario: ScenarioView;
  situation: Situation;
  projection: Projection;
  eventStudy: EventStudy;
  eventPath: PathPoint[] | null;
  matchedEvents: EventMark[];
  answer: string;
  citations: Evidence[];
  eventSources: Record<string, { count: number; ok: boolean; error: string }>;
}

// --- 학습층 ---------------------------------------------------------------

export interface TrainReport {
  rows: number;
  symbols: string[];
  horizon: number;
  window: number;
  horizons: number[];
  folds: number;
  /** 모델 단독이 변동성 기준선 대비. */
  skill: Record<string, number>;
  /** 기준선과 섞은 결과가 변동성 기준선 대비. 실제로 쓰는 건 이쪽이다. */
  blendSkill: Record<string, number>;
  /** 변동성 기준선이 단순 기준선 대비. 변동성 스케일링만으로 여기까지 간다. */
  volSkill: Record<string, number>;
  /** 지평별로 모델을 얼마나 섞는지. */
  weights: Record<string, number>;
  coverage: Record<string, number>;
  directionAccuracy: number | null;
  directionBaseline: number | null;
  importance: Array<{ feature: string; score: number }>;
  learnedSomething: boolean;
  verdict: string;
  citations: Evidence[];
}

export interface Learned {
  /** 학습이 '이 조건에서는 틀린다'고 잰 자리. 방향을 말하지 않는다. */
  abstain?: boolean;
  abstainReason?: string;
  available: boolean;
  reason?: string;
  model?: string;
  source?: "blend" | "volatility-baseline";
  sourceLabel?: string;
  weight?: number;
  horizon?: number;
  last?: number;
  atrPct?: number;
  bands?: Record<string, PathPoint[]>;
  median?: number;
  expectedMovePct?: number;
  probUp?: number;
  direction?: number;
  directionConfidence?: number;
  directionBeatsBaseline?: boolean;
  report?: TrainReport;
  verdict?: string;
}

export interface ModelInfo {
  name: string;
  horizon: number;
  rows: number;
  symbols: string[];
  learnedSomething: boolean;
  skill: number | null;
}

export interface TrainResult {
  model: string;
  report: TrainReport;
  skipped: Array<{ symbol: string; reason: string }>;
  /** 이 봉·지평에서 학습이 통한 적이 있는지에 대한 사전 안내. */
  note: string | null;
}

/** `scripts/daily.py` 가 매일 남기는 기록. `GET /api/learning`. */
export interface Champion {
  target: string;
  config: { horizon: number; window: number; neighbours: number; folds: number; peer_count: number };
  skill: number | null;
  learned: boolean;
  rows: number;
  symbols: string[];
  updated: string;
  /** 이 대상에 지금까지 시험한 횟수. 클수록 '이겼다'를 덜 믿어야 한다. */
  trials: number;
  promotions: number;
}

export interface LearningTrial {
  at: string;
  target: string;
  championSkill: number;
  challengerSkill: number | null;
  change: string;
  promoted: boolean;
  trials: number;
}

export interface LearningState {
  available: boolean;
  updated: string | null;
  promoteMargin: number | null;
  tracked: number;
  learned: number;
  trials: number;
  promotions: number;
  champions: Champion[];
  recent: LearningTrial[];
  note: string;
}

/** 오늘의 추천. `POST /api/screen`. */
export interface ScreenItem {
  symbol: string;
  move: number | null;
  direction: number | null;
  why: Array<{ factor: string; label: string; z: number }>;
  last: number | null;
}

export interface ScreenQuality {
  factors: number;
  meanIc: number;
  /** 점수 상위 묶음 평균 − 하위 묶음 평균. 수수료 전. */
  topMinusBottomPct: number | null;
  buckets: number[] | null;
  used: Array<{ factor: string; label: string; ic: number }>;
}

export interface ScreenResult {
  available: boolean;
  reason?: string;
  horizon?: number;
  sortedBy?: "move" | "direction";
  family?: string;
  quality?: { move: ScreenQuality; direction: ScreenQuality };
  items: ScreenItem[];
  breadth?: number;
  note?: string;
  provider?: string;
  timeframe?: string;
  measuredAt?: string | null;
  /** 안 잰 시장일 때, 재 둔 시장 목록. 화면이 그리로 넘어갈 수 있게. */
  measuredProviders?: string[];
  measuredTimeframe?: string;
  skipped?: Array<{ symbol: string; reason: string }>;
}

/** 종목 한 벌. 목록과 검색이 같은 모양을 쓴다. */
export interface SymbolItem {
  symbol: string;
  label: string;
  name: string;
  market: string;
  kind: string;
  /** 검색 결과에만 붙는다. */
  provider?: string;
  providerName?: string;
  /** 같은 종목을 주는 다른 시장. 한 줄로 접은 뒤 여기 남긴다. */
  also?: string[];
}

export interface SymbolList {
  provider: string;
  listed: boolean;
  count: number;
  items: SymbolItem[];
  reason: string;
}

export interface SearchResult {
  q: string;
  groups: Array<{ provider: string; name: string; market: string; items: SymbolItem[] }>;
  /** 왜 빠졌는지. 조용히 빠지면 "그 시장엔 없다"고 잘못 배우게 된다. */
  sources: Record<string, { ok: boolean; count: number; error: string }>;
}

/** 기권 규칙과 그 근거. `GET /api/gate`. */
export interface GateStatus {
  available: boolean;
  label: string | null;
  holdout: { withoutRule: number; withRule: number; n: number;
             coverage: number } | null;
  /** 최종 구간을 몇 번 열어 봤나. 볼수록 그 숫자가 닳는다. */
  holdoutLooks: number | null;
  trials: number | null;
  updated: string | null;
}

/** 오늘 아침의 매수 추천. 07:30 에 얼린 것을 읽을 뿐이다.
 *  화면은 `GET /api/recommend/groups` 로 세 묶음을 한 번에 받는다. */
/**
 * 종목 기호 → 한글 이름. 열쇠는 `SOLUSDT`·`KRW-SOL`·`005930` 처럼 **심볼 그대로**다.
 * 표에 없는 심볼은 이름이 없는 것이고, 그때 화면은 티커를 그대로 쓴다 —
 * **이름을 지어내지 않는다.**
 */
export type SymbolNames = Record<string, { name: string; ticker: string }>;

export interface RecommendItem {
  symbol: string;
  last: number | null;
  /** 한글 이름(솔라나). 표에 없는 코인이면 없다 — 지어내지 않는다. */
  name?: string | null;
  /** 거래쌍을 뗀 코인 기호(SOL). 주식이면 심볼 그대로다. */
  ticker?: string | null;
  /**
   * 원화 실거래가. **환산가가 아니라 업비트 원화 마켓의 실제 종가**다 —
   * 환율을 곱한 값은 김치 프리미엄만큼 어긋나 그 값에 살 수가 없다.
   * 주식이거나 옛 파일이면 없다.
   */
  krw?: { symbol: string; last: number; ts: number } | null;
  /** 그 지평의 기대 수익률(%). 예측 분포의 중앙값이지 평균이 아니다. */
  expected: number | null;
  /** 80% 구간 [아래, 위] (%). */
  band: [number, number] | null;
  probUp: number | null;
  confidence: "low" | "mid" | "high" | null;
  source: string | null;
  abstain: boolean | null;
}

export interface RecommendRecord {
  n: number;
  enough: boolean;
  buyPct?: number;
  universePct?: number;
  /** 추천 − 후보 평균. **이게 실력이다.** */
  edgePct?: number;
  winRate?: number;
  bandHit?: number;
  lastScored?: string;
}

/**
 * 되돌려 본 성적. **실전(`RecommendRecord`)과 다른 숫자다** — 섞으면 "과거에
 * 맞았나" 가 못 믿는 값이 된다. 과거 아침에 서서 같은 추천을 뽑고 지평이 지난 뒤
 * 실제와 맞춘 것이라 미리 채워지지만, 대신 origin 을 고를 수 있고 몇 번이든 다시
 * 돌릴 수 있다.
 *
 * **읽을 값은 `holdout` 이다.** 규칙 튜닝에 안 쓴 마지막 구간이라, 튜닝 구간에서
 * 잰 값과 달리 자기 답을 보고 만든 성적이 아니다.
 */
export interface RecommendBackfill {
  n: number;
  buyPct?: number;
  universePct?: number;
  edgePct?: number;
  winRate?: number;
  bandHit?: number;
  holdout?: Omit<RecommendBackfill, "holdout" | "from" | "to" | "model" | "staleRows">;
  from?: string;
  to?: string;
  /** 설정이 바뀌어 안 센 판. 섞으면 옛 모델과 새 모델 성적이 한 숫자가 된다. */
  staleRows?: number;
  /** 어느 모델이 낸 추천인지. 설정이 바뀌면 옛 줄과 새 줄을 섞으면 안 된다. */
  model?: string | null;
}

/**
 * 한 묶음 = 국내주식 · 해외주식 · 코인 하나. 시장 이름(바이낸스·토스)이 아니라
 * **사람이 사는 단위**로 읽는다 — 어느 거래소를 거치는지는 그다음 문제다.
 *
 * 빠진 묶음도 자리를 지키고 `reason` 을 들고 온다. 없는 것을 안 보여주면
 * "국내주식은 살 게 없다"로 잘못 읽힌다.
 */
export interface RecommendGroup extends Recommend {
  key: "kr" | "us" | "coin";
  label: string;
}

export interface Recommend {
  available: boolean;
  reason?: string;
  providers?: string[];
  provider?: string;
  days?: number;
  date?: string;
  generatedAt?: string;
  basedOn?: string;
  /** 마지막 확정봉이 어제가 아니면 0보다 크다 — 장이 쉰 날. */
  staleBars?: number;
  buy: RecommendItem[];
  avoid: RecommendItem[];
  /** 모델을 하나도 안 썼다 — 그때 순위는 사실상 변동성 순서다. */
  degenerate?: boolean;
  allNegative?: boolean;
  learned?: boolean;
  skill?: number | null;
  modelStale?: boolean;
  candidates?: number;
  record?: RecommendRecord;
  backfill?: RecommendBackfill;
  measured?: { directionHit?: number; bandHit?: number; n?: number; directionN?: number };
  skipped?: Array<{ symbol: string; reason: string }>;
}


// --- 알림 -----------------------------------------------------------------

/** 걸어 둔 규칙. `kind` 가 **어느 쪽에서 닿는지**를 정한다. */
export interface AlertRule {
  id: string;
  provider: string;
  symbol: string;
  /** buy_below·stop_below 는 내려와서 닿을 때, sell_above·target_above 는 올라가서. */
  kind: "buy_below" | "sell_above" | "stop_below" | "target_above";
  price: number;
  note: string;
  source: "manual" | "recommend";
  active: boolean;
  /** 한 번 나가면 여기 시각이 박힌다. 다시 켜려면 사람이 되살려야 한다(폭주 방지). */
  fired_at: string | null;
  created_at: string;
  band: [number, number] | null;
  days: number | null;
  /** 서버가 붙여 주는 한글 이름. 표에 없으면 티커 그대로. */
  label: string;
}

/** 실제로 나간 알림 한 건. **지우지 않고** 보관 표시만 한다. */
export interface AlertFired {
  id: string;
  ruleId?: string;
  provider?: string;
  symbol?: string;
  kind?: string;
  price?: number;
  setPrice?: number;
  title: string;
  body: string;
  at: string;
  read: boolean;
  archived: boolean;
  batch?: boolean;
}

export interface AlertsView {
  rules: AlertRule[];
  fired: AlertFired[];
  /** 지금이 조용한 시간인가. 손절 말고는 모아 뒀다 아침에 나간다. */
  quiet: boolean;
  push: { available: boolean; publicKey: string };
}

export interface AlertLogSummary {
  /** 지금 걸러진 목록의 건수. */
  total: number;
  /** 파일에 남아 있는 전체 건수. 필터가 뭘 숨겼는지 말하려면 둘 다 필요하다. */
  stored: number;
  unread: number;
  archived: number;
  kinds: Record<string, number>;
  symbols: Array<{ symbol: string; label: string; count: number }>;
  first: string | null;
  last: string | null;
}

export interface AlertLogView {
  entries: AlertFired[];
  summary: AlertLogSummary;
}

/** 알림 뒤의 값 하나. **맞았다는 판정이 아니라 변화율이다.** */
export interface AlertOutcomePoint {
  at: string;
  price: number;
  changePct: number;
}

export interface AlertOutcome {
  /** 알림이 나갈 때 닿은 값. 설정값이 아니라 시장에 실제로 있던 값이다. */
  base: number;
  /** 며칠 뒤(일봉 기준) → 그때 종가. 주식은 거래일로 세어진다. */
  after: Record<string, AlertOutcomePoint>;
  latest: AlertOutcomePoint | null;
}

export interface AlertOutcomes {
  outcomes: Record<string, AlertOutcome>;
  /** `provider:symbol` → 왜 못 쟀는지. 뒷값이 없어도 기록은 떠 있어야 한다. */
  failed: Record<string, string>;
  horizons: number[];
}

/** 목표 하나. 닿았는지(`hitAt`)와 사람이 정했는지(`settledAt`)는 다른 일이다. */
export interface PositionTarget {
  price: number;
  portion: number;
  label: string;
  ruleId: string | null;
  hitAt: string | null;
  settledAt: string | null;
  filledShares: number;
  filledPrice: number | null;
}

export interface PositionEvent {
  at: string;
  kind: string;
  text: string;
  price?: number;
  shares?: number;
  gain?: number;
}

/** 들고 있는 것 하나. **통화는 그 시장이 정한다** — 환율로 환산하지 않는다. */
export interface Position {
  id: string;
  provider: string;
  symbol: string;
  label: string;
  currency: "KRW" | "USD" | "JPY";
  entry: number;
  shares: number;
  sharesLeft: number;
  openedAt: string;
  note: string;
  source: string;
  band: [number, number] | null;
  days: number | null;
  stop: number;
  stopHitAt: string | null;
  targets: PositionTarget[];
  realized: number;
  /** 지금 값. **못 받았으면 null** — 옛 값으로 채우지 않는다. */
  price: number | null;
  unrealized: number | null;
  cost: number;
  status: "open" | "closed";
  closedAt: string | null;
  closeReason: string | null;
  pending: Array<{ price: number; hitAt: string; label?: string; kind?: string }>;
  events: PositionEvent[];
}

export interface PositionRecord {
  n: number;
  wins?: number;
  winRate?: number;
  byCurrency: Record<string, { n: number; realized: number; avgPct: number | null }>;
  reasons: Record<string, number>;
}

export interface PositionsView {
  positions: Position[];
  record: PositionRecord;
  /** 결정이 밀린 판 수. 이 화면의 할 일이다. */
  waiting: number;
}

export interface PositionAdvice {
  reason: string;
  why: string;
  rest: string;
  restWhy: string;
  reentry: {
    price: number;
    last: number | null;
    band: [number, number] | null;
    expected: number | null;
    days: number | null;
    how: string;
  } | null;
  note: string | null;
}

/** 공장 라인 하나의 시세. 못 받았으면 `error` 만 있다 — 라인을 지우지 않는다. */
/** `!` 하나 — 일어난 일만 적는다(명령하지 않는다). */
export interface PulseEvent {
  at: number; kind: "volume" | "move" | "chart" | "alert"; source: string; title: string; note: string;
}
/** 라인 하나의 '지금'(`factory/pulse.py`). 장이 닫혔으면 workers 0. */
export interface FactoryPulse {
  provider: string; symbol: string;
  open: boolean; nextOpen: number | null;
  /** 평일인데 쉬는 날(토스 장 운영 정보). */
  holiday?: boolean;
  workers: number; level: number;
  /** 최근 15분 거래량 ÷ 평소. 못 쟀으면 null. */
  rvol: number | null;
  /** 사는 쪽 몫(0~1) — **추정**(봉 안 종가 위치). */
  buyShare: number | null;
  flow: "in" | "out" | "even";
  estimate: boolean;
  change15: number | null; change60: number | null;
  alarm: boolean;
  minutes: number[];
  events: PulseEvent[];
  error: string | null;
}

/** 지난 장 다시 보기의 1분 한 칸(`pulse.replay`). 규칙은 살아있는 공장과 같다. */
export interface ReplayFrame {
  at: number; price: number; workers: number; flow: "in" | "out" | "even";
  change15: number | null; alarm: boolean; rvol: number | null;
}
/** 견학 도감 한 줄 — 큰 공장으로 구경한 종목. 개수 목표·보상이 없다. */
export interface FactoryVisit {
  provider: string; symbol: string; first: string; last: string; name: string | null; ticker: string; journalDays: number;
}
/** 공장 일지 한 장(`factory/journal.py`) — 다시 보기 프레임을 모은 것. 보상이 아니다. */
export interface JournalPage {
  day: string | null; session: "session" | "recent" | null; from: number; to: number; minutes: number;
  avgWorkers: number; busiest: { at: number; workers: number };
  inMinutes: number; outMinutes: number; evenMinutes: number; alarms: number; change: number | null;
  buckets: Array<{ at: number; workers: number }>;
}
/** 창밖 날씨 — 상장 시장 지수의 오늘 변동(`factory/outside.py`). */
export interface OutsideIndex {
  key: string; name: string; symbol: string; change: number | null;
  weather: "sun" | "cloud" | "rain" | null; error?: string;
  /** 시세는 토스로만. 미국은 토스에 지수가 없어 지수 ETF(QQQ·SPY)로 대신 본다 — 그 ETF 심볼. */
  source?: "toss"; proxy?: string | null;
  /** 마지막 일봉의 현지 날짜 · 그게 오늘인가 · 지금 장이 열려 있나 — 닫힌 날엔 '지난 장 날씨' 라고 밝힌다. */
  day?: string | null; isToday?: boolean; open?: boolean;
  /** 지수 수준(마지막 종가, 장중이면 진행 중 값)과 최근 일봉 종가들 — 공장 전광판이 그린다. */
  last?: number | null; closes?: number[];
}
export interface FactoryOutside {
  items: Record<string, { index: string | null; guessed: boolean }>;
  indexes: Record<string, OutsideIndex>;
  defaults: Record<string, string>;
}
/** 남겨 둔 일지를 한 주(월요일 시작)로 더한 것. 일지가 없는 날은 비워 둔다. */
export interface JournalWeek {
  week: string; days: number; minutes: number; avgWorkers: number;
  busiestDay: { day: string; avgWorkers: number };
  inMinutes: number; outMinutes: number; evenMinutes: number; alarms: number;
  /** 하루 일지의 장 안 변화를 이어 곱한 값 — 밤사이 틈은 빠져 있다. */
  change: number | null; intradayOnly: boolean;
  daily: Array<{ day: string; avgWorkers: number; change: number | null }>;
}
export interface FactoryJournal { latest: JournalPage | null; done: boolean; past: JournalPage[]; weeks?: JournalWeek[] }
export interface FactoryReplay {
  provider: string; symbol: string; frames: ReplayFrame[]; from: number | null; to: number | null;
  /** session = 주식의 마지막 정규장 하루, recent = 24시간 시장의 최근 6시간 */
  session: "session" | "recent" | null;
}

export interface FactoryQuote {
  provider: string;
  symbol: string;
  market: string | null;
  currency: "KRW" | "USD" | "JPY";
  name: string | null;
  ticker: string;
  price?: number;
  prevClose?: number;
  spark?: number[];
  error?: string;
  /** 정규장이 지금 열려 있나(코인은 늘 true). 닫혀 있으면 게임 체결이 거절된다. */
  marketOpen?: boolean;
  /** 닫혀 있으면 다음 개장(ms). */
  nextOpen?: number | null;
  /** 평일인데 쉬는 날 · 장 판정의 출처(toss = 장 운영 정보, weekdays = 주말만 아는 계산). */
  holiday?: boolean; marketSource?: "toss" | "weekdays" | "always";
}

export interface GameTrade {
  at: string;
  side: "buy" | "sell" | "decor";
  provider: string;
  symbol: string;
  shares: number;
  price: number;
  fee: number;
  currency: "KRW" | "USD" | "JPY";
  gain: number | null;
}

export interface ShopItem {
  id: string; name: string; price: number; grade: number; where: string; owned: boolean;
}

/** 공장 등급과 통화별 성장. **공식은 서버 한 곳**(`factory/game.py: standing`). */
export interface GameStanding {
  byCurrency: Record<string, { held: number; decor: number; growth: number }>;
  growth: number;
  grade: number;
  step: number;
  /** 최고 등급. 화면의 등급 막대가 여기서 멈춘다. */
  max: number;
}

export interface BuildItem {
  id: string; region: string; level: number; name: string; price: number; grade: number;
  currency: "KRW" | "USD" | "JPY"; owned: boolean;
}

export interface GameWallet {
  standing: GameStanding;
  shop: ShopItem[];
  shopCurrency: "KRW" | "USD" | "JPY";
  decor: string[];
  /** 세계 지도의 지역(`game.REGIONS`). `market` 이 null 이면 준비 중. */
  regions: Array<{ id: string; name: string; market: string | null; building: string; currency: string;
    /** 새로 살 수 없는 시장이라 문을 닫아 둔 지역(지금은 도쿄 — 토스 기준을 먼저 완성). */
    paused?: boolean;
                   level: number }>;
  /** 지역 건물(`game.BUILDS`). 그 지역 통화로 짓는다. 타임머신에서는 빈 목록. */
  builds: BuildItem[];
  cash: Record<string, number>;
  startCash: Record<string, number>;
  fee: number;
  tradable: string[];
  started: string;
  holdings: Array<{
    provider: string; symbol: string; currency: "KRW" | "USD" | "JPY"; market: string | null;
    name: string | null; ticker: string; shares: number; avg: number;
  }>;
  log: GameTrade[];
  /** 서버가 남기는 기록 수 상한. 그보다 오래된 체결은 지워진다. */
  logLimit?: number;
  /** 방치형(`factory/idle.py`): 들고 있는 동안 만든 부품 — 돈이 아니다. 타임머신 판에는 없다. */
  parts?: number;
  store?: { level: number; hours: number; next: { cost: number; hours: number } | null };
  /** 부품 상점 — 보이는 것만 바뀐다(등급·현금과 무관). */
  perks?: Array<{ id: string; name: string; cost: number; where: string; owned: boolean }>;
}

/** 라인 하나가 자리 비운 사이 만든 것(`POST /api/factory/settle`). */
export interface SettleLine {
  provider: string; symbol: string; name: string | null; ticker: string; market: string | null;
  parts?: number; minutes?: number; inMinutes?: number; outMinutes?: number; change?: number | null;
  busiest?: { at: number; workers: number; rvol: number } | null;
  share?: number; from?: number; to?: number; dropped?: number; error?: string;
}
export interface SettleReport { gained: number; lines: SettleLine[]; capHours: number; wallet: GameWallet }

/** 타임머신 주문 — 다음 봉 시가에 체결될 때까지 기다린다. */
export interface TimeOrder {
  placed: string; provider: string; symbol: string; side: "buy" | "sell"; shares: number;
  name: string | null; ticker: string;
}

/** 타임머신 판(`factory/timemachine.py`). 게임 지갑과 같은 모양에 시계가 붙는다. */
export interface TimeWallet extends GameWallet {
  active: true;
  origin: string;
  clock: string;
  minClock: string;
  maxClock: string;
  pending: TimeOrder[];
  /** 기다리는 사기 주문이 묶은 현금(통화별, 그날 종가로 어림). */
  reserved: Record<string, number>;
  /** 성적표 — 통화마다 "출발 다음 날 시가에 지수를 사서 들고만 있었으면". 못 받으면 null. */
  benchmark: Record<string, { name: string; growth: number | null }>;
}
/** 지난 여행 한 줄(`timemachine.summary`). 지우지 않는 기록이다. */
export interface TimeTrip {
  origin: string; clock: string; days: number; ended: string; trades: number;
  byCurrency: Record<string, { growth: number; benchmark: number | null; name: string | null }>;
}
export type TimeState = TimeWallet | { active: false; minClock: string; maxClock: string; history: TimeTrip[] };
export type TimeFill = GameTrade & { refused?: string };

/** 위험 기준 수량(`positions/plan.py: risk_size`). */
export interface RiskSize {
  price: number;
  atrPct: number;
  capital: number;
  currency: "KRW" | "USD" | "JPY";
  /** 1주 단위로 사는 시장인가(주식). 코인만 false. */
  whole?: boolean;
  shares: number;
  risk: number;
  loss: number;
  stop: number;
  stopPct: number;
  capped: boolean;
}
