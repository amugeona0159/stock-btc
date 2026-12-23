import type {
  Forecast,
  IndicatorSpec,
  PatternHit,
  ProviderInfo,
  Requested,
  SymbolNames,
} from "./types";

/**
 * 접속 토큰. 배포판은 공개 주소라 이게 없으면 서버가 401 을 준다.
 *
 * 집에서 개발할 때는 서버가 토큰을 안 걸어 두므로(`MARKET_LENS_TOKEN` 미설정)
 * 여기가 비어 있어도 그대로 돈다.
 */
const TOKEN_KEY = "market-lens-token";

function token(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";                       // 사파리 프라이빗에서 localStorage 가 막힌다
  }
}

export function setToken(value: string): void {
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* 못 저장해도 이번 세션은 돈다 */
  }
}

export function authHeaders(): Record<string, string> {
  const value = token();
  return value ? { Authorization: `Bearer ${value}` } : {};
}

/** 웹소켓은 **헤더를 못 붙인다.** 토큰을 쿼리로 실어야 한다. */
export function withToken(url: string): string {
  const value = token();
  if (!value) return url;
  return url + (url.includes("?") ? "&" : "?") + `token=${encodeURIComponent(value)}`;
}

/** 서버가 사람 말(`detail` 문자열)을 주면 그대로, 아니면 상태별 한 줄 — 「Internal Server Error」 같은
 *  영어 상태 글이나 검증 오류 목록(422 의 배열)을 화면에 그대로 내지 않는다(지시 10-3). */
async function fail(res: Response): Promise<never> {
  const detail = (await res.json().catch(() => null))?.detail;
  if (typeof detail === "string" && detail) throw new Error(detail);
  if (res.status === 401) throw new Error("이 서버는 접속 토큰이 있어야 열려요 — 서버를 띄운 사람에게 토큰을 받아 주세요");
  if (res.status === 403) throw new Error("이 PC 주소에서 연 화면만 받아요 — http://localhost:5173 으로 열어 주세요");
  if (res.status === 404) throw new Error("서버에 그 자료가 없어요 — 서버를 새로 띄운 뒤 다시 해 주세요");
  if (res.status === 422) throw new Error("보낸 값의 모양이 맞지 않아요 — 칸을 다시 확인해 주세요");
  throw new Error(`서버에서 처리하다 막혔어요(${res.status}) — 잠시 뒤 다시 해 보고, 계속되면 서버 창(uvicorn)의 오류를 확인해 주세요`);
}

/** 서버에 아예 못 닿으면 브라우저는 「Failed to fetch」(TypeError)만 준다 — 사람 말로 바꾼다. */
async function reach(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(path, init);
  } catch {
    throw new Error("서버에 닿지 않아요 — 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요");
  }
}

async function get<T>(path: string): Promise<T> {
  const res = await reach(path, { headers: authHeaders() });
  if (!res.ok) return fail(res);
  return res.json();
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await reach(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  });
  if (!res.ok) return fail(res);
  return res.json();
}

async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await reach(path, {
    method,
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) return fail(res);
  return res.json();
}

export const alerts = {
  list: () => get<import("./types").AlertsView>("/api/alerts"),
  create: (body: {
    provider: string; symbol: string; kind: string; price: number; note?: string;
  }) => post<import("./types").AlertRule>("/api/alerts", body),
  patch: (id: string, body: Record<string, unknown>) =>
    send<import("./types").AlertRule>(`/api/alerts/${id}`, "PATCH", body),
  remove: (id: string) => send<{ ok: boolean }>(`/api/alerts/${id}`, "DELETE"),
  read: (id: string) => post<{ ok: boolean }>(`/api/alerts/fired/${id}/read`, {}),
  archive: (id: string) => post<{ ok: boolean }>(`/api/alerts/fired/${id}/archive`, {}),
  fromRecommendation: (provider: string, days: number) =>
    post<{ made: import("./types").AlertRule[]; date?: string }>(
      `/api/alerts/from-recommendation?provider=${provider}&days=${days}`, {}),
  test: () => post<{ sent: number; subscriptions: number; push: boolean }>(
    "/api/alerts/test", {}),

  /** 기록. 알림함과 달리 **보관한 것도 기본으로 들어온다.** `days: 0` 이 전체다. */
  log: (query: { days: number; symbol?: string; kind?: string; archived?: boolean }) => {
    const params = new URLSearchParams({ days: String(query.days) });
    if (query.symbol) params.set("symbol", query.symbol);
    if (query.kind) params.set("kind", query.kind);
    if (query.archived === false) params.set("archived", "false");
    return get<import("./types").AlertLogView>(`/api/alerts/log?${params}`);
  },
  /** 보고 있는 기록의 뒷값만 물어본다. 느리고 실패도 하는 조회라 따로 부른다. */
  outcome: (ids: string[]) =>
    post<import("./types").AlertOutcomes>("/api/alerts/log/outcome", { ids }),
};

