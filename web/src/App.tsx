import { useCallback, useEffect, useMemo, useState, Suspense, lazy, useRef } from "react";

import { api, factory, learn, predict, research } from "./api";
import { AskPanel } from "./components/AskPanel";
import { ChartStack } from "./components/Chart";
import { LearnPanel } from "./components/LearnPanel";
import {
  ForecastCard,
  FormulaCard,
  IndicatorPicker,
  PatternCard,
  ResearchTabs,
  SignalCard,
  SituationCard,
} from "./components/Panels";
import { AlertLog } from "./components/AlertLog";
import { AlertsPanel } from "./components/AlertsPanel";
import { PositionsPanel } from "./components/PositionsPanel";
import { RECOMMEND_TIMEFRAME, ScreenPanel } from "./components/ScreenPanel";
import { SymbolPicker } from "./components/SymbolPicker";
import type { SymbolPlan } from "./say";
import { tfWord } from "./say";
import { useLive } from "./useLive";
// 공장(Phaser)은 열 때만 불러온다(지시 14-1).
const SoloFactory = lazy(() => import("./factory/SoloFactory"));
import { formatPrice, pricePrecision } from "./price";
import type {
  AskResult,
  EventMark,
  Evidence,
  Forecast,
  IndicatorSpec,
  PatternHit,
  ProviderInfo,
  Learned,
  Requested,
  ScenarioForm,
  Situation,
  SymbolNames,
} from "./types";

const HORIZON = 10;
// 실시간 구독이 받아오는 봉 수. 사건 조회도 같은 길이를 쓴다.
const CHART_BARS = 600;

type Tab = "signal" | "predict" | "screen" | "hold" | "alerts" | "log" | "learn"
  | "indicators" | "research";

// **되는 것부터 보이게 둔다.** 이 도구가 실제로 잘하는 건 "얼마나 움직일까"(밴드
// 적중 82.2%, 추천의 변동 점수)지 "어느 쪽으로 갈까"(방향 55%)가 아니다.
// 8시간 · 27,664판으로 잰 결과다 — docs/STUDY.md.
const TABS: Array<{ key: Tab; label: string; hint: string }> = [
  { key: "screen", label: "추천", hint: "오늘 아침에 뽑은 국내·해외·코인 종목 순위" },
  // 들고 있는 것이 추천 바로 뒤다. 추천에서 사고 여기서 따라가는 순서 그대로.
  { key: "hold", label: "보유", hint: "산 종목을 적어 두고 손절가·목표가까지 따라가기" },
  // 알림은 폰에서 제일 자주 여는 화면이라 앞에 둔다.
  { key: "alerts", label: "알림", hint: "정해 둔 값에 닿으면 오는 알림" },
  { key: "predict", label: "질문하기", hint: "지금과 비슷했던 과거 구간으로 앞으로의 움직임을 물어요" },
  { key: "research", label: "뉴스·자료", hint: "이 구간의 뉴스·일정과 이 도구가 기대는 연구 자료" },
  // ↓ 여기부터는 「더 보기」 안(지시 17-1 — 처음 쓰는 사람 셋이 모두 이 넷을 「뭘 하는지 모르겠다」고 했다).
  //   기록은 알림함에서 보관한 것을 다시 찾는 곳이라 알림 화면 안에도 길이 있다.
  { key: "log", label: "기록", hint: "지금까지 온 알림 기록" },
  { key: "learn", label: "예측 적중률", hint: "학습 모델의 예측 범위와 지금까지 얼마나 맞았는지" },
  { key: "signal", label: "판단", hint: "차트 지표들의 투표와 앞으로 움직일 폭" },
  { key: "indicators", label: "지표", hint: "차트에 얹을 보조지표 고르기" },
];
/** 늘 보이는 탭. 나머지는 「더 보기」를 눌러야 보인다 — 지우지 않고 접는다. */
// 머리줄에 늘 펴 두는 봉 — 나머지는 「더」 뒤로(지시 17, 남은것 9).
const MAIN_TFS: readonly string[] = ["15m", "1h", "4h", "1d"];
const MAIN_TABS: readonly Tab[] = ["screen", "hold", "alerts", "predict", "research"];