export const positions = {
  list: () => get<import("./types").PositionsView>("/api/positions"),
  open: (body: {
    provider: string; symbol: string; entry: number; shares: number;
    band?: [number, number] | null; expected?: number | null;
    days?: number | null; source?: string; note?: string;
  }) => post<{ position: import("./types").Position; warning: string }>(
    "/api/positions", body),
  /** 실제로 판 만큼 덜어낸다. 다 팔면 닫힌다. */
  sold: (id: string, body: { price: number; shares: number; reason?: string }) =>
    post<{ position: import("./types").Position }>(`/api/positions/${id}/sold`, body),
  /** 닿았는데 안 팔았다 — 손절선을 올려 다시 건다. */
  held: (id: string) =>
    post<{ position: import("./types").Position }>(`/api/positions/${id}/held`, {}),
  close: (id: string, reason = "manual") =>
    post<{ position: import("./types").Position }>(
      `/api/positions/${id}/close?reason=${reason}`, {}),
  retarget: (id: string, body: { stop?: number; targets?: unknown[] }) =>
    send<{ position: import("./types").Position }>(`/api/positions/${id}`, "PATCH", body),
  remove: (id: string) => send<{ ok: boolean }>(`/api/positions/${id}`, "DELETE"),
  /** 몇 주 살까 — 손절에 닿으면 계좌의 1% 를 잃는 수량. `price` 가 없으면 지금 시세. */
  size: (provider: string, symbol: string, capital: number, price?: number) =>
    get<import("./types").RiskSize>(
      `/api/positions/size?provider=${encodeURIComponent(provider)}&symbol=${encodeURIComponent(symbol)}` +
        `&capital=${capital}` + (price ? `&price=${price}` : "")),
  advice: (id: string, days = 1) =>
    get<import("./types").PositionAdvice>(`/api/positions/${id}/advice?days=${days}`),
};

export const api = {
  providers: () => get<{ providers: ProviderInfo[] }>("/api/providers"),

  /** 아침 추천이 이 종목을 1·2·3일 각각 어디에 뒀나. 「판단」이 "언제" 에 답하는 데 쓴다.
   *  `recommend.symbol` 과 같은 것을 가리킨다 — `App` 이 `api` 만 들고 있어 여기 둔다. */
  recommendSymbol: (provider: string, symbol: string) =>
    get<import("./say").SymbolPlan>(
      `/api/recommend/symbol?provider=${encodeURIComponent(provider)}`
      + `&symbol=${encodeURIComponent(symbol)}`),

  /**
   * 종목 기호 → 한글 이름. 부팅할 때 한 번만 받는다.
   *
   * **응답마다 이름을 실어 나르지 않는다.** 표는 서버(`screen/names.py`) 한 벌이고
   * 화면은 그걸 통째로 받아 찾아 쓴다. 열쇠가 `SOLUSDT` 처럼 **심볼 그대로**라
   * 거래쌍을 떼는 규칙을 이쪽에 또 만들 필요가 없다.
   */
  names: () => get<{ names: SymbolNames }>("/api/names"),

  /** 지표 목록·파라미터·수식이 전부 여기서 온다. 화면에 표를 다시 적지 않는다. */
  catalog: () =>
    get<{
      categories: Array<{ key: string; label: string }>;
      indicators: IndicatorSpec[];
      defaults: Requested[];
    }>("/api/indicators"),

  /** 그 시장의 전체 종목. 목록이 없는 시장도 200 으로 사유를 담아 온다. */
  symbols: (provider: string) =>
    get<import("./types").SymbolList>(
      `/api/symbols?provider=${encodeURIComponent(provider)}`),

  /** `provider` 를 안 주면 **전 시장을 한꺼번에** 찾는다. */
  search: (q: string, provider?: string) =>
    get<import("./types").SearchResult>(
      `/api/search?q=${encodeURIComponent(q)}` +
        (provider ? `&provider=${encodeURIComponent(provider)}` : ""),
    ),

  analyze: (body: {
    provider: string;
    symbol: string;
    timeframe: string;
    horizon: number;
    indicators: Requested[];
  }) =>
    post<{
      forecast: Forecast;
      patterns: PatternHit[];
      situation: import("./types").Situation;
    }>("/api/analyze", body),
};

export const research = {
  library: () => get<{ entries: import("./types").Evidence[] }>("/api/research"),
};

export const predict = {
  ask: (body: {
    provider: string;
    symbol: string;
    timeframe: string;
    question: string;
    window?: number;
    limit?: number;
    form?: import("./types").ScenarioForm | null;
    use_llm?: boolean;
  }) => post<import("./types").AskResult>("/api/ask", body),

  events: (body: {
    provider: string;
    symbol: string;
    timeframe: string;
    limit?: number;
    sources?: string[];
  }) =>
    post<{
      count: number;
      events: import("./types").EventMark[];
      sources: Record<string, { count: number; ok: boolean; error: string }>;
      available: string[];
    }>("/api/events", body),
};

export const learn = {
  models: () => get<{ models: import("./types").ModelInfo[] }>("/api/models"),

  /** 매일 도는 자동 학습이 남긴 기록. 서버는 읽기만 한다. */
  state: () => get<import("./types").LearningState>("/api/learning"),

  /** 자율 학습이 찾아낸 기권 규칙과 그 근거. */
  gate: () => get<import("./types").GateStatus>("/api/gate"),

  train: (body: {
    provider: string;
    symbol: string;
    timeframe: string;
    limit?: number;
    horizon?: number;
    window?: number;
    peers?: string[];
  }) => post<import("./types").TrainResult>("/api/train", body),

  predict: (body: { provider: string; symbol: string; timeframe: string }) =>
    post<import("./types").Learned>("/api/learned", body),
};

export const recommend = {
  /** 국내주식·해외주식·코인 셋을 한 번에. **화면이 시장을 고르지 않게 하려는 것이다** —
   *  차트가 BTC 에 서 있다고 코인 추천만 보이면 안 된다.
   *
   *  시장 하나만 묻는 `GET /api/recommend` 도 서버에 남아 있다(알림의
   *  `from-recommendation` 이 같은 함수를 쓴다). 화면에서는 안 부른다 —
   *  부르는 데가 없는 클라이언트 함수를 남겨 두면 다음 사람이 그게 쓰이는 길인 줄 안다. */
  groups: (days: number) =>
    get<{ days: number; groups: import("./types").RecommendGroup[] }>(
      `/api/recommend/groups?days=${days}`),

  /** 이 종목을 1·2·3일 각각 어떻게 봤나. 「판단」이 추천과 어긋나 보일 때 그게
   *  **지평이 다른 두 질문**이라는 걸 읽을 수 있게 하는 자료다. */
  symbol: (provider: string, symbol: string) =>
    get<import("./say").SymbolPlan>(
      `/api/recommend/symbol?provider=${encodeURIComponent(provider)}`
      + `&symbol=${encodeURIComponent(symbol)}`),
};

export const screen = {
  /** 오늘 관심있게 볼 종목. 순위는 "크게 움직일 순서"지 "오를 순서"가 아니다. */
  rank: (body: { provider: string; timeframe: string; horizon: number; limit?: number }) =>
    post<import("./types").ScreenResult>("/api/screen", body),

  status: () => get<{ available: boolean; updated: string | null;
                      providers: Record<string, number[]> }>("/api/screen/status"),
};