export default function App() {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  // 머리줄 「내 토스 계좌 · 보유 N종목」(지시 8-1). 금액은 싣지 않는다 — 화면 그림(screenshots/)이 커밋된다.
  // 못 읽어도 가상인지는 안다(서버가 실패에도 `virtual` 을 붙인다) — 빈 값을 「실제 토스 계좌」로 그리지 않는다(지시 17-5:
  // 열쇠가 틀린 가상 토스에서 머리줄이 「실제 토스 계좌」라고 했다).
  const [acct, setAcct] = useState<{ virtual: boolean; n: number; ok: boolean; reason?: string } | null>(null);
  useEffect(() => {
    factory.account<{ available?: boolean; virtual?: boolean; items?: unknown[]; reason?: string }>()
      .then((a) => setAcct({ virtual: !!a.virtual, n: a.items?.length ?? 0, ok: !!a.available, reason: a.reason }))
      .catch(() => {});
  }, []);
  const [catalog, setCatalog] = useState<IndicatorSpec[]>([]);
  const [categories, setCategories] = useState<Array<{ key: string; label: string }>>([]);
  const [selected, setSelected] = useState<Requested[]>([]);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  // 종목 기호 → 한글 이름. 부팅에 한 번 받아 두고 화면 곳곳에서 찾아 쓴다.
  const [symbolNames, setSymbolNames] = useState<SymbolNames>({});
  /** 아침 추천이 이 종목을 1·2·3일 각각 어디에 뒀나. 「판단」이 "언제" 에 답하는 데 쓴다.
   *  얼린 파일 한 줄을 읽는 것뿐이라 실패해도 화면이 막힐 이유가 없다. */
  const [plan, setPlan] = useState<SymbolPlan | null>(null);

  // 첫 종목은 삼성전자 일봉(2026-12-23 사장님, 물어볼것 8) — BTC 1시간봉으로 열면 처음 쓰는 사람이 셋 다
  // 「코인 차트 프로그램」으로 읽었다. 아침 추천도 일봉이라 추천과 판단의 봉이 처음부터 같다.
  // 토스 키가 없으면(다른 사람 PC) 아래 적재에서 바이낸스 BTC 로 내려간다 — 키가 없어도 앱은 뜬다.
  const [provider, setProvider] = useState("toss_kr");
  const [symbol, setSymbol] = useState("005930");
  const [timeframe, setTimeframe] = useState("1d");
  // 차트 칸을 무엇으로 볼까 — 차트 / 이 종목 공장. 미니는 차트 위 구석에 띄우는 작은 공장(켜 둔 채 방치).
  // 차트는 바꿔도 **끄지 않는다**(숨길 뿐) — 돌아올 때 실시간 연결·확대 상태가 그대로다.
  const [screen, setScreen] = useState<"chart" | "factory">(() =>
    localStorage.getItem("chart.screen") === "factory" ? "factory" : "chart");
  const [mini, setMini] = useState(() => localStorage.getItem("chart.mini") === "1");
  useEffect(() => { localStorage.setItem("chart.screen", screen); }, [screen]);
  useEffect(() => { localStorage.setItem("chart.mini", mini ? "1" : "0"); }, [mini]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("screen");
  const [moreTabs, setMoreTabs] = useState(false);
  const [moreTf, setMoreTf] = useState(false);
  const [viewMenu, setViewMenu] = useState(false);
  const [menuLeft, setMenuLeft] = useState(false);
  useEffect(() => {
    if (!viewMenu) return;
    const close = (e: MouseEvent) => { if (!(e.target as Element).closest?.(".view-more")) setViewMenu(false); };
    // Esc 로도 닫고 단추로 손을 돌려준다(지시 26-5 — 키보드로 열면 닫을 길이 없었다).
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setViewMenu(false); document.querySelector<HTMLButtonElement>(".view-more > button")?.focus(); } };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [viewMenu]);

  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [patterns, setPatterns] = useState<PatternHit[]>([]);
  const [situation, setSituation] = useState<Situation | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const [ask, setAsk] = useState<AskResult | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const [learned, setLearned] = useState<Learned | null>(null);
  const [training, setTraining] = useState(false);
  const [trainError, setTrainError] = useState<string | null>(null);
  const [trainNote, setTrainNote] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<Array<{ symbol: string; reason: string }>>([]);

  const [events, setEvents] = useState<EventMark[]>([]);
  const [eventSources, setEventSources] = useState<
    Record<string, { count: number; ok: boolean; error: string }>
  >({});
  const [showEvents, setShowEvents] = useState(true);

  useEffect(() => {
    // 서버가 꺼진 채 화면을 열면 여기서 한 번 실패하고 끝나, 서버를 켜도 차트가 「대기」로 남았다(지시 27-2).
    // 실시간 연결(useLive)처럼 4초마다 다시 묻고, 받으면 고장 글을 지운다.
    let stop = false;
    let timer: number | undefined;
    const boot = () => Promise.all([api.providers(), api.catalog(), research.library(), api.names()])
      .then(([p, c, r, n]) => {
        if (stop) return;
        setBootError(null);
        setProviders(p.providers);
        // 실시간·분석은 catalog 가 온 뒤에야 켜진다(useLive enabled) — 같은 묶음에서 바꾸면 못 쓰는 시장으로 한 번도 묻지 않는다.
        if (!p.providers.find((x) => x.key === "toss_kr")?.available) {
          setProvider("binance");
          setSymbol("BTCUSDT");
          setTimeframe("1h");
        }
        setCatalog(c.indicators);
        setCategories(c.categories);
        setSelected(c.defaults);
        setEvidence(r.entries);
        setSymbolNames(n.names);
      })
      .catch((err) => {
        if (stop) return;
        setBootError(String(err.message ?? err));
        timer = window.setTimeout(boot, 4000);
      });
    boot();
    return () => { stop = true; window.clearTimeout(timer); };
  }, []);

  const current = providers.find((p) => p.key === provider);
  const timeframes = current?.timeframes ?? ["1m", "5m", "15m", "1h", "4h", "1d"];

  const live = useLive({
    provider,
    symbol,
    timeframe,
    indicators: selected,
    enabled: catalog.length > 0,
  });

  const lastClosedTs = useMemo(() => {
    for (let i = live.candles.length - 1; i >= 0; i -= 1) {
      if (live.candles[i].closed) return live.candles[i].time;
    }
    return null;
  }, [live.candles]);

  // 예측·패턴은 봉이 닫힐 때만 다시 받는다. 미확정 봉마다 부르면 숫자가 계속 떨린다.
  useEffect(() => {
    if (lastClosedTs === null) return;
    let cancelled = false;
    api
      .analyze({ provider, symbol, timeframe, horizon: HORIZON, indicators: selected })
      .then((res) => {
        if (cancelled) return;
        setForecast(res.forecast);
        setPatterns(res.patterns);
        setSituation(res.situation);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, symbol, timeframe, lastClosedTs]);

  // 아침 추천이 이 종목을 1·2·3일 각각 어디에 뒀나. 「판단」이 "언제" 에 답하는 데 쓴다.
  // **봉은 deps 에 안 넣는다** — 추천은 늘 일봉 기준이라 봉을 바꿔도 같은 답이고,
  // 넣으면 봉을 누를 때마다 헛 호출이 난다.
  useEffect(() => {
    let cancelled = false;
    setPlan(null);
    api.recommendSymbol(provider, symbol)
      .then((res) => { if (!cancelled) setPlan(res); })
      .catch(() => { if (!cancelled) setPlan(null); });
    return () => { cancelled = true; };
  }, [provider, symbol]);

  // 사건은 종목·봉이 바뀔 때만. 실시간마다 다시 긁으면 외부 API 한도를 먼저 태운다.
  useEffect(() => {
    let cancelled = false;
    setEvents([]);
    // 차트가 보여주는 구간과 같은 길이로 받는다. 더 넓게 받으면 "사건 106건" 이라 해놓고
    // 화면에는 세 개만 찍혀 숫자가 거짓말이 된다.
    predict
      .events({ provider, symbol, timeframe, limit: CHART_BARS })
      .then((res) => {
        if (cancelled) return;
        setEvents(res.events);
        setEventSources(res.sources);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [provider, symbol, timeframe]);

  const runAsk = useCallback(
    (question: string, form: ScenarioForm | null) => {
      setAsking(true);
      setAskError(null);
      predict
        .ask({ provider, symbol, timeframe, question, form, use_llm: true })
        .then(setAsk)
        .catch((err) => setAskError(String(err.message ?? err)))
        .finally(() => setAsking(false));
    },
    [provider, symbol, timeframe],
  );

  // 종목이나 봉이 바뀌면 예측을 지운다. 다른 종목의 경로가 남아 있으면 그게 제일 위험하다.
  useEffect(() => {
    setAsk(null);
    setAskError(null);
    setLearned(null);
    setTrainError(null);
    setTrainNote(null);
    setSkipped([]);
  }, [provider, symbol, timeframe]);

  // 이 종목·봉으로 학습된 모델이 이미 있으면 바로 불러온다.
  useEffect(() => {
    let cancelled = false;
    learn
      .predict({ provider, symbol, timeframe })
      .then((res) => {
        if (!cancelled) setLearned(res);
      })
      .catch(() => {
        if (!cancelled) setLearned(null);
      });
    return () => {
      cancelled = true;
    };
  }, [provider, symbol, timeframe]);

  const runTrain = useCallback(
    (horizon: number) => {
      setTraining(true);
      setTrainError(null);
      learn
        .train({ provider, symbol, timeframe, horizon, limit: 3000 })
        .then((res) => {
          setTrainNote(res.note);
          setSkipped(res.skipped ?? []);
          return learn.predict({ provider, symbol, timeframe });
        })
        .then(setLearned)
        .catch((err) => setTrainError(String(err.message ?? err)))
        .finally(() => setTraining(false));
    },
    [provider, symbol, timeframe],
  );

  /** 종목을 고르는 **유일한** 길. 시장·종목·봉을 한 핸들러 안에서 같이 바꾼다.
   *
   * 흩어져 있으면 어긋난다 — 예전에 추천 목록에서 고른 종목이 헤더에는 안 따라왔다.
   * 세 setState 가 같은 이벤트 안에 있으면 React 가 한 번으로 묶어, 여기에 매달린
   * 다섯 이펙트(실시간 재구독·분석·사건·상태 초기화·학습예측)도 한 번만 돈다.
   */
  const selectSymbol = useCallback(
    (nextProvider: string, nextSymbol: string, wanted?: string) => {
      const info = providers.find((p) => p.key === nextProvider);
      setProvider(nextProvider);
      setSymbol(nextSymbol);
      // **부른 쪽이 봉을 정할 수 있다.** 추천은 일봉으로 계산한 것이라 1시간봉으로
      // 열리면 종합 판단이 다른 질문에 답한다 — 추천은 "사라" 인데 판단은 "팔라" 가
      // 나란히 뜨는 화면이 실제로 있었다. 같은 종목이어도 봉이 다르면 다른 이야기다.
      if (wanted && info?.timeframes.includes(wanted)) {
        setTimeframe(wanted);
      } else if (info && !info.timeframes.includes(timeframe)) {
        // 새 시장이 지금 봉을 안 주면 일봉으로. 목록 첫 항목으로 떨어지면 토스는
        // 1분봉이 열려 사람이 아무것도 못 읽는다.
        setTimeframe(info.timeframes.includes("1d") ? "1d" : info.timeframes.at(-1)!);
      }
      setPickerOpen(false);
    },
    [providers, timeframe],
  );

  // 공장 화면에서 라인을 눌러 들어오면 `#chart?provider=…&symbol=…` 이다.
  // 공장 라인의 변동은 일봉 기준이라 일봉으로 연다. 같은 길(`selectSymbol`)을 탄다.
  useEffect(() => {
    if (!providers.length) return;
    const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    const p = params.get("provider");
    const s = params.get("symbol");
    if (!p || !s) return;
    selectSymbol(p, s, params.get("tf") ?? "1d");   // tf 는 검사가 실시간 종목(BTC 1h)으로 열 때 쓴다
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providers.length]);

  const switchProvider = (key: string) => {
    const info = providers.find((p) => p.key === key);
    selectSymbol(key, info?.defaultSymbols[0] ?? "");
  };

  // 가상 토스로 처음 열면 첫 차트가 봉 두 개였다(남은것 33, docs/FIRST-3MIN.md) — 가상 토스는 지난 시세를 지어내지 않는다.
  // 첫 종목(삼성전자 일봉, 물어볼것 8)은 그대로 두고 **시세만** 야후로 한 번 옮긴다. 주소로 시장을 집어 연 때(검사·공장 라인)는 건드리지 않는다.
  // 계좌·주문은 그대로 가상이다. 되돌리기: 이 효과를 지우면 예전처럼 가상 토스 차트 + 「야후로 보기」 띠.
  const openedWithHash = useRef(window.location.hash.includes("provider="));
  const virtualFirst = useRef(false);
  useEffect(() => {
    if (virtualFirst.current || openedWithHash.current || !acct?.virtual || !providers.length) return;
    virtualFirst.current = true;
    if (provider === "toss_kr" && symbol === "005930" && providers.find((x) => x.key === "yahoo")?.available) selectSymbol("yahoo", "005930.KS", "1d");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acct, providers.length]);

  const thinVirtual = Boolean(acct?.virtual) && provider.startsWith("toss") && live.candles.length > 0 && live.candles.length < 30;
  const yahooOk = Boolean(providers.find((x) => x.key === "yahoo")?.available);
  const toYahoo = useCallback(async () => {
    // 국내는 시장을 알아야 야후 기호가 된다(KOSPI .KS · KOSDAQ .KQ). 미국은 기호 그대로.
    if (provider === "toss_kr") {
      const found = await api.search(symbol, provider).catch(() => null);
      const item = found?.groups.flatMap((g) => g.items).find((x) => x.symbol === symbol);
      selectSymbol("yahoo", `${symbol}.${item?.market === "KOSDAQ" ? "KQ" : "KS"}`, "1d");
    } else {
      selectSymbol("yahoo", symbol, "1d");
    }
  }, [provider, symbol, selectSymbol]);
  // 야후 국내 기호(005930.KS·.KQ)도 같은 이름표로 — 가상으로 처음 열면 야후 삼성전자라 머리줄이 「005930.KS」였다(남은것 33).
  const named = symbolNames[symbol] ?? symbolNames[symbol.replace(/\.(KS|KQ)$/, "")];
  const last = live.candles.at(-1);
  const precision = useMemo(() => pricePrecision(live.candles.map((c) => c.close)), [live.candles]);
  const previous = live.candles.at(-2);
  const rawChange = last && previous ? (last.close / previous.close - 1) * 100 : null;
  // -0.00% 처럼 보이지 않게. 부호만 있고 값이 없는 표시는 읽는 사람을 헷갈리게 한다.
  const change = rawChange !== null && Math.abs(rawChange) < 0.005 ? 0 : rawChange;

  return (
    <div className="app">
      {pickerOpen && (
        <SymbolPicker
          providers={providers}
          provider={provider}
          onPick={selectSymbol}
          onClose={() => setPickerOpen(false)}
        />
      )}

      <header className="topbar">
        <span className="brand">마켓렌즈</span>
        {/* 처음 보는 사람이 「토스 계좌와 이어진 프로그램」인 걸 첫 화면에서 알게(지시 8-1 — 시장 이름의 「토스증권」은 시세 출처로만 읽혔다). */}
        {/* 가상인지·주문이 나가는지를 글로 말한다(지시 14-3 — 「가상 토스 계좌」는 「토스증권」·「실시간」과 섞여 진짜로도 읽혔다).
            보유 수까지 붙이면 1440 에서 머리줄이 두 줄이 돼, 가상일 때는 풀이(title)로 옮겼다. */}
        <a className="acct-link" href="#app"
           title={acct?.virtual
             ? `가상 토스(연습) — 보유·현금·주문이 실제 계좌가 아니에요${acct.ok ? ` · 보유 ${acct.n}종목` : acct.reason ? ` · ${acct.reason}` : ""} · 앱 화면으로`
             : acct && !acct.ok
               ? `${acct.reason ?? "토스 계좌를 못 받았어요"} · 앱 화면으로`
               : "토스증권 계좌의 보유·현금·주문 — 주문은 확인표에서 한 번 더 눌러야 토스로 나가요 · 앱 화면으로"}>
          {/* 처음 쓰는 사람이 이 칸이 무엇인지 몰랐다 — 앞에 「계좌:」 이름표(지시 18-2). */}
          {acct?.virtual ? "계좌: 가상 · 주문 안 나가요"
            : !acct ? "계좌: 토스"
            : acct.ok ? `계좌: 실제 토스 · 보유 ${acct.n}종목` : "계좌: 토스 · 연결 안 됨"}
        </a>

        {/* 「국내주식 (토스증권)」이 계좌처럼 읽혀 가상 단추와 부딪혔다 — 시세 출처라고 붙인다(지시 14-3). */}
        <select value={provider} onChange={(e) => switchProvider(e.target.value)} aria-label="시세 출처" title="차트 시세를 받아 오는 곳 — 계좌가 아니에요">
          {providers.map((p) => (
            <option key={p.key} value={p.key} disabled={!p.available}>
              시세: {p.name}
              {p.available ? "" : " (키 필요)"}
            </option>
          ))}
        </select>

        {/* 자유입력 대신 목록을 연다. 예전에는 코드를 정확히 쳐야 했고, 틀려도
            그 자리에서는 아무 말이 없었다. `<b>` 를 쓰면 안 된다 — 스크린샷
            스크립트가 `.topbar b` 로 시세 도착을 판정한다. */}
        <button onClick={() => setPickerOpen(true)} title="종목 고르기">
          {/* 추천 목록과 같은 이름으로 부른다. 표에 없는 심볼(거래소 목록 대부분)은
              기호 그대로 — 이름을 지어내지 않는다. */}
          {named ? `${named.name} ${named.ticker}` : symbol || "종목"}{" "}
          {/* 폰에서는 이 힌트를 접는다 — 눌리는 건 보면 알고, 그 자리에 현재가를 넣는다. */}
          <span className="hint" style={{ color: "var(--text-dim)" }}>찾기</span>
        </button>

        {/* 봉 아홉 개를 그냥 늘어놓으면 폰에서 두 줄로 접히면서 헤더가 화면의
            4분의 1을 먹는다(아이폰 12 에서 178px). 한 줄짜리 가로 스크롤로 묶는다. */}
        {/* 봉 하나의 길이다 — 앱의 기간 단추(1달·3달·1년)와 헷갈린다는 말을 들었다(지시 16-2). */}
        {/* 아홉 개를 다 펴면 PC 에서도 머리줄이 두 줄이었다(지시 17 — 1600 폭 BTC). 자주 쓰는 봉만 앞에,
            나머지는 「더」 뒤로. 지금 고른 봉은 늘 보인다. 다섯 개 이하인 시장은 다 편다. */}
        <div className="tf-strip" role="group" aria-label="봉 하나의 길이">
          {(moreTf || timeframes.length <= 5 ? timeframes
            : timeframes.filter((tf) => MAIN_TFS.includes(tf) || tf === timeframe)).map((tf) => (
            <button key={tf} data-active={tf === timeframe} onClick={() => setTimeframe(tf)}
                    title={`봉 하나 = ${tfWord(tf)} — 화면에 보이는 기간이 아니에요`}>
              {tfWord(tf)}
            </button>
          ))}
          {timeframes.length > 5 && (
            <button className="tf-more" aria-expanded={moreTf} onClick={() => setMoreTf((v) => !v)}
                    title={moreTf ? "자주 쓰는 봉만 보기" : `다른 봉 — ${timeframes.filter((tf) => !MAIN_TFS.includes(tf)).map(tfWord).join(" · ")}`}>
              {moreTf ? "접기" : "더"}
            </button>
          )}
        </div>

        {/* 폰에서는 이 값이 **봉 목록보다 앞으로** 온다(`.price` 의 order). 헤더가
            가로로 밀리는데 현재가가 오른쪽으로 넘어가 안 보이면 안 된다. */}
        {last && (
          <span className="price" style={{ marginLeft: 4 }}>
            <b style={{ fontSize: 16 }}>
              {formatPrice(last.close, precision)}
            </b>
            {change !== null && (
              <span
                style={{ marginLeft: 8, color: change >= 0 ? "var(--up)" : "var(--down)" }}
              >
                {change >= 0 ? "+" : ""}
                {change.toFixed(2)}%
              </span>
            )}
          </span>
        )}

        <div className="spacer" />

        {/* 보는 방식 전환(증권 앱 툴바의 토글처럼). 공장 = 지금 이 종목의 공장, 미니 = 차트 위 작은 공장.
            내 공장 전체(`#factory`)는 공장 화면 안에서 간다. */}
        {/* 「체결 그림」·「작게 띄우기」를 메뉴 하나로(지시 18-2, 물어볼것 15) — 처음 쓰는 사람 셋이 둘 다 뭘 하는지 몰랐고,
            머리줄을 한 줄로 두려면 자리도 필요했다. */}
        <div className="view-toggle" role="group" aria-label="보는 방식">
          {/* 처음 쓰는 사람 셋: 「차트」 단추는 「이미 차트인데 왜 있나」, 「보기 ▾」는 지표 켜고 끄기로 짐작(지시 18-3).
              그래서 하나로 — 단추가 지금 보는 방식을 말하고, 열면 셋 중에 고른다. */}
          <div className="view-more">
            <button aria-expanded={viewMenu} aria-haspopup="menu" data-active={screen === "factory" || (mini && screen === "chart")}
                    onClick={(e) => {
                      // 단추가 왼쪽에 있으면(가로 모드에서 둘째 줄로 내려감) 메뉴를 오른쪽으로 편다 — 오른쪽 맞춤이면 화면 왼쪽 밖으로 나갔다.
                      setMenuLeft(e.currentTarget.getBoundingClientRect().right < 420);
                      setViewMenu((v) => !v);
                    }} title="화면을 차트로 볼지, 체결 그림으로 볼지 고르기">
              보기: {screen === "factory" ? "체결 그림" : mini ? "차트 + 작은 그림" : "차트"} ▾
            </button>
            {viewMenu && (
              <div className="view-menu" role="menu" data-left={menuLeft}>
                <button role="menuitem" data-active={screen === "chart" && !mini} onClick={() => { setScreen("chart"); setMini(false); setViewMenu(false); }}
                        title="차트로 보기">▤ 차트</button>
                <button role="menuitem" data-active={screen === "factory"} onClick={() => { setScreen("factory"); setViewMenu(false); }}
                        title="이 종목의 체결·보유를 공장 그림으로 보기">⚙ 체결 그림 — 지금 사고팔리는 거래를 움직이는 공장 그림으로</button>
                <button role="menuitem" data-active={mini && screen === "chart"}
                        onClick={() => { setScreen("chart"); setMini(true); setViewMenu(false); }}
                        title="차트 위에 작은 공장 띄우기">▣ 차트 + 작은 그림 — 차트 구석에 그 공장 그림을 작게</button>
              </div>
            )}
          </div>
        </div>

        <button data-active={showEvents} onClick={() => setShowEvents((v) => !v)} title="차트에 뉴스 표시">
          {/* 1366 아래에서는 「뉴스」만(지시 19-2 — 1280 머리줄 한 줄). 넓은 화면 글은 그대로. */}
          <span className="wide-only">차트에 뉴스 표시</span><span className="narrow-only">뉴스</span> {events.length ? `(${events.length})` : ""}
        </button>

        <div className="status">
          <i className="dot" data-state={live.status} />
          {live.status === "live"
            ? "실시간"
            : live.status === "connecting"
              ? "연결 중"
              : live.status === "static"
                ? (live.error ?? "과거 데이터만")
                : live.status === "error"
                  ? (live.error ?? "오류")
                  : "대기"}
        </div>
      </header>

      {bootError ? (
        <div className="error" style={{ gridColumn: "1 / -1" }}>
          {bootError} · 4초마다 다시 물어요 — 서버가 켜지면 새로 고치지 않아도 이어져요.
        </div>
      ) : (
        <div className="chart-swap" data-view={screen}>
          <ChartStack
            candles={live.candles}
            indicators={live.indicators}
            projection={ask?.projection ?? null}
            learned={learned}
            eventPath={ask?.eventPath ?? null}
            events={showEvents ? events : []}
          />
          {/* 가상 토스는 지난 시세를 지어내지 않는다(vtoss 일봉 = 어제·오늘 두 개) — 처음 여는 사람이 빈 차트를 고장으로 읽었다
              (지시 17-6 따라 하기, 남은것 11). 까닭을 말하고, 같은 종목의 실제 지난 시세(야후·늦게 옴)로 가는 길을 준다. */}
          {screen === "chart" && thinVirtual && (
            <div className="chart-thin" role="note">
              가상 토스에는 지난 시세가 없어요 — 봉이 {live.candles.length}개뿐이에요.
              {yahooOk && (
                <button onClick={toYahoo} title="야후 시세는 실제 값이고 늦게 와요. 계좌·주문은 그대로 가상이에요">
                  같은 종목의 지난 시세를 야후로 보기
                </button>
              )}
            </div>
          )}
          {screen === "factory" && (
            <Suspense fallback={null}>
            <SoloFactory provider={provider} symbol={symbol} price={last?.close ?? null} volume={last?.volume ?? null} variant="full"
                         onPick={(p, s) => selectSymbol(p, s)} />
            </Suspense>
          )}
          {screen === "chart" && mini && (
            <div className="mini-dock">
              <Suspense fallback={null}>
              <SoloFactory provider={provider} symbol={symbol} price={last?.close ?? null} volume={last?.volume ?? null} variant="mini"
                           onBig={() => setScreen("factory")} onClose={() => setMini(false)} />
              </Suspense>
            </div>
          )}
        </div>
      )}

      <aside className="side">
        <nav className="tabs">
          {TABS.filter((item) => MAIN_TABS.includes(item.key)).map((item) => (
            <button
              key={item.key}
              data-active={tab === item.key}
              title={item.hint}
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
          <button className="tabs-more" aria-expanded={moreTabs}
                  data-active={!moreTabs && !MAIN_TABS.includes(tab)}
                  title="기록 · 예측 적중률 · 판단 · 지표"
                  onClick={() => setMoreTabs((v) => !v)}>
            {moreTabs ? "접기" : "더 보기"}
          </button>
        </nav>
        {/* 펼친 넷은 따로 한 줄 — 첫 줄 사이에 섞이면 무엇에 딸린 것인지 몰랐다(지시 24-3). 들여 쓰고 왼쪽 테로 「더 보기」 안임을 보인다. */}
        {moreTabs && (
          <nav className="tabs tabs-sub" aria-label="더 보기">
            {TABS.filter((item) => !MAIN_TABS.includes(item.key)).map((item) => (
              <button key={item.key} data-active={tab === item.key} title={item.hint} onClick={() => setTab(item.key)}>
                {item.label}
              </button>
            ))}
          </nav>
        )}

        {tab === "predict" && (
          <>
            <SituationCard situation={ask?.situation ?? situation} />
            <AskPanel
              result={ask}
              busy={asking}
              error={askError}
              onAsk={runAsk}
              onClear={() => setAsk(null)}
            />
          </>
        )}

        {tab === "screen" && (
          <ScreenPanel
            provider={provider}
            // 추천이 선 봉으로 연다. 추천은 일봉 모델이 1·2·3일을 본 결과라
            // 다른 봉으로 열면 판단이 그 봉의 답을 하고, 둘이 어긋나 보인다.
            //
            // **시장도 같이 넘긴다.** 목록이 국내주식·해외주식·코인 셋을 한꺼번에
            // 내므로, 지금 차트가 선 시장으로 열면 코인 목록에서 삼성전자를 눌렀을 때
            // 바이낸스에 없는 심볼을 묻게 된다.
            onPick={(market, s) => selectSymbol(market, s, RECOMMEND_TIMEFRAME)}
            names={symbolNames}
          />
        )}

        {tab === "hold" && (
          <PositionsPanel provider={provider} symbol={symbol}
                          onPick={(s) => selectSymbol(provider, s, RECOMMEND_TIMEFRAME)} />
        )}

        {tab === "alerts" && (
          <AlertsPanel provider={provider} symbol={symbol}
                       onPick={(s) => selectSymbol(provider, s, RECOMMEND_TIMEFRAME)} />
        )}

        {tab === "log" && (
          <AlertLog onPick={(s) => selectSymbol(provider, s, RECOMMEND_TIMEFRAME)} />
        )}

        {tab === "learn" && (
          <LearnPanel
            learned={learned}
            busy={training}
            error={trainError}
            note={trainNote}
            skipped={skipped}
            onTrain={runTrain}
          />
        )}

        {tab === "signal" && (
          <>
            {/* 폭이 먼저, 방향 투표가 나중. 이 순서가 잰 결과와 같다 —
                밴드 82.2%, 방향 55.0%. */}
            <ForecastCard forecast={forecast} timeframe={timeframe} />
            <SignalCard signal={live.signal} timeframe={timeframe}
                        basis={RECOMMEND_TIMEFRAME} plan={plan} />
            <PatternCard patterns={patterns} />
          </>
        )}

        {tab === "indicators" && (
          <>
            <IndicatorPicker
              catalog={catalog}
              categories={categories}
              selected={selected}
              onChange={setSelected}
            />
            <FormulaCard specs={catalog} selected={selected} />
          </>
        )}

        {tab === "research" && (
          <ResearchTabs events={events} sources={eventSources} entries={evidence} />
        )}
      </aside>
    </div>
  );
}