/** 공장 화면(`docs/FACTORY.md`). 게임 체결가는 서버가 정한다 — 값을 보내지 않는다. */
export const factory = {
  quotes: (items: Array<{ provider: string; symbol: string }>) =>
    get<{ quotes: import("./types").FactoryQuote[] }>(
      `/api/factory/quotes?items=${encodeURIComponent(
        items.map((i) => `${i.provider}:${i.symbol}`).join(","))}`),
  /** 살아있는 공장 — 라인마다 최근 1분봉에서 잰 '지금'(`factory/pulse.py`). */
  pulse: (items: Array<{ provider: string; symbol: string }>) =>
    get<{ pulse: import("./types").FactoryPulse[] }>(
      `/api/factory/pulse?items=${encodeURIComponent(
        items.map((i) => `${i.provider}:${i.symbol}`).join(","))}`),
  /** 창밖 날씨 — 종목마다 상장 시장 지수 + 지역 기본 지수(산 게 없어도 지도에 날씨). */
  outside: (items: Array<{ provider: string; symbol: string }>, markets: string[], indexes: string[] = []) =>
    get<import("./types").FactoryOutside>(
      `/api/factory/outside?items=${encodeURIComponent(items.map((i) => `${i.provider}:${i.symbol}`).join(","))}`
      + `&markets=${encodeURIComponent(markets.join(","))}`
      + (indexes.length ? `&indexes=${encodeURIComponent(indexes.join(","))}` : "")),
  /** 물류센터 바닥(`factory/floor.py`) — 레인마다 체결·호가 줄·상하한가·유의사항·가동, 시장마다 근무 단계. */
  floor: <T>(items: Array<{ provider: string; symbol: string }>, book = true) =>
    get<T>(`/api/factory/floor?items=${encodeURIComponent(items.map((i) => `${i.provider}:${i.symbol}`).join(","))}${book ? "" : "&book=false"}`),
  phase: <T>(markets: string[]) => get<T>(`/api/factory/phase?markets=${encodeURIComponent(markets.join(","))}`),
  /** 사무동 게시판(`factory/board.py`) — 레인마다 투자자별 순매수(국내), 환율(`fx`). */
  board: <T>(items: Array<{ provider: string; symbol: string }>, fx: boolean) =>
    get<T>(`/api/factory/board?items=${encodeURIComponent(items.map((i) => `${i.provider}:${i.symbol}`).join(","))}&fx=${fx}`),
  /** 앱 화면(`#app`)의 일봉 선 — 차트 화면과 같은 캔들 API. */
  candles: (provider: string, symbol: string, timeframe: string, limit: number) =>
    get<{ candles: import("./types").Candle[] }>(
      `/api/candles?provider=${encodeURIComponent(provider)}&symbol=${encodeURIComponent(symbol)}`
      + `&timeframe=${encodeURIComponent(timeframe)}&limit=${limit}`),
  /** 내 실제 토스 계좌(읽기만, `factory/account.py`) — 보유·시장별 손익·올해 배당·실현손익. 주문은 없다. */
  account: <T>() => get<T>("/api/factory/account"),
  /** 시장 소식(22단계, `factory/news.py`) — 거래대금 순위·업종 등락·시장 투자자별 매매대금·환율. */
  market: <T>() => get<T>("/api/factory/market"),
  /** 기업 행사(34단계, `factory/corp_events.py`) — DART 공시에서 증자·감자·액면분할·병합·회사분할·합병만, 하루 묵힘. 키가 없으면 available false. */
  corpEvents: (pairs: Array<{ provider: string; symbol: string }>) =>
    get<{ available: boolean; ready: boolean; events: Record<string, Array<{ kind: string; date: string; title: string; fix: boolean; withdrawn: boolean; url: string }>> }>(
      `/api/factory/corp-events?items=${encodeURIComponent(pairs.filter((p) => p.provider === "toss_kr").map((p) => `${p.provider}:${p.symbol}`).join(","))}`),
  /** 내 종목의 업종(23단계, `factory/sectors.py`) — 토스 섹터를 좁혀 찾고 하루 묵힌다. 다 찾기 전엔 있는 만큼. */
  sectors: (pairs: Array<{ provider: string; symbol: string }>) =>
    get<{ ready: boolean; sectors: Record<string, { name: string; change: number | null; amount?: number | null; cap?: number | null; currency?: string | null }> }>(
      `/api/factory/sectors?items=${encodeURIComponent(pairs.map((p) => `${p.provider}:${p.symbol}`).join(","))}`),
  /** 서킷브레이커 추정(31단계, `factory/breaker.py`) — 지수 기준선 + 체결 멈춤. 토스가 직접 주지 않아 늘 추정. 30초 묵힘. */
  breaker: () => get<{ breaker: Record<string, BreakerRow> }>("/api/factory/breaker"),
  /** 상장 상태(24단계, `factory/stockinfo.py` standing) — 거래정지·정리매매·상장폐지·상장 예정. 평소엔 null. */
  standing: (pairs: Array<{ provider: string; symbol: string }>) =>
    get<{ standing: Record<string, { kind: "suspended" | "delisted" | "liquidation" | "otc" | "scheduled"; delistDate: string | null; market?: string } | null> }>(
      `/api/factory/standing?items=${encodeURIComponent(pairs.map((p) => `${p.provider}:${p.symbol}`).join(","))}`),
  /** 돈 길(24단계, `factory/account.py` flows) — 결제 대기·최근 30일 입출금·최신 8건. 1분 묵힘. */
  flows: () => get<{ flows: FlowView | null }>("/api/factory/flows"),
  /** 호가 잔량(24단계, `factory/floor.py` books) — 5호가 잔량 합·1호가. 5초 묵힘, 게임 켜기와 따로. */
  book: (pairs: Array<{ provider: string; symbol: string }>) =>
    get<{ books: Record<string, BookView | null> }>(
      `/api/factory/book?items=${encodeURIComponent(pairs.map((p) => `${p.provider}:${p.symbol}`).join(","))}`),
  /** 라인 하나(22단계) — 팔 수 있는 수량 + 국내 종목 하루 단위 동향. 라인을 눌렀을 때만. */
  stock: <T>(provider: string, symbol: string) =>
    get<T>(`/api/factory/stock?provider=${encodeURIComponent(provider)}&symbol=${encodeURIComponent(symbol)}`),
  /** 실제 주문(27단계, `factory/order.py`) — 확인표(아무것도 안 보냄) → 확인(확인표 그대로 토스로). 이 PC 에서만. */
  order: {
    preview: (body: { provider: string; symbol: string; side: "buy" | "sell"; kind: string; quantity?: string; price?: string; amount?: string }) =>
      post<OrderSheet>("/api/factory/order/preview", body),
    modify: (body: { ref: string; kind: "limit" | "market"; price?: string; quantity?: string }) => post<OrderSheet>("/api/factory/order/modify", body),
    cancel: (ref: string) => post<OrderSheet>("/api/factory/order/cancel", { ref }),
    /** 조건주문(28단계) — 확인표만. 보내는 것은 같은 `confirm`. */
    conditional: {
      preview: (body: CondBody & { provider: string; symbol: string }) => post<OrderSheet>("/api/factory/order/conditional/preview", body),
      modify: (body: CondBody & { ref: string }) => post<OrderSheet>("/api/factory/order/conditional/modify", body),
      cancel: (ref: string) => post<OrderSheet>("/api/factory/order/conditional/cancel", { ref }),
    },
    confirm: (ticket: string, highValue: boolean) =>
      post<{ ok: boolean; message: string; ref?: string | null; code?: string }>("/api/factory/order/confirm", { ticket, highValue }),
  },
  visit: (provider: string, symbol: string) => post<unknown>("/api/factory/visit", { provider, symbol }),
  visits: () => get<{ visits: import("./types").FactoryVisit[] }>("/api/factory/visits"),
  journal: (provider: string, symbol: string) =>
    get<import("./types").FactoryJournal>(
      `/api/factory/journal?provider=${encodeURIComponent(provider)}&symbol=${encodeURIComponent(symbol)}`),
  replay: (provider: string, symbol: string) =>
    get<import("./types").FactoryReplay>(
      `/api/factory/replay?provider=${encodeURIComponent(provider)}&symbol=${encodeURIComponent(symbol)}`),
};

/** 호가 한 장 요약 — 잔량 합(5호가까지)·1호가·1호가부터 잔량. */
interface BookView {
  bid: number; ask: number;
  bidTop: { price: number; volume: number } | null; askTop: { price: number; volume: number } | null;
  bids: number[]; asks: number[]; spread: number | null;
  /** 층마다 가격(잔량과 같은 순서) — 옛 서버면 없다. */
  bidPx?: number[]; askPx?: number[];
}

/** 계좌를 드나든 돈·주식(24단계). */
interface FlowView {
  unsettled: Array<{ side: "buy" | "sell"; symbol: string | null; quantity: number | null; amount: number; currency: string; date: string | null }>;
  recent: Record<string, Record<string, number>>;
  last: Array<{ id: string; kind: string; dir: 1 | -1; amount: number; currency: string; symbol: string | null; quantity: number | null; at: string; fx?: number | null }>;
}

/** 첫 연결(25단계, `api/setup.py`) — 이 PC 에서만 받는다. 키는 서버가 `.env` 에 적고 화면으로 다시 내보내지 않는다. */
export interface SetupView {
  ok: boolean;
  /** keys(없음)·format(모양)·auth(토스가 거절)·ip(허용 IP 밖)·network(못 닿음)·no-account(주식 계좌 없음) */
  problem: "keys" | "format" | "auth" | "ip" | "network" | "no-account" | null;
  accounts: number; chosen: number | null;
}
export const setup = {
  status: () => get<SetupView>("/api/setup/status"),
  ip: () => get<{ ip: string | null }>("/api/setup/ip"),
  keys: (clientId: string, clientSecret: string) => post<SetupView>("/api/setup/keys", { clientId, clientSecret }),
  account: (index: number) => post<SetupView>("/api/setup/account", { index }),
  forget: () => send<SetupView>("/api/setup/keys", "DELETE"),
};

/** 주문 확인표(`factory/order.py` preview*) — `ticket` 이 있을 때만 확인할 수 있다. */
export interface CondLegBody { side: "buy" | "sell"; trigger: string; price?: string | null }
export interface CondBody { type: "SINGLE" | "OCO" | "OTO"; kind: "limit" | "market"; quantity: string; expire: string; first: CondLegBody; second?: CondLegBody | null }

export interface OrderSheet {
  ok: boolean; ticket?: string; ttl?: number; message?: string; highValue?: boolean;
  problems: string[]; notes: string[];
  /** 가상 토스(29단계)로 띄운 서버가 붙인다 — 단추 말도 「가상 토스에…」 로 바뀐다. */
  virtual?: boolean;
  summary?: {
    what: string; symbol: string; name: string; currency: "KRW" | "USD"; side?: "buy" | "sell"; kind?: string;
    /** 조건주문(28단계) — 종류 말·조건 문장들·만료일. 취소 확인표는 `conditional: true`. */
    type?: string; typeWord?: string; legs?: string[]; expire?: string; conditional?: boolean;
    quantity?: number | null; price?: number | null; amount?: number | null; last?: number | null; left?: number;
    before?: string; after?: string; tax?: string | null; phase?: string | null;
    estimate?: { price?: number | null; gross: number | null; fee?: number | null; feeRate?: number | null; total?: number | null; won: number | null };
    cash?: number | null; sellable?: number | null; limits?: { upper: number | null; lower: number | null };
  };
}

/** 서킷브레이커 추정 한 줄(`factory/breaker.py: judge`). state: none · crossed(기준선만 넘음, 거래는 돎) · halt(정지 추정) · closed(3단계, 그날 끝 추정). */
export interface BreakerRow {
  key: "KOSPI" | "KOSDAQ" | "SP500"; market: "kr" | "us"; state: "none" | "crossed" | "halt" | "closed"; level: number;
  change: number | null; quietMs?: number | null; late?: boolean; haltMin?: number | null; estimate: true;
}
